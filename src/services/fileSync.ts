/** Uploads and downloads the files and thumbnails attached to items. */
import { supabase } from '../utils/supabase';
import type { Attachment, RelicItem } from '../types/models';
import { MAX_FILE_BYTES, getAttachments } from '../utils/attachments';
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
export const MAX_UPLOAD_BYTES = MAX_FILE_BYTES;
const SIGNED_URL_SECONDS = 600;
const REMOVE_CHUNK = 100;

export interface UploadedPaths {
  filePath?: string;
  thumbnailPath?: string;
  /** Storage path of each file uploaded this time, by file id. */
  attachmentPaths?: Record<string, string>;
}

export interface LocalFileUpdate {
  fileUri?: string;
  image?: string;
  /** Where each downloaded file is now on this device, by file id. */
  attachmentUris?: Record<string, string>;
}

const safeName = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80) || 'file';
const extensionOf = (uri: string) => /\.(jpe?g|png|webp|gif|heic)$/i.exec(uri.split('?')[0])?.[0].toLowerCase() ?? '.jpg';
const imageType = (ext: string) => (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : `image/${ext.slice(1)}`);

const hasLocalFile = (item: RelicItem) => !!item.fileUri && !isRemoteUri(item.fileUri);
const hasLocalAttachment = (file: Attachment) => !!file.uri && !isRemoteUri(file.uri);
/** A picked thumbnail that is its own file, not a copy of the item's file. */
const hasLocalThumbnail = (item: RelicItem) =>
  !!item.image && !isRemoteUri(item.image) && item.image !== item.fileUri;

/** True if an item has a file or thumbnail on this device that the account doesn't have yet. */
export async function hasPendingFiles(items: RelicItem[]): Promise<boolean> {
  if (!fileSyncSupported) return false;
  for (const i of items) {
    for (const file of getAttachments(i)) {
      if (hasLocalAttachment(file) && !file.path && (await localFileExists(file.uri))) return true;
    }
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

/** Uploads one file. With `skip`, a file that can't be read is reported to it and left out instead of failing. */
async function upload(
  path: string,
  uri: string,
  contentType: string,
  expectedSize: number | null | undefined,
  skip?: () => void
): Promise<boolean> {
  let bytes: Uint8Array;
  try {
    bytes = await readLocalBytes(uri, expectedSize);
    if (bytes.length === 0) throw new Error(`The file at ${uri} could not be read`);
  } catch (err) {
    if (!skip) throw err;
    console.warn('Skipping an unreadable file:', err);
    skip();
    return false;
  }
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType, upsert: true });
  if (error) throw new Error(`Uploading ${path} failed: ${error.message}`);
  return true;
}

/**
 * Uploads the files and thumbnails of the items in `state` that the account doesn't
 * have yet, and records their storage paths on the rows. With `strict`, a file that
 * is too big or can't be read stops the sync instead of being skipped. Unreadable
 * ones that are skipped are named to `onUnreadable`.
 */
export async function uploadFiles(
  uid: string,
  state: SyncState,
  items: RelicItem[],
  strict: boolean,
  shouldStop: () => boolean = () => false,
  onUnreadable: (name: string) => void = () => {}
): Promise<Map<string, UploadedPaths>> {
  const uploaded = new Map<string, UploadedPaths>();
  if (!fileSyncSupported) return uploaded;
  const byId = new Map(items.map((i) => [i.id, i]));
  const skipper = (name: string) => (strict ? undefined : () => onUnreadable(name));

  for (const [id, row] of state.items) {
    if (shouldStop()) break;
    const item = byId.get(id);
    if (!item) continue;
    const result: UploadedPaths = {};
    if (item.attachments && item.attachments.length > 0) {
      // Several files: each goes to its own path, so two with the same name can't overwrite each other
      const files = getAttachments(item);
      const paths: Record<string, string> = {};
      for (const file of files) {
        if (shouldStop()) break;
        if (file.path || !hasLocalAttachment(file) || !(await uploadable(file.uri, file.name, strict))) continue;
        const path = `${uid}/${id}/${file.id}-${safeName(file.name)}`;
        const type = file.mimeType ?? 'application/octet-stream';
        if (await upload(path, file.uri, type, file.size, skipper(file.name))) paths[file.id] = path;
      }
      if (Object.keys(paths).length > 0) {
        result.attachmentPaths = paths;
        // The first file is also described by the single-file fields, which older app versions read
        if (paths[files[0].id]) result.filePath = paths[files[0].id];
      }
    } else if (hasLocalFile(item) && !row.file_path && (await uploadable(item.fileUri!, item.title, strict))) {
      const name = safeName(item.fileName ?? item.fileUri!.split('/').pop() ?? 'file');
      const path = `${uid}/${id}/${name}`;
      const type = item.mimeType ?? 'application/octet-stream';
      if (await upload(path, item.fileUri!, type, item.fileSize, skipper(item.fileName ?? item.title))) {
        result.filePath = path;
      }
    }
    if (hasLocalThumbnail(item) && !row.thumbnail_path && (await uploadable(item.image!, item.title, strict))) {
      const ext = extensionOf(item.image!);
      const path = `${uid}/${id}/thumb${ext}`;
      if (await upload(path, item.image!, imageType(ext), null, skipper(`the thumbnail of ${item.title}`))) {
        result.thumbnailPath = path;
      }
    }

    if (result.filePath || result.thumbnailPath || result.attachmentPaths) {
      uploaded.set(id, result);
      const attachmentPaths = result.attachmentPaths;
      state.items.set(id, {
        ...row,
        file_path: result.filePath ?? row.file_path,
        thumbnail_path: result.thumbnailPath ?? row.thumbnail_path,
        attachments: attachmentPaths
          ? row.attachments.map((a) => (attachmentPaths[a.id] ? { ...a, path: attachmentPaths[a.id] } : a))
          : row.attachments,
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

    // The other files of an item with several (the first is the one above)
    for (const file of row.attachments.slice(1)) {
      const local = item.attachments?.find((a) => a.id === file.id);
      if (!file.path || !local) continue;
      if (local.uri && (isRemoteUri(local.uri) || (await localFileExists(local.uri)))) continue;
      const uri = await download(file.path, `${file.id}-${safeName(file.name)}`);
      if (uri) (update.attachmentUris ??= {})[file.id] = uri;
    }

    if (update.fileUri || update.image || update.attachmentUris) updates.set(id, update);
  }
  return updates;
}

/** How many files the account has for these items that are still not on this device. */
export async function countMissingFiles(state: SyncState, items: RelicItem[]): Promise<number> {
  const byId = new Map(items.map((i) => [i.id, i]));
  const have = async (uri?: string | null) =>
    !!uri && (isRemoteUri(uri) || (fileSyncSupported && (await localFileExists(uri))));
  let missing = 0;
  for (const [id, row] of state.items) {
    const item = byId.get(id);
    if (row.file_path && !(await have(item?.fileUri))) missing += 1;
    if (row.thumbnail_path && !(await have(item?.image))) missing += 1;
    for (const file of row.attachments.slice(1)) {
      if (file.path && !(await have(item?.attachments?.find((a) => a.id === file.id)?.uri))) missing += 1;
    }
  }
  return missing;
}

/** Deletes stored files. Failures are only logged: a leftover file is harmless. */
export async function removeStoredFiles(paths: string[]) {
  for (let i = 0; i < paths.length; i += REMOVE_CHUNK) {
    const { error } = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + REMOVE_CHUNK));
    if (error) console.warn('Could not delete stored files:', error.message);
  }
}
