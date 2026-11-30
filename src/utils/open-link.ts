import { Alert, Linking, Platform } from 'react-native';

function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Asks before opening a web link, because it takes the user out of the app. */
export function confirmOpenLink(url: string, linkTitle: string) {
  const title = 'Leave Relic?';
  const message = `“${linkTitle}” will open ${siteName(url)} outside the app.`;
  const open = () => {
    Linking.openURL(url).catch((err) => console.error('Failed to open URL:', err));
  };

  // Alert does nothing on web, so use the browser's own confirmation there
  if (Platform.OS === 'web') {
    if (globalThis.confirm(`${title}\n\n${message}`)) open();
    return;
  }
  Alert.alert(
    title,
    message,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open link', onPress: open },
    ],
    // Lets Android users dismiss it by tapping outside or pressing Back
    { cancelable: true }
  );
}
