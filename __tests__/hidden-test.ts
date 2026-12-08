/** Hiding an item has to survive syncing, including the first sync after the app gains Hide. */
import { buildState, reconcile, rowToItem, upgradeSerializedItem } from '../src/services/sync-rows';
import type { RelicItem } from '../src/types/models';

const HIDDEN_AT = '2026-02-01T00:00:00.000Z';

const item = (over: Partial<RelicItem> = {}): RelicItem => ({
  id: 'a',
  type: 'website',
  category: 'link',
  title: 'A link',
  url: 'https://example.com',
  tags: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  savedAt: '',
  imgHeight: 'h-0',
  ...over,
});
const row = (over: Partial<RelicItem> = {}) =>
  buildState({ items: [item(over)], collections: [], links: [], positions: {} }).items.get('a')!;

describe('hidden items', () => {
  it('stays hidden going to the cloud and back', () => {
    expect(rowToItem(row({ hiddenAt: HIDDEN_AT })).hiddenAt).toBe(HIDDEN_AT);
  });

  it('is unhidden here when it was unhidden elsewhere', () => {
    expect(rowToItem(row(), item({ hiddenAt: HIDDEN_AT })).hiddenAt).toBeNull();
  });

  it('is hidden here after being hidden on the website, even if last synced by an older version', () => {
    const { hidden_at: _, ...before } = row();
    const base = { a: upgradeSerializedItem(JSON.stringify(before)) };
    const merged = reconcile(
      new Map([['a', row()]]),
      new Map([['a', row({ hiddenAt: HIDDEN_AT })]]),
      base
    );
    expect(merged.get('a')?.hidden_at).toBe(HIDDEN_AT);
  });
});
