import React, { useState, useEffect, useMemo, ReactNode } from 'react';
import { 
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, usePathname } from 'expo-router';
import { withFrom } from '../../utils/nav';
import { formatSavedAt } from '../../utils/date';
import { useTabBarScroll } from '../../hooks/use-tab-bar-scroll';
import {
  Search,
  Link as LinkIcon,
  FileText,
  LayoutGrid,
  List,
  Image as ImageIcon,
  HardDrive,
  Video,
  ArrowUpDown,
  Check,
  ArrowLeft,
  X,
} from 'lucide-react-native';
import { FAB } from '../ui/fab';
import { BottomSheet } from '../ui/bottom-sheet';
import { Skeleton } from '../ui/skeleton';
import { FeedSkeleton } from './feed-skeleton';
import { ItemMenu } from './item-menu';
import { VideoThumbnail } from './video-player';
import { RelicItem } from '../../types/models';
import { attachmentNames, getAttachments } from '../../utils/attachments';
import { FileCountBadge } from './file-count-badge';
import { FolderRow, FolderRowData } from '../collections/folder-row';
import { RelationBadge } from './relation-badge';
import { FolderBadge } from './folder-badge';
import { isHidden, toggledHidden } from '../../utils/hidden';
import { useCollections } from '../../hooks/useCollections';
import { useItems } from '../../hooks/useItems';
import { useItemLinks } from '../../hooks/useItemLinks';
import { useSync } from '../../hooks/useSync';
import { usePalette } from '../../hooks/usePalette';

const isVideoItem = (item: RelicItem) =>
  !!item.fileUri && (item.type === 'video' || !!item.mimeType?.startsWith('video'));

const FILTERS = ['All', 'Articles', 'Images', 'Notes', 'Videos'];

type SortKey =
  | 'newest'
  | 'oldest'
  | 'title-asc'
  | 'title-desc'
  | 'size-desc'
  | 'size-asc'
  | 'type'
  | 'source';

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'newest', label: 'Newest to oldest' },
  { key: 'oldest', label: 'Oldest to newest' },
  { key: 'title-asc', label: 'Title (A to Z)' },
  { key: 'title-desc', label: 'Title (Z to A)' },
  { key: 'size-desc', label: 'Size (largest first)' },
  { key: 'size-asc', label: 'Size (smallest first)' },
  { key: 'type', label: 'Type' },
  { key: 'source', label: 'Source' },
];

const createdTime = (i: RelicItem) => {
  const t = i.createdAt ? new Date(i.createdAt).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
};

function sortItems(list: RelicItem[], key: SortKey): RelicItem[] {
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
        (a, b) => (a.source ?? '').localeCompare(b.source ?? '', undefined, { sensitivity: 'base' }) || byTitle(a, b)
      );
    case 'newest':
    default:
      return sorted.sort((a, b) => createdTime(b) - createdTime(a));
  }
}

function filterByActive(items: RelicItem[], activeFilter: string): RelicItem[] {
  if (activeFilter === 'Articles') {
    return items.filter((i) => i.type === 'article' || (i.category === 'link' && !i.image));
  }
  if (activeFilter === 'Images') {
    return items.filter((i) => i.type === 'image' || (i.image && !i.mimeType?.startsWith('video')));
  }
  if (activeFilter === 'Notes') {
    return items.filter((i) => i.category === 'note' || i.type === 'note');
  }
  if (activeFilter === 'Videos') {
    return items.filter((i) => i.type === 'video' || i.mimeType?.startsWith('video'));
  }
  return items;
}

export interface FeedStat {
  id: string;
  label: string;
  count: number;
  icon: React.ComponentType<{ color?: string; size?: number }>;
  color: string;
}

interface ItemFeedProps {
  items: RelicItem[];
  onDeleteItem: (id: string) => void | Promise<void>;
  /** Adds the floating + button. */
  onAdd?: () => void;
  title: string;
  subtitle: string;
  onBack?: () => void;
  stats?: FeedStat[];
  headerRight?: ReactNode;
  emptyHint?: string;
  /** When set, shows an inline search bar (with this placeholder) that filters only `items`. */
  searchPlaceholder?: string;
  /** Nested folders shown above the items (filtered by the search query too). */
  subfolders?: FolderRowData[];
  onOpenFolder?: (id: string) => void;
  /** Set on a folder's own screen, where labelling cards with that folder says nothing new. */
  currentFolderId?: string;
  /** Shows placeholders instead of the counts and the empty message, while items are still being downloaded. */
  loading?: boolean;
}

