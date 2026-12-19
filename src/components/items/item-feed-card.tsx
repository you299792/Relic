import React, { useEffect, useState } from 'react';
import {
  Image,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import { Check, FileText, HardDrive, Image as ImageIcon, Link as LinkIcon, Video } from 'lucide-react-native';
import { formatSavedAt } from '../../utils/date';
import { getAttachments } from '../../utils/attachments';
import { isHidden } from '../../utils/hidden';
import type { Collection, RelicItem } from '../../types/models';
import { FileCountBadge } from './file-count-badge';
import { FolderBadge } from './folder-badge';
import { ItemMenu } from './item-menu';
import { RelationBadge } from './relation-badge';
import { Skeleton } from '../ui/skeleton';
import { VideoThumbnail } from './video-player';

type ViewMode = 'grid' | 'list';

interface ItemFeedCardProps {
  item: RelicItem;
  syncing: boolean;
  viewMode: ViewMode;
  selectionMode: boolean;
  selected: boolean;
  folder?: Collection;
  currentFolderId?: string;
  relationCount: number;
  shadow: ViewStyle;
  onPress: () => void;
  onPressIn: () => void;
  onLongPress: () => void;
  onEdit: () => void;
  onDelete: () => void | Promise<void>;
  onMoveToFolder: (folderId: string | null) => void | Promise<void>;
  onToggleHidden: () => void | Promise<void>;
}

const isVideoItem = (item: RelicItem) =>
  !!item.fileUri && (item.type === 'video' || !!item.mimeType?.startsWith('video'));

function renderItemIcon(item: RelicItem, size: number) {
  if (item.category === 'note' || item.type === 'note') {
    return <FileText color="#6366F1" size={size} />;
  }
  if (item.type === 'video' || item.mimeType?.startsWith('video')) {
    return <Video color="#6366F1" size={size} />;
  }
  if (item.category === 'file') {
    return <HardDrive color="#6366F1" size={size} />;
  }
  if (item.type === 'article') {
    return <FileText color="#6366F1" size={size} />;
  }
  if (item.type === 'image') {
    return <ImageIcon color="#6366F1" size={size} />;
  }
  return <LinkIcon color="#6366F1" size={size} />;
}

function MediaSlot({
  syncing,
  downloading,
  height,
  children,
}: {
  syncing: boolean;
  downloading: boolean;
  height: number;
  children: React.ReactNode;
}) {
  const [appearedDuringSync] = useState(syncing);
  const [held, setHeld] = useState(syncing);

  useEffect(() => {
    if (!appearedDuringSync) return;
    const timer = setTimeout(() => setHeld(false), 2000);
    return () => clearTimeout(timer);
  }, [appearedDuringSync]);

  return held || downloading ? <Skeleton style={{ height, borderRadius: 0 }} /> : <>{children}</>;
}

export function ItemFeedCard({
  item,
  syncing,
  viewMode,
  selectionMode,
  selected,
  folder,
  currentFolderId,
  relationCount,
  shadow,
  onPress,
  onPressIn,
  onLongPress,
  onEdit,
  onDelete,
  onMoveToFolder,
  onToggleHidden,
}: ItemFeedCardProps) {
  const isDownloading =
    syncing &&
    ((!!item.filePath && !item.fileUri) || (!!item.thumbnailPath && !item.image));
  const mediaHeight = (full: number) =>
    item.type === 'image' ||
    item.type === 'video' ||
    !!item.mimeType?.startsWith('image') ||
    !!item.mimeType?.startsWith('video') ||
    !!item.thumbnailPath
      ? full
      : 96;

  return (
    <TouchableOpacity
      onPress={onPress}
      onPressIn={onPressIn}
      onLongPress={onLongPress}
      activeOpacity={0.9}
      accessibilityRole={selectionMode ? 'checkbox' : 'button'}
      accessibilityState={selectionMode ? { checked: selected } : undefined}
      accessibilityLabel={selectionMode ? `${selected ? 'Deselect' : 'Select'} ${item.title}` : item.title}
      className={`relative bg-white dark:bg-slate-900 rounded-[24px] overflow-hidden ${
        viewMode === 'grid' ? 'mb-4' : 'mb-5'
      } ${selectionMode && selected ? 'border-2 border-indigo-500' : ''}`}
      style={shadow}
    >
      <MediaSlot syncing={syncing} downloading={isDownloading} height={mediaHeight(viewMode === 'grid' ? 192 : 224)}>
        {item.image && (
          <Image
            source={{ uri: item.image }}
            className={viewMode === 'grid'
              ? `w-full ${item.imgHeight && item.imgHeight !== 'h-0' ? item.imgHeight : 'h-48'}`
              : 'w-full h-56'}
            resizeMode="cover"
          />
        )}
        {!item.image && isVideoItem(item) && (
          <VideoThumbnail uri={item.fileUri!} className={viewMode === 'grid' ? 'h-48' : 'h-56'} />
        )}
      </MediaSlot>

      {selectionMode && (
        <View
          pointerEvents="none"
          className={`absolute right-3 top-3 h-7 w-7 rounded-lg border-2 items-center justify-center ${
            selected
              ? 'bg-indigo-600 border-indigo-600'
              : 'bg-white/90 dark:bg-slate-900/90 border-slate-300 dark:border-slate-500'
          }`}
          style={{ zIndex: 2 }}
        >
          {selected && <Check size={16} color="#FFFFFF" strokeWidth={3} />}
        </View>
      )}

      {viewMode === 'grid' ? (
        <View className="p-4">
          <View className="flex-row items-center gap-1.5 mb-2.5">
            <View className="bg-indigo-50 dark:bg-indigo-950 p-1.5 rounded-lg">
              {renderItemIcon(item, 12)}
            </View>
            <Text className="text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-widest flex-1" numberOfLines={1}>
              {item.source || item.category}
            </Text>
            {!selectionMode && (
              <ItemMenu
                title={item.title}
                onEdit={onEdit}
                onDelete={onDelete}
                folderId={item.collectionId}
                onMoveToFolder={onMoveToFolder}
                hidden={isHidden(item)}
                onToggleHidden={onToggleHidden}
                className="w-7 h-7 rounded-full items-center justify-center"
              />
            )}
          </View>
          <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mb-2 leading-snug" numberOfLines={2}>
            {item.title}
          </Text>
          {item.note ? (
            <Text className="text-slate-500 dark:text-slate-400 text-xs leading-relaxed mb-3" numberOfLines={3}>
              {`"${item.note}"`}
            </Text>
          ) : null}
          <View className="flex-row flex-wrap items-center gap-1.5">
            <FolderBadge folder={item.collectionId === currentFolderId ? undefined : folder} />
            {item.tags && item.tags.length > 0 && (
              <View className="bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">
                <Text className="text-slate-600 dark:text-slate-300 text-[10px] font-semibold tracking-wide">
                  #{item.tags[0]}
                </Text>
              </View>
            )}
            <FileCountBadge count={getAttachments(item).length} />
            <RelationBadge count={relationCount} />
          </View>
        </View>
      ) : (
        <View className="p-5">
          <View className="flex-row justify-between items-center mb-3">
            <View className="flex-row items-center gap-2">
              <View className="bg-indigo-50 dark:bg-indigo-950 p-2 rounded-lg">
                {renderItemIcon(item, 14)}
              </View>
              <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-widest">
                {item.source || item.category}
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Text className="text-slate-400 dark:text-slate-500 text-xs font-medium">
                {formatSavedAt(item.createdAt, item.savedAt)}
              </Text>
              {!selectionMode && (
                <ItemMenu
                  title={item.title}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  folderId={item.collectionId}
                  onMoveToFolder={onMoveToFolder}
                  hidden={isHidden(item)}
                  onToggleHidden={onToggleHidden}
                  className="w-8 h-8 rounded-full items-center justify-center"
                />
              )}
            </View>
          </View>
          <Text className="text-slate-800 dark:text-slate-100 text-xl font-bold mb-2.5 leading-tight">
            {item.title}
          </Text>
          {item.note ? (
            <View className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl mb-4">
              <Text className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed">
                {`"${item.note}"`}
              </Text>
            </View>
          ) : null}
          <View className="flex-row flex-wrap items-center gap-2">
            <FolderBadge folder={item.collectionId === currentFolderId ? undefined : folder} />
            {item.tags?.map((tag, index) => (
              <View key={index} className="bg-indigo-50/80 dark:bg-indigo-950/80 px-2.5 py-1 rounded-md">
                <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-semibold">#{tag}</Text>
              </View>
            ))}
            <FileCountBadge count={getAttachments(item).length} showLabel />
            <RelationBadge count={relationCount} showLabel />
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
}
