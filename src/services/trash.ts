/** Deleting and restoring that involves more than one kind of saved data. */
import {
  loadItems,
  purgeItems,
  removeFromCollections,
  restoreItemsDeletedWith,
  trashItemsWithFolder,
} from '../hooks/useItems';
import {
  loadCollections,
  purgeCollections,
  restoreCollection,
  trashCollection,
} from '../hooks/useCollections';
import { removeLinksForItem } from '../hooks/useItemLinks';
import { removeGraphPosition } from '../hooks/useGraphPositions';
import {
  folderGroupIds,
  folderTreeIds,
  isDeleted,
  isExpired,
  trashedFolderRoots,
} from '../utils/trash';

/**
 * Moves a folder and its subfolders to Recently Deleted. With `withItems`, the
 * items in them go too; otherwise they stay and remember their folder.
 */
export async function trashFolder(rootId: string, withItems: boolean) {
  const folderIds = new Set(folderTreeIds(await loadCollections(), rootId));
  if (folderIds.size === 0) return;
  // The same time for both, so they expire together
  const deletedAt = new Date().toISOString();
  // Folders first: if interrupted, no item is deleted without its folder
  await trashCollection(rootId, deletedAt);
  if (withItems) await trashItemsWithFolder(folderIds, rootId, deletedAt);
}

/** Restores a deleted folder, its subfolders, and any items deleted along with it. */
export async function restoreFolder(rootId: string) {
  await restoreCollection(rootId);
  await restoreItemsDeletedWith(rootId);
}

/** Removes deleted items for good, with their relationships and graph positions. */
export async function deleteItemsForever(ids: string[]) {
  const wanted = new Set(ids);
  // Re-checked against saved data, so a restored item is never touched
  const doomed = (await loadItems()).filter((i) => isDeleted(i) && wanted.has(i.id));
  if (doomed.length === 0) return;
  await purgeItems(new Set(doomed.map((i) => i.id)));
  for (const { id } of doomed) {
    await removeLinksForItem(id);
    await removeGraphPosition(id);
  }
}

/**
 * Removes a deleted folder for good, with the subfolders and items deleted along
 * with it. Items that weren't deleted are kept, but no longer belong to a folder.
 */
export async function deleteFolderForever(rootId: string) {
  const ids = new Set(folderGroupIds(await loadCollections(), rootId));
  if (ids.size === 0) return;
  const deletedWithIt = (await loadItems()).filter((i) => i.deletedWith === rootId);
  await deleteItemsForever(deletedWithIt.map((i) => i.id));
  await purgeCollections(ids);
  await removeFromCollections(ids);
}

async function deleteMatching(matches: (entry: { deletedAt?: string | null }) => boolean) {
  const items = await loadItems();
  await deleteItemsForever(items.filter(matches).map((i) => i.id));
  const folders = trashedFolderRoots(await loadCollections()).filter(matches);
  for (const { id } of folders) await deleteFolderForever(id);
}

/** Empties Recently Deleted. */
export function emptyTrash() {
  return deleteMatching(isDeleted);
}

let running: Promise<void> | null = null;

/** Permanently deletes whatever has been in Recently Deleted for the full 30 days. */
export function purgeExpired(): Promise<void> {
  const now = Date.now();
  running ??= deleteMatching((entry) => isExpired(entry, now))
    // Nothing is lost if this fails; it runs again next time
    .catch((err) => console.error('Failed to clear expired items:', err))
    .finally(() => {
      running = null;
    });
  return running;
}
