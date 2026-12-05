import { useColorScheme } from 'react-native';
import { palette, type Palette } from '../constants/palette';

/** The colours for the current light or dark mode, for icons and inline styles. */
export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? palette.dark : palette.light;
}
