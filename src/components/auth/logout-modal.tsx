import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight, CloudUpload, LucideIcon, Trash2, TriangleAlert } from 'lucide-react-native';
import { usePalette } from '../../hooks/usePalette';

interface LogoutModalProps {
  visible: boolean;
  /** True while the upload and log out are running. */
  busy: boolean;
  onClose: () => void;
  onSync: () => void;
  onDiscard: () => void;
}

/**
 * Shown when logging out with items that aren't saved to the account. First asks
 * whether to sync them, then, if not, asks to confirm that they will be deleted.
 */
export function LogoutModal(props: LogoutModalProps) {
  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="fade"
      onRequestClose={props.busy ? undefined : props.onClose}
    >
      {/* Mounted only while open, so it always starts at the first step */}
      {props.visible && <Sheet {...props} />}
    </Modal>
  );
}

function Sheet({ busy, onClose, onSync, onDiscard }: LogoutModalProps) {
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  return (
    <Pressable className="flex-1 bg-black/40 justify-end" onPress={busy ? undefined : onClose}>
      <Pressable
        className="bg-white dark:bg-slate-900 rounded-t-[28px] px-5 pt-3 pb-9"
        onPress={(e) => e.stopPropagation()}
      >
        <View className="self-center w-10 h-1 rounded-full bg-slate-200 mb-5" />

        {confirmingDiscard ? (
          <>
            <View className="bg-red-50 dark:bg-red-950 self-start p-3.5 rounded-2xl mb-4">
              <TriangleAlert size={24} color="#EF4444" />
            </View>
            <Text className="text-slate-900 dark:text-slate-50 text-xl font-extrabold mb-1.5">Delete unsynced items?</Text>
            <Text className="text-slate-500 dark:text-slate-400 text-sm leading-5 mb-5">
              Items that aren’t saved to your account yet will be permanently deleted from this
              device. This can’t be undone.
            </Text>
            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => setConfirmingDiscard(false)}
                disabled={busy}
                activeOpacity={0.8}
                accessibilityRole="button"
                className="flex-1 bg-slate-100 dark:bg-slate-800 py-3.5 rounded-2xl items-center"
              >
                <Text className="text-slate-700 dark:text-slate-200 font-bold">Back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onDiscard}
                disabled={busy}
                activeOpacity={0.8}
                accessibilityRole="button"
                className={`flex-1 py-3.5 rounded-2xl items-center ${busy ? 'bg-red-300' : 'bg-red-500'}`}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text className="text-white font-bold">Delete and log out</Text>
                )}
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            <View className="bg-indigo-50 dark:bg-indigo-950 self-start p-3.5 rounded-2xl mb-4">
              <CloudUpload size={24} color="#4F46E5" />
            </View>
            <Text className="text-slate-900 dark:text-slate-50 text-xl font-extrabold mb-1.5">Sync before logging out?</Text>
            <Text className="text-slate-500 dark:text-slate-400 text-sm leading-5 mb-5">
              Some items on this device aren’t saved to your account yet. Your items are removed from
              this device when you log out, and come back when you sign in again.
            </Text>

            <Choice
              icon={CloudUpload}
              title="Sync and log out"
              detail="Upload them first, so you keep everything"
              busy={busy}
              onPress={onSync}
            />
            <Choice
              icon={Trash2}
              title="Log out without syncing"
              detail="Unsynced items are deleted from this device"
              destructive
              disabled={busy}
              onPress={() => setConfirmingDiscard(true)}
            />
            <TouchableOpacity
              onPress={onClose}
              disabled={busy}
              activeOpacity={0.8}
              accessibilityRole="button"
              className="bg-slate-100 dark:bg-slate-800 py-3.5 rounded-2xl items-center mt-1"
            >
              <Text className="text-slate-700 dark:text-slate-200 font-bold">Cancel</Text>
            </TouchableOpacity>
          </>
        )}
      </Pressable>
    </Pressable>
  );
}

interface ChoiceProps {
  icon: LucideIcon;
  title: string;
  detail: string;
  destructive?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

function Choice({ icon: Icon, title, detail, destructive, busy, disabled, onPress }: ChoiceProps) {
  const colors = usePalette();
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || busy}
      activeOpacity={0.7}
      accessibilityRole="button"
      className={`flex-row items-center gap-3 border rounded-2xl p-3.5 mb-3 ${
        destructive ? 'border-slate-200 dark:border-slate-700' : 'border-indigo-200 bg-indigo-50/40 dark:bg-indigo-950/40'
      } ${disabled ? 'opacity-50' : ''}`}
    >
      <View
        className={`w-10 h-10 rounded-full items-center justify-center ${destructive ? 'bg-red-50 dark:bg-red-950' : 'bg-indigo-100'}`}
      >
        {busy ? (
          <ActivityIndicator color="#4F46E5" />
        ) : (
          <Icon size={18} color={destructive ? '#EF4444' : '#4F46E5'} />
        )}
      </View>
      <View className="flex-1">
        <Text className={`text-base font-bold ${destructive ? 'text-red-500 dark:text-red-400' : 'text-slate-800 dark:text-slate-100'}`}>
          {busy ? 'Syncing…' : title}
        </Text>
        <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">{detail}</Text>
      </View>
      <ChevronRight size={18} color={colors.outlineStrong} />
    </TouchableOpacity>
  );
}
