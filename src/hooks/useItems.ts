import { useState, useEffect, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform } from 'react-native';
import { Attachment, RelicItem, DuplicateCheckResult, ItemCategory } from '../types/models';
import {
  AttachmentInput,
  MAX_ATTACHMENTS,
  MAX_FILE_BYTES,
  fileFields,
  formatBytes,
  isTooLarge,
  toAttachments,
} from '../utils/attachments';
import { checkDuplicateItem } from '../services/duplicate';
import { isDeleted } from '../utils/trash';
import { uuid } from '../utils/uuid';
import { deriveLinkMeta, toWebUrl } from '../utils/url';
import { isHidden } from '../utils/hidden';

const STORAGE_KEY = '@relic_items_archive_v1';

/** The example items older versions showed on first launch. They are removed from storage when found. */
const LEGACY_SAMPLE_TITLES: Record<string, string> = {
  '1': 'The Art of Noticing',
  '2': 'React Native Reanimated Docs',
  '3': 'Minimalist Workspace Setup',
  '4': 'SQLite Performance',
  '5': 'Kyoto, Japan',
};
const isLegacySample = (item: RelicItem) => LEGACY_SAMPLE_TITLES[item.id] === item.title;

// In-memory cache + listeners to notify all mounted hooks across screens.
// The cache holds every item, including those in Recently Deleted.
let inMemoryItems: RelicItem[] | null = null;
let pendingLoad: Promise<RelicItem[]> | null = null;
const listeners = new Set<(items: RelicItem[]) => void>();

function notifyListeners(items: RelicItem[]) {
  listeners.forEach((listener) => listener(items));
}

/** Reads the saved items once. A failed read is not cached, so it can be retried. */
export function loadItems(): Promise<RelicItem[]> {
  if (inMemoryItems) return Promise.resolve(inMemoryItems);
  pendingLoad ??= AsyncStorage.getItem(STORAGE_KEY)
    .then(async (stored) => {
      const parsed: RelicItem[] = stored ? JSON.parse(stored) : [];
      const loaded = parsed.filter((item) => !isLegacySample(item));
      if (!stored || loaded.length !== parsed.length) {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(loaded));
      }
      inMemoryItems = loaded;
      notifyListeners(loaded);
      return loaded;
    })
    .finally(() => {
      pendingLoad = null;
    });
  return pendingLoad;
}

/** Updates open screens right away, then writes to storage. */
async function apply(change: (all: RelicItem[]) => RelicItem[]) {
  const current = inMemoryItems ?? [];
  const updated = change(current);
  if (updated === current) return;
  inMemoryItems = updated;
  notifyListeners(updated);
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error('Failed to persist items:', err);
    warnSaveFailed();
  }
}

let saveWarningShown = false;

/** Tells the person a change is on screen but didn't reach this device's storage. Once per session, so a run of failures isn't a run of alerts. */
function warnSaveFailed() {
  if (saveWarningShown) return;
  saveWarningShown = true;
  const title = 'Could not save changes';
  const message =
    'Your latest change is showing, but it could not be saved to this device and may be lost when the app closes. Free up some storage and try again.';
  if (Platform.OS === 'web') {
    globalThis.alert?.(`${title}\n\n${message}`);
    saveWarningShown = false;
  } else Alert.alert(title, message, [{ text: 'OK', onPress: () => { saveWarningShown = false; } }], {
    onDismiss: () => { saveWarningShown = false; },
  });
}

/**
 * Applies a change only once the saved items have loaded. Without this, an early
 * change could overwrite them with the empty list shown while loading.
 */
function mutate(change: (all: RelicItem[]) => RelicItem[]) {
  if (inMemoryItems) return apply(change);
  return loadItems()
    .then(() => apply(change))
    .catch((err) => console.error('Failed to update items:', err));
}

const patchItem = (id: string, changes: Partial<RelicItem>) =>
  mutate((all) => all.map((item) => (item.id === id ? { ...item, ...changes } : item)));

