/**
 * Pure helpers for sync: converting saved data to database rows and back, and
 * working out what the merged result should be. Nothing here talks to a network.
 */
import { Attachment, Collection, ItemLink, RelicItem } from '../types/models';
import type { SavedPositions } from '../hooks/useGraphPositions';
import { isUuid, uuid } from '../utils/uuid';
import { normalizeText, normalizeUrl } from './duplicate';

const EPOCH = '1970-01-01T00:00:00.000Z';
const DEFAULT_COLOR = '#6366F1';

/** One file of an item as stored in the cloud. Where it is on a device means nothing there, so only `path` locates it. */
export interface AttachmentRow {
  id: string;
  name: string;
  size: number | null;
  mime_type: string | null;
  path: string | null;
}

export interface ItemRow {
  id: string;
  category: string;
  type: string;
  title: string;
  source: string | null;
  url: string | null;
  note: string | null;
  image_url: string | null;
  file_path: string | null;
  thumbnail_path: string | null;
  file_name: string | null;
  file_size: number | null;
  mime_type: string | null;
  attachments: AttachmentRow[];
  collection_id: string | null;
  created_at: string;
  deleted_at: string | null;
  deleted_with: string | null;
  hidden_at: string | null;
  tags: string[];
}

export interface CollectionRow {
  id: string;
  name: string;
  color: string;
  parent_id: string | null;
  created_at: string;
  deleted_at: string | null;
  deleted_with: string | null;
}

export interface LinkRow {
  id: string;
  from_id: string;
  to_id: string;
  created_at: string;
}

export interface PositionRow {
  item_id: string;
  x: number;
  y: number;
}

export interface SyncState {
  items: Map<string, ItemRow>;
  collections: Map<string, CollectionRow>;
  links: Map<string, LinkRow>;
  positions: Map<string, PositionRow>;
}

/** Everything saved on this device. */
export interface LocalData {
  items: RelicItem[];
  collections: Collection[];
  links: ItemLink[];
  positions: SavedPositions;
}

/** Each table as id to the row's JSON, as it was when last in step with the cloud. */
export type Serialized = Record<string, string>;
export interface BaseSnapshot {
  items: Serialized;
  collections: Serialized;
  links: Serialized;
  positions: Serialized;
}

export interface TableDiff<T> {
  upserts: T[];
  deletes: string[];
}

/* ------------------------------------------------------------------ rows */

