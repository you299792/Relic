# Relic

A personal archive for the things you want to keep: links, notes, photos, videos and files. Organise them with tags and collections, connect related items, and browse them as a graph.

Relic is **local-first**. Everything works offline and is stored on your device. Signing in is optional and adds cloud sync across devices.

> Built with Expo (SDK 58), React Native, Expo Router, NativeWind and Supabase.


## Features

- **Save anything:** links, notes, images, videos, and PDFs or other documents.
- **Organise:** tags, nested collections, search with recent searches, grid and list views, and sorting.
- **Manage tags:** see every tag with its item count, rename it everywhere, merge two tags, or delete one.
- **Relationships:** link items together and explore them in an interactive force-directed graph.
- **Trash:** open deleted items to review their details, links, notes, tags and available media previews; restore them or permanently delete them before they expire. Select multiple entries to restore or permanently delete them together.
- **Open files:** documents open in Google Drive or a chooser on Android and in an in-app viewer on iOS.
- **Accounts:** email and password, Google sign-in, and password reset by email.
- **Cloud sync:** automatic when you are online and signed in, including files and thumbnails.
- **Light, dark and system themes:** chosen in Menu and remembered between launches.
- **Motion:** screens slide in from the right and back out again, the add form rises from the bottom, and menus and dialogs are bottom sheets that slide up over a fading backdrop.
- **Loading states:** skeleton loaders while items download after signing in.
- **Help, Privacy Policy and About** screens inside the app.

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Expo SDK 58, React Native 0.88, React 19 |
| Navigation | Expo Router (file-based) with a native stack and a tab group |
| Styling | NativeWind (Tailwind CSS), with `dark:` variants and a shared palette |
| Local storage | AsyncStorage with an in-memory cache |
| Backend | Supabase: Postgres, Auth, Storage, row-level security |
| Graph | d3-force with react-native-svg |
| Language | TypeScript |

## How sync works

Sync is the most involved part of the app. In short:

- **Three-way reconcile.** Each sync compares the local data, the remote data and a saved *base snapshot* of the last successful sync. That tells it whether a change was an edit, an addition or a deletion, and on which side. When both sides changed the same item, the latest edit wins.
- **Serialized queue.** Syncs run one at a time. Edits trigger a debounced push (about 1.5 seconds). A full sync runs on sign-in, when the app returns to the foreground after 30 seconds or more, and when the network comes back.
- **Cancellation.** Logging out bumps an epoch counter. A sync that is already running checks it between steps and stops, so it can never write into, or wipe, the next session.
- **Mass-delete safeguard.** If a sync would delete a large share of an account's rows (5 or more, and at least half), it is treated as suspect and re-reconciled without the base snapshot, so a damaged snapshot cannot erase your data.
- **Files.** Files and thumbnails upload to a private Supabase Storage bucket and download on other devices. Storage files are only deleted on an explicit local deletion.
- **Edits during a sync** are tracked and pushed again afterwards, so they are not lost.

The code is in [`src/services/sync.ts`](src/services/sync.ts), [`src/services/sync-rows.ts`](src/services/sync-rows.ts) and [`src/services/fileSync.ts`](src/services/fileSync.ts).

## How navigation works

- **Root stack.** The five tabs (Home, Search, Folders, Relations, Menu) live in the `(tabs)` group, which is the base of a native stack. Every other screen, such as item details, folders, Menu pages, the graph and the sign-in screens, is pushed on top of it and has no tab bar.
- **Transitions.** Going one level deeper slides in from the right, and going back reverses it. The add form rises from the bottom, and the graph fades in. Moving between tabs is instant.
- **Going back.** Back controls call `goBackOr(fallback)` in [`src/utils/nav.ts`](src/utils/nav.ts), which pops the stack so the screen underneath keeps its scroll position and filters. When there is nothing to go back to, such as after a deep link, it opens the fallback screen instead.
- **Bottom sheets.** [`BottomSheet`](src/components/ui/bottom-sheet.tsx) is shared by the sort menu, item menu, folder dialogs, logout dialog and the pickers.

## Getting started

### Prerequisites

- Node.js 20 or newer
- The [Expo Go](https://expo.dev/go) app on your phone, or an Android or iOS simulator
- A free [Supabase](https://supabase.com) project (only needed for accounts and sync)

### Install and run

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go. If the app behaves oddly after changing code, restart with a clean cache:

```bash
npx expo start -c
```

Without a Supabase project the app still runs, and everything stays on the device.

### Set up Supabase (optional)

1. Create a Supabase project.
2. Open the SQL editor and run [`supabase/schema.sql`](supabase/schema.sql). It creates the tables, row-level-security policies and the `item-files` storage bucket policies.
3. Create a private storage bucket named `item-files`.
4. Under **Authentication → URL Configuration**, add these redirect URLs:
   - `relic://**`
   - `exp://**`
5. Create a `.env` file in the project root:

   ```bash
   EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

   `.env` is gitignored. Only the public anon key belongs here, never the service-role key.

### Google sign-in

Google sign-in needs the Google provider enabled in Supabase (**Authentication → Providers**). It does **not** return to the app reliably in Expo Go, so use a development build:

```bash
npx eas-cli@latest build --profile development --platform android
```

Install the build on your device, then run `npx expo start --dev-client`.

## Project structure

```text
src/
  app/
    (tabs)/     Home, Search, Folders, Relations and Menu
    (auth)/     Sign in, register and password screens
    item/       Item details and the add or edit form
    collection/ A folder and its subfolders
    ...         Graph, Trash, Manage Tags, Help, Privacy and About
  components/   UI components (items, auth, graph, shared)
  constants/    Colour palette and app config
  context/      Auth context
  hooks/        useItems, useCollections, useSync, useThemeMode and others
  services/     Sync engine, file sync, file system helpers, tags, scraping
  utils/        Supabase client, auth links, navigation helpers
  types/        Shared TypeScript models
supabase/
  schema.sql    Database schema and row-level security
```

## Scripts

```bash
npm start            # start the dev server
npm run android      # start and open on Android
npm run ios          # start and open on iOS
npm run lint         # lint
npx tsc --noEmit     # type-check
```

## Known limitations

- No realtime sync. Devices catch up on the next sync, and the last writer wins.
- Files larger than 50 MB are not synced.
- Developed and tested mainly on Android. The iOS document viewer and the picker handling are written but not yet verified on a device.
- The launch splash screen is light in both themes.
- The web build is not themed for dark mode and is not a supported target.
- There is no export or import. Cloud sync is the backup, so an archive kept without an account exists only on the device.

## License

MIT. See [LICENSE](LICENSE).
