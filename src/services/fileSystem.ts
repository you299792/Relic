/** Thin wrappers over expo-file-system for files saved on this device. */
import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as IntentLauncher from 'expo-intent-launcher';

const DOWNLOADS_DIR = 'relic-files';

/** File sync works on the native apps. On web, picked files are short-lived browser URLs. */
export const fileSyncSupported = Platform.OS !== 'web';

export const isRemoteUri = (uri?: string | null): boolean => !!uri && /^https?:\/\//i.test(uri);

/** Whether a file is there and its size. Asks both file system APIs, since either can be blocked in Expo Go. */
export async function localFileInfo(uri: string): Promise<{ exists: boolean; size: number | null }> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) return { exists: true, size: info.size ?? null };
  } catch {
    // Fall through to the other API
  }
  try {
    const file = new File(uri);
    if (file.exists) return { exists: true, size: file.size ?? null };
  } catch {
    // Treated as missing
  }
  return { exists: false, size: null };
}

export const localFileExists = async (uri: string) => (await localFileInfo(uri)).exists;

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let out = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = BASE64.indexOf(clean[i]);
    const b = BASE64.indexOf(clean[i + 1]);
    const c = i + 2 < clean.length ? BASE64.indexOf(clean[i + 2]) : -1;
    const d = i + 3 < clean.length ? BASE64.indexOf(clean[i + 3]) : -1;
    bytes[out++] = (a << 2) | (b >> 4);
    if (c >= 0) bytes[out++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0) bytes[out++] = ((c & 3) << 6) | d;
  }
  return bytes.slice(0, out);
}

/**
 * The file's contents, ready to upload. Tries several ways, because Expo Go doesn't let
 * the file system API read the folders the pickers save into, while `fetch` can.
 */