const iso = (v: unknown): string | null => {
  if (typeof v !== 'string' || !v) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const isHttp = (v?: string | null) => !!v && /^https?:\/\//i.test(v);

const cleanTags = (tags: unknown): string[] =>
  Array.isArray(tags)
    ? [
        ...new Set(
          tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
            .filter(Boolean)
        ),
      ].sort()
    : [];

/** The files of a row, in order, with their fields in a fixed order so equal lists compare equal. */
const cleanAttachments = (list: unknown): AttachmentRow[] =>
  Array.isArray(list)
    ? list
        .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object' && typeof (a as { id?: unknown }).id === 'string')
        .map((a) => ({
          id: String(a.id),
          name: str(a.name) ?? 'file',
          size: num(a.size),
          mime_type: str(a.mime_type),
          path: str(a.path),
        }))
    : [];

/** Builds a row from database-shaped fields. Local and remote data both go through this, so they compare equal. */
export function makeItemRow(r: Record<string, unknown>, tags: unknown): ItemRow {
  return {
    id: String(r.id),
    category: String(r.category),
    type: String(r.type),
    title: str(r.title)?.trim() || 'Untitled',
    source: str(r.source),
    url: str(r.url),
    note: str(r.note),
    image_url: str(r.image_url),
    file_path: str(r.file_path),
    thumbnail_path: str(r.thumbnail_path),
    file_name: str(r.file_name),
    file_size: num(r.file_size),
    mime_type: str(r.mime_type),
    attachments: cleanAttachments(r.attachments),
    collection_id: str(r.collection_id),
    created_at: iso(r.created_at) ?? EPOCH,
    deleted_at: iso(r.deleted_at),
    deleted_with: str(r.deleted_with),
    hidden_at: iso(r.hidden_at),
    tags: cleanTags(tags),
  };
}

export function makeCollectionRow(r: Record<string, unknown>): CollectionRow {
  const color = str(r.color);
  return {
    id: String(r.id),
    name: str(r.name)?.trim() || 'Untitled folder',
    color: color && /^#[0-9A-Fa-f]{6}$/.test(color) ? color : DEFAULT_COLOR,
    parent_id: str(r.parent_id),
    created_at: iso(r.created_at) ?? EPOCH,
    deleted_at: iso(r.deleted_at),
    deleted_with: str(r.deleted_with),
  };
}

export function makeLinkRow(r: Record<string, unknown>): LinkRow {
  return {
    id: String(r.id),
    from_id: String(r.from_id),
    to_id: String(r.to_id),
    created_at: iso(r.created_at) ?? EPOCH,
  };
}

export function makePositionRow(r: Record<string, unknown>): PositionRow {
  return { item_id: String(r.item_id), x: num(r.x) ?? 0, y: num(r.y) ?? 0 };
}

export const itemToRow = (item: RelicItem): ItemRow =>
  makeItemRow(
    {
      id: item.id,
      category: item.category,
      type: item.type,
      title: item.title,
      source: item.source,
      // The database requires a URL on links
      url: item.category === 'link' ? (item.url ?? '') : item.url,
      note: item.note,
      // Local file paths mean nothing on another device
      image_url: isHttp(item.image) ? item.image : null,
      file_path: item.filePath,
      thumbnail_path: item.thumbnailPath,
      file_name: item.fileName,
      file_size: item.fileSize,
      mime_type: item.mimeType,
      // Only items with several files stored as a list send one. Older single-file items use the fields above
      attachments: item.attachments?.map((a) => ({
        id: a.id,
        name: a.name,
        size: a.size,
        mime_type: a.mimeType,
        path: a.path,
      })),
      collection_id: item.collectionId,
      created_at: item.createdAt,
      deleted_at: item.deletedAt,
      deleted_with: item.deletedWith,
      hidden_at: item.hiddenAt,
    },
    item.tags
  );

export const collectionToRow = (c: Collection): CollectionRow =>
  makeCollectionRow({
    id: c.id,
    name: c.name,
    color: c.color,
    parent_id: c.parentId,
    created_at: c.createdAt,
    deleted_at: c.deletedAt,
    deleted_with: c.deletedWith,
  });

export const linkToRow = (l: ItemLink): LinkRow =>
  makeLinkRow({ id: l.id, from_id: l.fromId, to_id: l.toId, created_at: l.createdAt });

/** Rebuilds an item. Fields that only exist on this device (like the file path) are kept from `existing`. */
export function rowToItem(row: ItemRow, existing?: RelicItem): RelicItem {
  const localImage = existing && !isHttp(existing.image) ? existing.image : null;
  const image = row.image_url ?? localImage ?? null;
  // Where each file is on this device is kept; the rest comes from the account
  const attachments: Attachment[] | undefined =
    row.attachments.length > 0
      ? row.attachments.map((a) => ({
          id: a.id,
          uri: existing?.attachments?.find((local) => local.id === a.id)?.uri ?? '',
          name: a.name,
          size: a.size,
          mimeType: a.mime_type,
          path: a.path,
        }))
      : existing?.attachments;
  // The first file was replaced on another device: the one here is stale and gets downloaded again
  const firstFileReplaced = !!existing?.filePath && !!row.file_path && existing.filePath !== row.file_path;
  return {
    ...existing,
    id: row.id,
    type: row.type as RelicItem['type'],
    category: row.category as RelicItem['category'],
    title: row.title,
    source: row.source ?? undefined,
    url: row.url ?? undefined,
    note: row.note ?? undefined,
    image,
    imgHeight: image ? (existing?.imgHeight && existing.imgHeight !== 'h-0' ? existing.imgHeight : 'h-56') : 'h-0',
    attachments,
    fileUri: firstFileReplaced ? null : (existing?.fileUri ?? null),
    filePath: row.file_path,
    thumbnailPath: row.thumbnail_path,
    fileName: row.file_name,
    fileSize: row.file_size,
    mimeType: row.mime_type,
    tags: row.tags,
    collectionId: row.collection_id,
    createdAt: row.created_at,
    savedAt: existing?.savedAt ?? '',
    deletedAt: row.deleted_at,
    deletedWith: row.deleted_with,
    hiddenAt: row.hidden_at,
  };
}

export const rowToCollection = (row: CollectionRow): Collection => ({
  id: row.id,
  name: row.name,
  color: row.color,
  parentId: row.parent_id,
  createdAt: row.created_at,
  deletedAt: row.deleted_at,
  deletedWith: row.deleted_with,
});

export const rowToLink = (row: LinkRow): ItemLink => ({
  id: row.id,
  fromId: row.from_id,
  toId: row.to_id,
  createdAt: row.created_at,
});

/* ----------------------------------------------------------- local state */

/** Gives every item, folder and link without a UUID a new one, and updates what points at them. */
export function normalizeIds(local: LocalData): { data: LocalData; changed: boolean } {
  const itemIds = new Map<string, string>();
  const collectionIds = new Map<string, string>();
  const linkIds = new Map<string, string>();
  let changed = false;

  const pick = (map: Map<string, string>, id: string) => {
    if (isUuid(id)) {
      map.set(id, id);
      return;
    }
    map.set(id, uuid());
    changed = true;
  };
  for (const item of local.items) pick(itemIds, item.id);
  for (const c of local.collections) pick(collectionIds, c.id);
  for (const l of local.links) pick(linkIds, l.id);
  if (!changed) return { data: local, changed: false };

  const item = (id: string) => itemIds.get(id) ?? id;
  const folder = (id?: string | null) => (id ? (collectionIds.get(id) ?? id) : (id ?? null));

  return {
    changed: true,
    data: {
      items: local.items.map((i) => ({
        ...i,
        id: item(i.id),
        collectionId: folder(i.collectionId),
        deletedWith: folder(i.deletedWith),
      })),
      collections: local.collections.map((c) => ({
        ...c,
        id: folder(c.id) as string,
        parentId: folder(c.parentId),
        deletedWith: folder(c.deletedWith),
      })),
      links: local.links.map((l) => ({
        ...l,
        id: linkIds.get(l.id) ?? l.id,
        fromId: item(l.fromId),
        toId: item(l.toId),
      })),
      positions: Object.fromEntries(Object.entries(local.positions).map(([id, p]) => [item(id), p])),
    },
  };
}

/** The part of the local data that goes to the cloud, as rows that are safe to insert. */
export function buildState(local: LocalData): SyncState {
  const items = new Map<string, ItemRow>();
  for (const item of local.items) items.set(item.id, itemToRow(item));

  const collections = new Map<string, CollectionRow>();
  for (const c of local.collections) collections.set(c.id, collectionToRow(c));

  const links = new Map<string, LinkRow>();
  for (const l of local.links) links.set(l.id, linkToRow(l));

  const positions = new Map<string, PositionRow>();
  for (const [id, p] of Object.entries(local.positions)) {
    positions.set(id, makePositionRow({ item_id: id, x: p.x, y: p.y }));
  }
  return repair({ items, collections, links, positions });
}

/** Removes anything pointing at something that doesn't exist, so inserts can't fail on a missing reference. */
export function repair(state: SyncState): SyncState {
  const collections = new Map<string, CollectionRow>();
  for (const [id, c] of state.collections) {
    collections.set(id, {
      ...c,
      parent_id: c.parent_id && c.parent_id !== id && state.collections.has(c.parent_id) ? c.parent_id : null,
      deleted_with: c.deleted_with && state.collections.has(c.deleted_with) ? c.deleted_with : null,
    });
  }

  const items = new Map<string, ItemRow>();
  for (const [id, i] of state.items) {
    items.set(id, {
      ...i,
      collection_id: i.collection_id && collections.has(i.collection_id) ? i.collection_id : null,
      deleted_with: i.deleted_with && collections.has(i.deleted_with) ? i.deleted_with : null,
    });
  }

  // One link per pair, the oldest kept
  const links = new Map<string, LinkRow>();
  const seenPairs = new Set<string>();
  const ordered = [...state.links.values()].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)
  );
  for (const l of ordered) {
    if (l.from_id === l.to_id || !items.has(l.from_id) || !items.has(l.to_id)) continue;
    const pair = [l.from_id, l.to_id].sort().join('|');
    if (seenPairs.has(pair)) continue;
    seenPairs.add(pair);
    links.set(l.id, l);
  }

  const positions = new Map<string, PositionRow>();
  for (const [id, p] of state.positions) if (items.has(id)) positions.set(id, p);

  return { items, collections, links, positions };
}

