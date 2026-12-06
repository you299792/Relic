/** Searching the user's saved items. */
import { RelicItem } from '../types/models';
import { attachmentNames } from './attachments';

export const SEARCH_FILTERS = ['All', 'Articles', 'Images', 'Notes', 'Links'] as const;
export type SearchFilter = (typeof SEARCH_FILTERS)[number];

/** Items saved without tags are tagged with their category, which isn't worth suggesting. */
const DEFAULT_TAGS = new Set(['link', 'note', 'file']);

function matchesFilter(item: RelicItem, filter: SearchFilter): boolean {
  switch (filter) {
    case 'Articles':
      return item.type === 'article';
    case 'Images':
      return item.type === 'image' || !!item.mimeType?.startsWith('image');
    case 'Notes':
      return item.category === 'note';
    case 'Links':
      return item.category === 'link';
    default:
      return true;
  }
}

/** The words typed, lowercased. A leading # is dropped so "#design" finds the tag. */
export const searchTerms = (query: string) =>
  query
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.replace(/^#+/, ''))
    .filter(Boolean);

const createdTime = (item: RelicItem) => new Date(item.createdAt).getTime() || 0;

/**
 * Items that pass the filter and contain every word of the query somewhere: title,
 * note, link, source, file name, tags or folder name. Title matches come first,
 * then newest. An empty query matches everything.
 */
export function searchItems(
  items: RelicItem[],
  query: string,
  filter: SearchFilter,
  folderNames: ReadonlyMap<string, string>
): RelicItem[] {
  const terms = searchTerms(query);
  const found: { item: RelicItem; titleHits: number }[] = [];

  for (const item of items) {
    if (!matchesFilter(item, filter)) continue;
    const title = item.title.toLowerCase();
    const folder = item.collectionId ? folderNames.get(item.collectionId) : undefined;
    // Joined with a line break, which no term contains, so a word can't span two fields
    const text = [title, item.note, item.url, item.source, ...attachmentNames(item), folder, ...(item.tags ?? [])]
      .filter(Boolean)
      .join('\n')
      .toLowerCase();
    if (!terms.every((term) => text.includes(term))) continue;
    found.push({ item, titleHits: terms.filter((term) => title.includes(term)).length });
  }

  return found
    .sort((a, b) => b.titleHits - a.titleHits || createdTime(b.item) - createdTime(a.item))
    .map((entry) => entry.item);
}

/** The tags used on the most items. */
export function popularTags(items: RelicItem[], limit: number): string[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const tag of item.tags ?? []) {
      if (!DEFAULT_TAGS.has(tag.toLowerCase())) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([tag]) => tag);
}
