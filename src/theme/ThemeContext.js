
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { themes } from './themes';

const THEME_KEY = '@daily_mirror_theme';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [themeId, setThemeId] = useState('default');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem(THEME_KEY);

        if (savedTheme && themes[savedTheme]) {
          setThemeId(savedTheme);
        }
      } catch (error) {
        console.error('Error loading theme:', error);
      } finally {
        setLoading(false);
      }
    };

    loadTheme();
  }, []);

  const changeTheme = async (newThemeId) => {
    if (!themes[newThemeId]) {
      return false;
    }

    try {
      await AsyncStorage.setItem(THEME_KEY, newThemeId);
      setThemeId(newThemeId);
      return true;
    } catch (error) {
      console.error('Error changing theme:', error);
      return false;
    }
  };

  const value = {
    themeId,
    colors: themes[themeId],
    themes,
    changeTheme,
    loading,
  };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeContext() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error(
      'useThemeContext must be used inside ThemeProvider'
    );
  }

  return context;
}
