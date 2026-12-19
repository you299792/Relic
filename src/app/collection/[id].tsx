import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Trash2, FolderPlus, StickyNote, FileUp, Link as LinkIcon, ListPlus } from 'lucide-react-native';
import { goBackOr, withFrom } from '../../utils/nav';
import { useItems } from '../../hooks/useItems';
import { isHidden } from '../../utils/hidden';
import { useCollections } from '../../hooks/useCollections';
import { ItemFeed } from '../../components/items/item-feed';
import { CreateFolderModal } from '../../components/collections/create-folder-modal';
import { folderSummary } from '../../components/collections/folder-row';
import { DeleteFolderModal } from '../../components/collections/delete-folder-modal';
import { BottomSheet } from '../../components/ui/bottom-sheet';
import { trashFolder } from '../../services/trash';
import { folderTreeIds } from '../../utils/trash';
import { AddExistingItemsPicker } from '../../components/collections/add-existing-items-picker';

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 20,
  elevation: 4,
};

const ADD_OPTIONS = [
  { key: 'note', label: 'Add note', icon: StickyNote },
  { key: 'file', label: 'Add file', icon: FileUp },
  { key: 'link', label: 'Add link', icon: LinkIcon },
  { key: 'folder', label: 'Add folder', icon: FolderPlus },
] as const;

export default function CollectionScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, deleteItem, moveItems, loading: itemsLoading } = useItems();
  const { collections, loading, addCollection } = useCollections();
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [addSheetMode, setAddSheetMode] = useState<'menu' | 'existing' | null>(null);

  const collection = collections.find((c) => c.id === id);
  const goBack = () =>
    goBackOr(collection?.parentId ? `/collection/${collection.parentId}` : '/collections');

  if (!collection) {
    return (
      <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950 items-center justify-center px-8">
        <Text className="text-slate-800 dark:text-slate-100 text-lg font-bold mb-2">
          {loading ? 'Loading…' : 'Folder not found'}
        </Text>
        <TouchableOpacity
          onPress={() => goBackOr('/collections')}
          className="bg-indigo-600 px-5 py-3 rounded-full mt-3"
        >
          <Text className="text-white font-semibold">Back to folders</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const shown = items.filter((i) => !isHidden(i));
  const folderItems = shown.filter((i) => i.collectionId === collection.id);
  const hiddenCount = items.filter((i) => i.collectionId === collection.id && isHidden(i)).length;
  const subfolders = collections
    .filter((c) => c.parentId === collection.id)
    .map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      itemCount: shown.filter((i) => i.collectionId === c.id).length,
      folderCount: collections.filter((x) => x.parentId === c.id).length,
    }));

  // What deleting this folder would affect, subfolders included
  const treeIds = new Set(folderTreeIds(collections, collection.id));
  const itemsInTree = items.filter((i) => i.collectionId && treeIds.has(i.collectionId));

  // Nested folders always go too. Items either go with them or stay on Home
  const handleDelete = (withItems: boolean) => {
    setDeleteVisible(false);
    trashFolder(collection.id, withItems).catch((err) =>
      console.error('Failed to delete folder:', err)
    );
    goBack();
  };

  return (
    <>
      <ItemFeed
        title={collection.name}
        currentFolderId={collection.id}
        subtitle={
          folderSummary({ itemCount: folderItems.length, folderCount: subfolders.length }) +
          (hiddenCount ? ` · ${hiddenCount} hidden` : '')
        }
        items={folderItems}
        subfolders={subfolders}
        onOpenFolder={(fid) => router.push(`/collection/${fid}`)}
        onBack={goBack}
        searchPlaceholder={`Search in ${collection.name}`}
        onDeleteItem={deleteItem}
        onAdd={() => setAddSheetMode('menu')}
        emptyHint="Tap + to add a new item or add items you’ve already saved."
        headerRight={
            <TouchableOpacity
              onPress={() => setDeleteVisible(true)}
              className="bg-white dark:bg-slate-900 p-3 rounded-full"
              style={softShadow}
              accessibilityLabel="Delete folder"
            >
              <Trash2 color="#EF4444" size={20} />
            </TouchableOpacity>
        }
      />
      <BottomSheet
        visible={addSheetMode !== null}
        onClose={() => setAddSheetMode(null)}
        heightFraction={addSheetMode === 'existing' ? 0.88 : undefined}
      >
        {addSheetMode === 'existing' ? (
          <AddExistingItemsPicker
            folderId={collection.id}
            folderName={collection.name}
            items={items}
            collections={collections}
            loading={itemsLoading}
            onBack={() => setAddSheetMode('menu')}
            onClose={() => setAddSheetMode(null)}
            onAdd={(ids) => moveItems(ids, collection.id)}
          />
        ) : (
          <>
            <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest mb-2">
              ADD TO {collection.name.toUpperCase()}
            </Text>
            {ADD_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <TouchableOpacity
                  key={opt.key}
                  activeOpacity={0.7}
                  className="flex-row items-center py-3"
                  onPress={() => {
                    setAddSheetMode(null);
                    if (opt.key === 'folder') setCreateVisible(true);
                    else router.push(
                        withFrom('/item/create', `/collection/${collection.id}`, {
                          collectionId: collection.id,
                          category: opt.key,
                        })
                      );
                  }}
                >
                  <View className="bg-indigo-50 dark:bg-indigo-950 p-3 rounded-xl mr-4">
                    <Icon color="#4F46E5" size={20} />
                  </View>
                  <Text className="text-slate-800 dark:text-slate-100 text-base font-semibold">{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              activeOpacity={0.7}
              className="flex-row items-center py-3"
              onPress={() => setAddSheetMode('existing')}
            >
              <View className="bg-indigo-50 dark:bg-indigo-950 p-3 rounded-xl mr-4">
                <ListPlus color="#4F46E5" size={20} />
              </View>
              <Text className="text-slate-800 dark:text-slate-100 text-base font-semibold">
                Add existing items
              </Text>
            </TouchableOpacity>
          </>
        )}
      </BottomSheet>
      <DeleteFolderModal
        visible={deleteVisible}
        folderName={collection.name}
        subfolderCount={treeIds.size - 1}
        itemCount={itemsInTree.length}
        onClose={() => setDeleteVisible(false)}
        onConfirm={handleDelete}
      />
      <CreateFolderModal
        visible={createVisible}
        title={`NEW FOLDER IN ${collection.name.toUpperCase()}`}
        defaultColor={collection.color}
        onClose={() => setCreateVisible(false)}
        onCreate={(name, color) => {
          const created = addCollection(name, color, collection.id);
          setCreateVisible(false);
          if (created) router.push(`/collection/${created.id}`);
        }}
      />
    </>
  );
}
