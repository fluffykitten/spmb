import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_THEME,
  getContrastTextColor,
  hexToRgba,
  isValidThemeId,
  normalizeHexColor,
  ThemeId,
} from '../lib/themes';

const LS_THEME_KEY = 'spmb_ui_theme';
const LS_ACCENT_KEY = 'spmb_ui_accent_color';

interface ThemeContextValue {
  theme: ThemeId;
  accentColor: string;
  isMinimalist: boolean;
  isHeritage: boolean;
  isEditorial: boolean;
  loading: boolean;
  setThemeConfig: (nextTheme: ThemeId, nextAccent: string) => Promise<void>;
  refreshTheme: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function readInitialTheme(): ThemeId {
  try {
    const stored = localStorage.getItem(LS_THEME_KEY);
    return isValidThemeId(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function readInitialAccent(): string {
  try {
    const stored = localStorage.getItem(LS_ACCENT_KEY);
    return normalizeHexColor(stored, DEFAULT_ACCENT_COLOR);
  } catch {
    return DEFAULT_ACCENT_COLOR;
  }
}

function applyThemeToDom(theme: ThemeId, accentColor: string) {
  const root = document.documentElement;
  if (theme === 'default') {
    root.removeAttribute('data-theme');
  } else {
    root.dataset.theme = theme;
  }

  const normalizedAccent = normalizeHexColor(accentColor, DEFAULT_ACCENT_COLOR);
  root.style.setProperty('--theme-accent', normalizedAccent);
  root.style.setProperty('--theme-accent-fg', getContrastTextColor(normalizedAccent));
  root.style.setProperty('--theme-accent-soft', hexToRgba(normalizedAccent, 0.1));
  root.style.setProperty('--theme-accent-ring', hexToRgba(normalizedAccent, 0.2));
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<ThemeId>(readInitialTheme);
  const [accentColor, setAccentColor] = useState<string>(readInitialAccent);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    applyThemeToDom(theme, accentColor);
  }, [theme, accentColor]);

  const refreshTheme = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('app_config')
        .select('key, value')
        .in('key', ['ui_theme', 'ui_accent_color']);

      if (error) {
        return;
      }

      let nextTheme: ThemeId = DEFAULT_THEME;
      let nextAccent: string = DEFAULT_ACCENT_COLOR;

      for (const row of data ?? []) {
        if (row.key === 'ui_theme' && isValidThemeId(row.value)) {
          nextTheme = row.value;
        }
        if (row.key === 'ui_accent_color') {
          nextAccent = normalizeHexColor(row.value, DEFAULT_ACCENT_COLOR);
        }
      }

      setTheme(nextTheme);
      setAccentColor(nextAccent);
      try {
        localStorage.setItem(LS_THEME_KEY, nextTheme);
        localStorage.setItem(LS_ACCENT_KEY, nextAccent);
      } catch {
        // Ignore storage quota errors
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshTheme();
  }, [refreshTheme]);

  const setThemeConfig = useCallback(async (nextTheme: ThemeId, nextAccent: string) => {
    const normalizedAccent = normalizeHexColor(nextAccent, DEFAULT_ACCENT_COLOR);

    const { error } = await supabase
      .from('app_config')
      .upsert(
        [
          { key: 'ui_theme', value: nextTheme },
          { key: 'ui_accent_color', value: normalizedAccent },
        ],
        { onConflict: 'key' },
      );

    if (error) {
      throw new Error(error.message || 'Gagal menyimpan pengaturan tema');
    }

    setTheme(nextTheme);
    setAccentColor(normalizedAccent);
    try {
      localStorage.setItem(LS_THEME_KEY, nextTheme);
      localStorage.setItem(LS_ACCENT_KEY, normalizedAccent);
    } catch {
      // Ignore storage errors
    }
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        accentColor,
        isMinimalist: theme === 'minimalist',
        isHeritage: theme === 'heritage',
        isEditorial: theme === 'minimalist' || theme === 'heritage',
        loading,
        setThemeConfig,
        refreshTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
