import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  FadeOutDown,
  useAnimatedStyle,
  useReducedMotion,
  withTiming,
} from 'react-native-reanimated';
import { Check, Eye, EyeOff, FolderInput, Trash2, X } from 'lucide-react-native';
import { BottomSheet } from '../ui/bottom-sheet';
import { tabBarHidden } from '../../hooks/use-tab-bar-scroll';
import { FolderList } from './item-menu';

const ACTION_BAR_DROP = 72;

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
  onCancelSelection: () => void;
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
  onCancelSelection,
  onHide,
  onDelete,
  onUndo,
}: ItemFeedSelectionControlsProps) {
  const bottomInset = useSafeAreaInsets().bottom;
  const reduceMotion = useReducedMotion();
  const followsTabBar = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: withTiming(tabBarHidden.value * ACTION_BAR_DROP, {
          duration: reduceMotion ? 0 : 220,
          easing: Easing.out(Easing.quad),
        }),
      },
    ],
  }));

  return (
    <>
      <BottomSheet visible={moveVisible} onClose={() => onMoveVisibleChange(false)}>
        <FolderList
          onBack={() => onMoveVisibleChange(false)}
          onSelect={onMove}
        />
      </BottomSheet>

      {visible && (
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.duration(180)}
          exiting={reduceMotion ? undefined : FadeOutDown.duration(140)}
          className="absolute left-4 right-4"
          style={{ bottom: 108 + bottomInset }}
        >
          <Animated.View
            className="rounded-2xl bg-white dark:bg-slate-900 p-2"
            style={[
              {
                shadowColor,
                shadowOffset: { width: 0, height: 5 },
                shadowOpacity: 0.14,
                shadowRadius: 12,
                elevation: 8,
              },
              followsTabBar,
            ]}
          >
            <View className="flex-row gap-1">
            <TouchableOpacity
              onPress={() => onMoveVisibleChange(true)}
              disabled={busy || selectedCount === 0}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center gap-1 rounded-xl bg-indigo-600 py-3 disabled:opacity-40"
            >
              <FolderInput size={15} color="#FFFFFF" />
              <Text className="text-white text-[11px] font-bold">Move</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onHide}
              disabled={busy || selectedCount === 0}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 py-3 disabled:opacity-40"
            >
              {allSelectedHidden ? (
                <Eye size={15} color={iconColor} />
              ) : (
                <EyeOff size={15} color={iconColor} />
              )}
              <Text className="text-slate-700 dark:text-slate-200 text-[11px] font-bold">
                {allSelectedHidden ? 'Unhide' : 'Hide'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onDelete}
              disabled={busy || selectedCount === 0}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center gap-1 rounded-xl bg-red-50 dark:bg-red-950 py-3 disabled:opacity-40"
            >
              <Trash2 size={15} color="#EF4444" />
              <Text className="text-red-500 dark:text-red-400 text-[11px] font-bold">Delete</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onCancelSelection}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Cancel selection"
              className="flex-1 flex-row items-center justify-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 py-3 disabled:opacity-40"
            >
              <X size={15} color={iconColor} />
              <Text className="text-slate-700 dark:text-slate-200 text-[11px] font-bold">Cancel</Text>
            </TouchableOpacity>
            </View>
          </Animated.View>
        </Animated.View>
      )}

      {notice && !visible && (
        <Animated.View
          entering={reduceMotion ? undefined : FadeInUp.duration(160)}
          exiting={reduceMotion ? undefined : FadeOutDown.duration(140)}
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
        </Animated.View>
      )}
    </>
  );
}
