import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Point } from '../utils/graph';

const STORAGE_KEY = '@relic_graph_positions_v1';

/** Item id to where its node sits in the full screen graph. */
export type SavedPositions = Readonly<Record<string, Point>>;

let inMemory: SavedPositions | null = null;
let pendingLoad: Promise<SavedPositions> | null = null;
const listeners = new Set<(positions: SavedPositions) => void>();

/** Reads the saved positions once. A failed read is not cached, so it can be retried. */
export function loadPositions(): Promise<SavedPositions> {
  if (inMemory) return Promise.resolve(inMemory);
  pendingLoad ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((stored) => {
      const parsed: SavedPositions = stored ? JSON.parse(stored) : {};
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
async function apply(change: (current: SavedPositions) => SavedPositions) {
  const current = inMemory ?? {};
  const next = change(current);
  if (next === current) return;
  inMemory = next;
  listeners.forEach((l) => l(next));
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.error('Failed to save graph positions:', err);
  }
}

/**
 * Applies a change only once the saved positions have loaded, so nothing is
 * overwritten. If they already have, screens update before this returns, which
 * keeps a dropped node from flashing back to its old spot.
 */
function mutate(change: (current: SavedPositions) => SavedPositions) {
  if (inMemory) return apply(change);
  return loadPositions()
    .then(() => apply(change))
    .catch((err) => console.error('Failed to update graph positions:', err));
}

/** Calls `listener` whenever the saved positions change. Returns a function that stops it. */
export function subscribePositions(listener: (positions: SavedPositions) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Rewrites the saved positions from their current state. Used by sync. */
export function replaceGraphPositions(change: (current: SavedPositions) => SavedPositions) {
  return mutate(change);
}

/** Adds or moves the given nodes. Others, including ones not shown now, are kept. */
export function saveGraphPositions(updates: SavedPositions) {
  return mutate((current) => ({ ...current, ...updates }));
}

/** Call this when an item is deleted. Unlinking keeps the position for next time. */
export function removeGraphPosition(itemId: string) {
  return mutate((current) => {
    if (!(itemId in current)) return current;
    const next = { ...current };
    delete next[itemId];
    return next;
  });
}

/** Forgets the whole arrangement, so the graph is arranged automatically again. */
export function resetGraphPositions() {
  return mutate((current) => (Object.keys(current).length === 0 ? current : {}));
}

/** The saved positions, or `null` while they are still loading. */
export function useGraphPositions(): SavedPositions | null {
  const [positions, setPositions] = useState<SavedPositions | null>(() => inMemory);

  useEffect(() => {
    listeners.add(setPositions);
    loadPositions()
      .then(setPositions)
      .catch((err) => {
        console.error('Failed to load graph positions:', err);
        // Show the automatic layout. Saving stays blocked until a read succeeds.
        setPositions({});
      });
    return () => {
      listeners.delete(setPositions);
    };
  }, []);

  return positions;
}
