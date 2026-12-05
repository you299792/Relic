/** Uploads and downloads the files and thumbnails attached to items. */
import { supabase } from '../utils/supabase';
import type { RelicItem } from '../types/models';
import {
  fileSyncSupported,
  isRemoteUri,
  localFileExists,
  localFileInfo,
  readLocalBytes,
  saveDownload,
} from './fileSystem';
import type { SyncState } from './sync-rows';

const BUCKET = 'item-files';
/** Supabase's default limit for one upload. */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const SIGNED_URL_SECONDS = 600;
const REMOVE_CHUNK = 100;

export interface UploadedPaths {
  filePath?: string;
  thumbnailPath?: string;
}

export interface LocalFileUpdate {
  fileUri?: string;
  image?: string;
}

const safeName = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80) || 'file';
const extensionOf = (uri: string) => /\.(jpe?g|png|webp|gif|heic)$/i.exec(uri.split('?')[0])?.[0].toLowerCase() ?? '.jpg';
const imageType = (ext: string) => (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : `image/${ext.slice(1)}`);

const hasLocalFile = (item: RelicItem) => !!item.fileUri && !isRemoteUri(item.fileUri);
/** A picked thumbnail that is its own file, not a copy of the item's file. */
const hasLocalThumbnail = (item: RelicItem) =>
  !!item.image && !isRemoteUri(item.image) && item.image !== item.fileUri;

/** True if an item has a file or thumbnail on this device that the account doesn't have yet. */
export async function hasPendingFiles(items: RelicItem[]): Promise<boolean> {
  if (!fileSyncSupported) return false;
  for (const i of items) {
    if (hasLocalFile(i) && !i.filePath && (await localFileExists(i.fileUri!))) return true;
    if (hasLocalThumbnail(i) && !i.thumbnailPath && (await localFileExists(i.image!))) return true;
  }
  return false;
}

/** Decides whether a file can go up. Files that are gone are skipped; ones that are too big stop a strict sync. */
async function uploadable(uri: string, title: string, strict: boolean): Promise<boolean> {
  const { exists, size } = await localFileInfo(uri);
  if (!exists) {
    console.warn(`Skipping a missing file for "${title}": ${uri}`);
    return false;
  }
  if (size != null && size > MAX_UPLOAD_BYTES) {
    if (strict) {
      throw new Error(`“${title}” is larger than 50 MB, so it can’t be synced.`);
    }
    console.warn(`Skipping "${title}": larger than 50 MB`);
    return false;
  }
  return true;
}

async function upload(path: string, uri: string, contentType: string, expectedSize?: number | null) {
  const bytes = await readLocalBytes(uri, expectedSize);
  if (bytes.length === 0) throw new Error(`The file at ${uri} could not be read`);
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType, upsert: true });
  if (error) throw new Error(`Uploading ${path} failed: ${error.message}`);
  console.log(`Uploaded ${path} (${bytes.length} bytes)`);
}

/**
 * Uploads the files and thumbnails of the items in `state` that the account doesn't
 * have yet, and records their storage paths on the rows. With `strict`, a file that
 * is too big stops the sync instead of being skipped.
 */
export async function uploadFiles(
  uid: string,
  state: SyncState,
  items: RelicItem[],
  strict: boolean,
  shouldStop: () => boolean = () => false
): Promise<Map<string, UploadedPaths>> {
  const uploaded = new Map<string, UploadedPaths>();
  if (!fileSyncSupported) return uploaded;
  const byId = new Map(items.map((i) => [i.id, i]));

  for (const [id, row] of state.items) {
    if (shouldStop()) break;
    const item = byId.get(id);
    if (!item) continue;
    const result: UploadedPaths = {};
    if (item.category === 'file' || item.image) {
      console.log(
        `[files] "${item.title}" type=${item.type} mime=${item.mimeType} size=${item.fileSize} ` +
          `fileUri=${item.fileUri} image=${item.image} filePath=${row.file_path} thumb=${row.thumbnail_path}`
      );
    }

    if (hasLocalFile(item) && !row.file_path && (await uploadable(item.fileUri!, item.title, strict))) {
      const name = safeName(item.fileName ?? item.fileUri!.split('/').pop() ?? 'file');
      const path = `${uid}/${id}/${name}`;
      await upload(path, item.fileUri!, item.mimeType ?? 'application/octet-stream', item.fileSize);
      result.filePath = path;
    }
    if (hasLocalThumbnail(item) && !row.thumbnail_path && (await uploadable(item.image!, item.title, strict))) {
      const ext = extensionOf(item.image!);
      const path = `${uid}/${id}/thumb${ext}`;
      await upload(path, item.image!, imageType(ext));
      result.thumbnailPath = path;
    }

    if (result.filePath || result.thumbnailPath) {
      uploaded.set(id, result);
      state.items.set(id, {
        ...row,
        file_path: result.filePath ?? row.file_path,
        thumbnail_path: result.thumbnailPath ?? row.thumbnail_path,
      });
    }
  }
  return uploaded;
}

async function download(path: string, name: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) {
    console.warn(`Could not get a download link for ${path}:`, error?.message);
    return null;
  }
  try {
    const uri = await saveDownload(data.signedUrl, name);
    console.log(`Downloaded ${path}`);
    return uri;
  } catch (err) {
    console.warn(`Could not download ${path}:`, err);
    return null;
  }
}

/**
 * Downloads the files and thumbnails that items have in the cloud but are missing on
 * this device. A failed download is skipped and tried again on the next sync.
 */
export async function downloadFiles(
  state: SyncState,
  items: RelicItem[],
  shouldStop: () => boolean = () => false
): Promise<Map<string, LocalFileUpdate>> {
  const updates = new Map<string, LocalFileUpdate>();
  if (!fileSyncSupported) return updates;
  const byId = new Map(items.map((i) => [i.id, i]));

  for (const [id, row] of state.items) {
    if (shouldStop()) break;
    const item = byId.get(id);
    if (!item) continue;
    const update: LocalFileUpdate = {};

    if (row.file_path || row.thumbnail_path) {
      console.log(`[files] restore "${row.title}" filePath=${row.file_path} thumb=${row.thumbnail_path} local=${item.fileUri}`);
    }
    const haveFile = !!item.fileUri && (isRemoteUri(item.fileUri) || (await localFileExists(item.fileUri)));
    if (row.file_path && !haveFile) {
      const uri = await download(row.file_path, `${id}-${safeName(row.file_name ?? 'file')}`);
      if (uri) {
        update.fileUri = uri;
        const isImage = row.type === 'image' || !!row.mime_type?.startsWith('image');
        if (isImage && (!item.image || (!isRemoteUri(item.image) && !(await localFileExists(item.image))))) {
          update.image = uri;
        }
      }
    }

    const haveThumb = !!item.image && (isRemoteUri(item.image) || (await localFileExists(item.image)));
    if (row.thumbnail_path && !haveThumb && !update.image) {
      const uri = await download(row.thumbnail_path, `${id}-thumb${extensionOf(row.thumbnail_path)}`);
      if (uri) update.image = uri;
    }

    if (update.fileUri || update.image) updates.set(id, update);
  }
  return updates;
}

/** Deletes stored files. Failures are only logged: a leftover file is harmless. */
export async function removeStoredFiles(paths: string[]) {
  for (let i = 0; i < paths.length; i += REMOVE_CHUNK) {
    const { error } = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + REMOVE_CHUNK));
    if (error) console.warn('Could not delete stored files:', error.message);
  }
}
