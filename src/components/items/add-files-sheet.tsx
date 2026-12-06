import React, { useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { Image as ImageIcon, Upload } from 'lucide-react-native';
import { BottomSheet } from '../ui/bottom-sheet';
import { noticeIfTrimmed, pickDocuments, pickMedia, type PickResult } from '../../services/pickFiles';
import type { AttachmentInput } from '../../utils/attachments';

interface AddFilesSheetProps {
  visible: boolean;
  /** How many more files the item can hold. */
  remaining: number;
  max: number;
  onClose: () => void;
  onPicked: (files: AttachmentInput[]) => void | Promise<void>;
}

/** Asks what kind of file to add, opens the picker, and hands back what was chosen. */
export function AddFilesSheet({ visible, remaining, max, onClose, onPicked }: AddFilesSheetProps) {
  const [busy, setBusy] = useState(false);

  const pick = async (picker: (limit: number) => Promise<PickResult | null>) => {
    if (busy) return;
    setBusy(true);
    try {
      // The sheet stays open while the picker is up, so it isn't being dismissed as the picker appears
      const result = await picker(remaining);
      onClose();
      if (!result) return;
      noticeIfTrimmed(result, max);
      await onPicked(result.files);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={busy ? undefined : onClose}>
      <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest mb-1">
        ADD FILES
      </Text>
      <Text className="text-slate-500 dark:text-slate-400 text-xs mb-3">
        {`${remaining} more ${remaining === 1 ? 'file fits' : 'files fit'} in this item`}
      </Text>
      <TouchableOpacity
        onPress={() => pick(pickDocuments)}
        disabled={busy}
        activeOpacity={0.7}
        className="flex-row items-center gap-3 py-3.5"
      >
        <View className="bg-indigo-50 dark:bg-indigo-950 w-10 h-10 rounded-full items-center justify-center">
          <Upload size={18} color="#4F46E5" />
        </View>
        <View className="flex-1">
          <Text className="text-slate-800 dark:text-slate-100 text-base font-semibold">Files</Text>
          <Text className="text-slate-500 dark:text-slate-400 text-xs">PDF, documents, zip and more</Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => pick(pickMedia)}
        disabled={busy}
        activeOpacity={0.7}
        className="flex-row items-center gap-3 py-3.5"
      >
        <View className="bg-pink-50 dark:bg-pink-950 w-10 h-10 rounded-full items-center justify-center">
          <ImageIcon size={18} color="#EC4899" />
        </View>
        <View className="flex-1">
          <Text className="text-slate-800 dark:text-slate-100 text-base font-semibold">Photos & videos</Text>
          <Text className="text-slate-500 dark:text-slate-400 text-xs">From your gallery</Text>
        </View>
      </TouchableOpacity>
      {busy && <ActivityIndicator color="#6366F1" style={{ marginTop: 8 }} />}
    </BottomSheet>
  );
}
