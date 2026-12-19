import React, { useCallback, useState } from 'react';
import { Alert, Linking, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ExternalLink, FileText, RotateCcw, Tag, Trash2 } from 'lucide-react-native';
import { useItems, restoreItem } from '../../hooks/useItems';
import { useCollections } from '../../hooks/useCollections';
import { usePalette } from '../../hooks/usePalette';
import { MediaGrid, MediaViewer, type MediaFile } from '../../components/items/media-gallery';
import { getTypeMeta } from '../../components/items/type-meta';
import { confirmDestructive } from '../../utils/confirm';
import { daysLeft, RETENTION_DAYS } from '../../utils/trash';
import { formatBytes, getAttachments } from '../../utils/attachments';
import { formatSavedAt } from '../../utils/date';
import { deleteItemsForever, restoreFolder } from '../../services/trash';
import { toWebUrl } from '../../utils/url';
import { goBackOr } from '../../utils/nav';

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

function InfoCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <Text className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-400">{title}</Text>
      {children}
    </View>
  );
}

export default function TrashItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = usePalette();
  const { trashedItems } = useItems();
  const { allCollections } = useCollections();
  const [galleryStart, setGalleryStart] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const item = trashedItems.find((entry) => entry.id === id);

  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
    }, [])
  );

  const goBack = () => goBackOr('/trash');

  if (!item) {
    return (
      <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top']}>
        <View className="flex-row items-center gap-3 px-5 pt-3">
          <TouchableOpacity
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Back to Recently Deleted"
            className="h-11 w-11 items-center justify-center rounded-full bg-white dark:bg-slate-900"
            style={softShadow}
          >
            <ArrowLeft size={20} color={colors.iconStrong} />
          </TouchableOpacity>
          <Text className="text-xl font-extrabold text-slate-900 dark:text-slate-50">Recently Deleted</Text>
        </View>
        <View className="flex-1 items-center justify-center px-10">
          <Text className="text-base font-bold text-slate-800 dark:text-slate-100">Item not found</Text>
          <Text className="mt-2 text-center text-sm text-slate-500 dark:text-slate-400">
            It may have been restored, permanently deleted or expired.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const { Icon: TypeIcon, label: typeLabel } = getTypeMeta(item);
  const typeColor = item.category === 'note' ? '#D97706' : '#6366F1';
  const attachments = item.category === 'file' ? getAttachments(item) : [];
  const mediaFiles: MediaFile[] = attachments
    .filter((file) => file.mimeType?.startsWith('image/') || file.mimeType?.startsWith('video/'))
    .map((file) => ({
      id: file.id,
      uri: file.uri,
      name: file.name,
      isVideo: !!file.mimeType?.startsWith('video/'),
    }));

  if (item.image && !mediaFiles.some((file) => file.uri === item.image)) {
    mediaFiles.unshift({
      id: `${item.id}-preview`,
      uri: item.image,
      name: 'Image preview',
      isVideo: false,
    });
  }

  const viewableMedia = mediaFiles.filter((file) => !!file.uri);
  const folder = allCollections.find((collection) => collection.id === item.collectionId);
  const remainingDays = daysLeft(item.deletedAt ?? new Date().toISOString(), now);
  const webUrl = item.url ? toWebUrl(item.url) : null;
  const unavailableMedia = mediaFiles.some((file) => !file.uri);

  const restore = async () => {
    setBusy(true);
    try {
      if (item.deletedWith) await restoreFolder(item.deletedWith);
      else await restoreItem(item.id);
      goBack();
    } catch (error) {
      setBusy(false);
      Alert.alert('Could not restore item', error instanceof Error ? error.message : 'Try again.');
    }
  };

  const permanentlyDelete = () => {
    confirmDestructive(
      'Delete item forever?',
      `“${item.title}” and its relationships will be permanently deleted. This can’t be undone.`,
      'Delete forever',
      () => {
        setBusy(true);
        void deleteItemsForever([item.id])
          .then(goBack)
          .catch((error) => {
            setBusy(false);
            Alert.alert('Could not delete item', error instanceof Error ? error.message : 'Try again.');
          });
      }
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-5 pt-3 pb-3">
        <TouchableOpacity
          onPress={goBack}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Back to Recently Deleted"
          className="h-11 w-11 items-center justify-center rounded-full bg-white dark:bg-slate-900"
          style={softShadow}
        >
          <ArrowLeft size={20} color={colors.iconStrong} />
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-50">Deleted item</Text>
          <Text className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Kept for {RETENTION_DAYS} days
          </Text>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 }}
      >
        <View className="mb-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" style={softShadow}>
          <View className="mb-3 flex-row items-center justify-between gap-3">
            <View className="flex-row items-center gap-2 rounded-full px-3 py-1.5" style={{ backgroundColor: `${typeColor}18` }}>
              <TypeIcon size={14} color={typeColor} />
              <Text className="text-xs font-bold" style={{ color: typeColor }}>{typeLabel}</Text>
            </View>
            <View className={`rounded-full px-3 py-1.5 ${remainingDays <= 3 ? 'bg-red-500/10' : 'bg-slate-100 dark:bg-slate-800'}`}>
              <Text className={`text-xs font-bold ${remainingDays <= 3 ? 'text-red-500 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                {remainingDays} {remainingDays === 1 ? 'day' : 'days'} left
              </Text>
            </View>
          </View>
          <Text className="text-2xl font-extrabold leading-tight text-slate-900 dark:text-slate-50">{item.title}</Text>
          {item.source ? <Text className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">{item.source}</Text> : null}
        </View>

        {mediaFiles.length > 0 && (
          <InfoCard title="Photos and videos">
            <MediaGrid
              files={mediaFiles}
              onOpen={(file) => {
                const index = viewableMedia.findIndex((media) => media.id === file.id);
                if (index >= 0) setGalleryStart(index);
              }}
            />
            {unavailableMedia ? (
              <Text className="text-xs leading-relaxed text-slate-400">
                Some files are not downloaded to this device, so they can’t be previewed offline.
              </Text>
            ) : null}
          </InfoCard>
        )}

        {webUrl ? (
          <InfoCard title="Link">
            <TouchableOpacity
              onPress={() => void Linking.openURL(webUrl).catch((error) =>
                Alert.alert('Could not open link', error instanceof Error ? error.message : 'Try again.')
              )}
              accessibilityRole="link"
              className="flex-row items-center gap-2"
            >
              <Text className="flex-1 text-sm font-semibold leading-5 text-indigo-600 dark:text-indigo-400">{item.url}</Text>
              <ExternalLink size={16} color="#6366F1" />
            </TouchableOpacity>
          </InfoCard>
        ) : null}

        {item.note ? (
          <InfoCard title="Note">
            <Text className="text-sm leading-6 text-slate-700 dark:text-slate-300">{item.note}</Text>
          </InfoCard>
        ) : null}

        {attachments.length > 0 ? (
          <InfoCard title="Files">
            {attachments.map((file, index) => (
              <View
                key={file.id}
                className={`flex-row items-center gap-3 ${index > 0 ? 'mt-3 border-t border-slate-100 pt-3 dark:border-slate-800' : ''}`}
              >
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10">
                  <FileText size={18} color="#6366F1" />
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="text-sm font-semibold text-slate-700 dark:text-slate-200" numberOfLines={1}>{file.name}</Text>
                  <Text className="mt-0.5 text-xs text-slate-400">
                    {[formatBytes(file.size), file.uri ? 'Available on this device' : 'Not downloaded to this device'].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </View>
            ))}
          </InfoCard>
        ) : null}

        <InfoCard title="Details">
          <View className="flex-row justify-between gap-4">
            <Text className="text-sm text-slate-400">Saved</Text>
            <Text className="text-right text-sm font-semibold text-slate-700 dark:text-slate-200">{formatSavedAt(item.createdAt)}</Text>
          </View>
          <View className="mt-3 flex-row justify-between gap-4">
            <Text className="text-sm text-slate-400">Deleted</Text>
            <Text className="text-right text-sm font-semibold text-slate-700 dark:text-slate-200">{formatSavedAt(item.deletedAt ?? undefined)}</Text>
          </View>
          <View className="mt-3 flex-row justify-between gap-4">
            <Text className="text-sm text-slate-400">Folder</Text>
            <Text className="text-right text-sm font-semibold text-slate-700 dark:text-slate-200">{folder?.name ?? 'None'}</Text>
          </View>
          {item.deletedWith ? (
            <Text className="mt-3 text-xs leading-relaxed text-slate-400">
              This item was deleted with a folder and is restored with that folder.
            </Text>
          ) : null}
        </InfoCard>

        {item.tags.length > 0 ? (
          <InfoCard title="Tags">
            <View className="flex-row flex-wrap gap-2">
              {item.tags.map((name) => (
                <View key={name} className="flex-row items-center gap-1.5 rounded-full bg-indigo-500/10 px-3 py-1.5">
                  <Tag size={12} color="#6366F1" />
                  <Text className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">#{name}</Text>
                </View>
              ))}
            </View>
          </InfoCard>
        ) : null}
      </ScrollView>

      <View className="flex-row gap-3 border-t border-slate-200 bg-[#F4F6F9] px-5 pt-3 dark:border-slate-800 dark:bg-slate-950">
        <TouchableOpacity
          onPress={permanentlyDelete}
          disabled={busy}
          accessibilityRole="button"
          className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-red-500/30 bg-red-50 py-3.5 dark:bg-red-950"
        >
          <Trash2 size={17} color="#EF4444" />
          <Text className="text-sm font-bold text-red-500 dark:text-red-400">Delete forever</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => void restore()}
          disabled={busy}
          accessibilityRole="button"
          className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-3.5 opacity-100 disabled:opacity-50"
        >
          <RotateCcw size={17} color="#FFFFFF" />
          <Text className="text-sm font-bold text-white">Restore</Text>
        </TouchableOpacity>
      </View>

      <MediaViewer files={viewableMedia} startIndex={galleryStart} onClose={() => setGalleryStart(null)} />
    </SafeAreaView>
  );
}
