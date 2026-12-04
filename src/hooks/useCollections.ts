import { useState, useEffect, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Collection } from '../types/models';
import {
  activeCollections,
  removeFolders,
  restoreFolderGroup,
  trashedFolderRoots,
  trashFolderTree,
} from '../utils/trash';
import { uuid } from '../utils/uuid';

const STORAGE_KEY = '@relic_collections_v1';

export const COLLECTION_COLORS = [
  '#6366F1',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#06B6D4',
  '#EF4444',
];

/** Every folder, including those in Recently Deleted. */
let inMemory: Collection[] | null = null;
let pendingLoad: Promise<Collection[]> | null = null;
const listeners = new Set<(c: Collection[]) => void>();

/** Reads the saved folders once. A failed read is not cached, so it can be retried. */
export function loadCollections(): Promise<Collection[]> {
  if (inMemory) return Promise.resolve(inMemory);
  pendingLoad ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((stored) => {
      const parsed: Collection[] = stored ? JSON.parse(stored) : [];
      inMemory = parsed;
      listeners.forEach((l) => l(parsed));
      return parsed;
    })
    .finally(() => {
      pendingLoad = null;
    });
  return pendingLoad;
}

/** Updates open screens right away, then writes to storage. */
async function apply(change: (all: Collection[]) => Collection[]) {
  const current = inMemory ?? [];
  const next = change(current);
  if (next === current) return;
  inMemory = next;
  listeners.forEach((l) => l(next));
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.error('Failed to persist collections:', err);
  }
}

/** Applies a change only once the saved folders have loaded, so none are overwritten. */
function mutate(change: (all: Collection[]) => Collection[]) {
  if (inMemory) return apply(change);
  return loadCollections()
    .then(() => apply(change))
    .catch((err) => console.error('Failed to update collections:', err));
}

/** Calls `listener` whenever the saved folders change. Returns a function that stops it. */
export function subscribeCollections(listener: (c: Collection[]) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Rewrites the saved folders from their current state. Used by sync. */
export function replaceCollections(change: (current: Collection[]) => Collection[]) {
  return mutate(change);
}

/** Moves a folder, and all folders nested in it, to Recently Deleted. */
export function trashCollection(id: string, deletedAt: string) {
  return mutate((all) => trashFolderTree(all, id, deletedAt));
}

/** Restores folders only. Use `services/trash`, which also restores their items. */
export function restoreCollection(rootId: string) {
  return mutate((all) => restoreFolderGroup(all, rootId));
}

/** Removes folders for good. Use `services/trash`, which also tidies up their items. */
export function purgeCollections(ids: ReadonlySet<string>) {
  return mutate((all) => removeFolders(all, ids));
}

export function useCollections() {
  const [all, setAll] = useState<Collection[]>(() => inMemory ?? []);
  const [loading, setLoading] = useState(() => !inMemory);

  useEffect(() => {
    let mounted = true;
    const listener = (c: Collection[]) => mounted && setAll(c);
    listeners.add(listener);

    loadCollections()
      .then(listener)
      .catch((err) => console.error('Failed to load collections:', err))
      .finally(() => mounted && setLoading(false));

    return () => {
      mounted = false;
      listeners.delete(listener);
    };
  }, []);

  const collections = useMemo(() => activeCollections(all), [all]);
  const trashedFolders = useMemo(() => trashedFolderRoots(all), [all]);

  const addCollection = useCallback(
    (name: string, color: string, parentId: string | null = null): Collection | null => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const created: Collection = {
        id: uuid(),
        name: trimmed,
        color,
        parentId,
        createdAt: new Date().toISOString(),
      };
      mutate((current) => [created, ...current]);
      return created;
    },
    []
  );

  return {
    /** Folders that aren't deleted. */
    collections,
    /** All stored folders, deleted ones included. */
    allCollections: all,
    /** Deleted folders as listed in Recently Deleted. */
    trashedFolders,
    loading,
    addCollection,
  };
}