/* ------------------------------------------------------------ duplicates */

/** True when two items are the same thing saved twice, judged by what the item is. */
export function sameContent(a: ItemRow, b: ItemRow): boolean {
  if (a.category !== b.category || a.deleted_at || b.deleted_at) return false;
  if (a.category === 'link') {
    const ua = a.url ? normalizeUrl(a.url) : '';
    const ub = b.url ? normalizeUrl(b.url) : '';
    return !!ua && ua === ub;
  }
  if (a.category === 'note') {
    const na = normalizeText(a.note ?? '');
    return na.length > 10 && na === normalizeText(b.note ?? '') && normalizeText(a.title) === normalizeText(b.title);
  }
  const fa = a.file_name?.trim().toLowerCase();
  const fb = b.file_name?.trim().toLowerCase();
  return !!fa && fa === fb && a.file_size != null && a.file_size === b.file_size;
}

/**
 * For the first sync only: folds items saved here that already exist in the cloud
 * under another id into the cloud copy, keeping both copies' tags.
 */
export function foldDuplicates(
  local: SyncState,
  remote: SyncState
): { state: SyncState; prefer: Set<string> } {
  const remoteItems = [...remote.items.values()];
  const idMap = new Map<string, string>();
  const items = new Map(local.items);
  const prefer = new Set<string>();

  for (const [id, row] of local.items) {
    if (remote.items.has(id)) continue;
    const match = remoteItems.find((r) => sameContent(row, r));
    if (!match) continue;
    idMap.set(id, match.id);
    items.delete(id);
    const existing = items.get(match.id) ?? match;
    items.set(match.id, {
      ...existing,
      tags: cleanTags([...existing.tags, ...row.tags]),
      collection_id: existing.collection_id ?? row.collection_id,
    });
    prefer.add(match.id);
  }
  if (idMap.size === 0) return { state: local, prefer };

  const map = (id: string) => idMap.get(id) ?? id;
  const links = new Map<string, LinkRow>();
  for (const [id, l] of local.links) links.set(id, { ...l, from_id: map(l.from_id), to_id: map(l.to_id) });
  const positions = new Map<string, PositionRow>();
  for (const [id, p] of local.positions) {
    const target = map(id);
    if (!positions.has(target)) positions.set(target, { ...p, item_id: target });
  }
  return { state: { ...local, items, links, positions }, prefer };
}

