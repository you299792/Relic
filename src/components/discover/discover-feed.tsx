import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  RefreshControl,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import {
  Bookmark,
  BookmarkCheck,
  RefreshCw,
  WifiOff,
  Sparkles,
  Image as ImageIcon,
  ArrowUp,
} from 'lucide-react-native';
import { useItems, restoreItem } from '../../hooks/useItems';
import { normalizeUrl } from '../../services/duplicate';
import { fetchPreviewImage } from '../../services/scraper';
import { timeAgo } from '../../utils/date';
import { confirmOpenLink } from '../../utils/open-link';
import { tabBarHidden, useTabBarScroll } from '../../hooks/use-tab-bar-scroll';
import {
  buildInterests,
  fetchDiscoverFeed,
  fetchCategoryFeed,
  DiscoverArticle,
  DiscoverCategory,
  DISCOVER_CATEGORIES,
  FALLBACK_TOPICS,
  MIN_UNSEEN_FOR_LOCAL_REFRESH,
  loadSeen,
  markSeen,
  nextBatch,
  pickBatch,
} from '../../services/discover';
import { usePalette } from '../../hooks/usePalette';
import { CategoryPickerButton } from './category-picker-button';
import { ArticleSkeletonList } from './article-skeleton';

const SHOW_TOP_AFTER_PX = 900;
/** Sits just above the floating tab bar (bottom 24 + height 76 + 24 gap). */
const BACK_TO_TOP_BOTTOM = 124;
/** How far it drops when the tab bar slides away, leaving a small bottom margin. */
const BACK_TO_TOP_DROP = 100;
/** Shortest time the skeleton shows on first open and on refresh, even if articles are instant. */
const MIN_SKELETON_MS = 1000;

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 20,
  elevation: 4,
};

// ---------- Lazy preview images ----------

// Cards only mount near the viewport, so previews are fetched on demand. A small
// queue keeps the number of simultaneous page fetches low.
const MAX_PREVIEW_JOBS = 3;
let activePreviewJobs = 0;
const previewQueue: (() => void)[] = [];

function runPreviewJob<T>(job: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      activePreviewJobs++;
      job()
        .then(resolve, reject)
        .finally(() => {
          activePreviewJobs--;
          previewQueue.shift()?.();
        });
    };
    if (activePreviewJobs < MAX_PREVIEW_JOBS) start();
    else previewQueue.push(start);
  });
}

