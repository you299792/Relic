import React from 'react';
import { Image, Text, View } from 'react-native';
import Constants from 'expo-constants';
import {
  Cloud,
  FileText,
  Folder,
  Lock,
  Network,
  Trash2,
  type LucideIcon,
} from 'lucide-react-native';
import { InfoScreen, softShadow } from '../components/ui/info-screen';

const FEATURES: { icon: LucideIcon; color: string; title: string; text: string }[] = [
  {
    icon: FileText,
    color: '#6366F1',
    title: 'Save anything',
    text: 'Links, notes, photos, videos and documents, all in one place.',
  },
  {
    icon: Folder,
    color: '#F59E0B',
    title: 'Stay organised',
    text: 'Group items into folders and tag them so they are easy to find again.',
  },
  {
    icon: Network,
    color: '#3B82F6',
    title: 'Connect ideas',
    text: 'Link related items together and explore how they connect in a graph.',
  },
  {
    icon: Lock,
    color: '#10B981',
    title: 'Yours first',
    text: 'Everything is stored on your device. No account is needed to use Relic.',
  },
  {
    icon: Cloud,
    color: '#EC4899',
    title: 'Sync when you want',
    text: 'Sign in to back up your archive and keep it in step across your devices.',
  },
  {
    icon: Trash2,
    color: '#EF4444',
    title: 'Safe to delete',
    text: 'Deleted items stay in Recently Deleted for 30 days before they are removed.',
  },
];

export default function AboutScreen() {
  return (
    <InfoScreen title="About" subtitle="What Relic is all about">
      <View className="bg-white dark:bg-slate-900 rounded-[24px] p-6 items-center mb-6" style={softShadow}>
        <Image
          source={require('../../assets/images/icon.png')}
          style={{ width: 84, height: 84, borderRadius: 20 }}
          accessibilityLabel="Relic logo"
        />
        <Text className="text-slate-900 dark:text-slate-50 text-2xl font-extrabold tracking-tight mt-4">Relic</Text>
        <Text className="text-slate-400 dark:text-slate-500 text-xs font-medium mt-1">
          Version {Constants.expoConfig?.version ?? '1.0.0'}
        </Text>
        <Text className="text-slate-600 dark:text-slate-300 text-[14px] leading-6 text-center mt-4">
          Relic is a personal archive for the things worth keeping. Save what you find, from a
          link you read to a photo you took, and find it again whenever you need it.
        </Text>
      </View>

      <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-widest ml-2 mb-2">
        What you can do
      </Text>
      <View className="bg-white dark:bg-slate-900 rounded-[24px] overflow-hidden mb-6" style={softShadow}>
        {FEATURES.map(({ icon: Icon, color, title, text }, index) => (
          <View
            key={title}
            className={`flex-row items-start py-4 px-5 ${index === FEATURES.length - 1 ? '' : 'border-b border-slate-100 dark:border-slate-800'}`}
          >
            <View className="p-2.5 rounded-xl mr-4" style={{ backgroundColor: `${color}15` }}>
              <Icon color={color} size={20} />
            </View>
            <View className="flex-1">
              <Text className="text-slate-800 dark:text-slate-100 font-semibold text-[15px]">{title}</Text>
              <Text className="text-slate-500 dark:text-slate-400 text-[13px] leading-5 mt-0.5">{text}</Text>
            </View>
          </View>
        ))}
      </View>

      <Text className="text-center text-slate-400 dark:text-slate-500 text-xs">
        Made by Gio Niel Yecyec
      </Text>
    </InfoScreen>
  );
}
