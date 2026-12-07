/** The rules that decide what survives a sync. A mistake here loses people's data. */
import {
  buildState,
  foldDuplicates,
  keepEverything,
  patchById,
  reconcile,
  serialize,
  type LocalData,
  type SyncState,
} from '../src/services/sync-rows';
import type { RelicItem } from '../src/types/models';

type Row = { title: string };
const rows = (entries: Record<string, string>) =>
  new Map<string, Row>(Object.entries(entries).map(([id, title]) => [id, { title }]));
const titles = (map: Map<string, Row>) => Object.fromEntries([...map].map(([id, row]) => [id, row.title]));

describe('reconcile', () => {
  const base = serialize(rows({ a: 'first' }));

  it('keeps what is new on either side', () => {
    expect(titles(reconcile(rows({ mine: 'm' }), rows({ theirs: 't' }), {}))).toEqual({ mine: 'm', theirs: 't' });
  });

  it('does not bring back something deleted here', () => {
    expect(titles(reconcile(rows({}), rows({ a: 'first' }), base))).toEqual({});
  });

  it('removes something deleted on another device', () => {
    expect(titles(reconcile(rows({ a: 'first' }), rows({}), base))).toEqual({});
  });

  it('takes an edit made on another device', () => {
    expect(titles(reconcile(rows({ a: 'first' }), rows({ a: 'theirs' }), base))).toEqual({ a: 'theirs' });
  });

  it('keeps an edit made here, even if the other side changed too', () => {
    expect(titles(reconcile(rows({ a: 'mine' }), rows({ a: 'first' }), base))).toEqual({ a: 'mine' });
    expect(titles(reconcile(rows({ a: 'mine' }), rows({ a: 'theirs' }), base))).toEqual({ a: 'mine' });
  });
});

const item = (id: string, over: Partial<RelicItem> = {}): RelicItem => ({
  id,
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
const state = (data: Partial<LocalData>): SyncState =>
  buildState({ items: [], collections: [], links: [], positions: {}, ...data });

describe('keeping items when an account is deleted', () => {
  it('never removes what this device has', () => {
    const mine = state({ items: [item('deleted-elsewhere')] });
    const merged = state({ items: [item('added-elsewhere')] });
    expect([...keepEverything(mine, merged).items.keys()].sort()).toEqual(['added-elsewhere', 'deleted-elsewhere']);
  });

  it('takes the merged version of an item both have', () => {
    const mine = state({ items: [item('a', { title: 'Old' })] });
    const merged = state({ items: [item('a', { title: 'New' })] });
    expect(keepEverything(mine, merged).items.get('a')?.title).toBe('New');
  });
});

describe('first sync', () => {
  it('keeps the same link saved on both sides once, with both sets of tags', () => {
    const local = state({ items: [item('local', { tags: ['mine'] })] });
    const remote = state({ items: [item('remote', { tags: ['theirs'] })] });
    const { state: folded } = foldDuplicates(local, remote);
    expect([...folded.items.keys()]).toEqual(['remote']);
    expect(folded.items.get('remote')?.tags).toEqual(['mine', 'theirs']);
  });
});

describe('writing a sync result back', () => {
  const same = (t: { id: string }) => t.id;

  it('does not overwrite an item edited while the sync was running', () => {
    const read = [{ id: 'a', title: 'before' }];
    const current = [{ id: 'a', title: 'edited during sync' }];
    const next = new Map([['a', { id: 'a', title: 'from the account' }]]);
    expect(patchById(current, read, next, same)).toEqual(current);
  });

  it('does not drop an item added while the sync was running', () => {
    const added = { id: 'new', title: 'added during sync' };
    expect(patchById([added], [], new Map(), same)).toEqual([added]);
  });
});
