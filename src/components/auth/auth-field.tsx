import React, { useState } from 'react';
import { Text, TextInput, TextInputProps, TouchableOpacity, View } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';

interface AuthFieldProps extends Omit<TextInputProps, 'onChange'> {
  label: string;
  secure?: boolean;
}

export function AuthField({ label, secure, ...inputProps }: AuthFieldProps) {
  const [hidden, setHidden] = useState(true);

  return (
    <View className="mb-4">
      <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-extrabold tracking-widest mb-2">
        {label.toUpperCase()}
      </Text>
      <View className="flex-row items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-4">
        <TextInput
          {...inputProps}
          secureTextEntry={secure && hidden}
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          autoCorrect={false}
          className="flex-1 py-3.5 text-[15px] text-slate-800 dark:text-slate-100 font-medium"
        />
        {secure && (
          <TouchableOpacity
            onPress={() => setHidden((h) => !h)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
          >
            {hidden ? <Eye size={18} color="#94A3B8" /> : <EyeOff size={18} color="#94A3B8" />}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