/* ------------------------------------------------------------- reconcile */

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Decides what each row should be, given this device, the cloud, and what both
 * agreed on last time (`base`). Whoever changed a row since then wins; if only the
 * other side changed it, theirs is taken; a row missing on one side that was in
 * `base` was deleted there.
 */
export function reconcile<T>(
  local: Map<string, T>,
  remote: Map<string, T>,
  base: Serialized,
  prefer: ReadonlySet<string> = new Set()
): Map<string, T> {
  const out = new Map<string, T>();
  for (const id of new Set([...local.keys(), ...remote.keys()])) {
    const l = local.get(id);
    const r = remote.get(id);
    const b = base[id];
    if (l !== undefined && r !== undefined) {
      if (same(l, r) || prefer.has(id)) out.set(id, l);
      else if (b === undefined) out.set(id, r);
      else if (JSON.stringify(l) === b) out.set(id, r);
      else out.set(id, l);
    } else if (l !== undefined) {
      if (b === undefined) out.set(id, l);
    } else if (r !== undefined) {
      if (b === undefined) out.set(id, r);
    }
  }
  return out;
}

export const reconcileState = (
  local: SyncState,
  remote: SyncState,
  base: BaseSnapshot | null,
  prefer: ReadonlySet<string>
): SyncState =>
  repair({
    collections: reconcile(local.collections, remote.collections, base?.collections ?? {}),
    items: reconcile(local.items, remote.items, base?.items ?? {}, prefer),
    links: reconcile(local.links, remote.links, base?.links ?? {}),
    positions: reconcile(local.positions, remote.positions, base?.positions ?? {}),
  });

