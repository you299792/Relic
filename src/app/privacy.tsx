import React from 'react';
import { Text, View } from 'react-native';
import { InfoScreen, softShadow } from '../components/ui/info-screen';
import { SENTRY_DSN, SUPPORT_EMAIL } from '../constants/config';

const UPDATED = 'December 2026';

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'Your data stays on your device',
    body: [
      'Relic is local-first. The items you save, such as links, notes, photos, videos and files, along with your tags, folders and relationships, are stored on your device. You can use Relic without an account, and in that case your items stay on your device.',
    ],
  },
  {
    title: 'If you create an account',
    body: [
      'Creating an account is optional. If you do, we store your email address and display name so you can sign in. If you sign in with Google, we receive your name and email address from Google.',
      'With Cloud Sync on, your items, folders, tags, relationships, and the files and thumbnails attached to them are uploaded to your account so they can be backed up and synced across your devices. Your data is stored with Supabase, our backend provider, and is protected so that only you can read or change it.',
    ],
  },
  {
    title: 'What we don’t do',
    body: [
      'We don’t sell your data, show ads, or share your items with anyone. Relic does not read the contents of your items for any purpose other than showing them to you.',
    ],
  },
  {
    title: 'Links you save',
    body: [
      'When you save a link, Relic may contact that website to fetch its title and preview image. This request goes from your device to the website.',
    ],
  },
  // Only said when crash reporting is switched on
  ...(SENTRY_DSN
    ? [
        {
          title: 'Crash reports',
          body: [
            'If Relic crashes, a report is sent to Sentry, our crash reporting provider, with or without an account. It describes the error and your device, such as its model and system version. It is not meant to include your items or your email address.',
          ],
        },
      ]
    : []),
  {
    title: 'Deleting your data',
    body: [
      'Items you delete are kept in Recently Deleted for 30 days and then removed permanently. Logging out removes your items from this device, and they stay in your account until you delete them.',
      `You can delete your account and everything stored with it in the app, under Menu, then Delete account. You can choose to keep or erase the items on your device. If you can’t use the app, email us at ${SUPPORT_EMAIL}.`,
    ],
  },
  {
    title: 'Changes to this policy',
    body: [
      'If this policy changes, the updated version will be shown here with a new date.',
    ],
  },
];

export default function PrivacyScreen() {
  return (
    <InfoScreen title="Privacy Policy" subtitle={`Last updated ${UPDATED}`}>
      <View className="bg-white dark:bg-slate-900 rounded-[24px] p-5" style={softShadow}>
        {SECTIONS.map((section, index) => (
          <View key={section.title} className={index === 0 ? '' : 'mt-6'}>
            <Text className="text-slate-900 dark:text-slate-50 font-bold text-base mb-2">{section.title}</Text>
            {section.body.map((paragraph) => (
              <Text key={paragraph} className="text-slate-600 dark:text-slate-300 text-[13px] leading-5 mb-2">
                {paragraph}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </InfoScreen>
  );
}
