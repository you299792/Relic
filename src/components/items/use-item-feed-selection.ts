import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import type { Collection, RelicItem } from '../../types/models';
import type { useItems } from '../../hooks/useItems';
import { isHidden } from '../../utils/hidden';

type UndoChanges = Partial<
  Pick<RelicItem, 'collectionId' | 'hiddenAt' | 'deletedAt' | 'deletedWith'>
>;

export function useItemFeedSelection(
  items: RelicItem[],
  methods: Pick<
    ReturnType<typeof useItems>,
    'updateItems' | 'moveItems' | 'deleteItems' | 'setItemsHidden'
  >,
  collections: Collection[]
) {
  const { updateItems, moveItems, deleteItems, setItemsHidden } = methods;
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [moveVisible, setMoveVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [undoChanges, setUndoChanges] = useState<ReadonlyMap<string, UndoChanges> | null>(null);
  const longPressedItemId = useRef<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    []
  );

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds]
  );
  const allSelectedHidden =
    selectedItems.length > 0 && selectedItems.every((item) => isHidden(item));

  const showNotice = useCallback((message: string, undo?: ReadonlyMap<string, UndoChanges>) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(message);
    setUndoChanges(undo ?? null);
    noticeTimer.current = setTimeout(() => {
      setNotice(null);
      setUndoChanges(null);
    }, 3500);
  }, []);

  const snapshot = useCallback(
    () =>
      new Map(
        selectedItems.map((item) => [
          item.id,
          {
            collectionId: item.collectionId,
            hiddenAt: item.hiddenAt,
            deletedAt: item.deletedAt,
            deletedWith: item.deletedWith,
          },
        ])
      ),
    [selectedItems]
  );

  const clear = useCallback(() => {
    setSelectedIds(new Set());
    setSelectionMode(false);
    setMoveVisible(false);
  }, []);

  const start = useCallback((id?: string) => {
    setSelectionMode(true);
    setSelectedIds(id ? new Set([id]) : new Set());
  }, []);

  const toggle = useCallback((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const pressIn = useCallback(() => {
    longPressedItemId.current = null;
  }, []);

  const pressItem = useCallback(
    (item: RelicItem, open: () => void) => {
      if (longPressedItemId.current === item.id) {
        longPressedItemId.current = null;
        return;
      }
      if (selectionMode) toggle(item.id);
      else open();
    },
    [selectionMode, toggle]
  );

  const longPressItem = useCallback(
    (item: RelicItem) => {
      longPressedItemId.current = item.id;
      if (selectionMode) toggle(item.id);
      else start(item.id);
    },
    [selectionMode, start, toggle]
  );

  const toggleVisible = useCallback(
    (visibleItems: RelicItem[]) => {
      const allSelected = visibleItems.length > 0 && visibleItems.every((item) => selectedIds.has(item.id));
      setSelectedIds((current) => {
        const next = new Set(current);
        for (const item of visibleItems) {
          if (allSelected) next.delete(item.id);
          else next.add(item.id);
        }
        return next;
      });
    },
    [selectedIds]
  );

  const clearAll = useCallback(() => setSelectedIds(new Set()), []);

  const hideSelected = useCallback(async () => {
    if (busy || selectedItems.length === 0) return;
    const count = selectedItems.length;
    const hide = !allSelectedHidden;
    const before = snapshot();
    setBusy(true);
    try {
      await setItemsHidden(new Set(selectedItems.map((item) => item.id)), hide);
      showNotice(`${count} ${count === 1 ? 'item' : 'items'} ${hide ? 'hidden' : 'unhidden'}.`, before);
      clear();
    } catch (error) {
      console.error('Failed to update selected items:', error);
      Alert.alert('Could not update items', 'Try again.');
    } finally {
      setBusy(false);
    }
  }, [allSelectedHidden, busy, clear, selectedItems, setItemsHidden, showNotice, snapshot]);

  const moveSelected = useCallback(
    async (collectionId: string | null) => {
      if (busy || selectedItems.length === 0) return;
      const count = selectedItems.length;
      const before = snapshot();
      setBusy(true);
      try {
        await moveItems(new Set(selectedItems.map((item) => item.id)), collectionId);
        const destination = collections.find((folder) => folder.id === collectionId)?.name ?? 'Home';
        showNotice(`${count} ${count === 1 ? 'item' : 'items'} moved to ${destination}.`, before);
        clear();
      } catch (error) {
        console.error('Failed to move selected items:', error);
        Alert.alert('Could not move items', 'Try again.');
      } finally {
        setBusy(false);
      }
    },
    [busy, clear, collections, moveItems, selectedItems, showNotice, snapshot]
  );

  const confirmDeleteSelected = useCallback(() => {
    if (busy || selectedItems.length === 0) return;
    const ids = new Set(selectedItems.map((item) => item.id));
    const count = selectedItems.length;
    const before = snapshot();
    Alert.alert(
      'Delete selected items?',
      `${count} ${count === 1 ? 'item will' : 'items will'} move to Recently Deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setBusy(true);
              try {
                await deleteItems(ids);
                showNotice(`${count} ${count === 1 ? 'item' : 'items'} moved to Recently Deleted.`, before);
                clear();
              } catch (error) {
                console.error('Failed to delete selected items:', error);
                Alert.alert('Could not delete items', 'Try again.');
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ]
    );
  }, [busy, clear, deleteItems, selectedItems, showNotice, snapshot]);

  const undo = useCallback(async () => {
    if (!undoChanges) return;
    const changes = undoChanges;
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(null);
    setUndoChanges(null);
    try {
      await updateItems(changes);
      showNotice('Changes undone.');
    } catch (error) {
      console.error('Failed to undo the bulk action:', error);
      Alert.alert('Could not undo changes', 'Try again.');
    }
  }, [showNotice, undoChanges, updateItems]);

  return {
    selectionMode,
    selectedIds,
    selectedItems,
    selectedCount: selectedItems.length,
    allSelectedHidden,
    busy,
    moveVisible,
    setMoveVisible,
    notice,
    canUndo: undoChanges !== null,
    start,
    clear,
    toggle,
    pressIn,
    pressItem,
    longPressItem,
    toggleVisible,
    clearAll,
    hideSelected,
    moveSelected,
    confirmDeleteSelected,
    undo,
  };
}
