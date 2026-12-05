import React, { useState } from 'react';
import { Modal, Pressable, Text, TouchableOpacity, View } from 'react-native';
import { ChevronDown, SlidersHorizontal } from 'lucide-react-native';
import { DISCOVER_CATEGORIES, DiscoverCategory } from '../../services/discover';

interface CategoryPickerButtonProps {
  selected: DiscoverCategory;
  onSelect: (category: DiscoverCategory) => void;
}

/** Shows the current Discover category; pressing it opens all the categories. */
export function CategoryPickerButton({ selected, onSelect }: CategoryPickerButtonProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const label = DISCOVER_CATEGORIES.find((c) => c.key === selected)?.label ?? 'All';

  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`Discover filter: ${label}`}
        className="self-start flex-row items-center gap-2 bg-indigo-600 px-4 py-2.5 rounded-full mb-4"
      >
        <SlidersHorizontal color="#FFFFFF" size={14} />
        <Text className="text-white text-xs font-semibold">{label}</Text>
        <ChevronDown color="#FFFFFF" size={14} />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <Pressable className="flex-1 bg-black/40 justify-end" onPress={close}>
          <Pressable
            className="bg-white dark:bg-slate-900 rounded-t-[28px] px-5 pt-5 pb-9"
            onPress={(e) => e.stopPropagation()}
          >
            <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest mb-4">
              DISCOVER FILTER
            </Text>
            {/* Wraps onto several lines, so every option is visible without scrolling */}
            <View className="flex-row flex-wrap gap-2.5">
              {DISCOVER_CATEGORIES.map((c) => {
                const isActive = selected === c.key;
                return (
                  <TouchableOpacity
                    key={c.key}
                    onPress={() => {
                      onSelect(c.key);
                      close();
                    }}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    className={`px-4 py-2.5 rounded-full ${isActive ? 'bg-indigo-600' : 'bg-indigo-50 dark:bg-indigo-950'}`}
                  >
                    <Text
                      className={`text-sm font-semibold ${isActive ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`}
                    >
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
