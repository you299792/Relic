import React from 'react';
import { View, Text, useColorScheme } from 'react-native';
import { Waypoints } from 'lucide-react-native';

interface RelationBadgeProps {
  count: number;
  /** Adds the word "related" after the number, for wider cards. */
  showLabel?: boolean;
}

/** How many items a card is linked to. Renders nothing when there are none. */
export function RelationBadge({ count, showLabel }: RelationBadgeProps) {
  const dark = useColorScheme() === 'dark';
  if (count === 0) return null;
  return (
    <View
      accessible
      accessibilityLabel={`${count} related ${count === 1 ? 'item' : 'items'}`}
      className="flex-row items-center gap-1 bg-emerald-50 dark:bg-emerald-950 px-2 py-1 rounded-md"
    >
      <Waypoints size={11} color={dark ? '#6EE7B7' : '#047857'} />
      <Text className="text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
        {showLabel ? `${count} related` : count}
      </Text>
    </View>
  );
}
