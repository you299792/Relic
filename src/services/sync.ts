/**
 * Optional cloud sync. The app always reads and writes this device first; when
 * sync is on, changes are also sent to Supabase, and the two are merged on start.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';
import { supabase } from '../utils/supabase';
import { loadItems, replaceItems, subscribeItems } from '../hooks/useItems';
import { loadCollections, replaceCollections, subscribeCollections } from '../hooks/useCollections';
import { loadLinks, replaceLinks, subscribeLinks } from '../hooks/useItemLinks';
import {
  loadPositions,
  replaceGraphPositions,
  subscribePositions,
  type SavedPositions,
} from '../hooks/useGraphPositions';
import {
  BaseSnapshot,
  CollectionRow,
  ItemRow,
  LocalData,
  PositionRow,
  StateDiff,
  SyncState,
  buildState,
  collectionToRow,
  diffState,
  foldDuplicates,
  isEmptyDiff,
  itemToRow,
  linkToRow,
  makeCollectionRow,
  makeItemRow,
  makeLinkRow,
  makePositionRow,
  normalizeIds,
  patchById,
  reconcileState,
  rowToCollection,
  rowToItem,
  rowToLink,
  serializeState,
} from './sync-rows';

export interface SyncStatus {
  enabled: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  error: string | null;
}

const flagKey = (uid: string) => `@relic_sync_enabled_v1:${uid}`;
const baseKey = (uid: string) => `@relic_sync_base_v1:${uid}`;

const PAGE = 1000;
const WRITE_CHUNK = 200;
const PUSH_DELAY_MS = 1500;
const FOREGROUND_SYNC_GAP_MS = 30_000;

/* ----------------------------------------------------------------- status */

let status: SyncStatus = { enabled: false, syncing: false, lastSyncedAt: null, error: null };
const statusListeners = new Set<(s: SyncStatus) => void>();

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  statusListeners.forEach((l) => l(status));
}

export const getSyncStatus = () => status;

export function subscribeSyncStatus(listener: (s: SyncStatus) => void) {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

/* ------------------------------------------------------------- scheduling */

let activeUser: string | null = null;
let stopWatching: (() => void) | null = null;
let suppress = false;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let lastFullSync = 0;
let queue: Promise<unknown> = Promise.resolve();

/** Runs jobs one at a time, so a push never overlaps a merge. */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job);
  queue = run.catch(() => undefined);
  return run;
}

