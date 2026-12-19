import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname, useRouter } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { usePalette } from '../../hooks/usePalette';
import { useTabBarScroll } from '../../hooks/use-tab-bar-scroll';
import { useCollections } from '../../hooks/useCollections';
import { useItems } from '../../hooks/useItems';
import { useItemLinks } from '../../hooks/useItemLinks';
import { useSync } from '../../hooks/useSync';
import { withFrom } from '../../utils/nav';
import { attachmentNames } from '../../utils/attachments';
import { FAB } from '../ui/fab';
import { FeedSkeleton } from './feed-skeleton';
import { FolderRow } from '../collections/folder-row';
import { ItemFeedCard } from './item-feed-card';
import { ItemFeedControls } from './item-feed-controls';
import { ItemFeedSelectionControls } from './item-feed-selection-controls';
import { filterByActive, sortItems, type ItemFeedProps, type SortKey } from './item-feed-model';
import { useItemFeedSelection } from './use-item-feed-selection';

export type { FeedStat } from './item-feed-model';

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
  const colors = usePalette();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { items: allItems, updateItem, updateItems, moveItems, deleteItems, setItemsHidden } = useItems();
  const { collections } = useCollections();
  const { getRelatedIds } = useItemLinks();
  const { syncing } = useSync();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [activeFilter, setActiveFilter] = useState('All');
  const [sortKey, setSortKey] = useState<SortKey>('newest');
  const [query, setQuery] = useState('');
  const selection = useItemFeedSelection(
    items,
    { updateItems, moveItems, deleteItems, setItemsHidden },
    collections
  );
  const q = query.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    const searched = q
      ? items.filter((item) =>
          [item.title, item.note, item.url, ...attachmentNames(item), item.source, ...(item.tags ?? [])]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(q))
        )
      : items;
    return sortItems(filterByActive(searched, activeFilter), sortKey);
  }, [items, q, activeFilter, sortKey]);
  const visibleSubfolders = q
    ? subfolders.filter((folder) => folder.name.toLowerCase().includes(q))
    : subfolders;
  const leftColumnData = filteredItems.filter((_, index) => index % 2 === 0);
  const rightColumnData = filteredItems.filter((_, index) => index % 2 !== 0);
  const allVisibleSelected =
    filteredItems.length > 0 && filteredItems.every((item) => selection.selectedIds.has(item.id));
  const existingIds = useMemo(() => new Set(allItems.map((item) => item.id)), [allItems]);
  const shadow = {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  };

  const renderCard = (item: (typeof items)[number]) => (
    <ItemFeedCard
      key={item.id}
      item={item}
      syncing={syncing}
      viewMode={viewMode}
      selectionMode={selection.selectionMode}
      selected={selection.selectedIds.has(item.id)}
      reduceMotion={reduceMotion}
      folder={
        item.collectionId === currentFolderId
          ? undefined
          : collections.find((folder) => folder.id === item.collectionId)
      }
      currentFolderId={currentFolderId}
      relationCount={getRelatedIds(item.id).filter((id) => existingIds.has(id)).length}
      shadow={shadow}
      onPress={() =>
        selection.pressItem(item, () => router.push(withFrom(`/item/${item.id}`, pathname)))
      }
      onPressIn={selection.pressIn}
      onLongPress={() => selection.longPressItem(item)}
      onEdit={() => router.push(withFrom(`/item/${item.id}`, pathname, { edit: '1' }))}
      onDelete={() => onDeleteItem(item.id)}
      onMoveToFolder={(folderId) => updateItem(item.id, { collectionId: folderId })}
      onToggleHidden={() => updateItem(item.id, { hiddenAt: item.hiddenAt ? null : new Date().toISOString() })}
    />
  );

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top']}>
      <ScrollView
        className="flex-1"
        onScroll={onTabBarScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: selection.selectionMode ? 220 + insets.bottom : 120 }}
      >
        <ItemFeedControls
          title={title}
          subtitle={subtitle}
          onBack={onBack}
          headerRight={headerRight}
          selectionMode={selection.selectionMode}
          selectedCount={selection.selectedCount}
          onStartSelection={() => selection.start()}
          viewMode={viewMode}
          onToggleView={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
          sortKey={sortKey}
          onSortChange={setSortKey}
          searchPlaceholder={searchPlaceholder}
          query={query}
          onQueryChange={setQuery}
          stats={stats}
          loading={loading}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          visibleCount={filteredItems.length}
          allVisibleSelected={allVisibleSelected}
          busy={selection.busy}
          onToggleVisible={() => selection.toggleVisible(filteredItems)}
          onClearSelection={selection.clearAll}
        />

        <View className="px-4">
          {visibleSubfolders.length > 0 && (
            <View className="mb-5">
              <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest mb-3 px-1">
                FOLDERS
              </Text>
              <View className="gap-3">
                {visibleSubfolders.map((folder) => (
                  <FolderRow key={folder.id} folder={folder} onPress={() => onOpenFolder?.(folder.id)} />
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
            <View className="bg-white dark:bg-slate-900 rounded-3xl p-8 items-center justify-center my-6" style={shadow}>
              <View className="w-14 h-14 rounded-full bg-indigo-50 dark:bg-indigo-950 items-center justify-center mb-3">
                <FileText color="#6366F1" size={24} />
              </View>
              <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mb-1">No items found</Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs text-center">
                {q
                  ? `Nothing here matches "${query.trim()}".`
                  : `There are no ${activeFilter === 'All' ? 'items' : activeFilter.toLowerCase()} here yet. ${emptyHint}`}
              </Text>
            </View>
          ) : viewMode === 'grid' ? (
            <View className="flex-row justify-between">
              <View className="w-[48.5%]">{leftColumnData.map(renderCard)}</View>
              <View className="w-[48.5%]">{rightColumnData.map(renderCard)}</View>
            </View>
          ) : (
            <View>{filteredItems.map(renderCard)}</View>
          )}
        </View>
      </ScrollView>

      <ItemFeedSelectionControls
        visible={selection.selectionMode}
        moveVisible={selection.moveVisible}
        selectedCount={selection.selectedCount}
        busy={selection.busy}
        allSelectedHidden={selection.allSelectedHidden}
        notice={selection.notice}
        canUndo={selection.canUndo}
        shadowColor={colors.shadow}
        iconColor={colors.icon}
        onMoveVisibleChange={selection.setMoveVisible}
        onMove={selection.moveSelected}
        onCancelSelection={selection.clear}
        onHide={() => void selection.hideSelected()}
        onDelete={selection.confirmDeleteSelected}
        onUndo={() => void selection.undo()}
      />

      {onAdd && !selection.selectionMode && (
        <FAB onPress={onAdd} accessibilityLabel="Create archive item" />
      )}
    </SafeAreaView>
  );
}
