import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Plus, X } from 'lucide-react-native';
import { RelicItem } from '../../types/models';
import { getTypeMeta } from './type-meta';

interface RelatedItemsProps {
  items: RelicItem[];
  onOpen: (item: RelicItem) => void;
  onRemove: (item: RelicItem) => void;
  onAdd: () => void;
}

export function RelatedItems({ items, onOpen, onRemove, onAdd }: RelatedItemsProps) {
  return (
    <View className="mt-5">
      <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest mb-2.5">
        RELATED ITEMS
      </Text>

      {items.map((item) => {
        const { Icon, label } = getTypeMeta(item);
        return (
          <View
            key={item.id}
            className="flex-row items-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 mb-2"
          >
            <TouchableOpacity
              onPress={() => onOpen(item)}
              activeOpacity={0.7}
              accessibilityRole="button"
              className="flex-1 flex-row items-center gap-3 p-3.5"
            >
              <View className="bg-indigo-50 dark:bg-indigo-950 p-2.5 rounded-xl">
                <Icon size={18} color="#6366F1" />
              </View>
              <View className="flex-1">
                <Text className="text-slate-800 dark:text-slate-100 text-sm font-bold" numberOfLines={1}>
                  {item.title}
                </Text>
                <Text className="text-slate-400 dark:text-slate-500 text-xs mt-0.5" numberOfLines={1}>
                  {item.source || label}
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onRemove(item)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Unlink ${item.title}`}
              className="p-3.5"
            >
              <X size={16} color="#94A3B8" />
            </TouchableOpacity>
          </View>
        );
      })}

      <TouchableOpacity
        onPress={onAdd}
        activeOpacity={0.8}
        accessibilityRole="button"
        className="flex-row items-center justify-center gap-2 bg-indigo-50 dark:bg-indigo-950 rounded-2xl p-3.5"
      >
        <Plus size={16} color="#4F46E5" />
        <Text className="text-indigo-700 dark:text-indigo-300 text-[13px] font-semibold">Add related item</Text>
      </TouchableOpacity>
    </View>
  );
}
