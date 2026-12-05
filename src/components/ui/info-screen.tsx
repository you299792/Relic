import React, { useCallback } from 'react';
import { BackHandler, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { usePalette } from '../../hooks/usePalette';

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

/** A full-screen page with a back button to the Menu, used for Help and Privacy. */
export function InfoScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const colors = usePalette();
  const goBack = useCallback(() => router.replace('/menu'), [router]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        goBack();
        return true;
      });
      return () => subscription.remove();
    }, [goBack])
  );

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top']}>
      <View className="flex-row items-center gap-3 px-5 pt-3 pb-3">
        <TouchableOpacity
          onPress={goBack}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Back"
          className="bg-white dark:bg-slate-900 w-11 h-11 rounded-full items-center justify-center"
          style={softShadow}
        >
          <ArrowLeft size={20} color={colors.iconStrong} />
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-slate-900 dark:text-slate-50 text-xl font-extrabold tracking-tight">{title}</Text>
          {subtitle ? (
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium">{subtitle}</Text>
          ) : null}
        </View>
      </View>
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 48 }}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export { softShadow };
