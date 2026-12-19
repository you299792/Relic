import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Eye, EyeOff, FolderInput, Trash2 } from 'lucide-react-native';
import { BottomSheet } from '../ui/bottom-sheet';
import { FolderList } from './item-menu';

interface ItemFeedSelectionControlsProps {
  visible: boolean;
  moveVisible: boolean;
  selectedCount: number;
  busy: boolean;
  allSelectedHidden: boolean;
  notice: string | null;
  canUndo: boolean;
  shadowColor: string;
  iconColor: string;
  onMoveVisibleChange: (visible: boolean) => void;
  onMove: (collectionId: string | null) => void | Promise<void>;
  onHide: () => void;
  onDelete: () => void;
  onUndo: () => void;
}

export function ItemFeedSelectionControls({
  visible,
  moveVisible,
  selectedCount,
  busy,
  allSelectedHidden,
  notice,
  canUndo,
  shadowColor,
  iconColor,
  onMoveVisibleChange,
  onMove,
  onHide,
  onDelete,
  onUndo,
}: ItemFeedSelectionControlsProps) {
  const bottomInset = useSafeAreaInsets().bottom;

  return (
    <>
      <BottomSheet visible={moveVisible} onClose={() => onMoveVisibleChange(false)}>
        <FolderList
          onBack={() => onMoveVisibleChange(false)}
          onSelect={onMove}
        />
      </BottomSheet>

      {visible && (
        <View
          className="absolute left-4 right-4 rounded-2xl bg-white dark:bg-slate-900 p-2"
          style={{
            bottom: 108 + bottomInset,
            shadowColor,
            shadowOffset: { width: 0, height: 5 },
            shadowOpacity: 0.14,
            shadowRadius: 12,
            elevation: 8,
          }}
        >
          <View className="flex-row gap-2">
            <TouchableOpacity
              onPress={() => onMoveVisibleChange(true)}
              disabled={busy || selectedCount === 0}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-3 disabled:opacity-40"
            >
              <FolderInput size={16} color="#FFFFFF" />
              <Text className="text-white text-xs font-bold">Move</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onHide}
              disabled={busy || selectedCount === 0}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 py-3 disabled:opacity-40"
            >
              {allSelectedHidden ? (
                <Eye size={16} color={iconColor} />
              ) : (
                <EyeOff size={16} color={iconColor} />
              )}
              <Text className="text-slate-700 dark:text-slate-200 text-xs font-bold">
                {allSelectedHidden ? 'Unhide' : 'Hide'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onDelete}
              disabled={busy || selectedCount === 0}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-red-50 dark:bg-red-950 py-3 disabled:opacity-40"
            >
              <Trash2 size={16} color="#EF4444" />
              <Text className="text-red-500 dark:text-red-400 text-xs font-bold">Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {notice && !visible && (
        <View
          className="absolute left-4 right-4"
          style={{ bottom: 184 + bottomInset }}
          accessibilityLiveRegion="polite"
        >
          <View className="flex-row items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3">
            <Check size={17} color="#FFFFFF" strokeWidth={3} />
            <Text className="flex-1 text-sm font-semibold text-white" numberOfLines={2}>
              {notice}
            </Text>
            {canUndo && (
              <TouchableOpacity
                onPress={onUndo}
                accessibilityRole="button"
                accessibilityLabel="Undo bulk action"
                className="rounded-lg bg-white/15 px-3 py-2"
              >
                <Text className="text-white text-sm font-extrabold">Undo</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}
    </>
  );
}