/** Calls `listener` whenever the saved items change. Returns a function that stops it. */
export function subscribeItems(listener: (items: RelicItem[]) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Rewrites the saved items from their current state. Used by sync. */
export function replaceItems(change: (current: RelicItem[]) => RelicItem[]) {
  return mutate(change);
}

export function restoreItem(id: string) {
  return patchItem(id, { deletedAt: null, deletedWith: null });
}

/** Moves the items in a folder being deleted to Recently Deleted, as its group. */
export function trashItemsWithFolder(
  folderIds: ReadonlySet<string>,
  rootId: string,
  deletedAt: string
) {
  return mutate((all) => {
    const inFolder = (item: RelicItem) =>
      !isDeleted(item) && !!item.collectionId && folderIds.has(item.collectionId);
    if (!all.some(inFolder)) return all;
    return all.map((item) =>
      inFolder(item) ? { ...item, deletedAt, deletedWith: rootId } : item
    );
  });
}

/** Restores the items that were deleted together with a folder. */
export function restoreItemsDeletedWith(rootId: string) {
  return mutate((all) => {
    if (!all.some((item) => item.deletedWith === rootId)) return all;
    return all.map((item) =>
      item.deletedWith === rootId ? { ...item, deletedAt: null, deletedWith: null } : item
    );
  });
}

/**
 * Removes items for good, but only ones in Recently Deleted. Use
 * `services/trash`, which also removes their relationships.
 */
export function purgeItems(ids: ReadonlySet<string>) {
  return mutate((all) => {
    const next = all.filter((item) => !(isDeleted(item) && ids.has(item.id)));
    return next.length === all.length ? all : next;
  });
}

/** Takes every item, deleted ones included, out of folders that no longer exist. */
export function removeFromCollections(collectionIds: ReadonlySet<string>) {
  return mutate((all) => {
    const inRemoved = (item: RelicItem) =>
      !!item.collectionId && collectionIds.has(item.collectionId);
    if (!all.some(inRemoved)) return all;
    return all.map((item) => (inRemoved(item) ? { ...item, collectionId: null } : item));
  });
}

export function useItems() {
  const [allItems, setAllItems] = useState<RelicItem[]>(() => inMemoryItems ?? []);
  const [loading, setLoading] = useState<boolean>(() => !inMemoryItems);

  useEffect(() => {
    let isMounted = true;

    const listener = (newItems: RelicItem[]) => {
      if (isMounted) setAllItems(newItems);
    };
    listeners.add(listener);

    loadItems()
      .then(listener)
      .catch((err) => console.error('Failed to load items from storage:', err))
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
      listeners.delete(listener);
    };
  }, []);

  // Deleted items are left out of everything except Recently Deleted
  const items = useMemo(() => allItems.filter((item) => !isDeleted(item)), [allItems]);
  const trashedItems = useMemo(() => allItems.filter(isDeleted), [allItems]);

  const checkDuplicate = useCallback(
    (candidate: {
      category: ItemCategory;
      title: string;
      url?: string;
      note?: string;
      fileName?: string | null;
      fileSize?: number | null;
    }): DuplicateCheckResult => {
      const currentList = inMemoryItems?.filter((item) => !isDeleted(item)) ?? items;
      return checkDuplicateItem(candidate, currentList);
    },
    [items]
  );

  const addItem = useCallback(
    async (
      data: {
        category: ItemCategory;
        title: string;
        source?: string;
        url?: string;
        note?: string;
        image?: string | null;
        fileUri?: string | null;
        fileName?: string | null;
        fileSize?: number | null;
        mimeType?: string | null;
        /** All the files of a file item. The single-file fields above are taken from the first one. */
        files?: AttachmentInput[];
        tags?: string[];
        collectionId?: string | null;
      },
      options: { allowDuplicate?: boolean } = {}
    ): Promise<{
      success: boolean;
      duplicate?: DuplicateCheckResult;
      item?: RelicItem;
      error?: string;
    }> => {
      // Links are stored as full web addresses ("example.com" becomes "https://example.com")
      if (data.category === 'link' && data.url) {
        const webUrl = toWebUrl(data.url);
        if (!webUrl) return { success: false, error: 'Enter a valid link, like https://example.com.' };
        data = { ...data, url: webUrl };
      }

      // A file item can hold several files; the single-file fields follow the first
      let attachments: Attachment[] | undefined;
      if (data.category === 'file' && data.files && data.files.length > 0) {
        if (data.files.length > MAX_ATTACHMENTS) {
          return { success: false, error: `An item can hold up to ${MAX_ATTACHMENTS} files.` };
        }
        const tooLarge = data.files.find((f) => isTooLarge(f.size));
        if (tooLarge) {
          return { success: false, error: `"${tooLarge.name}" is larger than ${formatBytes(MAX_FILE_BYTES)}, which is the most a file can be.` };
        }
        attachments = toAttachments(data.files);
        const { fileUri, fileName, fileSize, mimeType } = fileFields(attachments);
        data = { ...data, fileUri, fileName, fileSize, mimeType };
      }

      let saved: RelicItem[];
      try {
        saved = await loadItems();
      } catch (err) {
        console.error('Failed to load items from storage:', err);
        return { success: false, error: 'Your saved items could not be loaded. Try again.' };
      }

      if (!options.allowDuplicate) {
        // Something in Recently Deleted doesn't count as a duplicate
        const live = saved.filter((item) => !isDeleted(item));
        // Each file is checked, not just the first
        const candidates = attachments
          ? attachments.map((a) => ({ ...data, fileName: a.name, fileSize: a.size }))
          : [data];
        for (const candidate of candidates) {
          const duplicateResult = checkDuplicateItem(candidate, live);
          if (duplicateResult.isDuplicate) {
            return {
              success: false,
              duplicate: duplicateResult,
              error: duplicateResult.reason,
            };
          }
        }
      }

      // Determine appropriate display type
      let resolvedType: RelicItem['type'] = 'link';
      if (data.category === 'note') {
        resolvedType = 'note';
      } else if (data.category === 'file') {
        if (data.mimeType?.startsWith('image') || data.image) {
          resolvedType = 'image';
        } else if (data.mimeType?.startsWith('video')) {
          resolvedType = 'video';
        } else {
          resolvedType = 'file';
        }
      } else {
        resolvedType = data.url ? deriveLinkMeta(data.url).type : 'website';
      }

      const newItem: RelicItem = {
        id: uuid(),
        type: resolvedType,
        category: data.category,
        title: data.title.trim(),
        source: data.source || (data.category === 'link' ? (data.url ? deriveLinkMeta(data.url).source : 'Web') : data.category === 'note' ? 'Quick Note' : 'Local File'),
        url: data.url,
        note: data.note,
        image: data.image || null,
        imgHeight: data.image ? 'h-56' : 'h-0',
        ...(attachments ? { attachments } : {}),
        fileUri: data.fileUri || null,
        fileName: data.fileName || null,
        fileSize: data.fileSize || null,
        mimeType: data.mimeType || null,
        tags: data.tags && data.tags.length > 0 ? data.tags : [data.category],
        collectionId: data.collectionId ?? null,
        createdAt: new Date().toISOString(),
        savedAt: 'Just now',
      };

      await mutate((all) => [newItem, ...all]);

      return {
        success: true,
        item: newItem,
      };
    },
    []
  );

  /** Moves an item to Recently Deleted. Its relationships are kept for restoring. */
  const deleteItem = useCallback(
    (id: string) => patchItem(id, { deletedAt: new Date().toISOString() }),
    []
  );

  const deleteItems = useCallback(
    (ids: ReadonlySet<string>) => {
      const deletedAt = new Date().toISOString();
      return mutate((all) => {
        const canDelete = (item: RelicItem) => ids.has(item.id) && !isDeleted(item);
        if (!all.some(canDelete)) return all;
        return all.map((item) =>
          canDelete(item) ? { ...item, deletedAt, deletedWith: null } : item
        );
      });
    },
    []
  );

  const setItemsHidden = useCallback(
    (ids: ReadonlySet<string>, hidden: boolean) => {
      const hiddenAt = hidden ? new Date().toISOString() : null;
      return mutate((all) => {
        const needsChange = (item: RelicItem) =>
          ids.has(item.id) &&
          !isDeleted(item) &&
          isHidden(item) !== hidden;
        if (!all.some(needsChange)) return all;
        return all.map((item) =>
          needsChange(item) ? { ...item, hiddenAt } : item
        );
      });
    },
    []
  );

  const updateItems = useCallback(
    (
      changesById: ReadonlyMap<
        string,
        Partial<Pick<RelicItem, 'collectionId' | 'hiddenAt' | 'deletedAt' | 'deletedWith'>>
      >
    ) =>
      mutate((all) => {
        let changed = false;
        const updated = all.map((item) => {
          const changes = changesById.get(item.id);
          if (!changes) return item;
          changed = true;
          return { ...item, ...changes };
        });
        return changed ? updated : all;
      }),
    []
  );

  const updateItem = useCallback(
    (
      id: string,
      changes: Partial<Omit<RelicItem, 'id' | 'createdAt'>>
    ) => patchItem(id, changes),
    []
  );

  const moveItems = useCallback(
    (ids: ReadonlySet<string>, collectionId: string | null) =>
      mutate((all) => {
        const canMove = (item: RelicItem) =>
          ids.has(item.id) &&
          !isDeleted(item) &&
          item.collectionId !== collectionId;
        if (!all.some(canMove)) return all;
        return all.map((item) =>
          canMove(item) ? { ...item, collectionId } : item
        );
      }),
    []
  );

  return {
    items,
    trashedItems,
    loading,
    addItem,
    updateItem,
    deleteItems,
    setItemsHidden,
    updateItems,
    moveItems,
    deleteItem,
    checkDuplicate,
  };
}
