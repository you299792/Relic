import type { ComponentType, ReactNode } from 'react';
import type { RelicItem } from '../../types/models';
import type { FolderRowData } from '../collections/folder-row';

export const FILTERS = ['All', 'Articles', 'Images', 'Notes', 'Videos'];

export type SortKey =
  | 'newest'
  | 'oldest'
  | 'title-asc'
  | 'title-desc'
  | 'size-desc'
  | 'size-asc'
  | 'type'
  | 'source';

export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'newest', label: 'Newest to oldest' },
  { key: 'oldest', label: 'Oldest to newest' },
  { key: 'title-asc', label: 'Title (A to Z)' },
  { key: 'title-desc', label: 'Title (Z to A)' },
  { key: 'size-desc', label: 'Size (largest first)' },
  { key: 'size-asc', label: 'Size (smallest first)' },
  { key: 'type', label: 'Type' },
  { key: 'source', label: 'Source' },
];

export interface FeedStat {
  id: string;
  label: string;
  count: number;
  icon: ComponentType<{ color?: string; size?: number }>;
  color: string;
}

export interface ItemFeedProps {
  items: RelicItem[];
  onDeleteItem: (id: string) => void | Promise<void>;
  onAdd?: () => void;
  title: string;
  subtitle: string;
  onBack?: () => void;
  stats?: FeedStat[];
  headerRight?: ReactNode;
  emptyHint?: string;
  searchPlaceholder?: string;
  subfolders?: FolderRowData[];
  onOpenFolder?: (id: string) => void;
  currentFolderId?: string;
  loading?: boolean;
}

const createdTime = (item: RelicItem) => {
  const time = item.createdAt ? new Date(item.createdAt).getTime() : 0;
  return Number.isNaN(time) ? 0 : time;
};

export function sortItems(list: RelicItem[], key: SortKey): RelicItem[] {
  const byTitle = (a: RelicItem, b: RelicItem) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true });
  const sorted = [...list];
  switch (key) {
    case 'oldest':
      return sorted.sort((a, b) => createdTime(a) - createdTime(b));
    case 'title-asc':
      return sorted.sort(byTitle);
    case 'title-desc':
      return sorted.sort((a, b) => byTitle(b, a));
    case 'size-desc':
      return sorted.sort((a, b) => (b.fileSize ?? 0) - (a.fileSize ?? 0) || byTitle(a, b));
    case 'size-asc':
      return sorted.sort((a, b) => (a.fileSize ?? 0) - (b.fileSize ?? 0) || byTitle(a, b));
    case 'type':
      return sorted.sort((a, b) => a.type.localeCompare(b.type) || byTitle(a, b));
    case 'source':
      return sorted.sort(
        (a, b) =>
          (a.source ?? '').localeCompare(b.source ?? '', undefined, { sensitivity: 'base' }) ||
          byTitle(a, b)
      );
    case 'newest':
    default:
      return sorted.sort((a, b) => createdTime(b) - createdTime(a));
  }
}

export function filterByActive(items: RelicItem[], filter: string): RelicItem[] {
  if (filter === 'Articles') {
    return items.filter((item) => item.type === 'article' || (item.category === 'link' && !item.image));
  }
  if (filter === 'Images') {
    return items.filter((item) => item.type === 'image' || (item.image && !item.mimeType?.startsWith('video')));
  }
  if (filter === 'Notes') {
    return items.filter((item) => item.category === 'note' || item.type === 'note');
  }
  if (filter === 'Videos') {
    return items.filter((item) => item.type === 'video' || item.mimeType?.startsWith('video'));
  }
  return items;
}
