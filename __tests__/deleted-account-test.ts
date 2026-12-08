import { initSync, resetSync } from '../src/services/sync';
import { buildState, serializeState } from '../src/services/sync-rows';
import type { RelicItem } from '../src/types/models';

const UID = 'u1';
const mockStored = new Map<string, string>();
const mockData = { items: [] as RelicItem[] };
const mockAuth = { getUser: jest.fn(), signOut: jest.fn(async (_options?: object) => ({ error: null })) };

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (key: string) => mockStored.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockStored.set(key, value),
  removeItem: async (key: string) => void mockStored.delete(key),
  getAllKeys: async () => [...mockStored.keys()],
}));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: () => () => {} }));
// Every table reads as empty, which is what a deleted account looks like
jest.mock('../src/utils/supabase', () => {
  const query = {
    select: () => query,
    order: () => query,
    range: async () => ({ data: [], error: null }),
  };
  return {
    supabase: {
      // Read when used: this runs before the line that creates mockAuth
      get auth() {
        return mockAuth;
      },
      from: () => query,
    },
  };
});
jest.mock('../src/hooks/useItems', () => ({
  loadItems: async () => mockData.items,
  replaceItems: async (change: (all: RelicItem[]) => RelicItem[]) => {
    mockData.items = change(mockData.items);
  },
  subscribeItems: () => () => {},
}));
jest.mock('../src/hooks/useCollections', () => ({
  loadCollections: async () => [],
  replaceCollections: async () => {},
  subscribeCollections: () => () => {},
}));
jest.mock('../src/hooks/useItemLinks', () => ({
  loadLinks: async () => [],
  replaceLinks: async () => {},
  subscribeLinks: () => () => {},
}));
jest.mock('../src/hooks/useGraphPositions', () => ({
  loadPositions: async () => ({}),
  replaceGraphPositions: async () => {},
  subscribePositions: () => () => {},
}));
jest.mock('../src/services/fileSync', () => ({
  uploadFiles: async () => new Map(),
  downloadFiles: async () => new Map(),
  hasPendingFiles: async () => false,
  countMissingFiles: async () => 0,
  removeStoredFiles: async () => {},
}));
jest.mock('../src/services/fileSystem', () => ({
  clearDownloadedFiles: async () => {},
  deleteLocalFiles: async () => {},
}));

const note: RelicItem = {
  id: '11111111-1111-4111-8111-111111111111',
  type: 'file',
  category: 'file',
  title: 'Kept on the phone',
  tags: [],
  filePath: 'u1/item/photo.jpg',
  createdAt: '2026-01-01T00:00:00.000Z',
  savedAt: '',
};

/** A phone that has synced its one item with the account. */
beforeEach(() => {
  mockStored.clear();
  mockData.items = [note];
  const base = serializeState(buildState({ items: [note], collections: [], links: [], positions: {} }));
  mockStored.set(`@relic_sync_base_v1:${UID}`, JSON.stringify(base));
  mockStored.set(`@relic_sync_enabled_v1:${UID}`, '1');
  mockAuth.getUser.mockReset();
  mockAuth.signOut.mockClear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => resetSync());

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

test('an account deleted elsewhere leaves the items on the phone and signs out', async () => {
  mockAuth.getUser.mockResolvedValue({ data: { user: null }, error: { code: 'user_not_found', message: 'gone' } });

  await initSync(UID);
  await settle();

  expect(mockData.items.map((i) => i.title)).toEqual(['Kept on the phone']);
  // Forgotten, so a new account would upload the file afresh
  expect(mockData.items[0].filePath).toBeNull();
  expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: 'local' });
});

test('if the account cannot be checked, nothing is removed', async () => {
  mockAuth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'Network request failed' } });

  await initSync(UID);
  await settle();

  expect(mockData.items).toHaveLength(1);
  expect(mockData.items[0].filePath).toBe('u1/item/photo.jpg');
  expect(mockAuth.signOut).not.toHaveBeenCalled();
});

test('an item deleted on another device is still removed here', async () => {
  mockAuth.getUser.mockResolvedValue({ data: { user: { id: UID } }, error: null });

  await initSync(UID);
  await settle();

  expect(mockData.items).toHaveLength(0);
});
