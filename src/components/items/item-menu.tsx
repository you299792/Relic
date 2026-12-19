import React, { useMemo, useState } from 'react';
import { Dimensions, ScrollView, View, Text, TouchableOpacity } from 'react-native';
import { Check, ChevronLeft, Eye, EyeOff, Folder, FolderInput, MoreVertical, Pencil, Trash2 } from 'lucide-react-native';
import { usePalette } from '../../hooks/usePalette';
import { useCollections } from '../../hooks/useCollections';
import { Collection } from '../../types/models';
import { BottomSheet } from '../ui/bottom-sheet';

interface ItemMenuProps {
  title: string;
  onEdit: () => void;
  onDelete: () => void | Promise<void>;
  /** The item's folder. Together with `onMoveToFolder`, this adds "Move to folder" to the menu. */
  folderId?: string | null;
  /** Called with the chosen folder's id, or null for "No folder". */
  onMoveToFolder?: (folderId: string | null) => void | Promise<void>;
  /** Whether the item is hidden now, which makes the entry read "Unhide". */
  hidden?: boolean;
  /** Adds "Hide" or "Unhide" to the menu. */
  onToggleHidden?: () => void | Promise<void>;
  className?: string;
  style?: object;
  iconColor?: string;
}

export function ItemMenu({
  title,
  onEdit,
  onDelete,
  folderId,
  onMoveToFolder,
  hidden,
  onToggleHidden,
  className = 'bg-white/90 dark:bg-slate-900/90 w-9 h-9 rounded-full items-center justify-center',
  style,
  iconColor,
}: ItemMenuProps) {
  const colors = usePalette();
  const menuIconColor = iconColor ?? colors.icon;
  const [visible, setVisible] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [choosingFolder, setChoosingFolder] = useState(false);

  // Closing leaves the content as it is while the sheet slides away; opening starts fresh
  const close = () => setVisible(false);

  return (
    <>
      <TouchableOpacity
        onPress={(e) => {
          e?.stopPropagation?.();
          setConfirming(false);
          setChoosingFolder(false);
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
            ) : choosingFolder && onMoveToFolder ? (
              <FolderList
                currentId={folderId ?? null}
                onBack={() => setChoosingFolder(false)}
                onSelect={async (id) => {
                  close();
                  if (id !== (folderId ?? null)) await onMoveToFolder(id);
                }}
              />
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
                {onMoveToFolder && (
                  <TouchableOpacity
                    onPress={() => setChoosingFolder(true)}
                    activeOpacity={0.7}
                    className="flex-row items-center gap-3 py-3.5"
                  >
                    <View className="bg-indigo-50 dark:bg-indigo-950 w-10 h-10 rounded-full items-center justify-center">
                      <FolderInput size={18} color="#4F46E5" />
                    </View>
                    <Text className="text-slate-800 dark:text-slate-100 text-base font-semibold">Move to folder</Text>
                  </TouchableOpacity>
                )}
                {onToggleHidden && (
                  <TouchableOpacity
                    onPress={async () => {
                      close();
                      await onToggleHidden();
                    }}
                    activeOpacity={0.7}
                    className="flex-row items-center gap-3 py-3.5"
                  >
                    <View className="bg-indigo-50 dark:bg-indigo-950 w-10 h-10 rounded-full items-center justify-center">
                      {hidden ? <Eye size={18} color="#4F46E5" /> : <EyeOff size={18} color="#4F46E5" />}
                    </View>
                    <Text className="text-slate-800 dark:text-slate-100 text-base font-semibold">
                      {hidden ? 'Unhide' : 'Hide'}
                    </Text>
                  </TouchableOpacity>
                )}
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

/** Folders as a flat list in tree order (a folder, then its subfolders), each with its nesting depth. */
function folderRows(folders: Collection[]): { folder: Collection; depth: number }[] {
  const ids = new Set(folders.map((f) => f.id));
  const byParent = new Map<string | null, Collection[]>();
  for (const folder of folders) {
    // A folder whose parent isn't in the list (deleted, say) is shown at the top level
    const key = folder.parentId && ids.has(folder.parentId) ? folder.parentId : null;
    byParent.set(key, [...(byParent.get(key) ?? []), folder]);
  }
  const rows: { folder: Collection; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (parent: string | null, depth: number) => {
    const children = (byParent.get(parent) ?? []).sort((a, b) => a.name.localeCompare(b.name));
    for (const folder of children) {
      if (seen.has(folder.id)) continue;
      seen.add(folder.id);
      rows.push({ folder, depth });
      walk(folder.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

/** The "Move to folder" view of the menu. Only mounted while the sheet is open. */
export function FolderList({
  currentId,
  onBack,
  onSelect,
}: {
  currentId?: string | null;
  onBack: () => void;
  onSelect: (folderId: string | null) => void;
}) {
  const { collections } = useCollections();
  const rows = useMemo(() => folderRows(collections), [collections]);
  // An item whose folder was deleted counts as having no folder
  const selectedId =
    currentId === undefined
      ? undefined
      : rows.some((r) => r.folder.id === currentId)
        ? currentId
        : null;

  return (
    <>
      <View className="flex-row items-center mb-2">
        <TouchableOpacity onPress={onBack} accessibilityLabel="Back" hitSlop={8} className="p-1.5 -ml-1.5 mr-1">
          <ChevronLeft size={20} color="#64748B" />
        </TouchableOpacity>
        <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest">
          MOVE TO FOLDER
        </Text>
      </View>
      <ScrollView
        style={{ maxHeight: Dimensions.get('window').height * 0.5 }}
        showsVerticalScrollIndicator={false}
      >
        <FolderOption label="No folder" selected={selectedId === null} onPress={() => onSelect(null)} />
        {rows.map(({ folder, depth }) => (
          <FolderOption
            key={folder.id}
            label={folder.name}
            color={folder.color}
            depth={depth}
            selected={folder.id === selectedId}
            onPress={() => onSelect(folder.id)}
          />
        ))}
        {rows.length === 0 && (
          <Text className="text-slate-500 dark:text-slate-400 text-sm text-center mt-4 mb-2">
            No folders yet. Create one from the Folders tab.
          </Text>
        )}
      </ScrollView>
    </>
  );
}

function FolderOption({
  label,
  color,
  depth = 0,
  selected,
  onPress,
}: {
  label: string;
  color?: string;
  depth?: number;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className="flex-row items-center gap-3 py-3"
      style={{ paddingLeft: depth * 20 }}
    >
      <View
        className="w-10 h-10 rounded-full items-center justify-center"
        style={{ backgroundColor: color ? `${color}1A` : '#F1F5F9' }}
      >
        <Folder size={18} color={color ?? '#64748B'} fill={color ?? 'transparent'} />
      </View>
      <Text className="flex-1 text-slate-800 dark:text-slate-100 text-base font-semibold" numberOfLines={1}>
        {label}
      </Text>
      {selected && <Check size={18} color="#4F46E5" />}
    </TouchableOpacity>
  );
}