export async function readLocalBytes(uri: string, expectedSize?: number | null): Promise<Uint8Array> {
  // A reader that returns far fewer bytes than the file has is treated as having failed
  const tooSmall = (length: number) => !!expectedSize && expectedSize >= 100 && length < expectedSize * 0.5;
  const readers: [string, () => Promise<Uint8Array>][] = [
    ['fetch', async () => new Uint8Array(await (await fetch(uri)).arrayBuffer())],
    ['file', async () => new Uint8Array(await new File(uri).arrayBuffer())],
    [
      'base64',
      async () =>
        base64ToBytes(await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 })),
    ],
  ];
  const failures: string[] = [];
  for (const [name, read] of readers) {
    try {
      const bytes = await read();
      if (bytes.length > 0 && !tooSmall(bytes.length)) return bytes;
      failures.push(`${name}: got ${bytes.length} bytes${expectedSize ? ` of ${expectedSize}` : ''}`);
    } catch (err) {
      failures.push(`${name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  throw new Error(`Could not read ${uri} (${failures.join('; ')})`);
}

/**
 * Copies a freshly picked file into the app's own folder, so it survives the picker's cache
 * being cleared and can be read, synced and opened later. Falls back to the original uri.
 */
export async function persistPickedFile(
  uri: string,
  name: string,
  source: { size?: number | null; base64?: string | null } = {}
): Promise<string> {
  const docs = FileSystem.documentDirectory;
  if (!fileSyncSupported || !docs || uri.startsWith(docs)) return uri;
  try {
    const dir = new Directory(Paths.document, DOWNLOADS_DIR);
    dir.create({ idempotent: true, intermediates: true });
    const safe = name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80) || 'file';
    const dest = new File(dir, `${Date.now()}-${safe}`);
    // The picked file itself comes first, so it is kept exactly as it is
    try {
      await FileSystem.copyAsync({ from: uri, to: dest.uri });
      const copied = await localFileInfo(dest.uri);
      if (copied.exists && (!source.size || (copied.size ?? 0) >= source.size * 0.5)) return dest.uri;
    } catch {
      // Expo Go can block copying from the picker's cache; reading the bytes still works
    }
    let bytes: Uint8Array;
    try {
      bytes = await readLocalBytes(uri, source.size);
    } catch (err) {
      // The picker's copy of a photo's data may be a JPEG conversion, so it only stands in
      // for a JPEG, or when its length shows it is the original
      const data = source.base64 ? base64ToBytes(source.base64) : null;
      if (!data || !(/\.jpe?g$/i.test(name) || data.length === source.size)) throw err;
      bytes = data;
    }
    dest.create({ overwrite: true });
    dest.write(bytes);
    return dest.uri;
  } catch (err) {
    console.warn('Could not keep a copy of the picked file:', err);
    return uri;
  }
}

/** A uri inside the app's own folder for the file. Expo Go can't read the picker's cache, so those files are copied. */
export async function prepareOpenableFile(uri: string, title?: string): Promise<string> {
  if (!(await localFileExists(uri))) throw new Error('This file is no longer on this device.');
  const docs = FileSystem.documentDirectory;
  if (docs && uri.startsWith(docs)) return uri;
  const bytes = await readLocalBytes(uri);
  const dir = new Directory(Paths.document, DOWNLOADS_DIR);
  dir.create({ idempotent: true, intermediates: true });
  const name = (title ?? uri.split('/').pop() ?? 'file').replace(/[^A-Za-z0-9._-]+/g, '_');
  const copy = new File(dir, `open-${name}`);
  copy.create({ overwrite: true });
  copy.write(bytes);
  return copy.uri;
}

const DRIVE_PACKAGE = 'com.google.android.apps.docs';
const FLAG_GRANT_READ_URI_PERMISSION = 1;
const ACTION_VIEW = 'android.intent.action.VIEW';

/** Android: opens the file straight in Google Drive's viewer, or the default app if Drive isn't installed. */
export async function openOnAndroid(uri: string, mimeType?: string | null, title?: string) {
  const local = await prepareOpenableFile(uri, title);
  const data = await FileSystem.getContentUriAsync(local);
  const params = { data, flags: FLAG_GRANT_READ_URI_PERMISSION, type: mimeType ?? undefined };
  try {
    await IntentLauncher.startActivityAsync(ACTION_VIEW, { ...params, packageName: DRIVE_PACKAGE });
  } catch {
    await IntentLauncher.startActivityAsync(ACTION_VIEW, params);
  }
}

/** Hands a local file to an app that can handle it (PDF viewer, Word, etc.) through the system share sheet. */
export async function openLocalFile(uri: string, mimeType?: string | null, title?: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Opening files isn’t supported here.');
  const target = await prepareOpenableFile(uri, title);
  await Sharing.shareAsync(target, {
    mimeType: mimeType ?? undefined,
    dialogTitle: title ? `Open ${title}` : 'Open file',
  });
}

/** Downloads `url` into the app's files folder and returns the new local uri. */
export async function saveDownload(url: string, name: string): Promise<string> {
  const dir = `${FileSystem.documentDirectory}${DOWNLOADS_DIR}/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  const result = await FileSystem.downloadAsync(url, `${dir}${name}`);
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(result.uri, { idempotent: true }).catch(() => undefined);
    throw new Error(`Download failed with status ${result.status}`);
  }
  return result.uri;
}

/** Deletes files the app itself holds (downloads and cached picks). Anything else is left alone. */
export async function deleteLocalFiles(uris: (string | null | undefined)[]) {
  const roots = [FileSystem.documentDirectory, FileSystem.cacheDirectory].filter(
    (root): root is string => !!root
  );
  for (const uri of new Set(uris)) {
    if (!uri || !roots.some((root) => uri.startsWith(root))) continue;
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch((err) =>
      console.warn('Could not delete a local file:', err)
    );
  }
}

/** Removes every file downloaded from the cloud. */
export async function clearDownloadedFiles() {
  if (!FileSystem.documentDirectory) return;
  await FileSystem.deleteAsync(`${FileSystem.documentDirectory}${DOWNLOADS_DIR}/`, { idempotent: true }).catch(
    (err) => console.warn('Could not clear downloaded files:', err)
  );
}
