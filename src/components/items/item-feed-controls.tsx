import React, { useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ArrowLeft, ArrowUpDown, Check, LayoutGrid, List, ListChecks, Search, X } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { usePalette } from '../../hooks/usePalette';
import { BottomSheet } from '../ui/bottom-sheet';
import { Skeleton } from '../ui/skeleton';
import type { FeedStat, SortKey } from './item-feed-model';
import { FILTERS, SORT_OPTIONS } from './item-feed-model';

type ViewMode = 'grid' | 'list';

interface ItemFeedControlsProps {
  title: string;
  subtitle: string;
  onBack?: () => void;
  headerRight?: React.ReactNode;
  selectionMode: boolean;
  selectedCount: number;
  onStartSelection: () => void;
  onCancelSelection: () => void;
  viewMode: ViewMode;
  onToggleView: () => void;
  sortKey: SortKey;
  onSortChange: (key: SortKey) => void;
  searchPlaceholder?: string;
  query: string;
  onQueryChange: (query: string) => void;
  stats?: FeedStat[];
  loading: boolean;
  activeFilter: string;
  onFilterChange: (filter: string) => void;
  visibleCount: number;
  allVisibleSelected: boolean;
  busy: boolean;
  onToggleVisible: () => void;
  onClearSelection: () => void;
}