async function tracked(job: () => Promise<void>) {
  setStatus({ syncing: true });
  try {
    await job();
    setStatus({ syncing: false, error: null, lastSyncedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Sync failed:', err);
    setStatus({ syncing: false, error: err instanceof Error ? err.message : 'Sync failed' });
  }
}

/* ---------------------------------------------------------------- storage */

async function readLocal(): Promise<LocalData> {
  const [items, collections, links, positions] = await Promise.all([
    loadItems(),
    loadCollections(),
    loadLinks(),
    loadPositions(),
  ]);
  return { items, collections, links, positions };
}

async function loadBase(uid: string): Promise<BaseSnapshot | null> {
  try {
    const stored = await AsyncStorage.getItem(baseKey(uid));
    return stored ? (JSON.parse(stored) as BaseSnapshot) : null;
  } catch {
    return null;
  }
}

const saveBase = (uid: string, base: BaseSnapshot) =>
  AsyncStorage.setItem(baseKey(uid), JSON.stringify(base));

/* ----------------------------------------------------------------- network */

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

const chunks = <T>(list: T[], size = WRITE_CHUNK): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

async function fetchAll(table: string, columns: string, order: string[]) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from(table).select(columns);
    for (const column of order) query = query.order(column);
    const { data, error } = await query.range(from, from + PAGE - 1);
    check(error);
    const page = (data ?? []) as unknown as Record<string, unknown>[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

async function fetchRemote(): Promise<SyncState> {
  const [collections, items, tags, itemTags, links, positions] = await Promise.all([
    fetchAll('collections', 'id,name,color,parent_id,created_at,deleted_at,deleted_with', ['id']),
    fetchAll(
      'items',
      'id,category,type,title,source,url,note,image_url,file_name,file_size,mime_type,collection_id,created_at,deleted_at,deleted_with',
      ['id']
    ),
    fetchAll('tags', 'id,name', ['id']),
    fetchAll('item_tags', 'item_id,tag_id', ['item_id', 'tag_id']),
    fetchAll('item_links', 'id,from_id,to_id,created_at', ['id']),
    fetchAll('graph_positions', 'item_id,x,y', ['item_id']),
  ]);

  const tagName = new Map(tags.map((t) => [String(t.id), String(t.name)]));
  const tagsByItem = new Map<string, string[]>();
  for (const row of itemTags) {
    const name = tagName.get(String(row.tag_id));
    if (!name) continue;
    const key = String(row.item_id);
    tagsByItem.set(key, [...(tagsByItem.get(key) ?? []), name]);
  }

  const state: SyncState = {
    collections: new Map(),
    items: new Map(),
    links: new Map(),
    positions: new Map(),
  };
  for (const r of collections) state.collections.set(String(r.id), makeCollectionRow(r));
  for (const r of items) state.items.set(String(r.id), makeItemRow(r, tagsByItem.get(String(r.id)) ?? []));
  for (const r of links) state.links.set(String(r.id), makeLinkRow(r));
  for (const r of positions) state.positions.set(String(r.item_id), makePositionRow(r));
  return state;
}

/** Parents before their children, so an insert never points at a folder that isn't there yet. */
function parentsFirst(rows: CollectionRow[]): CollectionRow[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const depth = (row: CollectionRow): number => {
    let d = 0;
    let parent = row.parent_id ? byId.get(row.parent_id) : undefined;
    while (parent && d < 100) {
      d += 1;
      parent = parent.parent_id ? byId.get(parent.parent_id) : undefined;
    }
    return d;
  };
  return [...rows].sort((a, b) => depth(a) - depth(b));
}

async function pushTags(uid: string, items: ItemRow[]) {
  if (items.length === 0) return;
  const names = [...new Set(items.flatMap((i) => i.tags))];
  const idByName = new Map<string, string>();

  for (const part of chunks(names)) {
    check(
      (
        await supabase
          .from('tags')
          .upsert(
            part.map((name) => ({ user_id: uid, name })),
            { onConflict: 'user_id,name', ignoreDuplicates: true }
          )
      ).error
    );
    const { data, error } = await supabase.from('tags').select('id,name').in('name', part);
    check(error);
    for (const t of (data ?? []) as { id: string; name: string }[]) idByName.set(t.name, t.id);
  }

  for (const part of chunks(items.map((i) => i.id))) {
    check((await supabase.from('item_tags').delete().in('item_id', part)).error);
  }
  const pairs = items.flatMap((i) =>
    i.tags.flatMap((name) => {
      const tagId = idByName.get(name);
      return tagId ? [{ user_id: uid, item_id: i.id, tag_id: tagId }] : [];
    })
  );
  for (const part of chunks(pairs)) check((await supabase.from('item_tags').insert(part)).error);
}

/** Sends the differences to the cloud: inserts and edits first, deletions last. */
async function pushDiff(uid: string, diff: StateDiff) {
  for (const part of chunks(parentsFirst(diff.collections.upserts))) {
    check(
      (await supabase.from('collections').upsert(part.map((r) => ({ ...r, user_id: uid })), { onConflict: 'id' }))
        .error
    );
  }
  for (const part of chunks(diff.items.upserts)) {
    const rows = part.map(({ tags: _tags, ...columns }) => ({ ...columns, user_id: uid }));
    check((await supabase.from('items').upsert(rows, { onConflict: 'id' })).error);
  }
  await pushTags(uid, diff.items.upserts);
  for (const part of chunks(diff.links.upserts)) {
    check((await supabase.from('item_links').upsert(part.map((r) => ({ ...r, user_id: uid })), { onConflict: 'id' })).error);
  }
  for (const part of chunks(diff.positions.upserts)) {
    check(
      (
        await supabase
          .from('graph_positions')
          .upsert(part.map((r) => ({ ...r, user_id: uid })), { onConflict: 'user_id,item_id' })
      ).error
    );
  }

  for (const part of chunks(diff.links.deletes)) check((await supabase.from('item_links').delete().in('id', part)).error);
  for (const part of chunks(diff.positions.deletes)) {
    check((await supabase.from('graph_positions').delete().in('item_id', part)).error);
  }
  for (const part of chunks(diff.items.deletes)) check((await supabase.from('items').delete().in('id', part)).error);
  for (const part of chunks(diff.collections.deletes)) {
    check((await supabase.from('collections').delete().in('id', part)).error);
  }
}

/* ------------------------------------------------------------- local writes */

const rowsEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Writes the merged result into the saved data, without undoing anything the user changed meanwhile. */
async function writeLocal(read: LocalData, final: SyncState) {
  const readItems = new Map(read.items.map((i) => [i.id, i]));
  const nextItems = new Map(
    [...final.items].map(([id, row]) => {
      const existing = readItems.get(id);
      return [id, existing && rowsEqual(itemToRow(existing), row) ? existing : rowToItem(row, existing)];
    })
  );
  const readCollections = new Map(read.collections.map((c) => [c.id, c]));
  const nextCollections = new Map(
    [...final.collections].map(([id, row]) => {
      const existing = readCollections.get(id);
      return [id, existing && rowsEqual(collectionToRow(existing), row) ? existing : rowToCollection(row)];
    })
  );
  const readLinks = new Map(read.links.map((l) => [l.id, l]));
  const nextLinks = new Map(
    [...final.links].map(([id, row]) => {
      const existing = readLinks.get(id);
      return [id, existing && rowsEqual(linkToRow(existing), row) ? existing : rowToLink(row)];
    })
  );

  await replaceItems((current) =>
    patchById(current, read.items, nextItems, (i) => i.id).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    )
  );
  await replaceCollections((current) => patchById(current, read.collections, nextCollections, (c) => c.id));

  await replaceLinks((current) => patchById(current, read.links, nextLinks, (l) => l.id));

  const asList = (p: SavedPositions) => Object.entries(p).map(([id, pos]) => ({ id, ...pos }));
  const nextPositions = new Map(
    [...final.positions].map(([id, row]: [string, PositionRow]) => [id, { id, x: row.x, y: row.y }])
  );
  await replaceGraphPositions((current) => {
    const patched = patchById(asList(current), asList(read.positions), nextPositions, (p) => p.id);
    return Object.fromEntries(patched.map(({ id, x, y }) => [id, { x, y }]));
  });
}

/* ------------------------------------------------------------------ syncing */

/** Merges this device with the cloud, then sends whatever the cloud is missing. */
async function fullSync(uid: string) {
  suppress = true;
  try {
    let local = await readLocal();

    // Anything saved before IDs were UUIDs gets one now, so the database accepts it
    const normalized = normalizeIds(local);
    if (normalized.changed) {
      const data = normalized.data;
      await replaceItems(() => data.items);
      await replaceCollections(() => data.collections);
      await replaceLinks(() => data.links);
      await replaceGraphPositions(() => data.positions);
      local = data;
    }

    const remote = await fetchRemote();
    const base = await loadBase(uid);

    let working = buildState(local);
    let prefer: ReadonlySet<string> = new Set();
    // The first time, the same thing saved on both sides is kept once
    if (!base) ({ state: working, prefer } = foldDuplicates(working, remote));

    const final = reconcileState(working, remote, base, prefer);

    const diff = diffState(final, serializeState(remote));
    if (!isEmptyDiff(diff)) await pushDiff(uid, diff);
    await saveBase(uid, serializeState(final));
    await writeLocal(local, final);
    lastFullSync = Date.now();
  } finally {
    suppress = false;
  }
}

/** Sends what changed on this device since the last sync. */
async function pushLocal(uid: string) {
  const base = await loadBase(uid);
  if (!base) return fullSync(uid);
  const state = buildState(await readLocal());
  const diff = diffState(state, base);
  if (isEmptyDiff(diff)) return;
  await pushDiff(uid, diff);
  await saveBase(uid, serializeState(state));
}

function schedulePush() {
  if (suppress || !activeUser) return;
  if (pushTimer) clearTimeout(pushTimer);
  const uid = activeUser;
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void enqueue(() => tracked(() => pushLocal(uid)));
  }, PUSH_DELAY_MS);
}

