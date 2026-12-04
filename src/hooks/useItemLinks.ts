import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ItemLink } from '../types/models';
import { uuid } from '../utils/uuid';

const STORAGE_KEY = '@relic_item_links_v1';

const touches = (link: ItemLink, id: string) => link.fromId === id || link.toId === id;

const connects = (link: ItemLink, a: string, b: string) =>
  a !== b && touches(link, a) && touches(link, b);

let inMemory: ItemLink[] | null = null;
let pendingLoad: Promise<ItemLink[]> | null = null;
const listeners = new Set<(links: ItemLink[]) => void>();

/** Reads the saved links once. A failed read is not cached, so it can be retried. */
export function loadLinks(): Promise<ItemLink[]> {
  if (inMemory) return Promise.resolve(inMemory);
  pendingLoad ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((stored) => {
      const parsed: ItemLink[] = stored ? JSON.parse(stored) : [];
      inMemory = parsed;
      listeners.forEach((l) => l(parsed));
      return parsed;
    })
    .finally(() => {
      pendingLoad = null;
    });
  return pendingLoad;
}

/**
 * Applies a change only after the saved links have loaded, so an early change
 * can't overwrite them. `change` returns the same array when nothing changed.
 */
async function mutate(change: (links: ItemLink[]) => ItemLink[]) {
  try {
    await loadLinks();
    const current = inMemory ?? [];
    const next = change(current);
    if (next === current) return;
    inMemory = next;
    listeners.forEach((l) => l(next));
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.error('Failed to update item links:', err);
  }
}

/** Calls `listener` whenever the saved links change. Returns a function that stops it. */
export function subscribeLinks(listener: (links: ItemLink[]) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Rewrites the saved links from their current state. Used by sync. */
export function replaceLinks(change: (current: ItemLink[]) => ItemLink[]) {
  return mutate(change);
}

/** Removes every link that involves an item. Call this when the item is deleted. */
export function removeLinksForItem(itemId: string) {
  return mutate((links) => {
    const next = links.filter((l) => !touches(l, itemId));
    return next.length === links.length ? links : next;
  });
}

export function useItemLinks() {
  const [links, setLinks] = useState<ItemLink[]>(() => inMemory ?? []);

  useEffect(() => {
    listeners.add(setLinks);
    loadLinks()
      .then(setLinks)
      .catch((err) => console.error('Failed to load item links:', err));
    return () => {
      listeners.delete(setLinks);
    };
  }, []);

  /** Ids of the items linked to `itemId`, newest link first. */
  const getRelatedIds = useCallback(
    (itemId: string) =>
      links.filter((l) => touches(l, itemId)).map((l) => (l.fromId === itemId ? l.toId : l.fromId)),
    [links]
  );

  const addLink = useCallback(
    (a: string, b: string) =>
      mutate((current) => {
        if (a === b || current.some((l) => connects(l, a, b))) return current;
        const created: ItemLink = {
          id: uuid(),
          fromId: a,
          toId: b,
          createdAt: new Date().toISOString(),
        };
        return [created, ...current];
      }),
    []
  );

  const removeLink = useCallback(
    (a: string, b: string) =>
      mutate((current) => {
        const next = current.filter((l) => !connects(l, a, b));
        return next.length === current.length ? current : next;
      }),
    []
  );

  return { links, getRelatedIds, addLink, removeLink };
}
