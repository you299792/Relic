import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MoreVertical, Pencil, Trash2 } from 'lucide-react-native';
import { usePalette } from '../../hooks/usePalette';
import { BottomSheet } from '../ui/bottom-sheet';

interface ItemMenuProps {
  title: string;
  onEdit: () => void;
  onDelete: () => void | Promise<void>;
  className?: string;
  style?: object;
  iconColor?: string;
}

export function ItemMenu({
  title,
  onEdit,
  onDelete,
  className = 'bg-white/90 dark:bg-slate-900/90 w-9 h-9 rounded-full items-center justify-center',
  style,
  iconColor,
}: ItemMenuProps) {
  const colors = usePalette();
  const menuIconColor = iconColor ?? colors.icon;
  const [visible, setVisible] = useState(false);
  const [confirming, setConfirming] = useState(false);

  // Closing leaves the content as it is while the sheet slides away; opening starts fresh
  const close = () => setVisible(false);

  return (
    <>
      <TouchableOpacity
        onPress={(e) => {
          e?.stopPropagation?.();
          setConfirming(false);
          setVisible(true);
        }}
        hitSlop={8}
        activeOpacity={0.7}
        className={className}
        style={style}
        accessibilityLabel="Item options"
      >
        <MoreVertical size={18} color={menuIconColor} />
      </TouchableOpacity>

      <BottomSheet visible={visible} onClose={close}>
            {confirming ? (
              <>
                <Text className="text-slate-900 dark:text-slate-50 text-lg font-extrabold mb-1.5">Delete item?</Text>
                <Text className="text-slate-500 dark:text-slate-400 text-sm mb-5" numberOfLines={2}>
                  {`"${title}" will move to Recently Deleted. You can restore it for 30 days.`}
                </Text>
                <View className="flex-row gap-3">
                  <TouchableOpacity
                    onPress={() => setConfirming(false)}
                    activeOpacity={0.8}
                    className="flex-1 bg-slate-100 dark:bg-slate-800 py-3.5 rounded-2xl items-center"
                  >
                    <Text className="text-slate-700 dark:text-slate-200 font-bold">Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => {
                      close();
                      await onDelete();
                    }}
                    activeOpacity={0.8}
                    className="flex-1 bg-red-500 py-3.5 rounded-2xl items-center"
                  >
                    <Text className="text-white font-bold">Delete</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <>
                <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest mb-3" numberOfLines={1}>
                  {title.toUpperCase()}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    close();
                    onEdit();
                  }}
                  activeOpacity={0.7}
                  className="flex-row items-center gap-3 py-3.5"
                >
                  <View className="bg-indigo-50 dark:bg-indigo-950 w-10 h-10 rounded-full items-center justify-center">
                    <Pencil size={18} color="#4F46E5" />
                  </View>
                  <Text className="text-slate-800 dark:text-slate-100 text-base font-semibold">Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setConfirming(true)}
                  activeOpacity={0.7}
                  className="flex-row items-center gap-3 py-3.5"
                >
                  <View className="bg-red-50 dark:bg-red-950 w-10 h-10 rounded-full items-center justify-center">
                    <Trash2 size={18} color="#EF4444" />
                  </View>
                  <Text className="text-red-500 dark:text-red-400 text-base font-semibold">Delete</Text>
                </TouchableOpacity>
              </>
            )}
      </BottomSheet>
    </>
  );
}
