
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

import { themes } from './themes';
import { themeImages } from './themeImages';

const THEME_KEY = '@daily_mirror_theme';
const NAVBAR_APPEARANCE_KEY = '@daily_mirror_navbar_appearance';

const ThemeContext = createContext(null);

// Copy gallery images into permanent app storage.
const saveImagePermanently = async (imageUri) => {
  if (!imageUri) return null;

  const cleanUri = imageUri.split('?')[0];

  let extension = cleanUri.split('.').pop()?.toLowerCase();

  if (!['jpg', 'jpeg', 'png', 'webp'].includes(extension)) {
    extension = 'jpg';
  }

  // Keep each selected photo at a distinct path. Replacing the same path can
  // leave React Native's native image cache serving the previous bitmap.
  const destination =
    `${FileSystem.documentDirectory}daily_mirror_theme_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2)}.${extension}`;

  await FileSystem.copyAsync({
    from: imageUri,
    to: destination,
  });

  return destination;
};

export function ThemeProvider({ children }) {
  const [themeId, setThemeId] = useState('default');
  const [customTheme, setCustomTheme] = useState(null);
  const [navbarAppearance, setNavbarAppearance] = useState('light');
  const [loading, setLoading] = useState(true);

  // Load previously selected theme.
  useEffect(() => {
    const loadTheme = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem(THEME_KEY);
        const savedNavbarAppearance = await AsyncStorage.getItem(NAVBAR_APPEARANCE_KEY);

        if (savedNavbarAppearance === 'light' || savedNavbarAppearance === 'dark') {
          setNavbarAppearance(savedNavbarAppearance);
        }

        if (!savedTheme) return;

        // Built-in colour themes.
        if (themes[savedTheme]) {
          setThemeId(savedTheme);
          return;
        }

        // Custom photo-generated themes.
        try {
          const parsed = JSON.parse(savedTheme);

          if (parsed?.id === 'custom' && parsed.background) {
            setCustomTheme(parsed);
            setThemeId('custom');
          }
        } catch {
          console.log('Using default theme.');
        }
      } catch (error) {
        console.error('Error loading theme:', error);
      } finally {
        setLoading(false);
      }
    };

    loadTheme();
  }, []);

  // Apply a predefined colour theme.
  const changeTheme = async (newThemeId) => {
    if (!themes[newThemeId]) return false;

    try {
      await AsyncStorage.setItem(THEME_KEY, newThemeId);

      setCustomTheme(null);
      setThemeId(newThemeId);

      return true;
    } catch (error) {
      console.error('Error changing theme:', error);
      return false;
    }
  };

  const changeNavbarAppearance = async (appearance) => {
    if (appearance !== 'light' && appearance !== 'dark') return false;

    try {
      await AsyncStorage.setItem(NAVBAR_APPEARANCE_KEY, appearance);
      setNavbarAppearance(appearance);
      return true;
    } catch (error) {
      console.error('Error changing navbar appearance:', error);
      return false;
    }
  };

  // Apply a generated theme and save its background image.
  const applyGeneratedTheme = async (
    generatedTheme,
    imageOptions = {}
  ) => {
    if (!generatedTheme?.background || !generatedTheme?.primary) {
      return false;
    }

    try {
      let backgroundImageId = null;
      let backgroundImageUri = null;

      // Bundled theme image.
      if (imageOptions.backgroundImageId) {
        backgroundImageId = imageOptions.backgroundImageId;
      }

      // Image selected from the device gallery.
      else if (imageOptions.imageUri) {
        backgroundImageUri = await saveImagePermanently(
          imageOptions.imageUri
        );
      }

      const custom = {
        ...generatedTheme,
        id: 'custom',
        backgroundImageId,
        backgroundImageUri,
      };

      await AsyncStorage.setItem(
        THEME_KEY,
        JSON.stringify(custom)
      );

      setCustomTheme(custom);
      setThemeId('custom');

      return true;
    } catch (error) {
      console.error('Error saving custom theme:', error);
      return false;
    }
  };

  // Reset to default.
  const resetTheme = async () => {
    return changeTheme('default');
  };

  const colors =
    themeId === 'custom'
      ? customTheme || themes.default
      : themes[themeId] || themes.default;
  const isDark = typeof colors.isDark === 'boolean'
    ? colors.isDark
    : false;
  const accent = colors.accent || colors.primary;

  // Resolve the currently selected background image.
  let backgroundImage = null;

  if (themeId === 'custom' && customTheme) {
    if (customTheme.backgroundImageId) {
      const selectedImage = themeImages.find(
        item => item.id === customTheme.backgroundImageId
      );

      backgroundImage = selectedImage?.image || null;
    } else if (customTheme.backgroundImageUri) {
      backgroundImage = {
        uri: customTheme.backgroundImageUri,
      };
    }
  }

  const value = {
    themeId,
    colors,
    isDark,
    accent,
    navbarAppearance,
    themes,
    backgroundImage,
    changeTheme,
    changeNavbarAppearance,
    applyGeneratedTheme,
    resetTheme,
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
