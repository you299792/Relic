import React from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Boxes, ChevronRight, Link2, Maximize2, Unlink, Waypoints } from 'lucide-react-native';
import { useItems } from '../../hooks/useItems';
import { useItemLinks } from '../../hooks/useItemLinks';
import { useGraphPositions } from '../../hooks/useGraphPositions';
import { useTabBarScroll } from '../../hooks/use-tab-bar-scroll';
import { CATEGORY_COLORS, NetworkGraph } from '../../components/relations/network-graph';
import { getTypeMeta } from '../../components/items/type-meta';
import { buildGraph } from '../../utils/graph';
import { withFrom } from '../../utils/nav';
import { usePalette } from '../../hooks/usePalette';

const GRAPH_HEIGHT = 320;
const TOP_CONNECTED = 5;

const LEGEND = [
  { category: 'link', label: 'Links' },
  { category: 'note', label: 'Notes' },
  { category: 'file', label: 'Files' },
] as const;

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 20,
  elevation: 4,
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export default function RelationsScreen() {
  const colors = usePalette();
  const router = useRouter();
  const onTabBarScroll = useTabBarScroll();
  const { items } = useItems();
  const { links } = useItemLinks();
  const graph = buildGraph(items, links);
  const savedPositions = useGraphPositions();

  const linkedPercent = items.length > 0 ? Math.round((graph.nodes.length / items.length) * 100) : 0;

  const stats = [
    { label: 'Items', value: items.length, icon: Boxes, color: '#6366F1' },
    { label: 'Relationships', value: graph.edges.length, icon: Waypoints, color: '#10B981' },
    { label: 'Linked items', value: graph.nodes.length, icon: Link2, color: '#8B5CF6' },
    { label: 'Unlinked items', value: graph.unlinkedCount, icon: Unlink, color: '#F59E0B' },
  ];

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top']}>
      <View className="px-5 pt-4 pb-4">
        <Text className="text-slate-900 dark:text-slate-50 text-3xl font-extrabold tracking-tight">Relations</Text>
        <Text className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 font-medium">How your items connect</Text>
      </View>

      <ScrollView
        className="flex-1"
        onScroll={onTabBarScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
      >
        {/* --- STATS --- */}
        <View className="flex-row flex-wrap justify-between">
          {stats.map(({ label, value, icon: Icon, color }) => (
            <View key={label} className="w-[48.5%] bg-white dark:bg-slate-900 p-4 rounded-2xl mb-3" style={softShadow}>
              <View className="self-start p-2 rounded-xl mb-3" style={{ backgroundColor: `${color}15` }}>
                <Icon color={color} size={18} />
              </View>
              <Text className="text-slate-900 dark:text-slate-50 text-2xl font-extrabold">{value}</Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs font-semibold mt-1">{label}</Text>
            </View>
          ))}
        </View>

        {/* --- COVERAGE --- */}
        <View className="bg-white dark:bg-slate-900 p-4 rounded-2xl mb-6" style={softShadow}>
          <View className="flex-row items-center justify-between mb-2.5">
            <Text className="text-slate-800 dark:text-slate-100 text-sm font-bold">Items with a relationship</Text>
            <Text className="text-indigo-600 dark:text-indigo-400 text-sm font-extrabold">{linkedPercent}%</Text>
          </View>
          <View className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <View className="h-full rounded-full bg-indigo-600" style={{ width: `${linkedPercent}%` }} />
          </View>
          {graph.groupCount > 0 && (
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-3">
              {plural(graph.groupCount, 'connected group')} · largest has{' '}
              {plural(graph.largestGroupSize, 'item')}
            </Text>
          )}
        </View>

        {/* --- NETWORK GRAPH --- */}
        <View className="flex-row items-center justify-between mb-2.5">
          <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest">
            NETWORK GRAPH
          </Text>
          {graph.nodes.length > 0 && (
            <TouchableOpacity
              onPress={() => router.push('/graph')}
              activeOpacity={0.7}
              accessibilityRole="button"
              hitSlop={8}
              className="flex-row items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950 px-3 py-1.5 rounded-full"
            >
              <Maximize2 size={13} color="#4F46E5" />
              <Text className="text-indigo-700 dark:text-indigo-300 text-xs font-bold">Full screen</Text>
            </TouchableOpacity>
          )}
        </View>
        <View className="bg-white dark:bg-slate-900 rounded-[24px] overflow-hidden mb-6" style={softShadow}>
          {graph.nodes.length === 0 ? (
            <View className="items-center justify-center px-8" style={{ height: GRAPH_HEIGHT }}>
              <View className="bg-indigo-50 dark:bg-indigo-950 p-4 rounded-full mb-3">
                <Waypoints color="#6366F1" size={28} />
              </View>
              <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mb-1">No relationships yet</Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs text-center">
                Open an item and tap “Add related item” to see it here.
              </Text>
            </View>
          ) : (
            <>
              {/* Keeps its space while the saved arrangement loads */}
              {savedPositions ? (
                <NetworkGraph graph={graph} height={GRAPH_HEIGHT} saved={savedPositions} />
              ) : (
                <View style={{ height: GRAPH_HEIGHT }} />
              )}
              <View className="flex-row justify-center gap-4 border-t border-slate-100 dark:border-slate-800 py-3">
                {LEGEND.map(({ category, label }) => (
                  <View key={category} className="flex-row items-center gap-1.5">
                    <View
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: CATEGORY_COLORS[category] }}
                    />
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">{label}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>

        {/* --- MOST CONNECTED --- */}
        {graph.nodes.length > 0 && (
          <>
            <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest mb-2.5">
              MOST CONNECTED
            </Text>
            {graph.nodes.slice(0, TOP_CONNECTED).map(({ item, degree }) => {
              const { Icon } = getTypeMeta(item);
              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => router.push(withFrom(`/item/${item.id}`, '/relations'))}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  className="flex-row items-center gap-3 bg-white dark:bg-slate-900 rounded-2xl p-3.5 mb-2"
                  style={softShadow}
                >
                  <View className="bg-indigo-50 dark:bg-indigo-950 p-2.5 rounded-xl">
                    <Icon size={18} color="#6366F1" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-slate-800 dark:text-slate-100 text-sm font-bold" numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text className="text-slate-400 dark:text-slate-500 text-xs mt-0.5">
                      {plural(degree, 'relationship')}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={colors.outlineStrong} />
                </TouchableOpacity>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
