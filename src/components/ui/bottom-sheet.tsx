import React, { useEffect, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

const OPEN_MS = 280;
const CLOSE_MS = 200;

interface BottomSheetProps {
  visible: boolean;
  /** Called by a tap outside the sheet and the Android back key. Leave it out for a sheet that can't be dismissed. */
  onClose?: () => void;
  /** Padding and size of the sheet. Its colour and rounded top are always the same. */
  className?: string;
  /** Makes the sheet this fraction of the screen height (0 to 1). Without it, the sheet fits its content. */
  heightFraction?: number;
  children: React.ReactNode;
}

/**
 * A sheet that rises from the bottom while the dark backdrop fades in, and drops back down
 * when closed. A plain modal can't do both: its "slide" would carry the backdrop up with it.
 */
export function BottomSheet({
  visible,
  onClose,
  className = 'px-5 pt-5 pb-9',
  heightFraction,
  children,
}: BottomSheetProps) {
  const reduceMotion = useReducedMotion();
  // Stays mounted while it slides away, so closing is animated too
  const [rendered, setRendered] = useState(visible);
  const [progress] = useState(() => new Animated.Value(0));
  if (visible && !rendered) setRendered(true);

  useEffect(() => {
    if (!rendered) return;
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reduceMotion ? 0 : visible ? OPEN_MS : CLOSE_MS,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) setRendered(false);
    });
    return () => animation.stop();
  }, [visible, rendered, progress, reduceMotion]);

  if (!rendered) return null;

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [Dimensions.get('window').height, 0],
  });

  return (
    <Modal transparent animationType="none" visible onRequestClose={onClose ?? (() => {})}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        style={styles.container}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
          <Pressable
            style={styles.fill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
        </Animated.View>
        <Animated.View style={{ transform: [{ translateY }] }}>
          <View
            className={`bg-white dark:bg-slate-900 rounded-t-[28px] ${className}`}
            style={heightFraction ? { height: Dimensions.get('window').height * heightFraction } : undefined}
          >
            {children}
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.4)' },
  fill: { flex: 1 },
});