/** Shared item feed used by Home and by collection folders: grid/list, sort, filters, item menu, FAB. */
/**
 * The image area of a card. A card that appears while a sync is running shows a skeleton
 * for at least two seconds, and keeps it for as long as its file is still downloading.
 */
function MediaSlot({
  syncing,
  downloading,
  height,
  children,
}: {
  syncing: boolean;
  downloading: boolean;
  height: number;
  children: React.ReactNode;
}) {
  const [appearedDuringSync] = useState(syncing);
  const [held, setHeld] = useState(syncing);

  useEffect(() => {
    if (!appearedDuringSync) return;
    const timer = setTimeout(() => setHeld(false), 2000);
    return () => clearTimeout(timer);
  }, [appearedDuringSync]);

  if (held || downloading) return <Skeleton style={{ height, borderRadius: 0 }} />;
  return <>{children}</>;
}

export function ItemFeed({
  items,
  onDeleteItem,
  onAdd,
  title,
  subtitle,
  onBack,
  stats,
  headerRight,
  emptyHint = 'Tap the + button to add one!',
  searchPlaceholder,
  subfolders = [],
  onOpenFolder,
  currentFolderId,
  loading = false,
}: ItemFeedProps) {
  const router = useRouter();
  const pathname = usePathname();
  const onTabBarScroll = useTabBarScroll();
  const deleteItem = onDeleteItem;
  // All items, not just this feed's: a card can be linked to an item in another folder
  const { items: allItems, updateItem } = useItems();
  const { getRelatedIds } = useItemLinks();
  const existingIds = new Set(allItems.map((i) => i.id));
  const relationCount = (id: string) => getRelatedIds(id).filter((r) => existingIds.has(r)).length;
  // Deleted folders aren't in this list, so their items get no label
  const { collections } = useCollections();
  const folderLabel = (item: RelicItem) =>
    item.collectionId === currentFolderId
      ? undefined
      : collections.find((c) => c.id === item.collectionId);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [activeFilter, setActiveFilter] = useState('All');

  // Any item whose file or thumbnail is in the cloud but still downloading to this device while a sync runs
  const { syncing } = useSync();
  const colors = usePalette();
  const isDownloading = (item: RelicItem) =>
    syncing &&
    ((!!item.filePath && !item.fileUri) || (!!item.thumbnailPath && !item.image));
  // Photos, videos and thumbnails get a full image-sized block; other files a shorter one
  const mediaHeight = (item: RelicItem, full: number) =>
    item.type === 'image' ||
    item.type === 'video' ||
    !!item.mimeType?.startsWith('image') ||
    !!item.mimeType?.startsWith('video') ||
    !!item.thumbnailPath
      ? full
      : 96;

  const [sortKey, setSortKey] = useState<SortKey>('newest');
  const [sortMenuVisible, setSortMenuVisible] = useState(false);

  // Filter by activeFilter, then sort
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    const searched = q
      ? items.filter((i) =>
          [i.title, i.note, i.url, ...attachmentNames(i), i.source, ...(i.tags ?? [])]
            .filter(Boolean)
            .some((f) => String(f).toLowerCase().includes(q))
        )
      : items;
    return sortItems(filterByActive(searched, activeFilter), sortKey);
  }, [items, q, activeFilter, sortKey]);

  const visibleSubfolders = q
    ? subfolders.filter((f) => f.name.toLowerCase().includes(q))
    : subfolders;

  const leftColumnData = filteredItems.filter((_, index) => index % 2 === 0);
  const rightColumnData = filteredItems.filter((_, index) => index % 2 !== 0);

  // Shared shadow style for soft depth
  const softShadow = {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  };

  const renderItemIcon = (item: RelicItem, size: number = 12) => {
    if (item.category === 'note' || item.type === 'note') {
      return <FileText color="#6366F1" size={size} />;
    }
    if (item.type === 'video' || item.mimeType?.startsWith('video')) {
      return <Video color="#6366F1" size={size} />;
    }
    if (item.category === 'file') {
      return <HardDrive color="#6366F1" size={size} />;
    }
    if (item.type === 'article') {
      return <FileText color="#6366F1" size={size} />;
    }
    if (item.type === 'image') {
      return <ImageIcon color="#6366F1" size={size} />;
    }
    return <LinkIcon color="#6366F1" size={size} />;
  };

  // --- RENDER GRID CARD ---
  const renderGridCard = (item: RelicItem) => (
    <TouchableOpacity 
      key={item.id} 
      onPress={() => router.push(withFrom(`/item/${item.id}`, pathname))}
      activeOpacity={0.9}
      className="bg-white dark:bg-slate-900 rounded-[24px] mb-4 overflow-hidden"
      style={softShadow}
    >
      <MediaSlot syncing={syncing} downloading={isDownloading(item)} height={mediaHeight(item, 192)}>
        {item.image && (
          <Image 
            source={{ uri: item.image }} 
            className={`w-full ${item.imgHeight && item.imgHeight !== 'h-0' ? item.imgHeight : 'h-48'}`}
            resizeMode="cover"
          />
        )}
        {!item.image && isVideoItem(item) && <VideoThumbnail uri={item.fileUri!} className="h-48" />}
      </MediaSlot>
      <View className="p-4">
        <View className="flex-row items-center gap-1.5 mb-2.5">
          <View className="bg-indigo-50 dark:bg-indigo-950 p-1.5 rounded-lg">
            {renderItemIcon(item, 12)}
          </View>
          <Text className="text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-widest flex-1" numberOfLines={1}>
            {item.source || item.category}
          </Text>
          <ItemMenu
            title={item.title}
            onEdit={() => router.push(withFrom(`/item/${item.id}`, pathname, { edit: '1' }))}
            onDelete={() => deleteItem(item.id)}
            folderId={item.collectionId}
            onMoveToFolder={(folderId) => updateItem(item.id, { collectionId: folderId })}
            hidden={isHidden(item)}
            onToggleHidden={() => updateItem(item.id, toggledHidden(item))}
            className="w-7 h-7 rounded-full items-center justify-center"
          />
        </View>
        <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mb-2 leading-snug" numberOfLines={2}>
          {item.title}
        </Text>
        {item.note ? (
          <Text className="text-slate-500 dark:text-slate-400 text-xs leading-relaxed mb-3" numberOfLines={3}>
            {`"${item.note}"`}
          </Text>
        ) : null}
        <View className="flex-row flex-wrap items-center gap-1.5">
          <FolderBadge folder={folderLabel(item)} />
          {item.tags && item.tags.length > 0 && (
            <View className="bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">
              <Text className="text-slate-600 dark:text-slate-300 text-[10px] font-semibold tracking-wide">#{item.tags[0]}</Text>
            </View>
          )}
          <FileCountBadge count={getAttachments(item).length} />
          <RelationBadge count={relationCount(item.id)} />
        </View>
      </View>
    </TouchableOpacity>
  );

  // --- RENDER LIST CARD ---
  const renderListCard = (item: RelicItem) => (
    <TouchableOpacity 
      key={item.id} 
      onPress={() => router.push(withFrom(`/item/${item.id}`, pathname))}
      activeOpacity={0.9}
      className="bg-white dark:bg-slate-900 rounded-[24px] mb-5 overflow-hidden"
      style={softShadow}
    >
      <MediaSlot syncing={syncing} downloading={isDownloading(item)} height={mediaHeight(item, 224)}>
        {item.image && (
          <Image source={{ uri: item.image }} className="w-full h-56" resizeMode="cover" />
        )}
        {!item.image && isVideoItem(item) && <VideoThumbnail uri={item.fileUri!} className="h-56" />}
      </MediaSlot>
      <View className="p-5">
        <View className="flex-row justify-between items-center mb-3">
          <View className="flex-row items-center gap-2">
            <View className="bg-indigo-50 dark:bg-indigo-950 p-2 rounded-lg">
              {renderItemIcon(item, 14)}
            </View>
            <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-widest">
              {item.source || item.category}
            </Text>
          </View>
          <View className="flex-row items-center gap-2">
            <Text className="text-slate-400 dark:text-slate-500 text-xs font-medium">{formatSavedAt(item.createdAt, item.savedAt)}</Text>
            <ItemMenu
              title={item.title}
              onEdit={() => router.push(withFrom(`/item/${item.id}`, pathname, { edit: '1' }))}
              onDelete={() => deleteItem(item.id)}
              folderId={item.collectionId}
              onMoveToFolder={(folderId) => updateItem(item.id, { collectionId: folderId })}
              hidden={isHidden(item)}
              onToggleHidden={() => updateItem(item.id, toggledHidden(item))}
              className="w-8 h-8 rounded-full items-center justify-center"
            />
          </View>
        </View>
        <Text className="text-slate-800 dark:text-slate-100 text-xl font-bold mb-2.5 leading-tight">
          {item.title}
        </Text>
        {item.note ? (
          <View className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl mb-4">
            <Text className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed">{`"${item.note}"`}</Text>
          </View>
        ) : null}
        <View className="flex-row flex-wrap items-center gap-2">
          <FolderBadge folder={folderLabel(item)} />
          {item.tags?.map((tag: string, i: number) => (
            <View key={i} className="bg-indigo-50/80 dark:bg-indigo-950/80 px-2.5 py-1 rounded-md">
              <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-semibold">#{tag}</Text>
            </View>
          ))}
          <FileCountBadge count={getAttachments(item).length} showLabel />
          <RelationBadge count={relationCount(item.id)} showLabel />
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top']}>
      {/* --- MAIN SCROLLVIEW WRAPS EVERYTHING --- */}
      <ScrollView 
        className="flex-1" 
        onScroll={onTabBarScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
      >
        {/* --- HEADER --- */}
        <View className="flex-row items-center justify-between px-5 pt-4 pb-5">
          <View className="flex-row items-center gap-3 flex-1 mr-3">
            {onBack && (
              <TouchableOpacity
                onPress={onBack}
                className="bg-white dark:bg-slate-900 p-3 rounded-full"
                style={softShadow}
                accessibilityLabel="Back"
              >
                <ArrowLeft color={colors.iconStrong} size={20} />
              </TouchableOpacity>
            )}
            <View className="flex-1">
              <Text className="text-slate-900 dark:text-slate-50 text-3xl font-extrabold tracking-tight" numberOfLines={1}>{title}</Text>
              <Text className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 font-medium">{subtitle}</Text>
            </View>
          </View>
          <View className="flex-row gap-3">
            {headerRight}
            <TouchableOpacity 
              onPress={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
              className="bg-white dark:bg-slate-900 p-3 rounded-full"
              style={softShadow}
            >
              {viewMode === 'grid' ? <List color={colors.icon} size={20} /> : <LayoutGrid color={colors.icon} size={20} />}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setSortMenuVisible(true)}
              className={`p-3 rounded-full ${sortKey === 'newest' ? 'bg-white dark:bg-slate-900' : 'bg-indigo-600'}`}
              style={softShadow}
              accessibilityLabel="Sort items"
            >
              <ArrowUpDown color={sortKey === 'newest' ? colors.icon : '#FFFFFF'} size={20} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.navigate('/search')}
              className="bg-white dark:bg-slate-900 p-3 rounded-full"
              style={softShadow}
            >
              <Search color={colors.icon} size={20} />
            </TouchableOpacity>
          </View>
        </View>

        {/* --- INLINE SEARCH (only searches this feed's items) --- */}
        {searchPlaceholder && (
          <View
            className="flex-row items-center bg-white dark:bg-slate-900 rounded-2xl mx-5 mb-5 px-4"
            style={softShadow}
          >
            <Search color={colors.iconFaint} size={18} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={searchPlaceholder}
              placeholderTextColor={colors.placeholder}
              autoCorrect={false}
              returnKeyType="search"
              className="flex-1 py-3.5 px-3 text-base text-slate-800 dark:text-slate-100"
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
                <X color={colors.iconFaint} size={18} />
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* --- DASHBOARD STATS --- */}
        {stats && (
        <View className="mb-6">
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false} 
            contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
          >
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <View 
                  key={stat.id} 
                  className="bg-white dark:bg-slate-900 p-4 rounded-2xl min-w-[120px]"
                  style={softShadow}
                >
                  <View className="flex-row justify-between items-start mb-3">
                    <View 
                      className="p-2 rounded-xl" 
                      style={{ backgroundColor: `${stat.color}15` }}
                    >
                      <Icon color={stat.color} size={18} />
                    </View>
                  </View>
                  {loading ? (
                    <Skeleton style={{ width: 36, height: 26, marginBottom: 2 }} />
                  ) : (
                    <Text className="text-slate-900 dark:text-slate-50 text-2xl font-extrabold">
                      {stat.count}
                    </Text>
                  )}
                  <Text className="text-slate-500 dark:text-slate-400 text-xs font-semibold mt-1">
                    {stat.label}
                  </Text>
                </View>
              );
            })}
          </ScrollView>
        </View>
        )}

        {/* --- FILTER TABS --- */}
        <View className="mb-5">
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false} 
            contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
          >
            {FILTERS.map((filter) => {
              const isActive = activeFilter === filter;
              return (
                <TouchableOpacity 
                  key={filter}
                  onPress={() => setActiveFilter(filter)}
                  className={`px-5 py-2.5 rounded-full ${
                    isActive ? 'bg-indigo-600' : 'bg-white dark:bg-slate-900'
                  }`}
                  style={!isActive ? softShadow : {}}
                >
                  <Text className={`text-sm font-semibold tracking-wide ${
                    isActive ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}>
                    {filter}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* --- FEED CONTAINER --- */}
        <View className="px-4">
          {visibleSubfolders.length > 0 && (
            <View className="mb-5">
              <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest mb-3 px-1">
                FOLDERS
              </Text>
              <View className="gap-3">
                {visibleSubfolders.map((f) => (
                  <FolderRow key={f.id} folder={f} onPress={() => onOpenFolder?.(f.id)} />
                ))}
              </View>
              {filteredItems.length > 0 && (
                <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest mt-6 px-1">
                  ITEMS
                </Text>
              )}
            </View>
          )}
          {loading && filteredItems.length === 0 ? (
            <FeedSkeleton viewMode={viewMode} />
          ) : filteredItems.length === 0 && visibleSubfolders.length > 0 ? null : filteredItems.length === 0 ? (
            <View className="bg-white dark:bg-slate-900 rounded-3xl p-8 items-center justify-center my-6" style={softShadow}>
              <View className="w-14 h-14 rounded-full bg-indigo-50 dark:bg-indigo-950 items-center justify-center mb-3">
                <FileText color="#6366F1" size={24} />
              </View>
              <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mb-1">No items found</Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs text-center">
                {q ? `Nothing here matches "${query.trim()}".` : `There are no ${activeFilter === 'All' ? 'items' : activeFilter.toLowerCase()} here yet. ${emptyHint}`}
              </Text>
            </View>
          ) : viewMode === 'grid' ? (
            <View className="flex-row justify-between">
              <View className="w-[48.5%]">{leftColumnData.map(renderGridCard)}</View>
              <View className="w-[48.5%]">{rightColumnData.map(renderGridCard)}</View>
            </View>
          ) : (
            <View>{filteredItems.map(renderListCard)}</View>
          )}
        </View>

      </ScrollView>

      {/* --- SORT MENU --- */}
      <BottomSheet visible={sortMenuVisible} onClose={() => setSortMenuVisible(false)}>
        <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest mb-2">
          SORT BY
        </Text>
        {SORT_OPTIONS.map((opt) => {
          const selected = opt.key === sortKey;
          return (
            <TouchableOpacity
              key={opt.key}
              onPress={() => {
                setSortKey(opt.key);
                setSortMenuVisible(false);
              }}
              activeOpacity={0.7}
              className="flex-row items-center justify-between py-3.5"
            >
              <Text
                className={`text-base ${
                  selected ? 'text-indigo-600 dark:text-indigo-400 font-bold' : 'text-slate-700 dark:text-slate-200 font-medium'
                }`}
              >
                {opt.label}
              </Text>
              {selected && <Check size={18} color="#4F46E5" strokeWidth={2.5} />}
            </TouchableOpacity>
          );
        })}
      </BottomSheet>

      {/* --- FLOATING ACTION BUTTON (FAB) --- */}
      {onAdd && (
        <FAB
          onPress={onAdd}
          accessibilityLabel="Create archive item"
        />
      )}

    </SafeAreaView>
  );
}
