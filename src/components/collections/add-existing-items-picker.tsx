import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ArrowLeft,
  Check,
  FileText,
  Folder,
  Link as LinkIcon,
  Paperclip,
  Search,
  X,
} from 'lucide-react-native';
import { Collection, ItemCategory, RelicItem } from '../../types/models';
import { isHidden } from '../../utils/hidden';
import { searchItems } from '../../utils/search';

const CATEGORY_ICONS = {
  link: LinkIcon,
  note: FileText,
  file: Paperclip,
} satisfies Record<ItemCategory, typeof LinkIcon>;

interface AddExistingItemsPickerProps {
  folderId: string;
  folderName: string;
  items: RelicItem[];
  collections: Collection[];
  loading: boolean;
  onBack: () => void;
  onClose: () => void;
  onAdd: (ids: ReadonlySet<string>) => Promise<void>;
}

export function AddExistingItemsPicker({
  folderId,
  folderName,
  items,
  collections,
  loading,
  onBack,
  onClose,
  onAdd,
}: AddExistingItemsPickerProps) {
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const folderNames = useMemo(
    () => new Map(collections.map((collection) => [collection.id, collection.name])),
    [collections]
  );
  const eligibleItems = useMemo(
    () =>
      items.filter(
        (item) => !isHidden(item) && item.collectionId !== folderId
      ),
    [items, folderId]
  );
  const shownItems = useMemo(
    () => searchItems(eligibleItems, query, 'All', folderNames),
    [eligibleItems, query, folderNames]
  );
  const selectedItems = eligibleItems.filter((item) => selectedIds.has(item.id));
  const movingCount = selectedItems.filter(
    (item) => item.collectionId && folderNames.has(item.collectionId)
  ).length;

  const toggleItem = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const addSelected = async () => {
    if (busy || selectedItems.length === 0) return;
    setBusy(true);
    setFailed(false);
    try {
      await onAdd(new Set(selectedItems.map((item) => item.id)));
      onClose();
    } catch (error) {
      console.error('Failed to add items to folder:', error);
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <View className="h-full">
      <View className="mb-4">
        <View className="flex-row items-center mb-3">
          <TouchableOpacity
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back to add options"
            className="p-2 -ml-2 mr-2"
          >
            <ArrowLeft color="#64748B" size={20} />
          </TouchableOpacity>
          <View className="flex-1">
            <Text className="text-slate-900 dark:text-slate-50 text-lg font-extrabold">
              Add existing items
            </Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5" numberOfLines={1}>
              To {folderName}
            </Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            className="p-2"
          >
            <X color="#64748B" size={20} />
          </TouchableOpacity>
        </View>

        <View className="flex-row items-center rounded-2xl bg-slate-100 dark:bg-slate-800 px-3">
          <Search color="#64748B" size={18} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search your items"
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search your items"
            className="flex-1 text-slate-800 dark:text-slate-100 text-sm px-3 py-3"
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              className="p-1"
            >
              <X color="#64748B" size={16} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
        {shownItems.map((item) => {
          const Icon = CATEGORY_ICONS[item.category];
          const sourceFolder = item.collectionId
            ? folderNames.get(item.collectionId)
            : undefined;
          const selected = selectedIds.has(item.id);

          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => toggleItem(item.id)}
              activeOpacity={0.7}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`${item.title}, ${
                sourceFolder ? `in ${sourceFolder}` : 'no folder'
              }`}
              className={`flex-row items-center rounded-2xl px-2 py-3 ${
                selected ? 'bg-indigo-50 dark:bg-indigo-950/60' : ''
              }`}
            >
              <View
                className={`w-5 h-5 rounded-md border items-center justify-center mr-3 ${
                  selected
                    ? 'bg-indigo-600 border-indigo-600'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {selected && <Check color="#FFFFFF" size={14} strokeWidth={3} />}
              </View>
              <View className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-slate-800 items-center justify-center mr-3">
                <Icon color="#4F46E5" size={17} />
              </View>
              <View className="flex-1 min-w-0">
                <Text
                  className="text-slate-800 dark:text-slate-100 text-sm font-bold"
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
                <View className="flex-row items-center mt-1">
                  {sourceFolder ? (
                    <>
                      <Folder color="#64748B" size={12} />
                      <Text
                        className="text-slate-500 dark:text-slate-400 text-xs ml-1"
                        numberOfLines={1}
                      >
                        In {sourceFolder}
                      </Text>
                    </>
                  ) : (
                    <Text className="text-slate-500 dark:text-slate-400 text-xs">
                      No folder
                    </Text>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
        {!loading && shownItems.length === 0 && (
          <View className="items-center py-10 px-4">
            <Text className="text-slate-700 dark:text-slate-200 text-sm font-semibold text-center">
              {eligibleItems.length === 0
                ? 'Everything you’ve saved is already in this folder.'
                : `Nothing matches “${query.trim()}”.`}
            </Text>
          </View>
        )}
        {loading && (
          <Text className="text-slate-500 dark:text-slate-400 text-sm text-center py-10">
            Loading your items…
          </Text>
        )}
      </ScrollView>

      <View className="border-t border-slate-100 dark:border-slate-800 mt-2 pt-3">
        {failed && (
          <Text accessibilityRole="alert" className="text-red-500 text-sm mb-2">
            Couldn’t add the selected items. Try again.
          </Text>
        )}
        {movingCount > 0 && (
          <Text className="text-amber-600 dark:text-amber-400 text-xs font-semibold mb-2">
            {movingCount} {movingCount === 1 ? 'item will move' : 'items will move'} here from{' '}
            {movingCount === 1 ? 'another folder' : 'other folders'}.
          </Text>
        )}
        <View className="flex-row items-center justify-between">
          <Text className="text-slate-500 dark:text-slate-400 text-sm font-semibold">
            {selectedItems.length} selected
          </Text>
          <TouchableOpacity
            onPress={addSelected}
            disabled={busy || selectedItems.length === 0}
            accessibilityRole="button"
            className={`rounded-xl px-5 py-3 ${
              busy || selectedItems.length === 0 ? 'bg-indigo-300' : 'bg-indigo-600'
            }`}
          >
            <Text className="text-white text-sm font-bold">
              {busy ? 'Adding…' : selectedItems.length ? `Add ${selectedItems.length}` : 'Add items'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
