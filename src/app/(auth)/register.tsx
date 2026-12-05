import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthShell, ContinueWithoutAccount, Notice, PrimaryButton } from '../../components/auth/auth-shell';
import { AuthField } from '../../components/auth/auth-field';
import { SocialButtons } from '../../components/auth/social-buttons';
import { useAuth } from '../../context/AuthContext';
import { isValidEmail, MIN_PASSWORD_LENGTH } from '../../utils/auth';
import { returnTo } from '../../utils/nav';

export default function RegisterScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { signUp } = useAuth();

  const submit = async () => {
    setInfo(null);
    if (!name.trim()) return setError('Enter your name.');
    if (!isValidEmail(email)) return setError('Enter a valid email address.');
    if (password.length < MIN_PASSWORD_LENGTH)
      return setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (password !== confirm) return setError('Passwords do not match.');
    setError(null);
    setBusy(true);
    const result = await signUp(name, email, password);
    setBusy(false);
    if (result.error) return setError(result.error);
    if (result.needsConfirmation) {
      setInfo(`We sent a confirmation link to ${email.trim()}. Open it, then sign in.`);
      return;
    }
    returnTo('/menu');
  };

  return (
    <AuthShell
      title="Create account"
      subtitle="An account is optional. It lets you back up and sync your archive."
      footer={
        <>
          <View className="flex-row justify-center mt-6">
            <Text className="text-slate-500 dark:text-slate-400 text-sm">Already have an account? </Text>
            <TouchableOpacity onPress={() => router.replace('/login')} hitSlop={8}>
              <Text className="text-indigo-600 dark:text-indigo-400 text-sm font-bold">Sign in</Text>
            </TouchableOpacity>
          </View>
          <ContinueWithoutAccount />
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      {info && <Notice tone="info">{info}</Notice>}

      <AuthField
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="Your name"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
      />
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
        <PrimaryButton label="Create account" onPress={submit} loading={busy} />
      </View>

      <SocialButtons
        verb="Sign up"
        onError={(message) => {
          setInfo(null);
          setError(message);
        }}
      />
    </AuthShell>
  );
}
