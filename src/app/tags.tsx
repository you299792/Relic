import React, { useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Check, Pencil, Tag as TagIcon, Trash2, X } from 'lucide-react-native';
import { InfoScreen, softShadow } from '../components/ui/info-screen';
import { useItems } from '../hooks/useItems';
import { deleteTag, normalizeTag, renameTag } from '../services/tags';
import { confirmDestructive } from '../utils/confirm';
import { usePalette } from '../hooks/usePalette';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export default function TagsScreen() {
  const colors = usePalette();
  const { items } = useItems();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  // Every tag in use, with how many items have it
  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    items.forEach((item) =>
      item.tags?.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1))
    );
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [items]);

  const startEdit = (tag: string) => {
    setEditing(tag);
    setDraft(tag);
  };

  const cancelEdit = () => setEditing(null);

  const saveEdit = async (tag: string) => {
    const next = normalizeTag(draft);
    setEditing(null);
    if (!next || next === tag) return;
    const exists = tags.some(([name]) => name === next);
    if (!exists) return void renameTag(tag, next);
    confirmDestructive(
      'Merge tags?',
      `“${next}” already exists. Items tagged “${tag}” will be tagged “${next}” instead.`,
      'Merge',
      () => void renameTag(tag, next)
    );
  };

  const confirmDelete = (tag: string, count: number) =>
    confirmDestructive(
      `Delete “${tag}”?`,
      `It will be removed from ${plural(count, 'item')}. The items themselves are kept.`,
      'Delete',
      () => void deleteTag(tag)
    );

  return (
    <InfoScreen
      title="Manage Tags"
      subtitle={tags.length > 0 ? plural(tags.length, 'tag') : 'Rename or delete tags'}
    >
      {tags.length === 0 ? (
        <View className="items-center justify-center px-10 mt-24">
          <View className="bg-white dark:bg-slate-900 p-6 rounded-full mb-5" style={softShadow}>
            <TagIcon color={colors.outlineStrong} size={36} />
          </View>
          <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mb-1">No tags yet</Text>
          <Text className="text-slate-500 dark:text-slate-400 text-xs text-center">
            Tags you add to items show up here, where you can rename or delete them.
          </Text>
        </View>
      ) : (
        <View className="bg-white dark:bg-slate-900 rounded-[24px] overflow-hidden" style={softShadow}>
          {tags.map(([tag, count], index) => (
            <View
              key={tag}
              className={`flex-row items-center py-3.5 px-5 gap-3 ${index === tags.length - 1 ? '' : 'border-b border-slate-100 dark:border-slate-800'}`}
            >
              {editing === tag ? (
                <>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    autoFocus
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={() => void saveEdit(tag)}
                    accessibilityLabel={`New name for ${tag}`}
                    className="flex-1 bg-slate-50 dark:bg-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-100 text-[15px]"
                  />
                  <TouchableOpacity
                    onPress={() => void saveEdit(tag)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Save"
                  >
                    <Check size={20} color="#10B981" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={cancelEdit}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel"
                  >
                    <X size={20} color="#94A3B8" />
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <View className="flex-1">
                    <Text className="text-slate-800 dark:text-slate-100 font-semibold text-[15px]" numberOfLines={1}>
                      #{tag}
                    </Text>
                    <Text className="text-slate-400 dark:text-slate-500 text-xs mt-0.5">{plural(count, 'item')}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => startEdit(tag)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Rename ${tag}`}
                  >
                    <Pencil size={18} color="#6366F1" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => confirmDelete(tag, count)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${tag}`}
                  >
                    <Trash2 size={18} color="#EF4444" />
                  </TouchableOpacity>
                </>
              )}
            </View>
          ))}
        </View>
      )}
    </InfoScreen>
  );
}
