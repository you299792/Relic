import React, { useState } from 'react';
import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { AuthShell, Notice, PrimaryButton } from '../components/auth/auth-shell';
import { AuthField } from '../components/auth/auth-field';
import { useAuth } from '../context/AuthContext';
import { hasPassword, MIN_PASSWORD_LENGTH } from '../utils/auth';
import { goBackOr } from '../utils/nav';

export default function ChangePasswordScreen() {
  const { user, loading, changePassword, resetPassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (loading) return null;
  if (!user) return <Redirect href="/menu" />;

  const withPassword = hasPassword(user);

  const submit = async () => {
    if (busy) return;
    if (!current) return setError('Enter your current password.');
    if (password.length < MIN_PASSWORD_LENGTH)
      return setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (password !== confirm) return setError('Passwords do not match.');
    if (password === current) return setError('Choose a password different from your current one.');
    setError(null);
    setBusy(true);
    const result = await changePassword(current, password);
    setBusy(false);
    if (result.error) return setError(result.error);
    setDone(true);
  };

  // An account made with Google has no current password to check, so it proves itself by email
  const sendLink = async () => {
    if (!user.email) return setError('This account has no email address.');
    setError(null);
    setBusy(true);
    const result = await resetPassword(user.email);
    setBusy(false);
    if (result.error) return setError(result.error);
    setDone(true);
  };

  if (done) {
    return (
      <AuthShell
        title={withPassword ? 'Password changed' : 'Check your email'}
        subtitle={
          withPassword
            ? 'Use your new password the next time you sign in.'
            : `We sent a link to ${user.email}. Open it on this device to choose your password.`
        }
      >
        <PrimaryButton label="Done" onPress={() => goBackOr('/menu')} />
      </AuthShell>
    );
  }

  if (!withPassword) {
    return (
      <AuthShell
        title="Set a password"
        subtitle="You sign in with Google. Add a password to also sign in with your email."
      >
        {error && <Notice tone="error">{error}</Notice>}
        <PrimaryButton label="Email me a link" onPress={sendLink} loading={busy} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Change password" subtitle="Enter your current password, then choose a new one.">
      {error && <Notice tone="error">{error}</Notice>}
      <AuthField
        label="Current password"
        value={current}
        onChangeText={setCurrent}
        placeholder="Your current password"
        secure
        autoComplete="current-password"
        textContentType="password"
      />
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
        label="Confirm new password"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="Repeat your new password"
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={submit}
      />
      <View className="mt-2">
        <PrimaryButton label="Change password" onPress={submit} loading={busy} />
      </View>
    </AuthShell>
  );
}
