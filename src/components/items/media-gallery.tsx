import React, { useState } from 'react';
import { FlatList, Image, Modal, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image as ImageIcon, Plus, Video as VideoIcon, X } from 'lucide-react-native';
import { FullScreenVideo, VideoThumbnail } from './video-player';

/** A photo or video of an item, as the gallery shows it. */
export interface MediaFile {
  id: string;
  /** Where the file is on this device. Empty while it hasn't been downloaded here yet. */
  uri: string;
  name: string;
  isVideo: boolean;
}

const GAP = 6;

/** The photos and videos of an item as square tiles. Tapping one opens it. With `onAdd`, a last tile adds more. */
export function MediaGrid({
  files,
  onOpen,
  onAdd,
}: {
  files: MediaFile[];
  onOpen: (file: MediaFile) => void;
  onAdd?: () => void;
}) {
  const [width, setWidth] = useState(0);
  // Fewer tiles get bigger tiles
  const columns = files.length + (onAdd ? 1 : 0) <= 4 ? 2 : 3;
  const size = width > 0 ? Math.floor((width - GAP * (columns - 1)) / columns) : 0;

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      className="mb-5"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}
    >
      {size > 0 &&
        files.map((file) => (
          <TouchableOpacity
            key={file.id}
            onPress={() => onOpen(file)}
            disabled={!file.uri}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`Open ${file.name}`}
            className="bg-slate-200 dark:bg-slate-800"
            style={{ width: size, height: size, borderRadius: 16, overflow: 'hidden' }}
          >
            {!file.uri ? (
              // Still in the account, not downloaded to this device yet
              <View className="flex-1 items-center justify-center">
                {file.isVideo ? <VideoIcon size={26} color="#94A3B8" /> : <ImageIcon size={26} color="#94A3B8" />}
              </View>
            ) : file.isVideo ? (
              <VideoThumbnail uri={file.uri} className="h-full" />
            ) : (
              <Image source={{ uri: file.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            )}
          </TouchableOpacity>
        ))}
      {size > 0 && onAdd && (
        <TouchableOpacity
          onPress={onAdd}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Add files"
          className="items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-700"
          style={{ width: size, height: size, borderRadius: 16 }}
        >
          <Plus size={28} color="#6366F1" />
          <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-bold mt-1">Add</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/**
 * Photos and videos full screen: swipe sideways between them. `startIndex` is the one to show
 * first; null keeps the viewer closed. Photos can be pinched to zoom on iOS.
 */
export function MediaViewer({
  files,
  startIndex,
  onClose,
}: {
  files: MediaFile[];
  startIndex: number | null;
  onClose: () => void;
}) {
  return (
    <Modal visible={startIndex !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      {/* Mounted only while open, so each opening starts on the tapped file */}
      {startIndex !== null && files.length > 0 && (
        <Pager files={files} startIndex={Math.min(startIndex, files.length - 1)} onClose={onClose} />
      )}
    </Modal>
  );
}

function Pager({ files, startIndex, onClose }: { files: MediaFile[]; startIndex: number; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(startIndex);
  const current = files[Math.min(index, files.length - 1)];

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <FlatList
        // A new width (the phone was turned) rebuilds the pages, starting on the file being viewed
        key={width}
        horizontal
        pagingEnabled
        data={files}
        keyExtractor={(file) => file.id}
        initialScrollIndex={index}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        showsHorizontalScrollIndicator={false}
        initialNumToRender={1}
        windowSize={3}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item: file, index: i }) =>
          file.isVideo ? (
            <View
              style={{ width, height, paddingTop: insets.top + 64, paddingBottom: insets.bottom + 56, justifyContent: 'center' }}
            >
              {/* Only the page being viewed and its neighbours hold a video player */}
              {Math.abs(i - index) <= 1 && <FullScreenVideo uri={file.uri} active={i === index} />}
            </View>
          ) : (
            <ScrollView
              style={{ width, height }}
              contentContainerStyle={{ width, height, alignItems: 'center', justifyContent: 'center' }}
              maximumZoomScale={4}
              minimumZoomScale={1}
              bouncesZoom
              centerContent
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
            >
              <Image source={{ uri: file.uri }} style={{ width, height }} resizeMode="contain" />
            </ScrollView>
          )
        }
      />

      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          paddingTop: insets.top + 8,
          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View className="bg-black/50 px-3 py-1.5 rounded-full">
          <Text className="text-white text-xs font-bold">{`${index + 1} / ${files.length}`}</Text>
        </View>
        <TouchableOpacity
          onPress={onClose}
          accessibilityLabel="Close"
          activeOpacity={0.7}
          className="bg-white/15 w-11 h-11 rounded-full items-center justify-center"
        >
          <X size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <View
        pointerEvents="none"
        style={{ position: 'absolute', bottom: 0, left: 0, right: 0, paddingBottom: insets.bottom + 12, paddingHorizontal: 20 }}
      >
        <Text className="text-white/80 text-xs font-semibold text-center" numberOfLines={1}>
          {current?.name}
        </Text>
      </View>
    </View>
  );
}