/**
 * For keeping a device's items when its account is deleted: the merged result, plus anything
 * on this device that the merge would have removed.
 */
export const keepEverything = (mine: SyncState, merged: SyncState): SyncState => ({
  items: new Map([...mine.items, ...merged.items]),
  collections: new Map([...mine.collections, ...merged.collections]),
  links: new Map([...mine.links, ...merged.links]),
  positions: new Map([...mine.positions, ...merged.positions]),
});

/* ---------------------------------------------------------------- diffing */

/**
 * Brings an item row saved by an older version up to the current shape. Without this, every
 * item would look changed on this device the first time, and could overwrite a change made elsewhere.
 */
export function upgradeSerializedItem(json: string): string {
  try {
    const row = JSON.parse(json) as Record<string, unknown>;
    if ('attachments' in row && 'hidden_at' in row) return json;
    return JSON.stringify(makeItemRow(row, row.tags));
  } catch {
    return json;
  }
}

export function serialize<T>(rows: Map<string, T>): Serialized {
  const out: Serialized = {};
  for (const [id, row] of rows) out[id] = JSON.stringify(row);
  return out;
}

export const serializeState = (state: SyncState): BaseSnapshot => ({
  items: serialize(state.items),
  collections: serialize(state.collections),
  links: serialize(state.links),
  positions: serialize(state.positions),
});

export function diffTable<T>(target: Map<string, T>, current: Serialized): TableDiff<T> {
  const upserts: T[] = [];
  for (const [id, row] of target) if (current[id] !== JSON.stringify(row)) upserts.push(row);
  const deletes = Object.keys(current).filter((id) => !target.has(id));
  return { upserts, deletes };
}

export interface StateDiff {
  collections: TableDiff<CollectionRow>;
  items: TableDiff<ItemRow>;
  links: TableDiff<LinkRow>;
  positions: TableDiff<PositionRow>;
}

export const diffState = (target: SyncState, current: BaseSnapshot): StateDiff => ({
  collections: diffTable(target.collections, current.collections),
  items: diffTable(target.items, current.items),
  links: diffTable(target.links, current.links),
  positions: diffTable(target.positions, current.positions),
});

export const isEmptyDiff = (d: StateDiff) =>
  [d.collections, d.items, d.links, d.positions].every((t) => t.upserts.length === 0 && t.deletes.length === 0);

/* ------------------------------------------------------ writing back local */

/**
 * Applies `next` to the current list without losing anything changed while syncing
 * ran: rows edited or added since `read` are kept as they are now.
 */
export function patchById<T>(
  current: T[],
  read: T[],
  next: Map<string, T>,
  idOf: (t: T) => string,
  keepAlways: (t: T) => boolean = () => false
): T[] {
  const readById = new Map(read.map((t) => [idOf(t), t]));
  const currentIds = new Set(current.map(idOf));
  const out: T[] = [];
  for (const c of current) {
    if (keepAlways(c)) {
      out.push(c);
      continue;
    }
    const r = readById.get(idOf(c));
    if (!r || !same(r, c)) out.push(c);
    else {
      const n = next.get(idOf(c));
      if (n) out.push(n);
    }
  }
  for (const [id, n] of next) if (!currentIds.has(id) && !readById.has(id)) out.push(n);
  return out;
}
