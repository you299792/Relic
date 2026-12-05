import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight, Folder, LucideIcon, Trash2 } from 'lucide-react-native';
import { RETENTION_DAYS } from '../../utils/trash';
import { usePalette } from '../../hooks/usePalette';
import { BottomSheet } from '../ui/bottom-sheet';

interface DeleteFolderModalProps {
  visible: boolean;
  folderName: string;
  subfolderCount: number;
  /** Items in the folder and in its subfolders. */
  itemCount: number;
  onClose: () => void;
  onConfirm: (withItems: boolean) => void;
}

/**
 * First asks what to delete (the folder alone, or its items too), then asks
 * "Are you sure?". With no items there is nothing to choose, so it only confirms.
 */
export function DeleteFolderModal(props: DeleteFolderModalProps) {
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose}>
      {/* The sheet only mounts its content while open, so it always starts at the first step */}
      <Sheet {...props} />
    </BottomSheet>
  );
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function Sheet({
  folderName,
  subfolderCount,
  itemCount,
  onClose,
  onConfirm,
}: DeleteFolderModalProps) {
  const hasItems = itemCount > 0;
  /** What was picked in the first step; null while still choosing. */
  const [withItems, setWithItems] = useState<boolean | null>(hasItems ? null : false);

  const folders =
    subfolderCount > 0
      ? `“${folderName}” and its ${plural(subfolderCount, 'subfolder')}`
      : `“${folderName}”`;

  const summary = () => {
    if (!hasItems) return `${folders} will move to Recently Deleted.`;
    if (withItems) {
      return `${folders} and ${plural(itemCount, 'item')} will move to Recently Deleted.`;
    }
    return `${folders} will move to Recently Deleted. ${plural(itemCount, 'item')} will stay on Home.`;
  };

  return (
    <>
        {withItems === null ? (
          <>
            <Text className="text-slate-900 dark:text-slate-50 text-lg font-extrabold mb-1.5">Delete folder?</Text>
            <Text className="text-slate-500 dark:text-slate-400 text-sm mb-4">
              {folders} contains {plural(itemCount, 'item')}. What should be deleted?
            </Text>
            <Choice
              icon={Folder}
              title="Folder only"
              detail="Items are kept and stay on Home"
              onPress={() => setWithItems(false)}
            />
            <Choice
              icon={Trash2}
              title="Folder and its items"
              detail="Files, links and notes inside are deleted too"
              destructive
              onPress={() => setWithItems(true)}
            />
            <TouchableOpacity
              onPress={onClose}
              activeOpacity={0.8}
              accessibilityRole="button"
              className="bg-slate-100 dark:bg-slate-800 py-3.5 rounded-2xl items-center mt-1"
            >
              <Text className="text-slate-700 dark:text-slate-200 font-bold">Cancel</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text className="text-slate-900 dark:text-slate-50 text-lg font-extrabold mb-1.5">Are you sure?</Text>
            <Text className="text-slate-500 dark:text-slate-400 text-sm mb-1.5">{summary()}</Text>
            <Text className="text-slate-400 dark:text-slate-500 text-xs mb-5">
              You can restore it for {RETENTION_DAYS} days.
            </Text>
            <View className="flex-row gap-3">
              <TouchableOpacity
                // Goes back to the choice, if there was one
                onPress={() => (hasItems ? setWithItems(null) : onClose())}
                activeOpacity={0.8}
                accessibilityRole="button"
                className="flex-1 bg-slate-100 dark:bg-slate-800 py-3.5 rounded-2xl items-center"
              >
                <Text className="text-slate-700 dark:text-slate-200 font-bold">{hasItems ? 'Back' : 'Cancel'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onConfirm(withItems)}
                activeOpacity={0.8}
                accessibilityRole="button"
                className="flex-1 bg-red-500 py-3.5 rounded-2xl items-center"
              >
                <Text className="text-white font-bold">Delete</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
    </>
  );
}

interface ChoiceProps {
  icon: LucideIcon;
  title: string;
  detail: string;
  destructive?: boolean;
  onPress: () => void;
}

function Choice({ icon: Icon, title, detail, destructive, onPress }: ChoiceProps) {
  const colors = usePalette();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      className="flex-row items-center gap-3 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 mb-3"
    >
      <View
        className={`w-10 h-10 rounded-full items-center justify-center ${destructive ? 'bg-red-50 dark:bg-red-950' : 'bg-indigo-50 dark:bg-indigo-950'}`}
      >
        <Icon size={18} color={destructive ? '#EF4444' : '#4F46E5'} />
      </View>
      <View className="flex-1">
        <Text
          className={`text-base font-bold ${destructive ? 'text-red-500 dark:text-red-400' : 'text-slate-800 dark:text-slate-100'}`}
        >
          {title}
        </Text>
        <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">{detail}</Text>
      </View>
      <ChevronRight size={18} color={colors.outlineStrong} />
    </TouchableOpacity>
  );
}
