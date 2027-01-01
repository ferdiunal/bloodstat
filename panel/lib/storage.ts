import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// On a phone this is the keychain, because the key reads and changes everything. In a browser there is no key to keep,
// only settings such as the theme.

export async function load(name: string): Promise<string | null> {
  try {
    return Platform.OS === 'web' ? localStorage.getItem(`bloodstat.${name}`) : await SecureStore.getItemAsync(`bloodstat.${name}`);
  } catch {
    return null;
  }
}

export async function save(name: string, value: string | null): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (value === null) localStorage.removeItem(`bloodstat.${name}`);
      else localStorage.setItem(`bloodstat.${name}`, value);
    } else if (value === null) await SecureStore.deleteItemAsync(`bloodstat.${name}`);
    else await SecureStore.setItemAsync(`bloodstat.${name}`, value);
  } catch {
    // A browser can forbid it. Then the panel asks again next time.
  }
}
