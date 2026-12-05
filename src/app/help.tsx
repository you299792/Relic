import React, { useState } from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { ChevronDown, ChevronUp, Mail } from 'lucide-react-native';
import { InfoScreen, softShadow } from '../components/ui/info-screen';

import { SUPPORT_EMAIL } from '../constants/config';

const FAQ: { q: string; a: string }[] = [
  {
    q: 'Do I need an account?',
    a: 'No. Relic works fully without one, and everything is saved on this device. An account is only needed to back up your archive and sync it across devices.',
  },
  {
    q: 'How do I add something?',
    a: 'Tap the add button on Home to save a link, a note, or a photo, video or file. You can add tags and put it in a folder when you save it.',
  },
  {
    q: 'How does Cloud Sync work?',
    a: 'After you sign in, sync turns on and runs automatically whenever you are online. It merges the items on this device with your account, so changes from your other devices appear here too. If two devices edit the same item, the latest edit wins. You can turn it off, or sync right away, in Menu.',
  },
  {
    q: 'What happens when I log out?',
    a: 'Your items are removed from this device and come back the next time you sign in. If some items have not been backed up yet, Relic asks whether to sync them first or discard them.',
  },
  {
    q: 'Can I get back something I deleted?',
    a: 'Yes. Deleted items and folders go to Recently Deleted in Menu and are kept for 30 days. You can restore them or delete them forever from there.',
  },
  {
    q: 'Why can’t a file be synced?',
    a: 'Files larger than 50 MB can’t be uploaded. Syncing also needs an internet connection and enough free storage in your account.',
  },
  {
    q: 'How do I open a PDF or document?',
    a: 'Open the item and tap Open. On Android it opens in Google Drive, or in an app of your choice. On iPhone it opens in a viewer inside Relic.',
  },
  {
    q: 'I forgot my password.',
    a: 'On the sign-in screen tap “Forgot password?”, enter your email and follow the link we send you. The link brings you back to the app so you can choose a new password.',
  },
  {
    q: 'My photos or items are missing after signing in.',
    a: 'Make sure you are online and give sync a moment to finish. Items download first, then their photos. You can also tap “Sync now” in Menu.',
  },
];

function Question({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View className="border-b border-slate-100 dark:border-slate-800">
      <TouchableOpacity
        onPress={() => setOpen((v) => !v)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className="flex-row items-center py-4 px-5 gap-3"
      >
        <Text className="flex-1 text-slate-800 dark:text-slate-100 font-semibold text-[15px]">{q}</Text>
        <Chevron size={18} color="#94A3B8" />
      </TouchableOpacity>
      {open && <Text className="text-slate-600 dark:text-slate-300 text-[13px] leading-5 px-5 pb-4 -mt-1">{a}</Text>}
    </View>
  );
}

export default function HelpScreen() {
  return (
    <InfoScreen title="Help & Support" subtitle="Answers to common questions">
      <View className="bg-white dark:bg-slate-900 rounded-[24px] overflow-hidden mb-6" style={softShadow}>
        {FAQ.map((item) => (
          <Question key={item.q} {...item} />
        ))}
      </View>

      {SUPPORT_EMAIL ? (
        <TouchableOpacity
          onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=Relic%20support`)}
          activeOpacity={0.85}
          accessibilityRole="button"
          className="flex-row items-center justify-center gap-2 bg-indigo-600 py-4 rounded-2xl"
        >
          <Mail size={18} color="#FFFFFF" />
          <Text className="text-white font-bold text-sm">Contact support</Text>
        </TouchableOpacity>
      ) : (
        <Text className="text-center text-slate-400 dark:text-slate-500 text-xs">
          Still stuck? Check Recently Deleted, then try “Sync now” in Menu.
        </Text>
      )}
    </InfoScreen>
  );
}
