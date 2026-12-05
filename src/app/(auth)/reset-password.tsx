import React, { useEffect, useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthShell, Notice, PrimaryButton } from '../../components/auth/auth-shell';
import { AuthField } from '../../components/auth/auth-field';
import { useAuth } from '../../context/AuthContext';
import { MIN_PASSWORD_LENGTH } from '../../utils/auth';
import { sessionFromUrl } from '../../utils/auth-link';
import { returnTo } from '../../utils/nav';

type LinkState = 'checking' | 'ready' | 'invalid';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string; error?: string; error_description?: string }>();
  const { updatePassword } = useAuth();
  const [linkState, setLinkState] = useState<LinkState>('checking');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The code in the link works once, so it must not be exchanged twice
  const exchanged = useRef(false);

  useEffect(() => {
    if (exchanged.current) return;
    exchanged.current = true;
    const query = new URLSearchParams(
      Object.entries(params).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : []))
    ).toString();
    sessionFromUrl(`relic://reset-password?${query}`).then((message) => {
      if (message) {
        setLinkError(message);
        setLinkState('invalid');
      } else {
        setLinkState('ready');
      }
    });
  }, [params]);

  const submit = async () => {
    if (password.length < MIN_PASSWORD_LENGTH)
      return setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (password !== confirm) return setError('Passwords do not match.');
    setError(null);
    setBusy(true);
    const result = await updatePassword(password);
    setBusy(false);
    if (result.error) return setError(result.error);
    returnTo('/menu');
  };

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Pick a password you haven't used before."
      onBack={() => router.replace('/login')}
    >
      {linkState === 'checking' && <Notice tone="info">Checking your reset link…</Notice>}

      {linkState === 'invalid' && (
        <>
          <Notice tone="error">{linkError ?? 'This reset link is invalid or has expired.'}</Notice>
          <TouchableOpacity onPress={() => router.replace('/forgot-password')} hitSlop={8}>
            <Text className="text-indigo-600 dark:text-indigo-400 text-sm font-bold">Send a new reset link</Text>
          </TouchableOpacity>
        </>
      )}

      {linkState === 'ready' && (
        <>
          {error && <Notice tone="error">{error}</Notice>}
          <AuthField
            label="New password"
            value={password}
            onChangeText={setPassword}
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
            secure
            autoComplete="new-password"
            textContentType="newPassword"
          />
          <AuthField
            label="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
            placeholder="Repeat your password"
            secure
            autoComplete="new-password"
            textContentType="newPassword"
            onSubmitEditing={submit}
          />
          <View className="mt-2">
            <PrimaryButton label="Update password" onPress={submit} loading={busy} />
          </View>
        </>
      )}
    </AuthShell>
  );
}
