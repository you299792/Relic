import { FileText, HardDrive, ImageIcon, Link as LinkIcon, Video } from 'lucide-react-native';
import { RelicItem } from '../../types/models';

/** Icon and label for an item's kind. */
export function getTypeMeta(item: RelicItem) {
  if (item.category === 'note' || item.type === 'note') {
    return { Icon: FileText, label: 'Note' };
  }
  if (item.type === 'video' || item.mimeType?.startsWith('video')) {
    return { Icon: Video, label: 'Video' };
  }
  if (item.category === 'file') {
    return { Icon: HardDrive, label: 'File' };
  }
  if (item.type === 'image') {
    return { Icon: ImageIcon, label: 'Image' };
  }
  return { Icon: LinkIcon, label: 'Link' };
}
