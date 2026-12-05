import React from 'react';
import { View, Text } from 'react-native';
import { Folder } from 'lucide-react-native';
import { Collection } from '../../types/models';

interface FolderBadgeProps {
  /** The item's folder. Renders nothing when the item isn't in one. */
  folder?: Collection;
  /** Slightly bigger, for the item screen. */
  large?: boolean;
}

/** Which folder an item belongs to, tinted with the folder's color. */
export function FolderBadge({ folder, large }: FolderBadgeProps) {
  if (!folder) return null;
  return (
    <View
      accessible
      accessibilityLabel={`In folder ${folder.name}`}
      className={`flex-row items-center self-start max-w-full ${
        large ? 'gap-1.5 px-2.5 py-1.5 rounded-lg' : 'gap-1 px-2 py-1 rounded-md'
      }`}
      // The last two digits make the color mostly transparent
      style={{ backgroundColor: `${folder.color}1A` }}
    >
      <Folder size={large ? 13 : 11} color={folder.color} fill={folder.color} />
      <Text
        className={`text-slate-700 dark:text-slate-200 font-bold flex-shrink ${large ? 'text-xs' : 'text-[10px]'}`}
        numberOfLines={1}
      >
        {folder.name}
      </Text>
    </View>
  );
}
