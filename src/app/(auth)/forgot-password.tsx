import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthShell, Notice, PrimaryButton } from '../../components/auth/auth-shell';
import { AuthField } from '../../components/auth/auth-field';
import { useAuth } from '../../context/AuthContext';
import { isValidEmail } from '../../utils/auth';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { resetPassword } = useAuth();

  const submit = async () => {
    if (!isValidEmail(email)) {
      setInfo(null);
      return setError('Enter a valid email address.');
    }
    setError(null);
    setBusy(true);
    const result = await resetPassword(email);
    setBusy(false);
    if (result.error) {
      setInfo(null);
      return setError(result.error);
    }
    setInfo('If an account exists for that email, a reset link is on its way.');
  };

  return (
    <AuthShell
      title="Reset password"
      subtitle="Enter your account email and we'll send you a link to choose a new password."
      onBack={() => router.replace('/login')}
      footer={
        <View className="flex-row justify-center mt-6">
          <Text className="text-slate-500 dark:text-slate-400 text-sm">Remembered it? </Text>
          <TouchableOpacity onPress={() => router.replace('/login')} hitSlop={8}>
            <Text className="text-indigo-600 dark:text-indigo-400 text-sm font-bold">Back to sign in</Text>
          </TouchableOpacity>
        </View>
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
        onSubmitEditing={submit}
      />

      <View className="mt-2">
        <PrimaryButton label="Send reset link" onPress={submit} loading={busy} />
      </View>
    </AuthShell>
  );
}
