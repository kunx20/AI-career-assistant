export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type ThemeMode = ResolvedTheme;

export const THEME_STORAGE_KEY = 'ai-career-assistant-theme';

/**
 * Parses a persisted theme preference safely, defaulting to 'system'.
 */
export function resolveThemePreference(
  storedValue: string | null | undefined
): ThemePreference {
  if (storedValue === 'light' || storedValue === 'dark' || storedValue === 'system') {
    return storedValue;
  }
  return 'system';
}

/**
 * Resolves a preference ('light' | 'dark' | 'system') into the concrete rendered theme.
 */
export function resolveEffectiveTheme(
  preference: ThemePreference,
  prefersDark: boolean
): ResolvedTheme {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  return prefersDark ? 'dark' : 'light';
}

/**
 * Resolves the initial concrete theme from persisted storage or OS color-scheme preference.
 * Explicit light/dark preference takes precedence over OS preference; 'system' follows OS.
 */
export function resolveInitialTheme(
  storedValue: string | null | undefined,
  prefersDark: boolean
): ResolvedTheme {
  return resolveEffectiveTheme(resolveThemePreference(storedValue), prefersDark);
}

/**
 * Toggles between light and dark concrete theme modes.
 */
export function getNextTheme(current: ResolvedTheme): ResolvedTheme {
  return current === 'dark' ? 'light' : 'dark';
}

/**
 * Cycles theme preference across light -> dark -> system -> light.
 */
export function getNextThemePreference(current: ThemePreference): ThemePreference {
  if (current === 'light') return 'dark';
  if (current === 'dark') return 'system';
  return 'light';
}
