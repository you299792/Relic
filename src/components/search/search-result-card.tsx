import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { EyeOff, Folder } from 'lucide-react-native';
import { getTypeMeta } from '../items/type-meta';
import { RelicItem } from '../../types/models';
import { isHidden } from '../../utils/hidden';

interface SearchResultCardProps {
  item: RelicItem;
  folderName?: string;
  onPress: () => void;
}

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 20,
  elevation: 4,
};

export function SearchResultCard({ item, folderName, onPress }: SearchResultCardProps) {
  const { Icon, label } = getTypeMeta(item);

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="button"
      className="bg-white dark:bg-slate-900 rounded-3xl p-4 mb-3 flex-row items-start"
      style={softShadow}
    >
      {item.image ? (
        <Image source={{ uri: item.image }} className="w-12 h-12 rounded-2xl mr-3.5" resizeMode="cover" />
      ) : (
        <View className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950 items-center justify-center mr-3.5">
          <Icon color="#6366F1" size={20} />
        </View>
      )}

      <View className="flex-1">
        <Text className="text-slate-800 dark:text-slate-100 font-bold text-base leading-snug" numberOfLines={1}>
          {item.title}
        </Text>
        {item.note ? (
          <Text className="text-slate-500 dark:text-slate-400 text-xs leading-relaxed mt-1" numberOfLines={2}>
            {item.note}
          </Text>
        ) : null}
        <View className="flex-row items-center gap-2 mt-2">
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium flex-shrink" numberOfLines={1}>
            {item.source || label}
          </Text>
          {folderName ? (
            <View className="flex-row items-center gap-1 flex-shrink">
              <Folder color="#94A3B8" size={12} />
              <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium flex-shrink" numberOfLines={1}>
                {folderName}
              </Text>
            </View>
          ) : null}
          {isHidden(item) && (
            <View className="flex-row items-center gap-1">
              <EyeOff color="#94A3B8" size={12} />
              <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Hidden</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}
