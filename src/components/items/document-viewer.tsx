import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Share2, X } from 'lucide-react-native';
import { openLocalFile, prepareOpenableFile } from '../../services/fileSystem';
import { usePalette } from '../../hooks/usePalette';

interface DocumentViewerProps {
  visible: boolean;
  uri: string;
  title: string;
  mimeType?: string | null;
  onClose: () => void;
  onError: (message: string) => void;
}

/** In-app preview for PDFs, Office files, text and images (iOS's web view renders them). */
export function DocumentViewer({ visible, uri, title, mimeType, onClose, onError }: DocumentViewerProps) {
  const colors = usePalette();
  const [source, setSource] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);

  // Callbacks are kept in a ref so a re-render of the screen doesn't reload the document
  const callbacks = useRef({ onClose, onError });
  useEffect(() => {
    callbacks.current = { onClose, onError };
  });

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    prepareOpenableFile(uri, title)
      .then((local) => {
        if (cancelled) return;
        setSource(local);
        setFolder(local.slice(0, local.lastIndexOf('/') + 1));
      })
      .catch((err) => {
        if (cancelled) return;
        callbacks.current.onClose();
        callbacks.current.onError(err instanceof Error ? err.message : 'Could not open this file.');
      });
    return () => {
      cancelled = true;
      setSource(null);
    };
  }, [visible, uri, title]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 bg-white dark:bg-slate-900">
        <View className="flex-row items-center px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center"
          >
            <X size={18} color={colors.iconStrong} />
          </TouchableOpacity>
          <Text className="flex-1 mx-3 text-slate-800 dark:text-slate-100 font-bold text-base" numberOfLines={1}>
            {title}
          </Text>
          <TouchableOpacity
            onPress={() => openLocalFile(uri, mimeType, title).catch((e) => onError(String(e?.message ?? e)))}
            accessibilityRole="button"
            accessibilityLabel="Share"
            className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-950 items-center justify-center"
          >
            <Share2 size={18} color="#4F46E5" />
          </TouchableOpacity>
        </View>
        {source ? (
          <WebView
            source={{ uri: source }}
            originWhitelist={['*']}
            allowFileAccess
            allowFileAccessFromFileURLs
            allowUniversalAccessFromFileURLs
            allowingReadAccessToURL={folder ?? undefined}
            startInLoadingState
            renderLoading={() => (
              <View className="absolute inset-0 items-center justify-center">
                <ActivityIndicator color="#4F46E5" />
              </View>
            )}
            onError={(e) => onError(e.nativeEvent.description || 'Could not display this file.')}
            style={{ flex: 1 }}
          />
        ) : (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color="#4F46E5" />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}
