import React, { useEffect, useState } from 'react';
import { Alert, Platform, Text, TouchableOpacity, View } from 'react-native';
import { Redirect, usePreventRemove } from 'expo-router';
import { AuthShell, Notice } from '../components/auth/auth-shell';
import { AuthField } from '../components/auth/auth-field';
import { useAuth } from '../context/AuthContext';
import { deleteAccount, MissingFilesError } from '../services/account';
import { confirmDestructive } from '../utils/confirm';
import { goBackOr, returnTo } from '../utils/nav';

const CONFIRM_WORD = 'DELETE';

const CHOICES = [
  { keep: true, title: 'Keep items on this phone', detail: 'Relic carries on without an account.' },
  { keep: false, title: 'Erase them too', detail: 'Everything is removed from this phone.' },
];

export default function DeleteAccountScreen() {
  const { user, loading } = useAuth();
  const [keep, setKeep] = useState<boolean | null>(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'busy' | 'done'>('idle');
  const busy = phase === 'busy';

  // Leaving partway would let sync be switched back on while the account is being removed
  usePreventRemove(busy, () => {});

  useEffect(() => {
    if (phase === 'done') returnTo('/menu');
  }, [phase]);

  if (loading) return null;
  // Not while deleting: signing out is part of it, and this screen leaves by itself afterwards
  if (!user && phase === 'idle') return <Redirect href="/menu" />;

  const ready = keep !== null && typed.trim().toUpperCase() === CONFIRM_WORD;

  const run = async (allowMissing: boolean) => {
    if (!user || keep === null) return;
    setError(null);
    setPhase('busy');
    try {
      await deleteAccount(user.id, { keep, allowMissing });
    } catch (err) {
      setPhase('idle');
      if (err instanceof MissingFilesError) {
        confirmDestructive(
          'Delete anyway?',
          `${err.message} If you delete your account now, they are lost for good.`,
          'Delete anyway',
          () => void run(true)
        );
        return;
      }
      setError(err instanceof Error ? err.message : 'Your account couldn’t be deleted.');
      return;
    }
    const message = keep
      ? 'Your account was deleted. Your items are still on this phone.'
      : 'Your account and the items on this phone were deleted.';
    if (Platform.OS === 'web') globalThis.alert?.(message);
    else Alert.alert('Account deleted', message);
    setPhase('done');
  };

  return (
    <AuthShell
      title="Delete account"
      subtitle="Your account and everything saved in the cloud are permanently deleted. This can’t be undone."
      onBack={() => {
        if (!busy) goBackOr('/menu');
      }}
    >
      {error && <Notice tone="error">{error}</Notice>}

      <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest mb-2">
        THE ITEMS ON THIS PHONE
      </Text>
      {CHOICES.map((choice) => {
        const selected = keep === choice.keep;
        return (
          <TouchableOpacity
            key={choice.title}
            onPress={() => setKeep(choice.keep)}
            disabled={busy}
            activeOpacity={0.8}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            className={`flex-row items-center bg-white dark:bg-slate-900 border rounded-2xl p-4 mb-3 ${
              selected ? 'border-indigo-600' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <View
              className={`w-5 h-5 rounded-full border-2 items-center justify-center mr-3 ${
                selected ? 'border-indigo-600' : 'border-slate-300 dark:border-slate-600'
              }`}
            >
              {selected && <View className="w-2.5 h-2.5 rounded-full bg-indigo-600" />}
            </View>
            <View className="flex-1">
              <Text className="text-slate-800 dark:text-slate-100 text-base font-bold">{choice.title}</Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">{choice.detail}</Text>
            </View>
          </TouchableOpacity>
        );
      })}

      <View className="mt-2">
        <AuthField
          label={`Type ${CONFIRM_WORD} to confirm`}
          value={typed}
          onChangeText={setTyped}
          placeholder={CONFIRM_WORD}
          editable={!busy}
        />
      </View>

      <TouchableOpacity
        onPress={() => void run(false)}
        disabled={!ready || busy}
        activeOpacity={0.85}
        accessibilityRole="button"
        className={`py-4 rounded-2xl items-center mt-2 ${!ready || busy ? 'bg-red-300' : 'bg-red-500'}`}
      >
        <Text className="text-white text-base font-bold">{busy ? 'Deleting…' : 'Delete my account'}</Text>
      </TouchableOpacity>
    </AuthShell>
  );
}
