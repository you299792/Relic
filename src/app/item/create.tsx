import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, type Href } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { goBackOr } from '../../utils/nav';
import { CreateItemForm } from '../../components/items/create-item-form';
import { usePalette } from '../../hooks/usePalette';
import type { Palette } from '../../constants/palette';

export default function CreateItemScreen() {
  const colors = usePalette();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { collectionId, category, from } = useLocalSearchParams<{
    collectionId?: string;
    category?: string;
    from?: string;
  }>()
  const backHref = (from ?? (collectionId ? `/collection/${collectionId}` : '/')) as Href;

  const softShadow = {
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => goBackOr(backHref)}
          activeOpacity={0.7}
          style={[styles.backBtn, softShadow]}
        >
          <ArrowLeft size={20} color={colors.iconStrong} />
        </TouchableOpacity>

        <View style={styles.titleWrap}>
          <Text style={styles.headerTitle}>New Archive Item</Text>
          <Text style={styles.headerSubtitle}>Add links, notes, or media to Relic</Text>
        </View>
      </View>

      {/* Main Form Component */}
      <View style={styles.formContainer}>
        <CreateItemForm
          collectionId={collectionId}
          returnTo={backHref as string}
          initialCategory={category === 'note' || category === 'file' || category === 'link' ? category : undefined}
          onSuccess={() => goBackOr(backHref)}
        />
      </View>
    </SafeAreaView>
  );
}

const createStyles = (c: Palette) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.page,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 14,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: c.text,
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  formContainer: {
    flex: 1,
  },
});
