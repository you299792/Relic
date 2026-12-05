import React, { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { usePalette } from '../../hooks/usePalette';

const softShadow = {
  shadowColor: '#64748B',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  /** Where the back arrow goes. Defaults to Menu. */
  onBack?: () => void;
  footer?: ReactNode;
}

export function AuthShell({ title, subtitle, children, onBack, footer }: AuthShellProps) {
  const colors = usePalette();
  const router = useRouter();
  const goBack = onBack ?? (() => router.replace('/menu'));

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9] dark:bg-slate-950" edges={['top', 'bottom']}>
      <View className="px-5 pt-3 pb-2">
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
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 }}
        >
          <Image
            source={require('../../../assets/branding/relic-logo.png')}
            style={{ width: 64, height: 64, marginBottom: 20 }}
            resizeMode="contain"
            accessibilityLabel="Relic"
          />
          <Text className="text-slate-900 dark:text-slate-50 text-3xl font-extrabold tracking-tight">{title}</Text>
          <Text className="text-slate-500 dark:text-slate-400 text-sm mt-1.5 mb-7 font-medium leading-5">{subtitle}</Text>

          {children}

          {footer}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const off = disabled || loading;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={off}
      activeOpacity={0.85}
      accessibilityRole="button"
      className={`py-4 rounded-2xl items-center ${off ? 'bg-indigo-300' : 'bg-indigo-600'}`}
      style={{
        shadowColor: '#6366F1',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
      }}
    >
      <Text className="text-white text-base font-bold">{loading ? 'Please wait…' : label}</Text>
    </TouchableOpacity>
  );
}

/** Shown on every auth screen: using the app without an account is a first-class choice. */
export function ContinueWithoutAccount() {
  const router = useRouter();
  return (
    <View className="items-center mt-8">
      <TouchableOpacity
        onPress={() => router.replace('/menu')}
        hitSlop={8}
        accessibilityRole="button"
      >
        <Text className="text-slate-500 dark:text-slate-400 text-sm font-semibold">Continue without an account</Text>
      </TouchableOpacity>
      <Text className="text-slate-400 dark:text-slate-500 text-xs mt-1.5 text-center px-6">
        Your items stay on this device. You can connect an account any time from Menu.
      </Text>
    </View>
  );
}

export function Notice({ tone, children }: { tone: 'error' | 'info'; children: string }) {
  const isError = tone === 'error';
  return (
    <View className={`rounded-2xl px-4 py-3 mb-4 ${isError ? 'bg-red-50 dark:bg-red-950' : 'bg-indigo-50 dark:bg-indigo-950'}`}>
      <Text className={`text-[13px] font-medium ${isError ? 'text-red-600' : 'text-indigo-700 dark:text-indigo-300'}`}>
        {children}
      </Text>
    </View>
  );
}
