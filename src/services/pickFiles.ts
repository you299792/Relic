/** Opens the system pickers for files and for photos and videos, and keeps a copy of what was chosen in the app. */
import { Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { persistPickedFile } from './fileSystem';
import type { AttachmentInput } from '../utils/attachments';

export interface PickResult {
  /** What was kept, at most `limit` files. */
  files: AttachmentInput[];
  /** How many the person chose, so the caller can say when some didn't fit. */
  offered: number;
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
    for (const doc of res.assets.slice(0, limit)) {
      const name = doc.name || 'Untitled File';
      files.push({
        uri: await persistPickedFile(doc.uri, name, { size: doc.size }),
        name,
        size: doc.size ?? null,
        mimeType: doc.mimeType ?? null,
      });
    }
    return { files, offered: res.assets.length };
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
      quality: 0.9,
      base64: true,
      allowsMultipleSelection: true,
      selectionLimit: limit,
    });
    if (res.canceled || !res.assets || res.assets.length === 0) return null;

    const files: AttachmentInput[] = [];
    // One at a time, so the photos' data isn't all held in memory together
    for (const asset of res.assets.slice(0, limit)) {
      const filename = asset.fileName || (asset.type === 'video' ? 'video.mp4' : 'image.jpg');
      files.push({
        uri: await persistPickedFile(asset.uri, filename, { size: asset.fileSize, base64: asset.base64 }),
        name: filename,
        size: asset.fileSize ?? null,
        mimeType: asset.mimeType ?? (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
      });
    }
    return { files, offered: res.assets.length };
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
