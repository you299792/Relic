import { Stack } from 'expo-router';

import { usePalette } from '@/hooks/usePalette';

/**
 * Login, register and the password screens. Forgot password is one level deeper than
 * sign in, so it slides in. Switching between sign in and register, or arriving from
 * an email link, are not steps deeper, so they fade.
 */
export default function AuthLayout() {
  const colors = usePalette();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        // Swapping one auth screen for another plays the new screen's own animation, not a reverse
        animationTypeForReplace: 'push',
        contentStyle: { backgroundColor: colors.page },
      }}
    >
      <Stack.Screen name="login" options={{ animation: 'fade' }} />
      <Stack.Screen name="register" options={{ animation: 'fade' }} />
      <Stack.Screen name="reset-password" options={{ animation: 'fade' }} />
    </Stack>
  );
}
