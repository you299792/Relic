import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { ItemCategory } from '../../types/models';
import { GraphNode } from '../../utils/graph';
import { getTypeMeta } from '../items/type-meta';
import { CATEGORY_COLORS } from './network-graph';
import { usePalette } from '../../hooks/usePalette';
import type { Palette } from '../../constants/palette';

const FILTERS: { category: ItemCategory; label: string }[] = [
  { category: 'link', label: 'Links' },
  { category: 'note', label: 'Notes' },
  { category: 'file', label: 'Files' },
];

interface GraphToolbarProps {
  query: string;
  onChangeQuery: (query: string) => void;
  /** The keyboard's search key picks the first result. */
  onSubmit: () => void;
  hidden: ReadonlySet<ItemCategory>;
  /** How many nodes of each type are in the graph. */
  counts: Record<ItemCategory, number>;
  onToggle: (category: ItemCategory) => void;
}

/** Search box and type filters above the full screen graph. */
export function GraphToolbar({
  query,
  onChangeQuery,
  onSubmit,
  hidden,
  counts,
  onToggle,
}: GraphToolbarProps) {
  const colors = usePalette();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.toolbar}>
      <View style={styles.searchBox}>
        <Search size={17} color="#94A3B8" />
        <TextInput
          value={query}
          onChangeText={onChangeQuery}
          onSubmitEditing={onSubmit}
          placeholder="Find an item by title or tag"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={styles.input}
        />
        {query.length > 0 && (
          <TouchableOpacity
            onPress={() => onChangeQuery('')}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <X size={17} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      {/* These also serve as the color legend */}
      <View style={styles.filters}>
        {FILTERS.map(({ category, label }) => {
          const shown = !hidden.has(category);
          return (
            <TouchableOpacity
              key={category}
              onPress={() => onToggle(category)}
              activeOpacity={0.7}
              accessibilityRole="switch"
              accessibilityState={{ checked: shown }}
              accessibilityLabel={`Show ${label.toLowerCase()}`}
              style={[styles.filter, !shown && styles.filterOff]}
            >
              <View
                style={[styles.dot, { backgroundColor: shown ? CATEGORY_COLORS[category] : '#CBD5E1' }]}
              />
              <Text style={[styles.filterText, !shown && styles.filterTextOff]}>
                {label} {counts[category]}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

interface SearchResultsProps {
  results: GraphNode[];
  onPick: (node: GraphNode) => void;
}

/** List of matches, shown over the top of the graph while searching. */
export function SearchResults({ results, onPick }: SearchResultsProps) {
  const colors = usePalette();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.results}>
      <ScrollView keyboardShouldPersistTaps="handled">
        {results.length === 0 ? (
          <Text style={styles.noResults}>
            No match in the graph. Only items with relationships appear here.
          </Text>
        ) : (
          results.map((node) => {
            const { Icon, label } = getTypeMeta(node.item);
            return (
              <TouchableOpacity
                key={node.item.id}
                onPress={() => onPick(node)}
                activeOpacity={0.7}
                accessibilityRole="button"
                style={styles.result}
              >
                <Icon size={17} color={CATEGORY_COLORS[node.item.category]} />
                <View style={styles.resultText}>
                  <Text style={styles.resultTitle} numberOfLines={1}>
                    {node.item.title}
                  </Text>
                  <Text style={styles.resultSubtitle} numberOfLines={1}>
                    {label} · {node.degree} {node.degree === 1 ? 'relationship' : 'relationships'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const createStyles = (c: Palette) =>
  StyleSheet.create({
  toolbar: { paddingHorizontal: 20, paddingBottom: 10, gap: 10 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.outline,
    backgroundColor: c.card,
  },
  input: { flex: 1, paddingVertical: 11, fontSize: 15, color: c.text },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: c.outline,
    backgroundColor: c.card,
  },
  filterOff: { backgroundColor: 'transparent' },
  dot: { width: 9, height: 9, borderRadius: 5 },
  filterText: { fontSize: 12, fontWeight: '700', color: c.textMedium },
  filterTextOff: { color: '#94A3B8', textDecorationLine: 'line-through' },
  results: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    maxHeight: 260,
    zIndex: 20,
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: c.outline,
    backgroundColor: c.card,
    elevation: 14,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  resultText: { flex: 1, minWidth: 0 },
  resultTitle: { fontSize: 14, fontWeight: '700', color: c.text },
  resultSubtitle: { marginTop: 2, fontSize: 12, color: '#94A3B8' },
  noResults: { padding: 16, textAlign: 'center', fontSize: 13, color: '#64748B' },
});