/* -------------------------------------------------------------- public API */

function startSync(uid: string): Promise<void> {
  stopSync();
  activeUser = uid;

  const unsubscribers = [
    subscribeItems(schedulePush),
    subscribeCollections(schedulePush),
    subscribeLinks(schedulePush),
    subscribePositions(schedulePush),
  ];
  const appState = AppState.addEventListener('change', (state: AppStateStatus) => {
    if (state === 'active' && Date.now() - lastFullSync > FOREGROUND_SYNC_GAP_MS) {
      void enqueue(() => tracked(() => fullSync(uid)));
    }
  });
  stopWatching = () => {
    unsubscribers.forEach((u) => u());
    appState.remove();
  };

  return enqueue(() => tracked(() => fullSync(uid)));
}

function stopSync() {
  stopWatching?.();
  stopWatching = null;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  activeUser = null;
}

/** Called when the app learns who is signed in. Resumes sync if it was turned on for them. */
export async function initSync(uid: string) {
  let enabled = false;
  try {
    enabled = (await AsyncStorage.getItem(flagKey(uid))) === '1';
  } catch (err) {
    console.error('Failed to read the sync setting:', err);
  }
  setStatus({ enabled, error: null });
  if (enabled) await startSync(uid);
}

/**
 * True when this device holds data that was synced for a different account and
 * this account has never synced here, so turning sync on would add that data to it.
 */
