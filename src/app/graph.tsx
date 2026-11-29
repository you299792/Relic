import React, { useCallback, useState } from 'react';
import { BackHandler, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Waypoints, X } from 'lucide-react-native';
import { useItems } from '../hooks/useItems';
import { useItemLinks } from '../hooks/useItemLinks';
import { ZoomableGraph } from '../components/relations/zoomable-graph';
import { buildGraph } from '../utils/graph';
import { withFrom } from '../utils/nav';

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

export default function GraphScreen() {
  const router = useRouter();
  const { items } = useItems();
  const { links } = useItemLinks();
  const graph = buildGraph(items, links);

  // Kept here (and the screen stays mounted), so it survives a visit to the item screen
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const isCardOpen = graph.nodes.some((n) => n.item.id === selectedId);

  const close = useCallback(() => {
    setSelectedId(null);
    router.replace('/relations');
  }, [router, setSelectedId]);

  // Android's Back button closes the details card first, then the graph. Only while
  // this screen is focused: tab screens stay mounted after you leave them.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (isCardOpen) setSelectedId(null);
        else close();
        return true;
      });
      return () => subscription.remove();
    }, [close, isCardOpen, setSelectedId])
  );

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9]">
      <View className="flex-row items-center justify-between px-5 pt-3 pb-3">
        <View className="flex-1 mr-3">
          <Text className="text-slate-900 text-xl font-extrabold tracking-tight">Network graph</Text>
          <Text className="text-slate-500 text-xs mt-0.5 font-medium">
            {graph.nodes.length} linked items · {graph.edges.length}{' '}
            {graph.edges.length === 1 ? 'relationship' : 'relationships'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={close}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Close full screen graph"
          className="bg-white w-11 h-11 rounded-full items-center justify-center"
          style={softShadow}
        >
          <X size={20} color="#1E293B" />
        </TouchableOpacity>
      </View>

      {graph.nodes.length === 0 ? (
        <View className="flex-1 items-center justify-center px-10">
          <Waypoints color="#CBD5E1" size={40} />
          <Text className="text-slate-800 text-base font-bold mt-3 mb-1">No relationships yet</Text>
          <Text className="text-slate-500 text-xs text-center">Link two items to see them here.</Text>
        </View>
      ) : (
        // Gestures need this wrapper; only this screen uses them
        <GestureHandlerRootView style={{ flex: 1 }}>
          <ZoomableGraph
            graph={graph}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onShowDetails={(id) => router.push(withFrom(`/item/${id}`, '/graph'))}
          />
        </GestureHandlerRootView>
      )}
    </SafeAreaView>
  );
}
