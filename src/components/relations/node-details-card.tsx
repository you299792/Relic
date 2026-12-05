import React, { useMemo } from 'react';
import { Image, LayoutChangeEvent, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Maximize2, Waypoints, X } from 'lucide-react-native';
import { GraphNode } from '../../utils/graph';
import { getTypeMeta } from '../items/type-meta';
import { usePalette } from '../../hooks/usePalette';
import type { Palette } from '../../constants/palette';

const MAX_TAGS = 3;

interface NodeDetailsCardProps {
  node: GraphNode;
  onClose: () => void;
  onShowDetails: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
}

/**
 * Small summary of the tapped node, shown over the bottom of the graph.
 * Three rows: what the item is, its relationships and tags, then the button.
 */
export function NodeDetailsCard({ node, onClose, onShowDetails, onLayout }: NodeDetailsCardProps) {
  const colors = usePalette();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { item, degree } = node;
  const { Icon, label } = getTypeMeta(item);
  const tags = item.tags ?? [];
  const hiddenTags = tags.length - MAX_TAGS;

  return (
    <View onLayout={onLayout} style={styles.card}>
      {/* --- THUMBNAIL, TITLE, TYPE --- */}
      <View style={styles.header}>
        {item.image ? (
          <Image source={{ uri: item.image }} style={styles.thumbnail} resizeMode="cover" />
        ) : (
          <View style={[styles.thumbnail, styles.iconBox]}>
            <Icon size={22} color="#6366F1" />
          </View>
        )}
        <View style={styles.headings}>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {item.source ? `${label} · ${item.source}` : label}
          </Text>
        </View>
        <TouchableOpacity
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close details"
          hitSlop={10}
          style={styles.closeButton}
        >
          <X size={16} color="#64748B" />
        </TouchableOpacity>
      </View>

      {/* --- RELATIONSHIPS AND TAGS --- */}
      <View style={styles.chips}>
        <View style={[styles.chip, styles.relationChip]}>
          <Waypoints size={12} color="#047857" />
          <Text style={[styles.chipText, styles.relationText]}>
            {degree} {degree === 1 ? 'relationship' : 'relationships'}
          </Text>
        </View>
        {tags.slice(0, MAX_TAGS).map((tag, index) => (
          <View key={index} style={styles.chip}>
            <Text style={styles.chipText} numberOfLines={1}>
              #{tag}
            </Text>
          </View>
        ))}
        {hiddenTags > 0 && (
          <View style={styles.chip}>
            <Text style={styles.chipText}>+{hiddenTags}</Text>
          </View>
        )}
      </View>

      <TouchableOpacity
        onPress={onShowDetails}
        activeOpacity={0.85}
        accessibilityRole="button"
        style={styles.detailsButton}
      >
        <Maximize2 size={15} color="#FFFFFF" />
        <Text style={styles.detailsText}>Show all details</Text>
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (c: Palette) =>
  StyleSheet.create({
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    zIndex: 10,
    gap: 12,
    padding: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.outline,
    // Solid, so the graph behind never shows through the text
    backgroundColor: c.card,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumbnail: { width: 52, height: 52, borderRadius: 14, backgroundColor: '#E2E8F0' },
  iconBox: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF2FF' },
  // minWidth 0 lets long titles shorten instead of pushing the close button away
  headings: { flex: 1, minWidth: 0, gap: 3 },
  title: { color: c.text, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  subtitle: { color: '#64748B', fontSize: 12, fontWeight: '500' },
  closeButton: {
    alignSelf: 'flex-start',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.fill,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: c.fill,
  },
  chipText: { color: c.textMedium, fontSize: 12, fontWeight: '600' },
  relationChip: { backgroundColor: '#ECFDF5' },
  relationText: { color: '#047857', fontWeight: '700' },
  detailsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: '#4F46E5',
  },
  detailsText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