function FeedImage({ uri, pending }: { uri: string | null; pending: boolean }) {
  const colors = usePalette();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const showImage = !!uri && failedUri !== uri;

  if (showImage) {
    return (
      <Image
        source={{ uri }}
        style={{ width: '100%', height: 208, backgroundColor: colors.skeleton }}
        contentFit="cover"
        transition={150}
        recyclingKey={uri}
        onError={() => setFailedUri(uri)}
      />
    );
  }

  return (
    <View style={{ width: '100%', height: 112, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' }}>
      {pending ? <ActivityIndicator color="#A5B4FC" /> : <ImageIcon size={28} color="#A5B4FC" />}
    </View>
  );
}

interface ArticleCardProps {
  article: DiscoverArticle;
  saved: boolean;
  saving: boolean;
  /** Saves the article, or removes it if it's already saved. */
  onToggleSave: (article: DiscoverArticle, image: string | null) => void;
}

const ArticleCard = memo(function ArticleCard({ article, saved, saving, onToggleSave }: ArticleCardProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [previewDone, setPreviewDone] = useState(false);
  // Google News links are redirect pages with no preview image to find
  const canPreview = !article.image && !/(^|\.)news\.google\.com/i.test(article.url);

  useEffect(() => {
    if (!canPreview) return;
    let cancelled = false;
    runPreviewJob(() => fetchPreviewImage(article.url))
      .then((image) => {
        if (cancelled) return;
        setPreview(image);
        setPreviewDone(true);
      })
      .catch(() => {
        if (!cancelled) setPreviewDone(true);
      });
    return () => {
      cancelled = true;
    };
  }, [canPreview, article.url]);

  const image = article.image ?? preview;
  const age = timeAgo(article.publishedAt);

  return (
    <TouchableOpacity
      onPress={() => confirmOpenLink(article.url, article.title)}
      activeOpacity={0.9}
      className="bg-white dark:bg-slate-900 rounded-[24px] mb-5 overflow-hidden"
      style={softShadow}
    >
      <FeedImage uri={image} pending={canPreview && !previewDone && !image} />
      <View className="px-4 pt-4 pb-3">
        <Text className="text-slate-900 dark:text-slate-50 text-lg font-bold leading-snug mb-2" numberOfLines={3}>
          {article.title}
        </Text>
        {article.summary ? (
          <Text className="text-slate-500 dark:text-slate-400 text-xs leading-relaxed mb-3" numberOfLines={2}>
            {article.summary}
          </Text>
        ) : null}
        <View className="flex-row items-center">
          <View className="w-6 h-6 rounded-full bg-indigo-100 items-center justify-center mr-2">
            <Text className="text-indigo-600 dark:text-indigo-400 text-[11px] font-extrabold">{article.source.charAt(0).toUpperCase()}</Text>
          </View>
          <Text className="text-slate-600 dark:text-slate-300 text-xs font-semibold flex-shrink" numberOfLines={1}>
            {article.source}
          </Text>
          {age ? <Text className="text-slate-400 dark:text-slate-500 text-xs ml-1.5">{`· ${age}`}</Text> : null}
          <View className="flex-1" />
          <TouchableOpacity
            onPress={() => onToggleSave(article, image)}
            disabled={saving}
            hitSlop={8}
            activeOpacity={0.7}
            className="w-9 h-9 rounded-full items-center justify-center"
            accessibilityRole="button"
            accessibilityLabel={saved ? 'Remove from saved' : 'Save to Relic'}
            accessibilityState={{ selected: saved }}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#6366F1" />
            ) : saved ? (
              <BookmarkCheck size={22} color="#4F46E5" fill="#E0E7FF" />
            ) : (
              <Bookmark size={22} color="#64748B" />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
});

// ---------- Feed ----------

interface DiscoverFeedProps {
  /** When set, shows web results for this text instead of the category feeds. */
  query?: string;
  /** Rendered at the top of the scrolling list, above the feed heading. */
  header?: React.ReactNode;
}

interface FeedResult {
  key: string;
  /** Full pool fetched for this feed. */
  articles: DiscoverArticle[];
  failed: boolean;
}

export function DiscoverFeed({ query, header }: DiscoverFeedProps) {
  const { items, trashedItems, addItem, deleteItem } = useItems();
  const [interests, setInterests] = useState(() => buildInterests(items));
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<FeedResult | null>(null);
  const [shown, setShown] = useState<DiscoverArticle[]>([]);
  const [category, setCategory] = useState<DiscoverCategory>('all');
  const [loadingMore, setLoadingMore] = useState(false);
  const [done, setDone] = useState(false);
  const [showTop, setShowTop] = useState(false);
  // The tab bar is lifted above the phone's navigation bar, so the button rises with it
  const bottomInset = useSafeAreaInsets().bottom;
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  /** True while the first load or a refresh is in progress. */
  const [refreshing, setRefreshing] = useState(true);

  const forceRef = useRef(false);
  const seenRef = useRef<Set<string>>(new Set());
  const shownRef = useRef<DiscoverArticle[]>([]);
  const loadingMoreRef = useRef(false);
  const keyRef = useRef('');
  const refreshStartRef = useRef(0);
  const listRef = useRef<FlatList<DiscoverArticle>>(null);
  const onTabBarScroll = useTabBarScroll();

  const trimmedQuery = query?.trim() ?? '';
  const personalized = !trimmedQuery && category === 'foryou';
  const usingFallback = personalized && interests.length === 0;
  const topics = useMemo(
    () => (trimmedQuery ? [trimmedQuery] : interests.length > 0 ? interests : FALLBACK_TOPICS),
    [trimmedQuery, interests]
  );
  const scope = personalized ? 'foryou' : category;
  const requestKey = trimmedQuery
    ? `q:${trimmedQuery}#${reloadToken}`
    : personalized
      ? `foryou:${topics.join('|')}#${reloadToken}`
      : `${category}#${reloadToken}`;

  useEffect(() => {
    keyRef.current = requestKey;
  }, [requestKey]);

  const showArticles = useCallback((list: DiscoverArticle[]) => {
    shownRef.current = list;
    setShown(list);
  }, []);

  /** Fetches a fresh pool for the current feed. `force` bypasses the category cache. */
  const fetchPool = useCallback(
    (force: boolean) =>
      trimmedQuery || personalized ? fetchDiscoverFeed(topics) : fetchCategoryFeed(category, force),
    [trimmedQuery, personalized, topics, category]
  );

  useEffect(() => {
    let cancelled = false;
    const force = forceRef.current;
    forceRef.current = false;
    // Debounce typing so we don't fire a request per keystroke
    const timer = setTimeout(
      () => {
        fetchPool(force)
          .then(async (articles) => {
            // Search results aren't tracked as "seen"; feed articles are
            const seen = trimmedQuery ? new Set<string>() : await loadSeen(scope);
            const batch = pickBatch(articles, seen);
            if (!trimmedQuery) markSeen(scope, seen, batch.map((a) => a.id));
            if (cancelled) return;
            seenRef.current = seen;
            showArticles(batch);
            setDone(false);
            setResult({ key: requestKey, articles, failed: false });
          })
          .catch(() => {
            if (cancelled) return;
            showArticles([]);
            setResult({ key: requestKey, articles: [], failed: true });
          });
      },
      trimmedQuery ? 500 : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [fetchPool, requestKey, trimmedQuery, scope, showArticles]);

  const loading = !result || result.key !== requestKey;
  const failed = !loading && result.failed;
  const showSkeleton = loading || refreshing;
  const visible = showSkeleton ? [] : shown;

  // Times the first load from when the feed appears (declared before the effect that reads it)
  useEffect(() => {
    refreshStartRef.current = Date.now();
  }, []);

  // It ends once loading is done and the skeleton has shown for long enough
  useEffect(() => {
    if (!refreshing || loading) return;
    const remaining = MIN_SKELETON_MS - (Date.now() - refreshStartRef.current);
    const timer = setTimeout(() => setRefreshing(false), Math.max(0, remaining));
    return () => clearTimeout(timer);
  }, [refreshing, loading]);

  const savedUrls = useMemo(
    () => new Set(items.filter((i) => i.url).map((i) => normalizeUrl(i.url!))),
    [items]
  );

  // Follows the tab bar: rests above it, drops down while it is hidden
  const backToTopStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: withTiming(tabBarHidden.value * BACK_TO_TOP_DROP, {
          duration: 220,
          easing: Easing.out(Easing.quad),
        }),
      },
    ],
  }));

  const scrollToTop = useCallback(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }), []);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      setShowTop(e.nativeEvent.contentOffset.y > SHOW_TOP_AFTER_PX);
      onTabBarScroll(e);
    },
    [onTabBarScroll]
  );

  /** Appends the next batch when the user nears the bottom; refetches when the pool runs out. */
  const loadMore = useCallback(async () => {
    if (showSkeleton || failed || done || !result || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const key = keyRef.current;
    try {
      const shownIds = new Set(shownRef.current.map((a) => a.id));
      let next = nextBatch(result.articles, shownIds, seenRef.current);

      if (next.length === 0 && !trimmedQuery) {
        try {
          const fresh = await fetchPool(true);
          if (keyRef.current !== key) return;
          setResult({ key, articles: fresh, failed: false });
          next = nextBatch(fresh, shownIds, seenRef.current);
        } catch {
          // keep what we have
        }
      }
      if (keyRef.current !== key) return;
      if (next.length === 0) {
        setDone(true);
      } else {
        if (!trimmedQuery) markSeen(scope, seenRef.current, next.map((a) => a.id));
        showArticles([...shownRef.current, ...next]);
      }
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [showSkeleton, failed, done, result, trimmedQuery, scope, fetchPool, showArticles]);

  /** Used by pulling down and by the refresh buttons. */
  const loadNewArticles = () => {
    refreshStartRef.current = Date.now();
    setRefreshing(true);
    // Show the next unseen articles from the pool we already have; no network needed.
    if (!trimmedQuery && !loading && !failed && result) {
      const unseen = result.articles.filter((a) => !seenRef.current.has(a.id));
      if (unseen.length >= MIN_UNSEEN_FOR_LOCAL_REFRESH) {
        const batch = pickBatch(result.articles, seenRef.current);
        markSeen(scope, seenRef.current, batch.map((a) => a.id));
        showArticles(batch);
        setDone(false);
        return;
      }
    }
    // Pool exhausted (or search / failed): fetch fresh articles from the network.
    if (personalized) setInterests(buildInterests(items));
    forceRef.current = true;
    setReloadToken((n) => n + 1);
  };

  /** For the refresh buttons, which may be pressed from further down the list. */
  const refresh = () => {
    scrollToTop();
    loadNewArticles();
  };

  const handleToggleSave = useCallback(
    async (article: DiscoverArticle, image: string | null) => {
      const url = normalizeUrl(article.url);
      const hasSameUrl = (item: { url?: string }) => !!item.url && normalizeUrl(item.url) === url;

      // Already saved: move every copy to Recently Deleted
      const savedCopies = items.filter(hasSameUrl);
      if (savedCopies.length > 0) {
        await Promise.all(savedCopies.map((item) => deleteItem(item.id)));
        return;
      }

      // Removed earlier: bring that item back, with its edits and relationships.
      // One deleted along with a folder is left to be restored with the folder.
      const [removed] = trashedItems
        .filter((item) => !item.deletedWith && hasSameUrl(item))
        .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));
      if (removed) {
        await restoreItem(removed.id);
        return;
      }

      setSavingIds((prev) => new Set(prev).add(article.id));
      try {
        await addItem(
          {
            category: 'link',
            title: article.title,
            url: article.url,
            source: article.source,
            note: article.summary,
            image: article.image ?? image ?? null,
            tags: [...new Set([article.topic.toLowerCase(), ...article.tags.map((t) => t.toLowerCase())])].slice(0, 4),
          },
          { allowDuplicate: false }
        );
      } finally {
        setSavingIds((prev) => {
          const next = new Set(prev);
          next.delete(article.id);
          return next;
        });
      }
    },
    [items, trashedItems, addItem, deleteItem]
  );

  const renderItem = useCallback(
    ({ item }: { item: DiscoverArticle }) => (
      <ArticleCard
        article={item}
        saved={savedUrls.has(normalizeUrl(item.url))}
        saving={savingIds.has(item.id)}
        onToggleSave={handleToggleSave}
      />
    ),
    [savedUrls, savingIds, handleToggleSave]
  );

  const categoryLabel = DISCOVER_CATEGORIES.find((c) => c.key === category)?.label ?? 'Discover';
  const heading = trimmedQuery ? 'From the web' : personalized ? 'Discover for you' : categoryLabel;
  const subheading = trimmedQuery
    ? `Articles matching "${trimmedQuery}"`
    : personalized
      ? usingFallback
        ? 'Popular reads. Save a few items and this feed will match your interests.'
        : 'Based on what you save'
      : 'Fresh from the web';

  const listHeader = (
    <View>
      {header}
      <View className="flex-row items-center justify-between mb-1">
        <View className="flex-row items-center gap-2">
          <Sparkles color="#6366F1" size={20} />
          <Text className="text-slate-800 dark:text-slate-100 text-lg font-bold">{heading}</Text>
        </View>
        <TouchableOpacity
          onPress={refresh}
          hitSlop={8}
          className="bg-white dark:bg-slate-900 w-9 h-9 rounded-full items-center justify-center"
          style={softShadow}
          accessibilityLabel="Refresh feed"
        >
          <RefreshCw color="#64748B" size={16} />
        </TouchableOpacity>
      </View>
      <Text className="text-slate-500 dark:text-slate-400 text-xs mb-4">{subheading}</Text>

      {!trimmedQuery && <CategoryPickerButton selected={category} onSelect={setCategory} />}
    </View>
  );

  const listEmpty = showSkeleton ? (
    <ArticleSkeletonList />
  ) : failed ? (
    <View className="bg-white dark:bg-slate-900 rounded-3xl p-8 items-center" style={softShadow}>
      <View className="w-14 h-14 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center mb-3">
        <WifiOff color="#94A3B8" size={24} />
      </View>
      <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mb-1">{"You're offline"}</Text>
      <Text className="text-slate-500 dark:text-slate-400 text-xs text-center mb-4">Connect to the internet to see articles from the web.</Text>
      <TouchableOpacity onPress={refresh} className="bg-indigo-600 px-5 py-2.5 rounded-full">
        <Text className="text-white text-sm font-semibold">Try again</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <View className="bg-white dark:bg-slate-900 rounded-3xl p-8 items-center" style={softShadow}>
      <Text className="text-slate-800 dark:text-slate-100 text-base font-bold mb-1">No articles found</Text>
      <Text className="text-slate-500 dark:text-slate-400 text-xs text-center">Try another category or search term.</Text>
    </View>
  );

  const listFooter =
    visible.length === 0 ? undefined : loadingMore ? (
      <View className="items-center py-6">
        <ActivityIndicator color="#6366F1" />
      </View>
    ) : done ? (
      <View className="items-center py-6">
        <Text className="text-slate-400 dark:text-slate-500 text-xs mb-3">{"You're all caught up"}</Text>
        <TouchableOpacity onPress={refresh} className="bg-indigo-50 dark:bg-indigo-950 px-5 py-2.5 rounded-full">
          <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-semibold">Check for new articles</Text>
        </TouchableOpacity>
      </View>
    ) : undefined;

  return (
    <View className="flex-1">
      <FlatList
        ref={listRef}
        data={visible}
        keyExtractor={(a) => a.id}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        ListFooterComponent={listFooter}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        onScroll={onScroll}
        refreshControl={
          <RefreshControl
            // The skeleton shows the progress, so the pull spinner goes away on release
            refreshing={false}
            onRefresh={loadNewArticles}
            colors={['#6366F1']}
            tintColor="#6366F1"
          />
        }
        scrollEventThrottle={16}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={7}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100 + bottomInset }}
      />
      {showTop && (
        <Animated.View
          pointerEvents="box-none"
          className="absolute left-0 right-0 items-center"
          style={[{ bottom: BACK_TO_TOP_BOTTOM + bottomInset }, backToTopStyle]}
        >
          <TouchableOpacity
            onPress={scrollToTop}
            activeOpacity={0.85}
            accessibilityLabel="Back to top"
            className="flex-row items-center gap-1.5 bg-indigo-600 pl-3.5 pr-4 py-2.5 rounded-full"
            style={softShadow}
          >
            <ArrowUp color="#FFFFFF" size={16} />
            <Text className="text-white text-xs font-semibold">Back to top</Text>
          </TouchableOpacity>
        </Animated.View>
      )}
    </View>
  );
}
