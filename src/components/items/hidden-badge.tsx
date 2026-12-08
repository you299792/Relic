import React from 'react';
import { View, Text } from 'react-native';
import { EyeOff } from 'lucide-react-native';

/** Says that an item is hidden, where hidden items still show up. */
export function HiddenBadge() {
  return (
    <View className="flex-row items-center self-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
      <EyeOff size={13} color="#64748B" />
      <Text className="text-slate-600 dark:text-slate-300 text-xs font-bold">Hidden</Text>
    </View>
  );
}
