import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Modal,
  Pressable,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Search as SearchIcon, X } from 'lucide-react-native';
import { RelicItem } from '../../types/models';
import { getTypeMeta } from './type-meta';

/** Tags that only repeat the category (the default for untagged items). */
const CATEGORY_TAGS = new Set(['link', 'note', 'file']);

interface LinkPickerModalProps {
  visible: boolean;
  item: RelicItem;
  /** Items that can be linked: not this item, not already linked. */
  candidates: RelicItem[];
  onClose: () => void;
  onSelect: (item: RelicItem) => void;
}

export function LinkPickerModal(props: LinkPickerModalProps) {
  // Remount the sheet every time it opens so the search starts empty
  return (
    <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onClose}>
      {props.visible && <Sheet {...props} />}
    </Modal>
  );
}

function Sheet({ item, candidates, onClose, onSelect }: LinkPickerModalProps) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase().replace(/^#/, '');

  const ownTags = new Set(item.tags?.filter((t) => !CATEGORY_TAGS.has(t)));
  const sharedTags = (other: RelicItem) => (other.tags ?? []).filter((t) => ownTags.has(t));

  // Items sharing more tags come first; otherwise the existing order is kept
  const results = candidates
    .filter(
      (c) =>
        !needle ||
        c.title.toLowerCase().includes(needle) ||
        c.tags?.some((t) => t.toLowerCase().includes(needle))
    )
    .sort((a, b) => sharedTags(b).length - sharedTags(a).length);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
      <Pressable className="flex-1 bg-black/40 justify-end" onPress={onClose}>
        <Pressable
          className="bg-white dark:bg-slate-900 rounded-t-[28px] px-5 pt-5 pb-9 h-[75%]"
          onPress={(e) => e.stopPropagation()}
        >
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest">
              ADD RELATED ITEM
            </Text>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close" className="p-1.5">
              <X size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          <View className="flex-row items-center gap-2.5 bg-slate-100 dark:bg-slate-800 rounded-2xl px-4 mb-3">
            <SearchIcon size={16} color="#64748B" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search titles and tags..."
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              autoCorrect={false}
              className="flex-1 py-3.5 text-[15px] text-slate-800 dark:text-slate-100"
            />
          </View>

          <FlatList
            data={results}
            keyExtractor={(c) => c.id}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <Text className="text-slate-500 dark:text-slate-400 text-sm text-center mt-8">
                {needle ? 'No matching items.' : 'There are no other items to link.'}
              </Text>
            }
            renderItem={({ item: candidate }) => {
              const { Icon, label } = getTypeMeta(candidate);
              const shared = sharedTags(candidate);
              return (
                <TouchableOpacity
                  onPress={() => onSelect(candidate)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  className="flex-row items-center gap-3 py-3 border-b border-slate-100 dark:border-slate-800"
                >
                  <View className="bg-indigo-50 dark:bg-indigo-950 p-2.5 rounded-xl">
                    <Icon size={18} color="#6366F1" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-slate-800 dark:text-slate-100 text-sm font-bold" numberOfLines={1}>
                      {candidate.title}
                    </Text>
                    <Text className="text-slate-400 dark:text-slate-500 text-xs mt-0.5" numberOfLines={1}>
                      {shared.length > 0
                        ? shared.map((t) => `#${t}`).join(' ')
                        : candidate.source || label}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  );
}
