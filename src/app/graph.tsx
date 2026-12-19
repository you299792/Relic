import React, { useCallback, useState } from 'react';
import { Alert, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RotateCcw, Waypoints, X } from 'lucide-react-native';
import { useItems } from '../hooks/useItems';
import { useItemLinks } from '../hooks/useItemLinks';
import {
  resetGraphPositions,
  saveGraphPositions,
  useGraphPositions,
} from '../hooks/useGraphPositions';
import { FocusRequest, ZoomableGraph } from '../components/relations/zoomable-graph';
import { GraphToolbar, SearchResults } from '../components/relations/graph-toolbar';
import { ItemCategory } from '../types/models';
import { buildGraph, filterGraph, GraphNode, searchNodes } from '../utils/graph';
import { goBackOr, withFrom } from '../utils/nav';
import { usePalette } from '../hooks/usePalette';

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

const RESET_TITLE = 'Reset layout?';
const RESET_MESSAGE =
  'Your arrangement will be deleted and the graph arranged automatically. This can’t be undone.';

export default function GraphScreen() {
  const colors = usePalette();
  const router = useRouter();
  const { items } = useItems();
  const { links } = useItemLinks();
  const graph = buildGraph(items, links);
  const savedPositions = useGraphPositions();

  // Kept here (and the screen stays mounted), so these survive a visit to the item screen
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [query, setQuery] = useState('');
  const [hidden, setHidden] = useState<ReadonlySet<ItemCategory>>(() => new Set());

  const visible = filterGraph(graph, hidden);
  // Search covers hidden types too; picking a result shows its type again
  const results = searchNodes(graph.nodes, query);
  const isSearching = query.trim().length > 0;
  const isCardOpen = visible.nodes.some((n) => n.item.id === selectedId);
  const counts: Record<ItemCategory, number> = { link: 0, note: 0, file: 0 };
  for (const { item } of graph.nodes) counts[item.category] += 1;

  const selectByTap = (id: string | null) => {
    Keyboard.dismiss();
    setQuery('');
    setFocus(null);
    setSelectedId(id);
  };

  const showType = (category: ItemCategory) =>
    setHidden((current) => new Set([...current].filter((c) => c !== category)));

  const pickResult = ({ item }: GraphNode) => {
    Keyboard.dismiss();
    setQuery('');
    showType(item.category);
    setSelectedId(item.id);
    setFocus({ id: item.id });
  };

  const toggleType = (category: ItemCategory) => {
    if (hidden.has(category)) {
      showType(category);
      return;
    }
    // Hiding the selected item's type closes its card for good
    if (graph.nodes.some((n) => n.item.id === selectedId && n.item.category === category)) {
      setSelectedId(null);
      setFocus(null);
    }
    setHidden(new Set([...hidden, category]));
  };

  // Only offered once there is an arrangement to lose
  const hasArrangement = !!savedPositions && Object.keys(savedPositions).length > 0;

  const resetLayout = () => {
    setSelectedId(null);
    setFocus(null);
    resetGraphPositions();
  };

  const confirmReset = () => {
    Keyboard.dismiss();
    // Alert does nothing on web, so use the browser's own confirmation there
    if (Platform.OS === 'web') {
      if (globalThis.confirm(`${RESET_TITLE}\n\n${RESET_MESSAGE}`)) resetLayout();
      return;
    }
    Alert.alert(RESET_TITLE, RESET_MESSAGE, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: resetLayout },
    ]);
  };

  const close = useCallback(() => {
    Keyboard.dismiss();
    setSelectedId(null);
    setFocus(null);
    setQuery('');
    goBackOr('/relations');
  }, [setSelectedId, setFocus, setQuery]);

  // Android's Back button clears the search, then closes the details card, then the
  // graph. Only while this screen is focused: tab screens stay mounted after you leave them.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (isSearching) setQuery('');
        else if (isCardOpen) setSelectedId(null);
        else close();
        return true;
      });
      return () => subscription.remove();
    }, [close, isSearching, isCardOpen, setQuery, setSelectedId])
  );

  const isFiltered = visible.nodes.length < graph.nodes.length;

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950">
      <View className="flex-row items-center justify-between px-5 pt-3 pb-3">
        <View className="flex-1 mr-3">
          <Text className="text-slate-900 dark:text-slate-50 text-xl font-extrabold tracking-tight">Network graph</Text>
          <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium">
            {isFiltered ? `${visible.nodes.length} of ` : ''}
            {graph.nodes.length} linked items · {visible.edges.length}
            {isFiltered ? ` of ${graph.edges.length}` : ''}{' '}
            {graph.edges.length === 1 ? 'relationship' : 'relationships'}
          </Text>
        </View>
        {hasArrangement && graph.nodes.length > 0 && (
          <TouchableOpacity
            onPress={confirmReset}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Reset layout"
            className="flex-row items-center gap-1.5 bg-white dark:bg-slate-900 h-11 px-3.5 rounded-full mr-2"
            style={softShadow}
          >
            <RotateCcw size={15} color={colors.icon} />
            <Text className="text-slate-600 dark:text-slate-300 text-xs font-bold">Reset</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={close}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Close full screen graph"
          className="bg-white dark:bg-slate-900 w-11 h-11 rounded-full items-center justify-center"
          style={softShadow}
        >
          <X size={20} color={colors.iconStrong} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
      >
        {graph.nodes.length === 0 ? (
          <View className="flex-1 items-center justify-center px-10">
            <Waypoints color={colors.outlineStrong} size={40} />
            <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mt-3 mb-1">No relationships yet</Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs text-center">Link two items to see them here.</Text>
          </View>
        ) : (
          <>
            <GraphToolbar
              query={query}
              onChangeQuery={setQuery}
              onSubmit={() => results[0] && pickResult(results[0])}
              hidden={hidden}
              counts={counts}
              onToggle={toggleType}
            />
            {/* Gestures need this wrapper; only this screen uses them */}
            <GestureHandlerRootView style={{ flex: 1 }}>
              {/* Waits for the saved arrangement, so nodes don't jump after appearing */}
              {savedPositions && (
                <ZoomableGraph
                  graph={graph}
                  visible={visible}
                  saved={savedPositions}
                  onSavePositions={saveGraphPositions}
                  focus={focus}
                  selectedId={selectedId}
                  onSelect={selectByTap}
                  onShowDetails={(id) => router.push(withFrom(`/item/${id}`, '/graph'))}
                />
              )}
              {visible.nodes.length === 0 && (
                <View pointerEvents="none" className="absolute inset-0 items-center justify-center px-10">
                  <Text className="text-slate-500 dark:text-slate-400 text-sm text-center">
                    Everything is filtered out. Tap a type above to show it again.
                  </Text>
                </View>
              )}
              {isSearching && <SearchResults results={results} onPick={pickResult} />}
            </GestureHandlerRootView>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
