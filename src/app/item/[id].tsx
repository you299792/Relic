import React, { useCallback, useState } from 'react';
import {
  BackHandler,
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  Linking,
  Modal,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  ArrowLeft,
  ExternalLink,
  Calendar,
  Tag as TagIcon,
  HardDrive,
  FileText,
  Check,
  X,
} from 'lucide-react-native';
import { useItems } from '../../hooks/useItems';
import { useCollections } from '../../hooks/useCollections';
import { RelicItem } from '../../types/models';
import { ItemMenu } from '../../components/items/item-menu';
import { ItemVideoPlayer } from '../../components/items/video-player';
import { RelatedItems } from '../../components/items/related-items';
import { FolderBadge } from '../../components/items/folder-badge';
import { LinkPickerModal } from '../../components/items/link-picker-modal';
import { getTypeMeta } from '../../components/items/type-meta';
import { useItemLinks } from '../../hooks/useItemLinks';
import { itemRoute } from '../../utils/nav';
import { formatSavedAt } from '../../utils/date';
import { DocumentViewer } from '../../components/items/document-viewer';
import { fileSyncSupported, openLocalFile, openOnAndroid } from '../../services/fileSystem';
import { usePalette } from '../../hooks/usePalette';

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

export default function ItemDetailScreen() {
  const colors = usePalette();
  const { id, edit, from, trail } = useLocalSearchParams<{
    id: string;
    edit?: string;
    from?: string;
    trail?: string;
  }>();
  const router = useRouter();
  const { items, deleteItem, updateItem } = useItems();
  const { collections } = useCollections();
  const { getRelatedIds, addLink, removeLink } = useItemLinks();
  const [isPickerVisible, setPickerVisible] = useState(false);
  const [isImageViewerVisible, setImageViewerVisible] = useState(false);
  const [isViewerVisible, setViewerVisible] = useState(false);
  const item = items.find((i) => i.id === id);
  // Back always returns to the screen the user came from (falls back to the item's folder, then Home)
  // (its folder may be in Recently Deleted)
  const folder = collections.find((c) => c.id === item?.collectionId);
  const origin = from ?? (folder ? `/collection/${folder.id}` : '/');
  // Related items opened on the way here; deleted ones are skipped
  const trailIds = (trail ?? '').split(',').filter((t) => items.some((i) => i.id === t));
  const previousId = trailIds[trailIds.length - 1];
  const backHref = previousId
    ? itemRoute(previousId, origin, trailIds.slice(0, -1))
    : (origin as Href);

  // Android's Back button goes to the same place as the on-screen arrow
  const backPath = String(backHref);
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        router.replace(backPath as Href);
        return true;
      });
      return () => subscription.remove();
    }, [router, backPath])
  );
  const startInEdit = edit === '1' && !!item;
  const [isEditing, setIsEditing] = useState(startInEdit);
  const [titleDraft, setTitleDraft] = useState(startInEdit ? item!.title : '');
  const [urlDraft, setUrlDraft] = useState(startInEdit ? item!.url ?? '' : '');
  const [noteDraft, setNoteDraft] = useState(startInEdit ? item!.note ?? '' : '');
  const [tagsDraft, setTagsDraft] = useState(startInEdit ? (item!.tags ?? []).join(', ') : '');

  if (!item) {
    return (
      <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top']}>
        <View className="flex-row items-center px-5 pt-3 pb-4">
          <TouchableOpacity
            onPress={() => router.replace(backHref)}
            activeOpacity={0.7}
            className="bg-white dark:bg-slate-900 w-11 h-11 rounded-full items-center justify-center"
            style={softShadow}
          >
            <ArrowLeft size={20} color={colors.iconStrong} />
          </TouchableOpacity>
        </View>
        <View className="flex-1 items-center justify-center px-10 -mt-20">
          <View className="bg-white dark:bg-slate-900 p-6 rounded-full mb-6" style={softShadow}>
            <FileText color={colors.outlineStrong} size={40} />
          </View>
          <Text className="text-slate-800 dark:text-slate-100 text-lg font-bold mb-2">Item not found</Text>
          <Text className="text-slate-500 dark:text-slate-400 text-sm text-center">
            This item could not be found or may have been removed.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const { Icon: TypeIcon, label: typeLabel } = getTypeMeta(item);

  const handleDelete = async () => {
    await deleteItem(item.id);
    router.replace(backHref);
  };

  // Links pointing to an item that no longer exists are skipped
  const relatedItems = getRelatedIds(item.id)
    .map((relatedId) => items.find((i) => i.id === relatedId))
    .filter((i): i is RelicItem => !!i);
  const linkCandidates = items.filter(
    (i) => i.id !== item.id && !relatedItems.some((r) => r.id === i.id)
  );

  const openRelated = (related: RelicItem) => {
    router.push(itemRoute(related.id, origin, [...trailIds, item.id]));
  };

  const handleLink = (target: RelicItem) => {
    setPickerVisible(false);
    addLink(item.id, target.id);
  };

  const startEditing = () => {
    setTitleDraft(item.title);
    setUrlDraft(item.url ?? '');
    setNoteDraft(item.note ?? '');
    setTagsDraft((item.tags ?? []).join(', '));
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!titleDraft.trim()) {
      Alert.alert('Missing Title', 'Title cannot be empty.');
      return;
    }
    if (item.category === 'link' && !urlDraft.trim()) {
      Alert.alert('Missing URL', 'Please enter a URL for this link.');
      return;
    }
    const tags = tagsDraft
      .split(',')
      .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
      .filter((t) => t.length > 0);

    await updateItem(item.id, {
      title: titleDraft.trim(),
      url: item.category === 'link' ? urlDraft.trim() : item.url,
      note: noteDraft.trim() || undefined,
      tags,
    });
    setIsEditing(false);
  };

  const isMedia =
    item.type === 'video' ||
    item.type === 'image' ||
    !!item.mimeType?.startsWith('video') ||
    !!item.mimeType?.startsWith('image');

  const closeViewer = () => setViewerVisible(false);
  const showOpenError = (message: string) => Alert.alert('Could not open file', message);

  const handleOpenFile = async () => {
    // iOS previews inside the app; Android's web view can't render documents, so it hands off to an installed app
    if (Platform.OS === 'ios') {
      setViewerVisible(true);
      return;
    }
    const name = item.fileName ?? item.title;
    try {
      if (Platform.OS === 'android') {
        try {
          await openOnAndroid(item.fileUri!, item.mimeType, name);
          return;
        } catch (err) {
          console.warn('Direct open failed, using the share sheet:', err);
        }
      }
      await openLocalFile(item.fileUri!, item.mimeType, name);
    } catch (err) {
      Alert.alert('Could not open file', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handleOpenUrl = () => {
    if (item.url) {
      Linking.openURL(item.url).catch((err) => console.error('Failed to open URL:', err));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top']}>
      {/* --- HEADER --- */}
      <View className="flex-row items-center justify-between px-5 pt-3 pb-4">
        <TouchableOpacity
          onPress={() => router.replace(backHref)}
          activeOpacity={0.7}
          className="bg-white dark:bg-slate-900 w-11 h-11 rounded-full items-center justify-center"
          style={softShadow}
        >
          <ArrowLeft size={20} color={colors.iconStrong} />
        </TouchableOpacity>

        <Text className="text-slate-500 dark:text-slate-400 text-xs font-extrabold uppercase tracking-widest">
          {typeLabel}
        </Text>

        {isEditing ? (
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={() => setIsEditing(false)}
              activeOpacity={0.7}
              className="bg-white dark:bg-slate-900 w-11 h-11 rounded-full items-center justify-center"
              style={softShadow}
            >
              <X size={18} color="#64748B" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleSave}
              activeOpacity={0.7}
              className="bg-indigo-600 w-11 h-11 rounded-full items-center justify-center"
            >
              <Check size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        ) : (
          <ItemMenu
            title={item.title}
            onEdit={startEditing}
            onDelete={handleDelete}
            className="bg-white dark:bg-slate-900 w-11 h-11 rounded-full items-center justify-center"
            style={softShadow}
            iconColor={colors.iconStrong}
          />
        )}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView
        key={item.id}
        className="flex-1"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}
      >
        {/* --- COVER IMAGE OR TYPE BANNER --- */}
        {item.fileUri && (item.type === 'video' || item.mimeType?.startsWith('video')) ? (
          <ItemVideoPlayer key={item.fileUri} uri={item.fileUri} thumbnail={item.image} />
        ) : item.image ? (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => setImageViewerVisible(true)}
            className="w-full h-56 rounded-[24px] overflow-hidden bg-slate-200 mb-5"
            style={softShadow}
          >
            <Image source={{ uri: item.image }} className="w-full h-full" resizeMode="cover" />
          </TouchableOpacity>
        ) : (
          <View
            className="w-full h-28 rounded-[24px] bg-indigo-50 dark:bg-indigo-950 items-center justify-center mb-5"
          >
            <TypeIcon color="#6366F1" size={32} />
          </View>
        )}

        {/* --- OPEN ATTACHED DOCUMENT (PDF, Word, etc.) --- */}
        {item.fileUri && !isMedia && fileSyncSupported && (
          <TouchableOpacity
            onPress={handleOpenFile}
            activeOpacity={0.85}
            accessibilityRole="button"
            className="flex-row items-center bg-white dark:bg-slate-900 rounded-2xl p-4 mb-5"
            style={softShadow}
          >
            <View className="bg-indigo-50 dark:bg-indigo-950 p-3 rounded-xl mr-3">
              <FileText color="#4F46E5" size={22} />
            </View>
            <View className="flex-1">
              <Text className="text-slate-800 dark:text-slate-100 font-semibold text-[15px]" numberOfLines={1}>
                {item.fileName ?? item.title}
              </Text>
              {item.fileSize ? (
                <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">{item.fileSize}</Text>
              ) : null}
            </View>
            <View className="flex-row items-center gap-1 bg-indigo-600 px-3 py-2 rounded-xl">
              <ExternalLink color="#FFFFFF" size={14} />
              <Text className="text-white font-bold text-xs">Open</Text>
            </View>
          </TouchableOpacity>
        )}

        {item.fileUri && !isMedia && fileSyncSupported && (
          <DocumentViewer
            visible={isViewerVisible}
            uri={item.fileUri}
            title={item.fileName ?? item.title}
            mimeType={item.mimeType}
            onClose={closeViewer}
            onError={showOpenError}
          />
        )}

        {/* --- SOURCE & DATE --- */}
        <View className="flex-row items-center justify-between mb-3">
          <View className="flex-row items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950 self-start px-2.5 py-1.5 rounded-lg">
            <TypeIcon size={12} color="#6366F1" />
            <Text className="text-indigo-700 dark:text-indigo-300 text-[11px] font-bold uppercase tracking-wide" numberOfLines={1}>
              {item.source || item.category}
            </Text>
          </View>

          <View className="flex-row items-center gap-1">
            <Calendar size={12} color="#94A3B8" />
            <Text className="text-slate-400 dark:text-slate-500 text-xs font-medium">{formatSavedAt(item.createdAt, item.savedAt || 'Saved')}</Text>
          </View>
        </View>

        {/* --- FOLDER --- */}
        {folder && (
          <View className="mb-3">
            <FolderBadge folder={folder} large />
          </View>
        )}

        {isEditing && (
          <>
            <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest mb-2">TITLE</Text>
            <TextInput
              value={titleDraft}
              onChangeText={setTitleDraft}
              placeholder="Title"
              placeholderTextColor="#94A3B8"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-[15px] text-slate-800 dark:text-slate-100 font-medium mb-4"
            />
            {item.category === 'link' && (
              <>
                <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest mb-2">URL</Text>
                <TextInput
                  value={urlDraft}
                  onChangeText={setUrlDraft}
                  placeholder="https://example.com"
                  placeholderTextColor="#94A3B8"
                  keyboardType="url"
                  autoCapitalize="none"
                  autoCorrect={false}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-[15px] text-slate-800 dark:text-slate-100 font-medium mb-4"
                />
              </>
            )}
            <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest mb-2">NOTES</Text>
            <TextInput
              value={noteDraft}
              onChangeText={setNoteDraft}
              placeholder="Add notes..."
              placeholderTextColor="#94A3B8"
              multiline
              textAlignVertical="top"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-[15px] text-slate-800 dark:text-slate-100 font-medium mb-4 min-h-[120px]"
            />
            <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest mb-2">
              TAGS (COMMA SEPARATED)
            </Text>
            <TextInput
              value={tagsDraft}
              onChangeText={setTagsDraft}
              placeholder="e.g. design, reading"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-[15px] text-slate-800 dark:text-slate-100 font-medium mb-4"
            />
          </>
        )}

        {/* --- TITLE --- */}
        {!isEditing && (
        <Text className="text-slate-900 dark:text-slate-50 text-2xl font-extrabold leading-tight mb-4">
          {item.title}
        </Text>
        )}

        {/* --- URL ACTION --- */}
        {!isEditing && item.url && (
          <TouchableOpacity
            onPress={handleOpenUrl}
            activeOpacity={0.8}
            className="flex-row items-center gap-2 bg-indigo-50 dark:bg-indigo-950 p-3.5 rounded-2xl mb-4"
          >
            <ExternalLink size={16} color="#4F46E5" />
            <Text className="text-indigo-700 dark:text-indigo-300 text-[13px] font-semibold flex-1" numberOfLines={1}>
              {item.url}
            </Text>
          </TouchableOpacity>
        )}

        {/* --- FILE METADATA --- */}
        {item.category === 'file' && (
          <View
            className="flex-row items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-[18px] mb-4"
            style={softShadow}
          >
            <View className="bg-indigo-50 dark:bg-indigo-950 p-2.5 rounded-xl">
              <HardDrive size={20} color="#6366F1" />
            </View>
            <View className="flex-1">
              <Text className="text-slate-800 dark:text-slate-100 text-sm font-bold" numberOfLines={1}>
                {item.fileName || 'Attached file'}
              </Text>
              {item.mimeType && (
                <Text className="text-slate-400 dark:text-slate-500 text-xs mt-0.5">{item.mimeType}</Text>
              )}
            </View>
          </View>
        )}

        {/* --- NOTE / CONTENT --- */}
        {!isEditing && item.note && (
          <View
            className="bg-white dark:bg-slate-900 p-5 rounded-[20px] mb-4 border border-slate-100 dark:border-slate-800"
            style={softShadow}
          >
            <Text className="text-slate-400 dark:text-slate-500 text-[10px] font-extrabold tracking-widest mb-2.5">
              NOTES
            </Text>
            <Text className="text-slate-700 dark:text-slate-200 text-[15px] leading-relaxed">{item.note}</Text>
          </View>
        )}

        {/* --- TAGS --- */}
        {!isEditing && item.tags && item.tags.length > 0 && (
          <View className="mt-1">
            <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest mb-2.5">
              TAGS
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {item.tags.map((tag, idx) => (
                <View
                  key={idx}
                  className="flex-row items-center gap-1 bg-indigo-50 dark:bg-indigo-950 px-3 py-1.5 rounded-lg"
                >
                  <TagIcon size={12} color="#6366F1" />
                  <Text className="text-indigo-700 dark:text-indigo-300 text-xs font-semibold">#{tag}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* --- RELATED ITEMS --- */}
        {!isEditing && (
          <RelatedItems
            items={relatedItems}
            onOpen={openRelated}
            onRemove={(related) => removeLink(item.id, related.id)}
            onAdd={() => setPickerVisible(true)}
          />
        )}
      </ScrollView>
      </KeyboardAvoidingView>

      <LinkPickerModal
        visible={isPickerVisible}
        item={item}
        candidates={linkCandidates}
        onClose={() => setPickerVisible(false)}
        onSelect={handleLink}
      />

      {/* --- FULLSCREEN IMAGE VIEWER --- */}
      {item.image && (
        <Modal
          visible={isImageViewerVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setImageViewerVisible(false)}
        >
          <View className="flex-1 bg-black">
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => setImageViewerVisible(false)}
              className="flex-1 items-center justify-center"
            >
              <Image
                source={{ uri: item.image }}
                className="w-full h-full"
                resizeMode="contain"
              />
            </TouchableOpacity>

            <SafeAreaView edges={['top']} style={{ position: 'absolute', top: 0, right: 0 }}>
              <TouchableOpacity
                onPress={() => setImageViewerVisible(false)}
                activeOpacity={0.7}
                className="bg-white/15 dark:bg-slate-900/15 w-11 h-11 rounded-full items-center justify-center mr-5 mt-3"
              >
                <X size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </SafeAreaView>
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}
