import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { goBackOr } from '../utils/nav';
import { ArrowLeft, Check, ChevronRight, Folder, ListChecks, LucideIcon, RotateCcw, Trash2, X } from 'lucide-react-native';
import { restoreItem, useItems } from '../hooks/useItems';
import { useCollections } from '../hooks/useCollections';
import {
  deleteFolderForever,
  deleteItemsForever,
  emptyTrash,
  purgeExpired,
  restoreFolder,
} from '../services/trash';
import { getTypeMeta } from '../components/items/type-meta';
import { confirmDestructive } from '../utils/confirm';
import { daysLeft, folderGroupIds, RETENTION_DAYS } from '../utils/trash';
import { usePalette } from '../hooks/usePalette';

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

const newestFirst = <T extends { deletedAt?: string | null }>(list: T[]) =>
  [...list].sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));

interface TrashRowProps {
  icon: LucideIcon;
  color: string;
  title: string;
  detail?: string;
  deletedAt: string;
  /** The time used to work out the days left. */
  now: number;
  onRestore: () => void;
  onDeleteForever: () => void;
  onOpen?: () => void;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelection?: () => void;
}

function TrashRow({
  icon: Icon,
  color,
  title,
  detail,
  deletedAt,
  now,
  onRestore,
  onDeleteForever,
  onOpen,
  selectionMode = false,
  selected = false,
  onToggleSelection,
}: TrashRowProps) {
  const left = daysLeft(deletedAt, now);
  return (
    <View className={`bg-white dark:bg-slate-900 rounded-2xl p-3.5 mb-2.5 border ${selected ? 'border-indigo-500' : 'border-transparent'}`} style={softShadow}>
      <TouchableOpacity
        onPress={selectionMode ? onToggleSelection : onOpen}
        disabled={selectionMode ? !onToggleSelection : !onOpen}
        activeOpacity={0.75}
        accessibilityRole={selectionMode || onOpen ? 'button' : undefined}
        accessibilityLabel={selectionMode ? `${selected ? 'Deselect' : 'Select'} ${title}` : onOpen ? `View details for ${title}` : undefined}
        accessibilityState={selectionMode ? { selected } : undefined}
        className="flex-row items-center gap-3"
      >
        {selectionMode ? (
          <View className={`h-6 w-6 items-center justify-center rounded-md border ${selected ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 dark:border-slate-600'}`}>
            {selected ? <Check size={15} color="#FFFFFF" strokeWidth={3} /> : null}
          </View>
        ) : null}
        <View className="p-2.5 rounded-xl" style={{ backgroundColor: `${color}15` }}>
          <Icon size={18} color={color} />
        </View>
        <View className="flex-1">
          <Text className="text-slate-800 dark:text-slate-100 text-sm font-bold" numberOfLines={1}>
            {title}
          </Text>
          {detail ? (
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5" numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
          <Text
            className={`text-xs font-semibold mt-0.5 ${left <= 3 ? 'text-red-500 dark:text-red-400' : 'text-slate-400 dark:text-slate-500'}`}
          >
            {plural(left, 'day')} left
          </Text>
          {!selectionMode && onOpen ? <Text className="text-indigo-600 dark:text-indigo-400 text-[11px] font-semibold mt-1">Tap to view details</Text> : null}
        </View>
        {!selectionMode && onOpen ? <ChevronRight size={18} color="#94A3B8" /> : null}
      </TouchableOpacity>

      {!selectionMode ? <View className="flex-row gap-2.5 mt-3">
        <TouchableOpacity
          onPress={onRestore}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Restore ${title}`}
          className="flex-1 flex-row items-center justify-center gap-1.5 bg-indigo-50 dark:bg-indigo-950 py-2.5 rounded-xl"
        >
          <RotateCcw size={14} color="#4F46E5" />
          <Text className="text-indigo-700 dark:text-indigo-300 text-xs font-bold">Restore</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onDeleteForever}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Permanently delete ${title}`}
          className="flex-1 flex-row items-center justify-center gap-1.5 bg-red-50 dark:bg-red-950 py-2.5 rounded-xl"
        >
          <Trash2 size={14} color="#EF4444" />
          <Text className="text-red-500 dark:text-red-400 text-xs font-bold">Delete forever</Text>
        </TouchableOpacity>
      </View> : null}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest mb-2.5 mt-2">
      {children}
    </Text>
  );
}

export default function TrashScreen() {
  const colors = usePalette();
  const router = useRouter();
  const { items, trashedItems } = useItems();
  const { allCollections, trashedFolders } = useCollections();
  // Items deleted with a folder are part of its entry. If that folder's entry is
  // ever missing, they are listed on their own so they can still be restored
  const folderEntries = new Set(trashedFolders.map((f) => f.id));
  const looseItems = trashedItems.filter(
    (i) => !i.deletedWith || !folderEntries.has(i.deletedWith)
  );
  const countDeletedWith = (rootId: string) =>
    trashedItems.filter((i) => i.deletedWith === rootId).length;
  const isEmpty = looseItems.length === 0 && trashedFolders.length === 0;
  const entryIds = [
    ...trashedFolders.map((folder) => `folder:${folder.id}`),
    ...looseItems.map((item) => `item:${item.id}`),
  ];
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const selectedFolderIds = trashedFolders
    .filter((folder) => selectedIds.has(`folder:${folder.id}`))
    .map((folder) => folder.id);
  const selectedItemIds = looseItems
    .filter((item) => selectedIds.has(`item:${item.id}`))
    .map((item) => item.id);
  const selectedCount = selectedFolderIds.length + selectedItemIds.length;
  const allSelected = entryIds.length > 0 && entryIds.every((id) => selectedIds.has(id));

  const goBack = () => goBackOr('/menu');
  const [now, setNow] = useState(() => Date.now());

  useFocusEffect(
    useCallback(() => {
      // This screen stays mounted, so days left and expired entries are updated here
      setNow(Date.now());
      purgeExpired();
    }, [setNow])
  );

  const folderDetail = (rootId: string) => {
    const ids = new Set(folderGroupIds(allCollections, rootId));
    const onHome = items.filter((i) => i.collectionId && ids.has(i.collectionId)).length;
    const deleted = countDeletedWith(rootId);
    const parts: string[] = [];
    if (deleted > 0) parts.push(`${plural(deleted, 'item')} deleted with it`);
    if (onHome > 0 || deleted === 0) parts.push(`${plural(onHome, 'item')} on Home`);
    if (ids.size > 1) parts.unshift(plural(ids.size - 1, 'subfolder'));
    return parts.join(' · ');
  };

  const confirmEmpty = () =>
    confirmDestructive(
      'Empty Recently Deleted?',
      'Everything here will be permanently deleted, along with its relationships. This can’t be undone.',
      'Delete all',
      () => emptyTrash().catch((err) => console.error('Failed to empty the trash:', err))
    );

  const toggleSelection = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const cancelSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const restoreSelected = async () => {
    setBusy(true);
    const failed = new Set<string>();
    for (const id of selectedFolderIds) {
      try {
        await restoreFolder(id);
      } catch (error) {
        console.error(`Failed to restore folder ${id}:`, error);
        failed.add(`folder:${id}`);
      }
    }
    for (const id of selectedItemIds) {
      try {
        await restoreItem(id);
      } catch (error) {
        console.error(`Failed to restore item ${id}:`, error);
        failed.add(`item:${id}`);
      }
    }
    setBusy(false);
    setSelectedIds(failed);
    if (failed.size === 0) setSelectionMode(false);
    else Alert.alert('Some entries could not be restored', 'The failed entries remain selected so you can try again.');
  };

  const confirmDeleteSelected = () =>
    confirmDestructive(
      'Delete selected entries forever?',
      `${selectedCount} selected ${selectedCount === 1 ? 'entry will' : 'entries will'} be permanently deleted, along with related items and relationships. This can’t be undone.`,
      'Delete forever',
      () => {
        void (async () => {
          setBusy(true);
          const failed = new Set<string>();
          for (const id of selectedFolderIds) {
            try {
              await deleteFolderForever(id);
            } catch (error) {
              console.error(`Failed to delete folder ${id}:`, error);
              failed.add(`folder:${id}`);
            }
          }
          for (const id of selectedItemIds) {
            try {
              await deleteItemsForever([id]);
            } catch (error) {
              console.error(`Failed to delete item ${id}:`, error);
              failed.add(`item:${id}`);
            }
          }
          setBusy(false);
          setSelectedIds(failed);
          if (failed.size === 0) setSelectionMode(false);
          else Alert.alert('Some entries could not be deleted', 'The failed entries remain selected so you can try again.');
        })();
      }
    );

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top']}>
      <View className="flex-row items-center gap-3 px-5 pt-3 pb-3">
        <TouchableOpacity
          onPress={goBack}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Back"
          className="bg-white dark:bg-slate-900 w-11 h-11 rounded-full items-center justify-center"
          style={softShadow}
        >
          <ArrowLeft size={20} color={colors.iconStrong} />
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-slate-900 dark:text-slate-50 text-xl font-extrabold tracking-tight">
            Recently Deleted
          </Text>
          <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium">
            Kept for {RETENTION_DAYS} days
          </Text>
        </View>
        {!isEmpty ? (
          <View className="flex-row items-center gap-4">
            {!selectionMode ? (
              <TouchableOpacity
                onPress={() => setSelectionMode(true)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Select deleted entries"
              >
                <ListChecks size={20} color={colors.iconStrong} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={confirmEmpty} disabled={busy} hitSlop={8} accessibilityRole="button">
              <Text className="text-red-500 dark:text-red-400 text-sm font-bold">Empty</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {selectionMode && !isEmpty ? (
        <View className="mx-5 mb-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <View className="flex-row flex-wrap items-center gap-2">
            <TouchableOpacity
              onPress={() => setSelectedIds(allSelected ? new Set() : new Set(entryIds))}
              disabled={busy}
              accessibilityRole="button"
              className="flex-row items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700"
            >
              <Check size={15} color="#6366F1" />
              <Text className="text-xs font-bold text-slate-700 dark:text-slate-200">{allSelected ? 'Clear all' : 'Select all'}</Text>
            </TouchableOpacity>
            <Text className="flex-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{selectedCount} selected</Text>
            <TouchableOpacity
              onPress={() => void restoreSelected()}
              disabled={busy || selectedCount === 0}
              accessibilityRole="button"
              className="flex-row items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 opacity-100 disabled:opacity-40"
            >
              <RotateCcw size={14} color="#FFFFFF" />
              <Text className="text-xs font-bold text-white">Restore</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={confirmDeleteSelected}
              disabled={busy || selectedCount === 0}
              accessibilityRole="button"
              className="flex-row items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-50 px-3 py-2 opacity-100 dark:bg-red-950 disabled:opacity-40"
            >
              <Trash2 size={14} color="#EF4444" />
              <Text className="text-xs font-bold text-red-500 dark:text-red-400">Delete</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={cancelSelection}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Cancel selection"
              className="h-9 w-9 items-center justify-center rounded-xl"
            >
              <X size={17} color="#94A3B8" />
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {isEmpty ? (
        <View className="flex-1 items-center justify-center px-10 -mt-16">
          <View className="bg-white dark:bg-slate-900 p-6 rounded-full mb-5" style={softShadow}>
            <Trash2 color={colors.outlineStrong} size={36} />
          </View>
          <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mb-1">Nothing here</Text>
          <Text className="text-slate-500 dark:text-slate-400 text-xs text-center">
            Deleted items and folders can be restored from here for {RETENTION_DAYS} days.
          </Text>
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        >
          {trashedFolders.length > 0 && <SectionTitle>FOLDERS</SectionTitle>}
          {newestFirst(trashedFolders).map((folder) => (
            <TrashRow
              key={folder.id}
              icon={Folder}
              color={folder.color}
              title={folder.name}
              detail={folderDetail(folder.id)}
              deletedAt={folder.deletedAt!}
              now={now}
              selectionMode={selectionMode}
              selected={selectedIds.has(`folder:${folder.id}`)}
              onToggleSelection={() => toggleSelection(`folder:${folder.id}`)}
              onRestore={() =>
                restoreFolder(folder.id).catch((err) =>
                  console.error('Failed to restore folder:', err)
                )
              }
              onDeleteForever={() =>
                confirmDestructive(
                  'Delete folder forever?',
                  countDeletedWith(folder.id) > 0
                    ? `“${folder.name}”, its subfolders and the ${plural(countDeletedWith(folder.id), 'item')} deleted with it will be permanently deleted, along with their relationships. This can’t be undone.`
                    : `“${folder.name}” and any subfolders deleted with it can’t be restored. Items on Home are kept, outside any folder.`,
                  'Delete forever',
                  () =>
                    deleteFolderForever(folder.id).catch((err) =>
                      console.error('Failed to delete folder:', err)
                    )
                )
              }
            />
          ))}

          {looseItems.length > 0 && <SectionTitle>ITEMS</SectionTitle>}
          {newestFirst(looseItems).map((item) => (
            <TrashRow
              key={item.id}
              icon={getTypeMeta(item).Icon}
              color="#6366F1"
              title={item.title}
              deletedAt={item.deletedAt!}
              now={now}
              selectionMode={selectionMode}
              selected={selectedIds.has(`item:${item.id}`)}
              onToggleSelection={() => toggleSelection(`item:${item.id}`)}
              onOpen={() => router.push(`/trash-item/${item.id}` as Href)}
              onRestore={() => restoreItem(item.id)}
              onDeleteForever={() =>
                confirmDestructive(
                  'Delete item forever?',
                  `“${item.title}” and its relationships will be permanently deleted. This can’t be undone.`,
                  'Delete forever',
                  () =>
                    deleteItemsForever([item.id]).catch((err) =>
                      console.error('Failed to delete item:', err)
                    )
                )
              }
            />
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
