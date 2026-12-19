/**
 * Optional cloud sync. The app always reads and writes this device first; when
 * sync is on, changes are also sent to Supabase, and the two are merged on start.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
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
  keepEverything,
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
  upgradeSerializedItem,
} from './sync-rows';
import { countMissingFiles, downloadFiles, hasPendingFiles, removeStoredFiles, uploadFiles } from './fileSync';
import { clearDownloadedFiles, deleteLocalFiles } from './fileSystem';

export interface SyncStatus {
  enabled: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  error: string | null;
}

const flagKey = (uid: string) => `@relic_sync_enabled_v1:${uid}`;
const baseKey = (uid: string) => `@relic_sync_base_v1:${uid}`;

/** Postgres error code for "duplicate key value violates unique constraint". */
const DUPLICATE_KEY = '23505';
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
/** A change was made while a sync was running, so it still has to be pushed once that sync ends. */
let changedDuringSync = false;
let queue: Promise<unknown> = Promise.resolve();
/** Goes up each time sync stops (log out, account switch), so work started before that knows to quit. */
let epoch = 0;

/** Thrown inside a sync that was stopped partway, to unwind without writing anything more. */
class SyncCancelled extends Error {}

class AccountDeleted extends Error {
  constructor() {
    super('This account no longer exists. Your items are still on this phone.');
  }
}

/**
 * A login keeps working for up to an hour after its account is deleted elsewhere, and the
 * account then reads as empty. Without this check the merge would take that as "everything
 * was deleted" and remove it from this device too.
 */
async function assertAccountExists(uid: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error?.code === 'user_not_found') throw new AccountDeleted();
  if (error) throw new Error(error.message);
  if (data.user?.id !== uid) throw new SyncCancelled();
}

/** Runs jobs one at a time, so a push never overlaps a merge. */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job);
  queue = run.catch(() => undefined);
  return run;
}

/** Like `enqueue`, but the job is skipped if sync was stopped while it waited. */
function enqueueSync(job: () => Promise<void>): Promise<void> {
  const mine = epoch;
  return enqueue(async () => {
    if (epoch === mine) await job();
  });
}

/** A sync calls this between its steps: it quits as soon as sync has been stopped. */
function guard() {
  const mine = epoch;
  const stopped = () => epoch !== mine;
  return {
    stopped,
    check() {
      if (stopped()) throw new SyncCancelled();
    },
  };
}

/** True when a sync would remove a large part of the account at once, which is far more likely a fault than a decision. */
const isMassDelete = (deleting: number, total: number) => deleting >= 5 && deleting * 2 >= total;

/** Files the running sync had to leave out because they couldn't be read. */
const unreadable = new Set<string>();
const noteUnreadable = (name: string) => {
  unreadable.add(name);
};

function unreadableMessage(): string | null {
  if (unreadable.size === 0) return null;
  const [first, ...rest] = unreadable;
  const others = rest.length > 0 ? ` and ${rest.length} more` : '';
  return `Couldn’t read ${first}${others}, so it wasn’t uploaded. Add it again. Everything else synced.`;
}