export async function needsAccountSwitchConfirmation(uid: string): Promise<boolean> {
  const prefix = baseKey('');
  const keys = await AsyncStorage.getAllKeys();
  if (keys.includes(baseKey(uid))) return false;
  if (!keys.some((k) => k.startsWith(prefix))) return false;
  const local = await readLocal();
  return local.items.length > 0 || local.collections.length > 0;
}

/** Turns sync on: merges this device with the account, then keeps them in step. */
export async function enableSync(uid: string) {
  await AsyncStorage.setItem(flagKey(uid), '1');
  setStatus({ enabled: true, error: null });
  void supabase.from('profiles').update({ cloud_sync_enabled: true }).eq('id', uid);
  await startSync(uid);
}

/** Turns sync off. Data on this device is kept, and the cloud copy is left as it is. */
export async function disableSync(uid: string) {
  await AsyncStorage.removeItem(flagKey(uid));
  stopSync();
  setStatus({ enabled: false, syncing: false, error: null });
  void supabase.from('profiles').update({ cloud_sync_enabled: false }).eq('id', uid);
}

/** Merges with the cloud right now. */
export function syncNow() {
  const uid = activeUser;
  if (!uid) return Promise.resolve();
  return enqueue(() => tracked(() => fullSync(uid)));
}

/** True when the device holds items, folders or changes that this account's cloud copy doesn't have yet. */
export async function hasUnsyncedChanges(uid: string): Promise<boolean> {
  const state = buildState(await readLocal());
  const base = await loadBase(uid);
  if (!base) return state.items.size > 0 || state.collections.size > 0;
  return !isEmptyDiff(diffState(state, base));
}

/**
 * Logging out: uploads anything the account doesn't have yet (unless `upload` is
 * false, which discards it), then removes the items, folders, links and positions
 * from the device. Nothing is removed if the upload fails. Signing in to the
 * account again brings back whatever was uploaded.
 */
export async function backupAndClear(uid: string, upload = true) {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;

  if (upload && (await hasUnsyncedChanges(uid))) {
    await enqueue(() => pushLocal(uid));
    // Turned on so that signing back in downloads everything again
    await AsyncStorage.setItem(flagKey(uid), '1');
  }

  stopSync();
  suppress = true;
  try {
    // First: if the app is closed partway through, a later sign-in then merges instead
    // of reading the half-empty device as "everything was deleted" and wiping the cloud
    await AsyncStorage.removeItem(baseKey(uid));
    await replaceItems(() => []);
    await replaceCollections(() => []);
    await replaceLinks(() => []);
    await replaceGraphPositions(() => ({}));
  } finally {
    suppress = false;
  }
}

/** Called on sign out. */
export function resetSync() {
  stopSync();
  setStatus({ enabled: false, syncing: false, lastSyncedAt: null, error: null });
}