export function ItemFeedControls({
  title,
  subtitle,
  onBack,
  headerRight,
  selectionMode,
  selectedCount,
  onStartSelection,
  onCancelSelection,
  viewMode,
  onToggleView,
  sortKey,
  onSortChange,
  searchPlaceholder,
  query,
  onQueryChange,
  stats,
  loading,
  activeFilter,
  onFilterChange,
  visibleCount,
  allVisibleSelected,
  busy,
  onToggleVisible,
  onClearSelection,
}: ItemFeedControlsProps) {
  const router = useRouter();
  const colors = usePalette();
  const [sortMenuVisible, setSortMenuVisible] = useState(false);
  const softShadow = {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  };

  return (
    <>
      <View className="flex-row items-center justify-between px-5 pt-4 pb-5">
        <View className="flex-row items-center gap-3 flex-1 mr-3">
          {onBack && (
            <TouchableOpacity
              onPress={onBack}
              className="bg-white dark:bg-slate-900 p-3 rounded-full"
              style={softShadow}
              accessibilityLabel="Back"
            >
              <ArrowLeft color={colors.iconStrong} size={20} />
            </TouchableOpacity>
          )}
          <View className="flex-1">
            <Text className="text-slate-900 dark:text-slate-50 text-3xl font-extrabold tracking-tight" numberOfLines={1}>
              {title}
            </Text>
            <View className="flex-row items-center justify-between">
              <Text className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 font-medium flex-1" numberOfLines={1}>
                {selectionMode ? `${selectedCount} selected` : subtitle}
              </Text>
              {selectionMode && (
                <TouchableOpacity
                  onPress={onCancelSelection}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel selection"
                  className="ml-3 flex-row items-center gap-1"
                >
                  <X size={15} color="#6366F1" />
                  <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-bold">Cancel</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
        {!selectionMode && (
          <View className="flex-row gap-3">
            {headerRight}
            <TouchableOpacity
              onPress={onToggleView}
              className="bg-white dark:bg-slate-900 p-3 rounded-full"
              style={softShadow}
              accessibilityLabel={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
            >
              {viewMode === 'grid' ? <List color={colors.icon} size={20} /> : <LayoutGrid color={colors.icon} size={20} />}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setSortMenuVisible(true)}
              className={`p-3 rounded-full ${sortKey === 'newest' ? 'bg-white dark:bg-slate-900' : 'bg-indigo-600'}`}
              style={softShadow}
              accessibilityLabel="Sort items"
            >
              <ArrowUpDown color={sortKey === 'newest' ? colors.icon : '#FFFFFF'} size={20} />
            </TouchableOpacity>
            {visibleCount > 0 && (
              <TouchableOpacity
                onPress={onStartSelection}
                className="bg-white dark:bg-slate-900 p-3 rounded-full"
                style={softShadow}
                accessibilityRole="button"
                accessibilityLabel="Select items"
              >
                <ListChecks color={colors.icon} size={20} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => router.navigate('/search')}
              className="bg-white dark:bg-slate-900 p-3 rounded-full"
              style={softShadow}
              accessibilityLabel="Search"
            >
              <Search color={colors.icon} size={20} />
            </TouchableOpacity>
          </View>
        )}
      </View>

      {searchPlaceholder && (
        <View
          className="flex-row items-center bg-white dark:bg-slate-900 rounded-2xl mx-5 mb-5 px-4"
          style={softShadow}
        >
          <Search color={colors.iconFaint} size={18} />
          <TextInput
            value={query}
            onChangeText={onQueryChange}
            placeholder={searchPlaceholder}
            placeholderTextColor={colors.placeholder}
            autoCorrect={false}
            returnKeyType="search"
            className="flex-1 py-3.5 px-3 text-base text-slate-800 dark:text-slate-100"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => onQueryChange('')} hitSlop={8} accessibilityLabel="Clear search">
              <X color={colors.iconFaint} size={18} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {stats && !selectionMode && (
        <View className="mb-6">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <View key={stat.id} className="bg-white dark:bg-slate-900 p-4 rounded-2xl min-w-[120px]" style={softShadow}>
                  <View className="flex-row justify-between items-start mb-3">
                    <View className="p-2 rounded-xl" style={{ backgroundColor: `${stat.color}15` }}>
                      <Icon color={stat.color} size={18} />
                    </View>
                  </View>
                  {loading ? (
                    <Skeleton style={{ width: 36, height: 26, marginBottom: 2 }} />
                  ) : (
                    <Text className="text-slate-900 dark:text-slate-50 text-2xl font-extrabold">
                      {stat.count}
                    </Text>
                  )}
                  <Text className="text-slate-500 dark:text-slate-400 text-xs font-semibold mt-1">
                    {stat.label}
                  </Text>
                </View>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View className="mb-5">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>
          {FILTERS.map((filter) => {
            const active = activeFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                onPress={() => onFilterChange(filter)}
                className={`px-5 py-2.5 rounded-full ${active ? 'bg-indigo-600' : 'bg-white dark:bg-slate-900'}`}
                style={!active ? softShadow : {}}
              >
                <Text className={`text-sm font-semibold tracking-wide ${active ? 'text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                  {filter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {selectionMode && (
        <View className="flex-row items-center justify-between mx-5 mb-4 rounded-2xl bg-white dark:bg-slate-900 px-4 py-3">
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-semibold">
            {selectedCount} selected · {visibleCount} results
          </Text>
          <View className="flex-row items-center">
            <TouchableOpacity
              onPress={onToggleVisible}
              disabled={busy || visibleCount === 0}
              accessibilityRole="button"
              className="px-2 py-1"
            >
              <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-bold">
                {allVisibleSelected ? 'Deselect visible' : `Select all ${visibleCount}`}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onClearSelection}
              disabled={busy || selectedCount === 0}
              accessibilityRole="button"
              className="px-2 py-1"
            >
              <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold">Clear</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <BottomSheet visible={sortMenuVisible} onClose={() => setSortMenuVisible(false)}>
        <Text className="text-slate-400 dark:text-slate-500 text-[11px] font-extrabold tracking-widest mb-2">
          SORT BY
        </Text>
        {SORT_OPTIONS.map((option) => {
          const selected = option.key === sortKey;
          return (
            <TouchableOpacity
              key={option.key}
              onPress={() => {
                onSortChange(option.key);
                setSortMenuVisible(false);
              }}
              activeOpacity={0.7}
              className="flex-row items-center justify-between py-3.5"
            >
              <Text className={`text-base ${selected ? 'text-indigo-600 dark:text-indigo-400 font-bold' : 'text-slate-700 dark:text-slate-200 font-medium'}`}>
                {option.label}
              </Text>
              {selected && <Check size={18} color="#4F46E5" strokeWidth={2.5} />}
            </TouchableOpacity>
          );
        })}
      </BottomSheet>
    </>
  );
}
