/** Renaming and deleting tags across every item. Tags live on the items themselves. */
import { replaceItems } from '../hooks/useItems';
import type { RelicItem } from '../types/models';

/** Tags are lower case, without a leading #, the same as when they are added to an item. */
export const normalizeTag = (tag: string) => tag.trim().toLowerCase().replace(/^#/, '');

const unique = (tags: string[]) => [...new Set(tags)].sort();

/**
 * Renames a tag on every item. If `to` is already a tag, the two are merged, and an item
 * that had both keeps one. Returns false if the new name is empty or unchanged.
 */
export async function renameTag(from: string, to: string): Promise<boolean> {
  const next = normalizeTag(to);
  if (!next || next === from) return false;
  await replaceItems((all) => {
    if (!all.some((item) => item.tags?.includes(from))) return all;
    return all.map((item) =>
      item.tags?.includes(from)
        ? { ...item, tags: unique(item.tags.map((t) => (t === from ? next : t))) }
        : item
    );
  });
  return true;
}

/** Removes a tag from every item. The items themselves are kept. */
export function deleteTag(tag: string) {
  return replaceItems((all) => {
    if (!all.some((item) => item.tags?.includes(tag))) return all;
    return all.map((item: RelicItem) =>
      item.tags?.includes(tag) ? { ...item, tags: item.tags.filter((t) => t !== tag) } : item
    );
  });
}
