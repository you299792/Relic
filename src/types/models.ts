export type ItemCategory = 'link' | 'note' | 'file';

/** One file of a file item. */
export interface Attachment {
  id: string;
  /** Where the file is on this device. Empty when it hasn't been downloaded here yet. */
  uri: string;
  name: string;
  size?: number | null;
  mimeType?: string | null;
  /** Where the file is in the account's cloud storage, once uploaded. */
  path?: string | null;
}

export interface RelicItem {
  id: string;
  type: 'link' | 'note' | 'file' | 'article' | 'website' | 'image' | 'video';
  category: ItemCategory;
  title: string;
  source?: string;
  url?: string;
  note?: string;
  image?: string | null;
  imgHeight?: string;
  /**
   * Every file of a file item, in order. Older items don't have this: use `getAttachments`.
   * `fileUri`, `fileName`, `fileSize` and `mimeType` below always describe the first file.
   */
  attachments?: Attachment[];
  fileUri?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  /** Where the file is stored in the account's cloud storage, once uploaded. */
  filePath?: string | null;
  /** Where the picked thumbnail is stored in cloud storage, once uploaded. */
  thumbnailPath?: string | null;
  tags: string[];
  collectionId?: string | null;
  createdAt: string;
  savedAt: string;
  /** Set while the item is in Recently Deleted. */
  deletedAt?: string | null;
  /** Set when deleted together with a folder: that folder's id. They are restored together. */
  deletedWith?: string | null;
  /** Set while the item is hidden: kept off Home and out of folders, but not deleted. */
  hiddenAt?: string | null;
}

/** A two-way "related items" connection. Stored once; check both ids. */
export interface ItemLink {
  id: string;
  fromId: string;
  toId: string;
  createdAt: string;
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  matchedItem?: RelicItem;
  reason?: string;
}

export interface Collection {
  id: string;
  name: string;
  color: string;
  /** null/undefined = top-level folder */
  parentId?: string | null;
  createdAt: string;
  /** Set while the folder is in Recently Deleted. */
  deletedAt?: string | null;
  /** Id of the folder whose deletion removed this one; they are restored together. */
  deletedWith?: string | null;
}
