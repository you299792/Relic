import React from 'react';
import { View } from 'react-native';
import { Skeleton } from '../ui/skeleton';

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 20,
  elevation: 4,
};

/** One placeholder card: cover image, source line, title and a couple of tags. */
function SkeletonCard({ imageHeight, large }: { imageHeight: number; large?: boolean }) {
  return (
    <View
      className={`bg-white dark:bg-slate-900 rounded-[24px] overflow-hidden ${large ? 'mb-5' : 'mb-4'}`}
      style={softShadow}
    >
      <Skeleton style={{ height: imageHeight, borderRadius: 0 }} />
      <View className={large ? 'p-5' : 'p-4'}>
        <View className="flex-row items-center gap-2 mb-3">
          <Skeleton style={{ width: 24, height: 24, borderRadius: 8 }} />
          <Skeleton style={{ width: 70, height: 10 }} />
        </View>
        <Skeleton style={{ height: 14, marginBottom: 8 }} />
        <Skeleton style={{ height: 14, width: '70%', marginBottom: 14 }} />
        <View className="flex-row gap-2">
          <Skeleton style={{ width: 54, height: 20, borderRadius: 6 }} />
          <Skeleton style={{ width: 40, height: 20, borderRadius: 6 }} />
        </View>
      </View>
    </View>
  );
}

/** Stands in for the feed while the first download after signing in is running. */
export function FeedSkeleton({ viewMode }: { viewMode: 'grid' | 'list' }) {
  return (
    <View accessible accessibilityLabel="Loading your items" accessibilityState={{ busy: true }}>
      {viewMode === 'grid' ? (
        <View className="flex-row justify-between">
          <View className="w-[48.5%]">
            <SkeletonCard imageHeight={190} />
            <SkeletonCard imageHeight={120} />
            <SkeletonCard imageHeight={160} />
          </View>
          <View className="w-[48.5%]">
            <SkeletonCard imageHeight={130} />
            <SkeletonCard imageHeight={200} />
            <SkeletonCard imageHeight={140} />
          </View>
        </View>
      ) : (
        <View>
          <SkeletonCard imageHeight={224} large />
          <SkeletonCard imageHeight={224} large />
        </View>
      )}
    </View>
  );
}
