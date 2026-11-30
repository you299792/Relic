/** Rules for soft delete. Anything with `deletedAt` is in Recently Deleted. */
import { Collection } from '../types/models';

export const RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

interface Deletable {
  deletedAt?: string | null;
}

export const isDeleted = (entry: Deletable) => !!entry.deletedAt;

const expiresAt = (deletedAt: string) => new Date(deletedAt).getTime() + RETENTION_DAYS * DAY_MS;

/** True once something has been in the trash for the whole retention period. */
export function isExpired(entry: Deletable, now: number): boolean {
  // An unreadable date gives NaN, which is never expired: keep rather than destroy
  return !!entry.deletedAt && now >= expiresAt(entry.deletedAt);
}

/** Whole days until permanent deletion, counting a part day as one. */
export function daysLeft(deletedAt: string, now: number): number {
  const days = Math.ceil((expiresAt(deletedAt) - now) / DAY_MS);
  return Number.isNaN(days) ? RETENTION_DAYS : Math.min(Math.max(days, 0), RETENTION_DAYS);
}

/**
 * Folders that aren't deleted. One whose parent is deleted is shown at the top
 * level. Its stored parent is kept, so it moves back if the parent is restored.
 */
export function activeCollections(all: Collection[]): Collection[] {
  const active = all.filter((c) => !isDeleted(c));
  const ids = new Set(active.map((c) => c.id));
  return active.map((c) => (c.parentId && !ids.has(c.parentId) ? { ...c, parentId: null } : c));
}

/**
 * Moves a folder and everything nested in it to the trash, as one group that is
 * restored together. Subfolders deleted earlier keep their own group.
 */
export function trashFolderTree(all: Collection[], id: string, deletedAt: string): Collection[] {
  const group = new Set(folderTreeIds(all, id));
  if (group.size === 0) return all;
  return all.map((c) => (group.has(c.id) ? { ...c, deletedAt, deletedWith: id } : c));
}

/** A folder and every folder nested in it, leaving out any already deleted. */
export function folderTreeIds(all: Collection[], id: string): string[] {
  if (!all.some((c) => c.id === id && !isDeleted(c))) return [];
  const group = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of all) {
      if (!isDeleted(c) && c.parentId && group.has(c.parentId) && !group.has(c.id)) {
        group.add(c.id);
        grew = true;
      }
    }
  }
  return [...group];
}

/** The ids deleted together with the folder `rootId`, including itself. */
export const folderGroupIds = (all: Collection[], rootId: string) =>
  all.filter((c) => isDeleted(c) && c.deletedWith === rootId).map((c) => c.id);

/** What Recently Deleted lists: one entry for each folder the user deleted. */
export const trashedFolderRoots = (all: Collection[]) =>
  all.filter((c) => isDeleted(c) && c.deletedWith === c.id);

export function restoreFolderGroup(all: Collection[], rootId: string): Collection[] {
  const group = new Set(folderGroupIds(all, rootId));
  return all.map((c) => {
    if (!group.has(c.id)) return c;
    const restored = { ...c };
    delete restored.deletedAt;
    delete restored.deletedWith;
    return restored;
  });
}

/** Removes folders for good. Folders left inside them move to the top level. */
export function removeFolders(all: Collection[], ids: ReadonlySet<string>): Collection[] {
  return all
    .filter((c) => !ids.has(c.id))
    .map((c) => (c.parentId && ids.has(c.parentId) ? { ...c, parentId: null } : c));
}