async function tracked(job: () => Promise<void>) {
  setStatus({ syncing: true });
  unreadable.clear();
  try {
    await job();
    setStatus({ syncing: false, error: unreadableMessage(), lastSyncedAt: new Date().toISOString() });
    if (changedDuringSync) {
      changedDuringSync = false;
      schedulePush();
    }
  } catch (err) {
    if (err instanceof SyncCancelled) {
      setStatus({ syncing: false });
      return;
    }
    console.error('Sync failed:', err);
    setStatus({ syncing: false, error: err instanceof Error ? err.message : 'Sync failed' });
    // Not awaited: this job is still in the queue that forgetting the account waits for
    if (err instanceof AccountDeleted) void leaveDeletedAccount();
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
    if (!stored) return null;
    const base = JSON.parse(stored) as BaseSnapshot;
    return {
      ...base,
      items: Object.fromEntries(Object.entries(base.items).map(([id, json]) => [id, upgradeSerializedItem(json)])),
    };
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
      'id,category,type,title,source,url,note,image_url,file_path,thumbnail_path,file_name,file_size,mime_type,attachments,collection_id,created_at,deleted_at,deleted_with,hidden_at',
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
  // One row per item and tag. Writing with "ignore duplicates" means a row that already
  // exists, from an overlapping sync or an earlier attempt, is not an error
  const pairs = new Map<string, { user_id: string; item_id: string; tag_id: string }>();
  for (const item of items) {
    for (const name of item.tags) {
      const tagId = idByName.get(name);
      if (tagId) pairs.set(`${item.id}|${tagId}`, { user_id: uid, item_id: item.id, tag_id: tagId });
    }
  }
  for (const part of chunks([...pairs.values()])) {
    const { error } = await supabase.from('item_tags').insert(part);
    if (!error) continue;
    if (error.code !== DUPLICATE_KEY) throw new Error(error.message);

    // Some of these links already exist. Add the rest one at a time and skip the ones that do
    console.warn('Some item tag links already existed:', error.message);
    for (const row of part) {
      const single = await supabase.from('item_tags').insert(row);
      if (single.error && single.error.code !== DUPLICATE_KEY) throw new Error(single.error.message);
    }
  }
}

/** Sends the differences to the cloud: inserts and edits first, deletions last. */
async function pushDiff(uid: string, diff: StateDiff, deletedFilePaths: string[] = []) {
  for (const part of chunks(parentsFirst(diff.collections.upserts))) {
    check(
      (
        await supabase
          .from('collections')
          .upsert(part.map((r) => ({ ...r, user_id: uid })), { onConflict: 'user_id,id' })
      )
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
  await removeStoredFiles(deletedFilePaths);
  for (const part of chunks(diff.collections.deletes)) {
    check((await supabase.from('collections').delete().in('id', part)).error);
  }
}

/* ---------------------------------------------------------------- stored files */

const storagePaths = (row?: {
  file_path?: string | null;
  thumbnail_path?: string | null;
  attachments?: { path?: string | null }[];
}): string[] =>
  row
    ? [
        ...new Set(
          [row.file_path, row.thumbnail_path, ...(row.attachments ?? []).map((a) => a.path)].filter(
            (p): p is string => !!p
          )
        ),
      ]
    : [];

const storagePathsFromBase = (serialized?: string): string[] => {
  if (!serialized) return [];
  try {
    return storagePaths(JSON.parse(serialized));
  } catch {
    return [];
  }
};

/** Downloads the files that items have in the cloud but not on this device. */
async function fetchMissingFiles(final: SyncState, run: ReturnType<typeof guard>) {
  const updates = await downloadFiles(final, await loadItems(), run.stopped);
  run.check();
  if (updates.size === 0) return;
  await replaceItems((current) =>
    current.map((item) => {
      const update = updates.get(item.id);
      if (!update) return item;
      const { attachmentUris, ...fields } = update;
      const next = update.image ? { ...item, ...fields, imgHeight: 'h-56' } : { ...item, ...fields };
      if (attachmentUris && item.attachments) {
        next.attachments = item.attachments.map((a) => (attachmentUris[a.id] ? { ...a, uri: attachmentUris[a.id] } : a));
      }
      return next;
    })
  );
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
async function fullSync(uid: string, strict = false) {
  const run = guard();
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

    run.check();
    const remote = await fetchRemote();
    // After reading, so a deletion that happened just before can't slip through
    await assertAccountExists(uid);
    const base = await loadBase(uid);
    run.check();

    let working = buildState(local);
    let prefer: ReadonlySet<string> = new Set();
    // The first time, the same thing saved on both sides is kept once
    if (!base) ({ state: working, prefer } = foldDuplicates(working, remote));

    let final = reconcileState(working, remote, base, prefer);

    // Backstop: if the merge would wipe out a large part of the account, don't delete anything.
    // Merging as if for the first time keeps everything from both sides.
    const removing = [...remote.items.keys()].filter((id) => !final.items.has(id)).length +
      [...remote.collections.keys()].filter((id) => !final.collections.has(id)).length;
    if (base && isMassDelete(removing, remote.items.size + remote.collections.size)) {
      console.warn(`Sync would have deleted ${removing} items or folders from the account. Keeping them.`);
      final = reconcileState(working, remote, null, new Set());
    }

    // Files go up before the rows that point at them
    await uploadFiles(uid, final, local.items, strict, run.stopped, noteUnreadable);
    run.check();

    const diff = diffState(final, serializeState(remote));
    if (!isEmptyDiff(diff)) {
      // Stored files are only removed when the person deletes the item (see pushLocal), never as a side effect of merging
      await pushDiff(uid, diff);
    }
    run.check();
    await saveBase(uid, serializeState(final));
    await writeLocal(local, final);
    await fetchMissingFiles(final, run);
    lastFullSync = Date.now();
  } finally {
    suppress = false;
  }
}

/** Sends what changed on this device since the last sync. */
async function pushLocal(uid: string, strict = false) {
  const run = guard();
  const base = await loadBase(uid);
  if (!base) return fullSync(uid, strict);
  const local = await readLocal();
  const state = buildState(local);
  const uploaded = await uploadFiles(uid, state, local.items, strict, run.stopped, noteUnreadable);
  run.check();
  const diff = diffState(state, base);
  if (isEmptyDiff(diff)) return;

  // Deleting a big share of the account in one go is far more likely a fault than a decision: merge instead
  const baseSize = Object.keys(base.items).length + Object.keys(base.collections).length;
  if (isMassDelete(diff.items.deletes.length + diff.collections.deletes.length, baseSize)) {
    console.warn('A large number of deletions was held back and merged with the account instead.');
    return fullSync(uid, strict);
  }

  const removed = diff.items.deletes.flatMap((id) => storagePathsFromBase(base.items[id]));
  // A file taken off an item that stays: its stored copy is no longer used
  for (const row of diff.items.upserts) {
    const kept = new Set(storagePaths(row));
    removed.push(...storagePathsFromBase(base.items[row.id]).filter((p) => !kept.has(p)));
  }
  await pushDiff(uid, diff, removed);
  run.check();
  await saveBase(uid, serializeState(state));

  // Remember where the files went, so they aren't uploaded again
  if (uploaded.size > 0) {
    suppress = true;
    try {
      await replaceItems((current) =>
        current.map((item) => {
          const paths = uploaded.get(item.id);
          const filePaths = paths?.attachmentPaths;
          return paths
            ? {
                ...item,
                filePath: paths.filePath ?? item.filePath,
                thumbnailPath: paths.thumbnailPath ?? item.thumbnailPath,
                attachments: filePaths
                  ? item.attachments?.map((a) => (filePaths[a.id] ? { ...a, path: filePaths[a.id] } : a))
                  : item.attachments,
              }
            : item;
        })
      );
    } finally {
      suppress = false;
    }
  }
}

function schedulePush() {
  if (!activeUser) return;
  if (suppress) {
    // The running sync may have read the data before this change, so push again when it ends
    changedDuringSync = true;
    return;
  }
  if (pushTimer) clearTimeout(pushTimer);
  const uid = activeUser;
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void enqueueSync(() => tracked(() => pushLocal(uid)));
  }, PUSH_DELAY_MS);
}

/* -------------------------------------------------------------- public API */

function startSync(uid: string): Promise<void> {
  stopSync();
  changedDuringSync = false;
  activeUser = uid;

  const unsubscribers = [
    subscribeItems(schedulePush),
    subscribeCollections(schedulePush),
    subscribeLinks(schedulePush),
    subscribePositions(schedulePush),
  ];
  const appState = AppState.addEventListener('change', (state: AppStateStatus) => {
    if (state === 'active' && Date.now() - lastFullSync > FOREGROUND_SYNC_GAP_MS) {
      void enqueueSync(() => tracked(() => fullSync(uid)));
    }
  });
  // Sync as soon as the connection comes back, so edits made offline reach the account
  let wasOnline = true;
  const unsubscribeNet = NetInfo.addEventListener((net) => {
    const online = !!net.isConnected && net.isInternetReachable !== false;
    if (online && !wasOnline) void enqueueSync(() => tracked(() => fullSync(uid)));
    wasOnline = online;
  });
  stopWatching = () => {
    unsubscribers.forEach((u) => u());
    appState.remove();
    unsubscribeNet();
  };

  return enqueueSync(() => tracked(() => fullSync(uid)));
}

function stopSync() {
  stopWatching?.();
  stopWatching = null;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  activeUser = null;
  // Anything already running quits at its next step; anything waiting in the queue is skipped
  epoch += 1;
}

/**
 * Called when the app learns who is signed in. Sync is on by default: it stays off
 * only if the person turned it off, or if this device holds another account's data
 * that they haven't agreed to add (the Menu switch asks first).
 */
export async function initSync(uid: string) {
  let enabled = false;
  try {
    const saved = await AsyncStorage.getItem(flagKey(uid));
    if (saved === '1') enabled = true;
    else if (saved === null && !(await needsAccountSwitchConfirmation(uid))) {
      enabled = true;
      await AsyncStorage.setItem(flagKey(uid), '1');
      void supabase.from('profiles').update({ cloud_sync_enabled: true }).eq('id', uid);
    }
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
  await AsyncStorage.setItem(flagKey(uid), '0');
  stopSync();
  setStatus({ enabled: false, syncing: false, error: null });
  void supabase.from('profiles').update({ cloud_sync_enabled: false }).eq('id', uid);
}

/** Merges with the cloud right now. */
export function syncNow() {
  const uid = activeUser;
  if (!uid) return Promise.resolve();
  return enqueueSync(() => tracked(() => fullSync(uid)));
}

/** True when the device holds items, folders or changes that this account's cloud copy doesn't have yet. */
export async function hasUnsyncedChanges(uid: string): Promise<boolean> {
  const local = await readLocal();
  if (await hasPendingFiles(local.items)) return true;
  const state = buildState(local);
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

  if (upload) {
    if (await hasUnsyncedChanges(uid)) {
      // Strict: a file that can't be uploaded stops the log out instead of being lost
      await enqueue(() => pushLocal(uid, true));
    }
    // Turned on so that signing back in downloads everything again
    await AsyncStorage.setItem(flagKey(uid), '1');
  }

  // Stops any sync that is running (it quits at its next step) and skips the ones waiting.
  // The clearing then waits its turn, so a sync can never write back after it
  stopSync();
  await enqueue(async () => {
    const itemsBefore = await loadItems();
    suppress = true;
    try {
      // First: if the app is closed partway through, a later sign-in then merges instead
      // of reading the half-empty device as "everything was deleted" and wiping the cloud
      await AsyncStorage.removeItem(baseKey(uid));
      await replaceItems(() => []);
      await replaceCollections(() => []);
      await replaceLinks(() => []);
      await replaceGraphPositions(() => ({}));
      await deleteLocalFiles(
        itemsBefore.flatMap((item) => [item.fileUri, item.image, ...(item.attachments ?? []).map((a) => a.uri)])
      );
      await clearDownloadedFiles();
    } finally {
      suppress = false;
    }
  });
}

/** Stops syncing for now, without changing the setting. `initSync` starts it again. */
export function pauseSync() {
  stopSync();
  setStatus({ syncing: false });
}

/**
 * Before deleting an account but keeping its items: brings down what this device doesn't have
 * yet. Nothing is uploaded and nothing here is removed. Returns how many files couldn't be downloaded.
 */
export function pullForKeeping(uid: string): Promise<number> {
  return enqueue(async () => {
    const run = guard();
    const local = await readLocal();
    const remote = await fetchRemote();
    const mine = buildState(local);
    const merged = reconcileState(mine, remote, await loadBase(uid), new Set());
    // Something deleted on another device stays here: keeping means keeping
    await writeLocal(local, keepEverything(mine, merged));
    await fetchMissingFiles(merged, run);
    return countMissingFiles(merged, await loadItems());
  });
}

/**
 * After the account has been deleted. With `keep`, the items stay and forget where they were in
 * the cloud, so a new account would upload them afresh. Otherwise the device is cleared.
 */
export async function forgetAccount(uid: string, keep: boolean) {
  if (keep) {
    stopSync();
    await enqueue(() =>
      replaceItems((current) =>
        current.map((item) => ({
          ...item,
          filePath: null,
          thumbnailPath: null,
          attachments: item.attachments?.map((a) => ({ ...a, path: null })),
        }))
      )
    );
  } else {
    await backupAndClear(uid, false);
  }
  await AsyncStorage.removeItem(baseKey(uid));
  await AsyncStorage.removeItem(flagKey(uid));
}

/** The account was deleted on the website or another device: keeps the items here and signs out. */
async function leaveDeletedAccount() {
  const uid = activeUser;
  if (!uid) return;
  try {
    await forgetAccount(uid, true);
    await supabase.auth.signOut({ scope: 'local' });
  } catch (err) {
    console.error('Failed to leave the deleted account:', err);
  }
}

/** Called on sign out. */
export function resetSync() {
  stopSync();
  setStatus({ enabled: false, syncing: false, lastSyncedAt: null, error: null });
}

