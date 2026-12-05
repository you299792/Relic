import React, { useState } from 'react';
import { 
  View, 
  Text, 
  ScrollView, 
  TouchableOpacity, 
  Switch,
  Alert
} from 'react-native';
import Constants from 'expo-constants';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../hooks/useSync';
import {
  backupAndClear,
  disableSync,
  enableSync,
  hasUnsyncedChanges,
  needsAccountSwitchConfirmation,
  syncNow,
} from '../services/sync';
import { confirmDestructive } from '../utils/confirm';
import { LogoutModal } from '../components/auth/logout-modal';
import { formatSavedAt } from '../utils/date';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTabBarScroll } from '../hooks/use-tab-bar-scroll';
import {
  Moon,
  Bell,
  Download,
  Upload,
  Trash2,
  Tag,
  HelpCircle,
  Info,
  Shield,
  ChevronRight,
  HardDrive,
  Cloud,
  CloudOff,
  LogOut,
  RefreshCw,
  UserRound
} from 'lucide-react-native';

export default function MenuScreen() {
  const router = useRouter();
  const onTabBarScroll = useTabBarScroll();
  const { user, signOut } = useAuth();
  const sync = useSync();

  const turnSyncOn = async (uid: string) => {
    if (await needsAccountSwitchConfirmation(uid)) {
      confirmDestructive(
        'Add this device’s items to this account?',
        'This device has items that were synced to a different account. Turning on sync will add them to this one. Cancel to keep them out of this account.',
        'Add them',
        () => void enableSync(uid)
      );
      return;
    }
    await enableSync(uid);
  };

  const syncSubtitle = !user
    ? 'Off. Sign in to back up your archive'
    : sync.error
      ? `Sync problem: ${sync.error}`
      : sync.syncing
        ? 'Syncing…'
        : sync.enabled
          ? sync.lastSyncedAt
            ? `Up to date · ${formatSavedAt(sync.lastSyncedAt)}`
            : 'On'
          : 'Off. Back up and merge your archive with your account';

  const [logoutVisible, setLogoutVisible] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Uploads what the account is missing (or discards it), clears this device, then logs out
  const logOut = async (upload: boolean) => {
    if (!user) return;
    setLoggingOut(true);
    try {
      await backupAndClear(user.id, upload);
    } catch (err) {
      setLoggingOut(false);
      setLogoutVisible(false);
      Alert.alert(
        'Could not log out',
        `Your items couldn't be synced, so you're still signed in and nothing was removed. ${
          err instanceof Error ? err.message : ''
        }`
      );
      return;
    }
    const { error } = await signOut();
    setLoggingOut(false);
    setLogoutVisible(false);
    if (error) Alert.alert('Could not log out', error);
  };

  const handleSignOut = async () => {
    if (!user) return;
    let unsynced = true;
    try {
      unsynced = await hasUnsyncedChanges(user.id);
    } catch (err) {
      console.error('Failed to check for unsynced items:', err);
    }
    if (unsynced) setLogoutVisible(true);
    else void logOut(true);
  };
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [notifications, setNotifications] = useState(true);

  // Shared shadow style
  const softShadow = {
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  };

  // Reusable Menu Item Component
  const MenuItem = ({ 
    icon: Icon, 
    title, 
    subtitle, 
    color = '#64748B', 
    showChevron = true, 
    rightElement = null,
    onPress = () => {}
  }: any) => (
    <TouchableOpacity 
      onPress={onPress}
      activeOpacity={0.7}
      className="flex-row items-center py-4 px-5 border-b border-slate-100 last:border-b-0"
    >
      <View 
        className="p-2.5 rounded-xl mr-4"
        style={{ backgroundColor: `${color}15` }} // 15 is ~8% opacity
      >
        <Icon color={color} size={20} />
      </View>
      
      <View className="flex-1">
        <Text className="text-slate-800 font-semibold text-base">{title}</Text>
        {subtitle && (
          <Text className="text-slate-500 text-xs mt-0.5">{subtitle}</Text>
        )}
      </View>

      {rightElement ? rightElement : (
        showChevron && <ChevronRight color="#CBD5E1" size={20} />
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F9]" edges={['top']}>
      
      {/* --- HEADER --- */}
      <View className="px-5 pt-4 pb-4">
        <Text className="text-slate-900 text-3xl font-extrabold tracking-tight">Menu</Text>
      </View>

      <ScrollView 
        className="flex-1" 
        onScroll={onTabBarScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100 }}
      >
        {/* --- ACCOUNT CARD (an account is optional) --- */}
        {user ? (
          <View className="bg-white p-5 rounded-[24px] mb-6" style={softShadow}>
            <View className="flex-row items-center mb-4">
              <View className="bg-indigo-50 p-3.5 rounded-full mr-4">
                <UserRound color="#4F46E5" size={26} />
              </View>
              <View className="flex-1">
                <Text className="text-slate-900 text-xl font-bold" numberOfLines={1}>
                  {String(user.user_metadata?.display_name ?? user.email?.split('@')[0] ?? 'Account')}
                </Text>
                <Text className="text-slate-500 text-sm mt-0.5" numberOfLines={1}>
                  {user.email}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() =>
                confirmDestructive(
                  'Log out?',
                  'Are you sure you want to log out? Your items are removed from this device and come back when you sign in again.',
                  'Log out',
                  () => void handleSignOut()
                )
              }
              activeOpacity={0.85}
              accessibilityRole="button"
              className="flex-row items-center justify-center gap-2 bg-red-50 py-3.5 rounded-2xl"
            >
              <LogOut color="#EF4444" size={18} />
              <Text className="text-red-500 font-bold text-sm">Log out</Text>
            </TouchableOpacity>
          </View>
        ) : (
        <View className="bg-white p-5 rounded-[24px] mb-6" style={softShadow}>
          <View className="flex-row items-center mb-4">
            <View className="bg-indigo-50 p-3.5 rounded-full mr-4">
              <UserRound color="#4F46E5" size={26} />
            </View>
            <View className="flex-1">
              <Text className="text-slate-900 text-xl font-bold">Local only</Text>
              <Text className="text-slate-500 text-sm mt-0.5">
                Your items are saved on this device.
              </Text>
            </View>
          </View>
          <Text className="text-slate-500 text-[13px] leading-5 mb-4">
            Create a free account to back up your archive and sync it across devices. It&apos;s
            optional, and Relic works the same without one.
          </Text>
          <View className="flex-row gap-3">
            <TouchableOpacity
              onPress={() => router.push('/login')}
              activeOpacity={0.85}
              accessibilityRole="button"
              className="flex-1 bg-indigo-600 py-3.5 rounded-2xl items-center"
            >
              <Text className="text-white font-bold text-sm">Sign in</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/register')}
              activeOpacity={0.85}
              accessibilityRole="button"
              className="flex-1 bg-indigo-50 py-3.5 rounded-2xl items-center"
            >
              <Text className="text-indigo-700 font-bold text-sm">Create account</Text>
            </TouchableOpacity>
          </View>
        </View>
        )}

        {/* --- SECTION 1: SYNC & STORAGE --- */}
        <Text className="text-slate-500 text-xs font-bold uppercase tracking-widest ml-2 mb-2">
          Sync & Storage
        </Text>
        <View className="bg-white rounded-[24px] mb-6 overflow-hidden" style={softShadow}>
          <MenuItem
            icon={user && sync.enabled ? Cloud : CloudOff}
            title="Cloud Sync"
            subtitle={syncSubtitle}
            color="#10B981" // Emerald
            showChevron={!user}
            onPress={user ? undefined : () => router.push('/login')}
            rightElement={
              user ? (
                <Switch
                  value={sync.enabled}
                  onValueChange={(on) => (on ? turnSyncOn(user.id) : disableSync(user.id))}
                  trackColor={{ false: '#E2E8F0', true: '#10B981' }}
                  thumbColor="white"
                />
              ) : null
            }
          />
          {user && sync.enabled && (
            <MenuItem
              icon={RefreshCw}
              title="Sync now"
              subtitle="Merge with your account right away"
              color="#10B981" // Emerald
              showChevron={false}
              onPress={() => {
                void syncNow();
              }}
            />
          )}
          <MenuItem 
            icon={HardDrive} 
            title="Clear Cache" 
            subtitle="Free up local image storage"
            color="#F59E0B" // Amber
          />
        </View>

        {/* --- SECTION 2: APP PREFERENCES --- */}
        <Text className="text-slate-500 text-xs font-bold uppercase tracking-widest ml-2 mb-2">
          Preferences
        </Text>
        <View className="bg-white rounded-[24px] mb-6 overflow-hidden" style={softShadow}>
          <MenuItem 
            icon={Moon} 
            title="Dark Mode" 
            color="#8B5CF6" // Violet
            showChevron={false}
            rightElement={
              <Switch 
                value={isDarkMode} 
                onValueChange={setIsDarkMode}
                trackColor={{ false: '#E2E8F0', true: '#8B5CF6' }}
                thumbColor="white"
              />
            }
          />
          <MenuItem 
            icon={Bell} 
            title="Notifications" 
            subtitle="Daily resurface reminders"
            color="#EC4899" // Pink
            showChevron={false}
            rightElement={
              <Switch 
                value={notifications} 
                onValueChange={setNotifications}
                trackColor={{ false: '#E2E8F0', true: '#EC4899' }}
                thumbColor="white"
              />
            }
          />
        </View>

        {/* --- SECTION 3: DATA MANAGEMENT --- */}
        <Text className="text-slate-500 text-xs font-bold uppercase tracking-widest ml-2 mb-2">
          Data Management
        </Text>
        <View className="bg-white rounded-[24px] mb-6 overflow-hidden" style={softShadow}>
          <MenuItem 
            icon={Download} 
            title="Export Backup" 
            subtitle="Save your archive to a JSON file"
            color="#3B82F6" // Blue
          />
          <MenuItem 
            icon={Upload} 
            title="Import Data" 
            subtitle="Restore from a previous backup"
            color="#3B82F6" // Blue
          />
          <MenuItem 
            icon={Tag} 
            title="Manage Tags" 
            subtitle="Rename or delete existing tags"
            color="#F59E0B" // Amber
          />
          <MenuItem 
            icon={Trash2} 
            title="Recently Deleted" 
            subtitle="Items are kept for 30 days"
            color="#EF4444" // Red
            onPress={() => router.push('/trash')}
          />
        </View>

        {/* --- SECTION 4: SUPPORT & ABOUT --- */}
        <Text className="text-slate-500 text-xs font-bold uppercase tracking-widest ml-2 mb-2">
          About
        </Text>
        <View className="bg-white rounded-[24px] mb-6 overflow-hidden" style={softShadow}>
          <MenuItem
            icon={Info}
            title="About Relic"
            color="#64748B" // Slate
            onPress={() => router.push('/about')}
          />
          <MenuItem
            icon={HelpCircle}
            title="Help & Support"
            color="#64748B" // Slate
            onPress={() => router.push('/help')}
          />
          <MenuItem 
            icon={Shield} 
            title="Privacy Policy"
            color="#64748B" // Slate
            onPress={() => router.push('/privacy')}
          />
        </View>

        {/* --- APP VERSION --- */}
        <Text className="text-center text-slate-400 text-xs font-medium mb-4">
          Relic v{Constants.expoConfig?.version ?? '1.0.0'}
        </Text>

      </ScrollView>
      <LogoutModal
        visible={logoutVisible}
        busy={loggingOut}
        onClose={() => setLogoutVisible(false)}
        onSync={() => void logOut(true)}
        onDiscard={() => void logOut(false)}
      />
    </SafeAreaView>
  );
}