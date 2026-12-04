import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthShell, ContinueWithoutAccount, Notice, PrimaryButton } from '../../components/auth/auth-shell';
import { AuthField } from '../../components/auth/auth-field';
import { SocialButtons } from '../../components/auth/social-buttons';
import { useAuth } from '../../context/AuthContext';
import { isValidEmail } from '../../utils/auth';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { signIn } = useAuth();

  const submit = async () => {
    setInfo(null);
    if (!isValidEmail(email)) return setError('Enter a valid email address.');
    if (!password) return setError('Enter your password.');
    setError(null);
    setBusy(true);
    const result = await signIn(email, password);
    setBusy(false);
    if (result.error) return setError(result.error);
    router.replace('/menu');
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to back up your archive and sync it across devices."
      footer={
        <>
          <View className="flex-row justify-center mt-6">
            <Text className="text-slate-500 text-sm">New to Relic? </Text>
            <TouchableOpacity onPress={() => router.replace('/register')} hitSlop={8}>
              <Text className="text-indigo-600 text-sm font-bold">Create account</Text>
            </TouchableOpacity>
          </View>
          <ContinueWithoutAccount />
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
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
        <Text className="text-indigo-600 text-sm font-semibold">Forgot password?</Text>
      </TouchableOpacity>

      <PrimaryButton label="Sign in" onPress={submit} loading={busy} />

      <SocialButtons
        verb="Sign in"
        onPress={(provider) => {
          setError(null);
          setInfo(`Sign in with ${provider} will be available once cloud sync is connected.`);
        }}
      />
    </AuthShell>
  );
}
