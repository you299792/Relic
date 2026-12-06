import type { Attachment, RelicItem } from '../types/models';
import { uuid } from './uuid';

/** The most files one item can hold. */
export const MAX_ATTACHMENTS = 10;

/** The biggest single file an item can hold: the most the cloud storage accepts in one upload. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/** True when a file is over the limit. An unknown size isn't treated as too big. */
export const isTooLarge = (size?: number | null): boolean => !!size && size > MAX_FILE_BYTES;

export interface AttachmentInput {
  id?: string;
  uri: string;
  name: string;
  size?: number | null;
  mimeType?: string | null;
  path?: string | null;
}

/**
 * The files of an item. Items saved before multiple files existed have only the single-file
 * fields, so those are read as a list of one.
 */
export function getAttachments(item: RelicItem): Attachment[] {
  const list = item.attachments;
  if (list && list.length > 0) {
    // `fileUri` always describes the first file, and a download can change where it is
    const [first, ...rest] = list;
    return item.fileUri && item.fileUri !== first.uri ? [{ ...first, uri: item.fileUri }, ...rest] : list;
  }
  if (item.category === 'file' && (item.fileUri || item.fileName)) {
    return [
      {
        id: `${item.id}-primary`,
        uri: item.fileUri ?? '',
        name: item.fileName ?? item.title,
        size: item.fileSize ?? null,
        mimeType: item.mimeType ?? null,
        path: item.filePath ?? null,
      },
    ];
  }
  return [];
}

export const toAttachments = (files: AttachmentInput[]): Attachment[] =>
  files.map((f) => ({
    id: f.id ?? uuid(),
    uri: f.uri,
    name: f.name,
    size: f.size ?? null,
    mimeType: f.mimeType ?? null,
    path: f.path ?? null,
  }));

/** Turns the picker's list back into attachments. Files the item already had keep where they are in the cloud. */
export function mergeAttachments(files: AttachmentInput[], current: Attachment[]): Attachment[] {
  const byId = new Map(current.map((a) => [a.id, a]));
  return files.map((f) => (f.id && byId.get(f.id)) || toAttachments([f])[0]);
}

/** The single-file fields for a list of files: they describe the first one. */
export function fileFields(attachments: Attachment[]) {
  const first = attachments[0];
  return {
    attachments,
    fileUri: first?.uri || null,
    fileName: first?.name ?? null,
    fileSize: first?.size || null,
    mimeType: first?.mimeType ?? null,
  };
}

/** How a file item is shown: by its first file, or as an image if it has a cover picture. */
export function fileItemType(first: Attachment | undefined, hasCover: boolean): RelicItem['type'] {
  if (first?.mimeType?.startsWith('image') || hasCover) return 'image';
  if (first?.mimeType?.startsWith('video')) return 'video';
  return 'file';
}

/** The changes to save when the files of an existing item are replaced by `attachments`. */
export function filesChange(item: RelicItem, attachments: Attachment[]): Partial<RelicItem> {
  const first = attachments[0];
  const changes: Partial<RelicItem> = fileFields(attachments);
  if ((item.fileUri ?? null) === (changes.fileUri ?? null) && (item.fileName ?? null) === (changes.fileName ?? null)) return changes;

  // A different first file: the account's copy belongs to the old one, so it is uploaded again
  changes.filePath = null;
  let cover = item.image;
  // The cover was the old file itself: it follows the first file now
  if (item.image && item.image === item.fileUri) {
    cover = first?.mimeType?.startsWith('image') && first.uri ? first.uri : null;
    changes.image = cover;
    changes.imgHeight = cover ? 'h-56' : 'h-0';
  }
  changes.type = fileItemType(first, !!cover);
  return changes;
}

/** The names of an item's files, for searching. */
export const attachmentNames = (item: RelicItem): string[] => {
  const names = getAttachments(item).map((a) => a.name);
  return item.fileName && !names.includes(item.fileName) ? [item.fileName, ...names] : names;
};

/** A file size for display, like "2.4 MB". Empty when the size isn't known. */
export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
