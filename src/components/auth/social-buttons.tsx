import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { signInWithBrowser } from '../../utils/auth-link';

import Svg, { Path } from 'react-native-svg';

export type SocialProvider = 'Google' | 'Facebook';

function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

function FacebookMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        fill="#1877F2"
        d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"
      />
    </Svg>
  );
}

const PROVIDERS: { name: SocialProvider; Mark: () => React.JSX.Element; comingSoon?: boolean }[] = [
  { name: 'Google', Mark: GoogleLogo },
  { name: 'Facebook', Mark: FacebookMark, comingSoon: true },
];

interface SocialButtonsProps {
  verb: 'Sign in' | 'Sign up';
  onError: (message: string) => void;
}

export function SocialButtons({ verb, onError }: SocialButtonsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const onPress = async (provider: SocialProvider) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await signInWithBrowser(provider === 'Google' ? 'google' : 'facebook');
      if (result.error) onError(result.error);
      else if (!result.cancelled) router.replace('/');
    } catch (err) {
      onError(err instanceof Error ? err.message : `Could not sign in with ${provider}.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="mt-6">
      <View className="flex-row items-center mb-4">
        <View className="flex-1 h-px bg-slate-200" />
        <Text className="text-slate-400 dark:text-slate-500 text-xs font-semibold mx-3">or continue with</Text>
        <View className="flex-1 h-px bg-slate-200" />
      </View>

      <View className="gap-3">
        {PROVIDERS.map(({ name, Mark, comingSoon }) => (
          <TouchableOpacity
            key={name}
            onPress={() => void onPress(name)}
            disabled={busy || comingSoon}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={comingSoon ? `${verb} with ${name}, coming soon` : `${verb} with ${name}`}
            accessibilityState={{ disabled: busy || !!comingSoon }}
            className={`flex-row items-center justify-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 py-3.5 rounded-2xl ${
              busy || comingSoon ? 'opacity-60' : ''
            }`}
          >
            <View className="w-7 items-center justify-center">
              <Mark />
            </View>
            <Text className="text-slate-700 dark:text-slate-200 text-[15px] font-semibold ml-2">
              {verb} with {name}
            </Text>
            {comingSoon && (
              <View className="bg-slate-100 dark:bg-slate-800 rounded-full px-2 py-0.5 ml-2">
                <Text className="text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wide">Soon</Text>
              </View>
            )}
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}
