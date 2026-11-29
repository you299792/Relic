import React from 'react';
import { Image, LayoutChangeEvent, Text, TouchableOpacity, View } from 'react-native';
import { Maximize2, X } from 'lucide-react-native';
import { GraphNode } from '../../utils/graph';
import { getTypeMeta } from '../items/type-meta';

const MAX_TAGS = 3;

const cardShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.18,
  shadowRadius: 20,
  elevation: 8,
};

interface NodeDetailsCardProps {
  node: GraphNode;
  onClose: () => void;
  onShowDetails: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
}

/** Small summary of the tapped node, shown over the bottom of the graph. */
export function NodeDetailsCard({ node, onClose, onShowDetails, onLayout }: NodeDetailsCardProps) {
  const { item, degree } = node;
  const { Icon, label } = getTypeMeta(item);
  const tags = item.tags ?? [];
  const hiddenTags = tags.length - MAX_TAGS;

  return (
    <View
      onLayout={onLayout}
      className="absolute left-3 right-3 bottom-3 bg-white rounded-[24px] p-4"
      style={cardShadow}
    >
      <View className="flex-row items-start gap-3">
        {item.image ? (
          <Image source={{ uri: item.image }} className="w-14 h-14 rounded-2xl bg-slate-200" />
        ) : (
          <View className="w-14 h-14 rounded-2xl bg-indigo-50 items-center justify-center">
            <Icon size={22} color="#6366F1" />
          </View>
        )}
        <View className="flex-1">
          <Text className="text-slate-900 text-base font-bold leading-snug" numberOfLines={2}>
            {item.title}
          </Text>
          <Text className="text-slate-500 text-xs font-medium mt-1" numberOfLines={1}>
            {label}
            {item.source ? ` · ${item.source}` : ''}
          </Text>
          <Text className="text-emerald-700 text-xs font-bold mt-1">
            {degree} {degree === 1 ? 'relationship' : 'relationships'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close details"
          hitSlop={8}
          className="p-1.5 bg-slate-100 rounded-full"
        >
          <X size={16} color="#64748B" />
        </TouchableOpacity>
      </View>

      {tags.length > 0 && (
        <View className="flex-row flex-wrap gap-1.5 mt-3">
          {tags.slice(0, MAX_TAGS).map((tag, index) => (
            <View key={index} className="bg-indigo-50 px-2.5 py-1 rounded-md">
              <Text className="text-indigo-700 text-xs font-semibold">#{tag}</Text>
            </View>
          ))}
          {hiddenTags > 0 && (
            <View className="bg-slate-100 px-2.5 py-1 rounded-md">
              <Text className="text-slate-600 text-xs font-semibold">+{hiddenTags}</Text>
            </View>
          )}
        </View>
      )}

      <TouchableOpacity
        onPress={onShowDetails}
        activeOpacity={0.85}
        accessibilityRole="button"
        className="flex-row items-center justify-center gap-2 bg-indigo-600 rounded-2xl py-3.5 mt-3.5"
      >
        <Maximize2 size={15} color="#FFFFFF" />
        <Text className="text-white text-sm font-bold">Show all details</Text>
      </TouchableOpacity>
    </View>
  );
}
