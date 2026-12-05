import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { sessionFromUrl } from '../../utils/auth-link';
import { AuthShell, ContinueWithoutAccount, Notice, PrimaryButton } from '../../components/auth/auth-shell';
import { AuthField } from '../../components/auth/auth-field';
import { SocialButtons } from '../../components/auth/social-buttons';
import { useAuth } from '../../context/AuthContext';
import { isValidEmail } from '../../utils/auth';
import { returnTo } from '../../utils/nav';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { signIn } = useAuth();
  // Google sends the browser back to this screen with a one-time code
  const { code, error_description: linkError } = useLocalSearchParams<{
    code?: string;
    error_description?: string;
  }>();

  useEffect(() => {
    if (!code) return;
    sessionFromUrl(`relic://login?code=${encodeURIComponent(code)}`).then((message) => {
      if (message) setError(message);
      else returnTo('/');
    });
  }, [code, router]);

  const shownError = error ?? linkError ?? null;

  const submit = async () => {
    setInfo(null);
    if (!isValidEmail(email)) return setError('Enter a valid email address.');
    if (!password) return setError('Enter your password.');
    setError(null);
    setBusy(true);
    const result = await signIn(email, password);
    setBusy(false);
    if (result.error) return setError(result.error);
    returnTo('/');
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to back up your archive and sync it across devices."
      footer={
        <>
          <View className="flex-row justify-center mt-6">
            <Text className="text-slate-500 dark:text-slate-400 text-sm">New to Relic? </Text>
            <TouchableOpacity onPress={() => router.replace('/register')} hitSlop={8}>
              <Text className="text-indigo-600 dark:text-indigo-400 text-sm font-bold">Create account</Text>
            </TouchableOpacity>
          </View>
          <ContinueWithoutAccount />
        </>
      }
    >
      {shownError && <Notice tone="error">{shownError}</Notice>}
      {info && <Notice tone="info">{info}</Notice>}

      <AuthField
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
      />
      <AuthField
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="Your password"
        secure
        autoComplete="password"
        textContentType="password"
        onSubmitEditing={submit}
      />

      <TouchableOpacity
        onPress={() => router.push('/forgot-password')}
        className="self-end mb-6 -mt-1"
        hitSlop={8}
      >
        <Text className="text-indigo-600 dark:text-indigo-400 text-sm font-semibold">Forgot password?</Text>
      </TouchableOpacity>

      <PrimaryButton label="Sign in" onPress={submit} loading={busy} />

      <SocialButtons
        verb="Sign in"
        onError={(message) => {
          setInfo(null);
          setError(message);
        }}
      />
    </AuthShell>
  );
}
