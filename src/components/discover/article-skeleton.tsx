import React, { useEffect } from 'react';
import { DimensionValue, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { usePalette } from '../../hooks/usePalette';

const CARD_COUNT = 3;
const PULSE_MS = 700;

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 20,
  elevation: 4,
};

/** A grey bar standing in for a line of text. */
function Bar({ width, height = 12, bottom = 8 }: { width: DimensionValue; height?: number; bottom?: number }) {
  const colors = usePalette();
  return (
    <View
      style={{ width, height, marginBottom: bottom, borderRadius: height / 2, backgroundColor: colors.skeleton }}
    />
  );
}

/** Placeholder cards, shaped like the Discover article cards, shown while articles load. */
export function ArticleSkeletonList() {
  const colors = usePalette();
  // One animation for the whole list, so the cards pulse together
  const opacity = useSharedValue(1);

  useEffect(() => {
    // -1 repeats until cancelled; the last argument reverses it each time
    opacity.value = withRepeat(withTiming(0.45, { duration: PULSE_MS }), -1, true);
    return () => cancelAnimation(opacity);
  }, [opacity]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View accessible accessibilityLabel="Loading articles" accessibilityState={{ busy: true }}>
      {Array.from({ length: CARD_COUNT }, (_, index) => (
        <View key={index} className="bg-white dark:bg-slate-900 rounded-[24px] mb-5 overflow-hidden" style={softShadow}>
          {/* Only the grey shapes pulse; the white card stays still */}
          <Animated.View style={pulse}>
            <View style={{ width: '100%', height: 208, backgroundColor: colors.skeleton }} />
            <View className="px-4 pt-4 pb-3">
              <Bar width="92%" height={16} />
              <Bar width="64%" height={16} bottom={14} />
              <Bar width="100%" height={10} />
              <Bar width="80%" height={10} bottom={16} />
              <View className="flex-row items-center h-9">
                <View
                  className="mr-2"
                  style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.skeleton }}
                />
                <Bar width={96} height={10} bottom={0} />
              </View>
            </View>
          </Animated.View>
        </View>
      ))}
    </View>
  );
}
