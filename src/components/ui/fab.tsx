import React from 'react';
import { TouchableOpacity, StyleSheet, ViewStyle } from 'react-native';
import { Plus, LucideIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface FABProps {
  onPress: () => void;
  icon?: LucideIcon;
  iconColor?: string;
  iconSize?: number;
  backgroundColor?: string;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

export function FAB({
  onPress,
  icon: Icon = Plus,
  iconColor = '#FFFFFF',
  iconSize = 28,
  backgroundColor = '#4F46E5', // Indigo-600 matching Relic primary
  style,
  accessibilityLabel = 'Add item',
}: FABProps) {
  // Sits above the tab bar, which is lifted by the phone's own navigation bar
  const bottomInset = useSafeAreaInsets().bottom;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.fab,
        { backgroundColor },
        styles.shadow,
        { bottom: FAB_BOTTOM + bottomInset },
        style,
      ]}
    >
      <Icon color={iconColor} size={iconSize} strokeWidth={2.5} />
    </TouchableOpacity>
  );
}

/** Space above the bottom of the screen: clears the 76px tab bar and its gap. */
const FAB_BOTTOM = 116;

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 32,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
  },
  shadow: {
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
});
