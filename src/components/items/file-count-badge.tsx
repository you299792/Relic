import React from 'react';
import { View, Text, useColorScheme } from 'react-native';
import { Paperclip } from 'lucide-react-native';

interface FileCountBadgeProps {
  count: number;
  /** Adds the word "files" after the number, for wider cards. */
  showLabel?: boolean;
}

/** How many files an item holds. Renders nothing for one file or none, since that needs no pointing out. */
export function FileCountBadge({ count, showLabel }: FileCountBadgeProps) {
  const dark = useColorScheme() === 'dark';
  if (count < 2) return null;
  return (
    <View
      accessible
      accessibilityLabel={`${count} files`}
      className="flex-row items-center gap-1 bg-sky-50 dark:bg-sky-950 px-2 py-1 rounded-md"
    >
      <Paperclip size={11} color={dark ? '#7DD3FC' : '#0369A1'} />
      <Text className="text-sky-700 dark:text-sky-300 text-[10px] font-bold">
        {showLabel ? `${count} files` : count}
      </Text>
    </View>
  );
}
