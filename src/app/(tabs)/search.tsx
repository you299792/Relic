import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { withFrom } from '../../utils/nav';
import { DiscoverFeed } from '../../components/discover/discover-feed';
import { SearchResultCard } from '../../components/search/search-result-card';
import { useItems } from '../../hooks/useItems';
import { useCollections } from '../../hooks/useCollections';
import { useRecentSearches } from '../../hooks/useRecentSearches';
import { popularTags, searchItems, SEARCH_FILTERS, SearchFilter } from '../../utils/search';
import {
  Search as SearchIcon,
  X,
  Clock,
  TrendingUp,
} from 'lucide-react-native';

/** How many results show before "Show all", so the web feed below stays reachable. */
const RESULT_LIMIT = 10;
const TAG_LIMIT = 8;

export default function SearchScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<SearchFilter>('All');
  /** The search for which "Show all" was pressed; a new search starts collapsed. */
  const [expandedSearch, setExpandedSearch] = useState<string | null>(null);

  const { items, loading } = useItems();
  const { collections } = useCollections();
  const { recent, addRecent, clearRecent } = useRecentSearches();

  const folderNames = useMemo(
    () => new Map(collections.map((c) => [c.id, c.name])),
    [collections]
  );
  const results = useMemo(
    () => searchItems(items, query, activeFilter, folderNames),
    [items, query, activeFilter, folderNames]
  );
  const suggestedTags = useMemo(() => popularTags(items, TAG_LIMIT), [items]);

  // Shared shadow style for soft depth
  const softShadow = {
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  };

  const trimmedQuery = query.trim();
  // Picking a filter lists those items even before anything is typed
  const showResults = trimmedQuery.length > 0 || activeFilter !== 'All';

  const searchKey = `${activeFilter}:${trimmedQuery}`;
  const shownResults = expandedSearch === searchKey ? results : results.slice(0, RESULT_LIMIT);

  const openItem = (id: string) => {
    addRecent(query);
    router.push(withFrom(`/item/${id}`, '/search'));
  };

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top']}>
      
      {/* --- HEADER & SEARCH BAR --- */}
      <View className="px-5 pt-4 pb-5">
        <Text className="text-slate-900 dark:text-slate-50 text-3xl font-extrabold tracking-tight mb-5">Search</Text>
        
        {/* Search Input */}
        <View 
          className="flex-row items-center bg-white dark:bg-slate-900 rounded-2xl px-4 py-4"
          style={softShadow}
        >
          <SearchIcon color="#64748B" size={20} />
          <TextInput
            className="flex-1 text-slate-800 dark:text-slate-100 text-base ml-3 font-medium"
            placeholder="Search items, tags, notes..."
            placeholderTextColor="#94A3B8"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => addRecent(query)}
          />
          {query.length > 0 && (
            <TouchableOpacity 
              onPress={() => setQuery('')} 
              className="p-1.5 bg-slate-100 dark:bg-slate-800 rounded-full ml-2"
            >
              <X color="#64748B" size={16} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* --- FILTER TABS --- */}
      <View className="mb-6">
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
        >
          {SEARCH_FILTERS.map((filter) => {
            const isActive = activeFilter === filter;
            return (
              <TouchableOpacity 
                key={filter}
                onPress={() => setActiveFilter(filter)}
                className={`px-5 py-2.5 rounded-full ${
                  isActive ? 'bg-indigo-600' : 'bg-white dark:bg-slate-900'
                }`}
                style={!isActive ? softShadow : {}}
              >
                <Text className={`text-sm font-semibold tracking-wide ${
                  isActive ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                }`}>
                  {filter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* --- CONTENT AREA: the feed owns the scrolling --- */}
      <DiscoverFeed
        query={query}
        header={
          !showResults ? (
            // Empty state: recent & suggested
          <View>
            {/* Recent Searches */}
            {recent.length > 0 && (
            <View className="mb-10">
              <View className="flex-row items-center gap-2 mb-5">
                <Clock color="#64748B" size={20} />
                <Text className="text-slate-800 dark:text-slate-100 text-lg font-bold flex-1">Recent Searches</Text>
                <TouchableOpacity onPress={clearRecent} hitSlop={8} accessibilityRole="button">
                  <Text className="text-indigo-600 dark:text-indigo-400 text-sm font-semibold">Clear</Text>
                </TouchableOpacity>
              </View>
              <View className="flex-row flex-wrap gap-3">
                {recent.map((term) => (
                  <TouchableOpacity
                    key={term}
                    onPress={() => setQuery(term)}
                    className="bg-white dark:bg-slate-900 px-4 py-3 rounded-xl flex-row items-center"
                    style={softShadow}
                  >
                    <Text className="text-slate-600 dark:text-slate-300 font-medium text-sm">{term}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            )}

            {/* Suggested Tags: the ones on the most saved items */}
            {suggestedTags.length > 0 && (
            <View className="mb-10">
              <View className="flex-row items-center gap-2 mb-5">
                <TrendingUp color="#64748B" size={20} />
                <Text className="text-slate-800 dark:text-slate-100 text-lg font-bold">Suggested Tags</Text>
              </View>
              <View className="flex-row flex-wrap gap-2.5">
                {suggestedTags.map((tag) => (
                  <TouchableOpacity
                    key={tag}
                    onPress={() => setQuery(tag)}
                    className="bg-indigo-50/80 dark:bg-indigo-950/80 px-4 py-2.5 rounded-xl"
                  >
                    <Text className="text-indigo-600 dark:text-indigo-400 font-semibold text-sm">#{tag}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            )}
          </View>
          ) : loading ? null : (
            // Active state: the user's own items
          <View className="mb-8">
            <Text className="text-slate-500 dark:text-slate-400 text-sm font-semibold mb-4">
              {results.length} {results.length === 1 ? 'item' : 'items'} in your Relic
              {trimmedQuery ? ` for "${trimmedQuery}"` : ''}
            </Text>

            {results.length === 0 && (
              <View className="bg-white dark:bg-slate-900 rounded-3xl p-8 items-center" style={softShadow}>
                <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mb-1">No saved items found</Text>
                <Text className="text-slate-500 dark:text-slate-400 text-xs text-center">
                  {activeFilter === 'All'
                    ? 'Try a different word.'
                    : `Nothing under ${activeFilter}. Try the All filter.`}
                </Text>
              </View>
            )}

            {shownResults.map((item) => (
              <SearchResultCard
                key={item.id}
                item={item}
                folderName={item.collectionId ? folderNames.get(item.collectionId) : undefined}
                onPress={() => openItem(item.id)}
              />
            ))}

            {shownResults.length < results.length && (
              <TouchableOpacity
                onPress={() => setExpandedSearch(searchKey)}
                accessibilityRole="button"
                className="bg-indigo-50 dark:bg-indigo-950 py-3 rounded-2xl items-center"
              >
                <Text className="text-indigo-600 dark:text-indigo-400 text-sm font-semibold">
                  Show all {results.length}
                </Text>
              </TouchableOpacity>
            )}
          </View>
          )
        }
      />

    </SafeAreaView>
  );
}