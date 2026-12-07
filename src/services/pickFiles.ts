/** Opens the system pickers for files and for photos and videos, and keeps a copy of what was chosen in the app. */
import { Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { deleteLocalFiles, localFileInfo, persistPickedFile } from './fileSystem';
import { MAX_FILE_BYTES, formatBytes, isTooLarge, type AttachmentInput } from '../utils/attachments';

export interface PickResult {
  /** What was kept, at most `limit` files. */
  files: AttachmentInput[];
  /** How many files within the size limit the person chose, so the caller can say when some didn't fit. */
  offered: number;
}

interface TooLarge {
  name: string;
  size: number;
}

/** Tells the person which files were left out for being over the size limit. */
function noticeTooLarge(skipped: TooLarge[]) {
  if (skipped.length === 0) return;
  const limit = formatBytes(MAX_FILE_BYTES);
  const list = skipped
    .slice(0, 5)
    .map((f) => `${f.name} (${formatBytes(f.size)})`)
    .join('\n');
  const more = skipped.length > 5 ? `\nand ${skipped.length - 5} more` : '';
  Alert.alert(
    skipped.length === 1 ? 'File too large' : 'Files too large',
    `Files can be up to ${limit}. Not added:\n\n${list}${more}`
  );
}

/**
 * Copies a picked file into the app. A file whose size the picker didn't report is measured after
 * copying (copying doesn't load it into memory), and removed again if it is over the limit.
 */
async function keepPickedFile(
  uri: string,
  name: string,
  source: { size?: number | null; base64?: string | null }
): Promise<{ uri: string } | { tooLarge: number }> {
  const kept = await persistPickedFile(uri, name, source);
  if (!source.size) {
    const { size } = await localFileInfo(kept);
    if (isTooLarge(size)) {
      await deleteLocalFiles([kept]);
      return { tooLarge: size! };
    }
  }
  return { uri: kept };
}

/** Any kind of file. Null when cancelled or when it failed (the person has been told). */
export async function pickDocuments(limit: number): Promise<PickResult | null> {
  try {
    const res = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
      multiple: true,
    });
    if (res.canceled || !res.assets || res.assets.length === 0) return null;

    const files: AttachmentInput[] = [];
    const skipped: TooLarge[] = [];
    let offered = 0;
    for (const doc of res.assets) {
      const name = doc.name || 'Untitled File';
      // Checked before anything is copied or read
      if (isTooLarge(doc.size)) {
        skipped.push({ name, size: doc.size! });
        continue;
      }
      offered += 1;
      if (files.length >= limit) continue;
      const kept = await keepPickedFile(doc.uri, name, { size: doc.size });
      if ('tooLarge' in kept) {
        offered -= 1;
        skipped.push({ name, size: kept.tooLarge });
        continue;
      }
      files.push({ uri: kept.uri, name, size: doc.size ?? null, mimeType: doc.mimeType ?? null });
    }
    noticeTooLarge(skipped);
    return files.length > 0 ? { files, offered } : null;
  } catch (err) {
    console.error('Document picker error:', err);
    Alert.alert('Error', 'Unable to pick the document.');
    return null;
  }
}

/** Photos and videos from the gallery. Null when cancelled, refused or failed. */
export async function pickMedia(limit: number): Promise<PickResult | null> {
  try {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Permission to access media library is required.');
      return null;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      // Anything lower re-encodes the image: on Android a GIF would lose its animation
      quality: 1,
      // Only a fallback, for when the picked file itself can't be copied
      base64: true,
      allowsMultipleSelection: true,
      selectionLimit: limit,
    });
    if (res.canceled || !res.assets || res.assets.length === 0) return null;

    const files: AttachmentInput[] = [];
    const skipped: TooLarge[] = [];
    let offered = 0;
    // One at a time, so the photos' data isn't all held in memory together
    for (const asset of res.assets) {
      const filename = asset.fileName || (asset.type === 'video' ? 'video.mp4' : 'image.jpg');
      if (isTooLarge(asset.fileSize)) {
        skipped.push({ name: filename, size: asset.fileSize! });
        continue;
      }
      offered += 1;
      if (files.length >= limit) continue;
      const kept = await keepPickedFile(asset.uri, filename, { size: asset.fileSize, base64: asset.base64 });
      if ('tooLarge' in kept) {
        offered -= 1;
        skipped.push({ name: filename, size: kept.tooLarge });
        continue;
      }
      files.push({
        uri: kept.uri,
        name: filename,
        size: asset.fileSize ?? null,
        mimeType: asset.mimeType ?? (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
      });
    }
    noticeTooLarge(skipped);
    return files.length > 0 ? { files, offered } : null;
  } catch (err) {
    console.error('Media picker error:', err);
    Alert.alert('Error', 'Unable to pick media.');
    return null;
  }
}

/** Tells the person when they chose more files than an item can hold. */
export function noticeIfTrimmed(result: PickResult, max: number) {
  if (result.offered > result.files.length) {
    Alert.alert('Too many files', `An item can hold up to ${max} files, so only the first ${result.files.length} were added.`);
  }
}
