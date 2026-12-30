
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const STORAGE_KEY = '@daily_mirror_entries';
const PROFILE_PHOTO_KEY = '@daily_mirror_profile_photo';
const APP_FIRST_LAUNCH_KEY = '@daily_mirror_first_launch_at';
const MOOD_HINT_DISMISSED_KEY = '@daily_mirror_mood_hint_dismissed';

export const getOrCreateAppFirstLaunchAt = async () => {
  try {
    const saved = await AsyncStorage.getItem(APP_FIRST_LAUNCH_KEY);
    if (saved && Number.isFinite(Number(saved))) return Number(saved);

    const firstLaunchAt = Date.now();
    await AsyncStorage.setItem(APP_FIRST_LAUNCH_KEY, String(firstLaunchAt));
    return firstLaunchAt;
  } catch (error) {
    console.error('Error loading first launch time:', error);
    return Date.now();
  }
};

export const getMoodHintDismissed = async () => {
  try {
    return (await AsyncStorage.getItem(MOOD_HINT_DISMISSED_KEY)) === 'true';
  } catch (error) {
    console.error('Error loading mood hint state:', error);
    return true;
  }
};

export const setMoodHintDismissed = async () => {
  try {
    await AsyncStorage.setItem(MOOD_HINT_DISMISSED_KEY, 'true');
  } catch (error) {
    console.error('Error saving mood hint state:', error);
  }
};

export const getProfilePhoto = async () => {
  try {
    return await AsyncStorage.getItem(PROFILE_PHOTO_KEY);
  } catch (error) {
    console.error('Error loading profile photo:', error);
    return null;
  }
};

export const setProfilePhoto = async uri => {
  try {
    if (uri) {
      await AsyncStorage.setItem(PROFILE_PHOTO_KEY, uri);
    } else {
      await AsyncStorage.removeItem(PROFILE_PHOTO_KEY);
    }
    return true;
  } catch (error) {
    console.error('Error saving profile photo:', error);
    return false;
  }
};

// Maximum attachments
export const MAX_IMAGES = 7;
export const MAX_AUDIO = 7;

// Ensure assets directory exists
export const getAssetsDir = async () => {
  const dir = `${FileSystem.documentDirectory}assets`;

  await FileSystem.makeDirectoryAsync(dir, {
    intermediates: true,
  }).catch(() => {});

  return { uri: dir };
};

// Get all entries as JSON string
export const getAllDataString = async () => {
  try {
    const data = await AsyncStorage.getItem(STORAGE_KEY);
    return data || '[]';
  } catch (error) {
    console.error('Error getting data:', error);
    return '[]';
  }
};

// Overwrite all entries
export const overwriteAllData = async (dataString) => {
  try {
    const parsed = JSON.parse(dataString);

    if (!Array.isArray(parsed)) {
      throw new Error('Entries must be an array');
    }

    await AsyncStorage.setItem(STORAGE_KEY, dataString);
    return true;
  } catch (error) {
    console.error('Error overwriting data:', error);
    return false;
  }
};

// Save a new entry
export const saveEntry = async (entry) => {
  try {
    const existingData = await AsyncStorage.getItem(STORAGE_KEY);
    const entries = existingData ? JSON.parse(existingData) : [];

    entries.unshift(entry);

    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(entries)
    );

    return true;
  } catch (error) {
    console.error('Error saving entry:', error);
    return false;
  }
};

// Get all entries
export const getEntries = async () => {
  try {
    const data = await AsyncStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Error getting entries:', error);
    return [];
  }
};

// Get entries for a specific date
export const getEntriesByDate = async (dateString) => {
  const entries = await getEntries();

  return entries.filter(entry =>
    entry.date?.startsWith(dateString)
  );
};

// Copy image/audio into permanent app storage
export const copyAssetToApp = async (
  sourceUri,
  fileExtension = 'dat'
) => {
  try {
    if (!sourceUri) return null;

    const assetsDir = await getAssetsDir();

    const safeExtension = String(fileExtension)
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase() || 'dat';

    const uniqueName =
      `file_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 9)}.${safeExtension}`;

    const destPath = `${assetsDir.uri}/${uniqueName}`;

    await FileSystem.copyAsync({
      from: sourceUri,
      to: destPath,
    });

    const info = await FileSystem.getInfoAsync(destPath);

    if (!info.exists) {
      throw new Error('Copied asset was not found');
    }

    return destPath;
  } catch (error) {
    console.error('Error copying asset:', error);
    return null;
  }
};

// Delete an asset file
export const deleteAsset = async (fileUri) => {
  try {
    if (!fileUri) return;

    const info = await FileSystem.getInfoAsync(fileUri);

    if (info.exists) {
      await FileSystem.deleteAsync(fileUri);
    }
  } catch (error) {
    console.error('Error deleting asset:', error);
  }
};

//FOR UPDATING THE ENTRIES

export const updateEntry = async (updatedEntry) => {
  try {
    const existingData = await AsyncStorage.getItem(STORAGE_KEY);
    const entries = existingData ? JSON.parse(existingData) : [];

    const updatedEntries = entries.map((entry) =>
      entry.id === updatedEntry.id ? updatedEntry : entry
    );

    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(updatedEntries)
    );

    return true;
  } catch (error) {
    console.error('Error updating entry:', error);
    return false;
  }
};








const DAILY_MOODS_KEY = '@daily_mirror_daily_moods';
const DAILY_MOODS_MIGRATED_KEY = '@daily_mirror_moods_migrated';

// Convert a date into a local YYYY-MM-DD key.
export const getDateKey = (date) => {
  const parsed = date instanceof Date ? date : new Date(date);

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

// Get all saved daily moods.
export const getAllDayMoods = async () => {
  try {
    const data = await AsyncStorage.getItem(DAILY_MOODS_KEY);
    const moods = data ? JSON.parse(data) : {};

    const migrated = await AsyncStorage.getItem(
      DAILY_MOODS_MIGRATED_KEY
    );

    if (migrated !== 'true') {
      const entries = await getEntries();

      entries.forEach((entry) => {
        if (!entry.date || !entry.moodId) return;

        const dateKey = getDateKey(entry.date);

        if (!moods[dateKey]) {
          moods[dateKey] = entry.moodId;
        }
      });

      await AsyncStorage.setItem(
        DAILY_MOODS_KEY,
        JSON.stringify(moods)
      );

      await AsyncStorage.setItem(
        DAILY_MOODS_MIGRATED_KEY,
        'true'
      );
    }

    return moods;
  } catch (error) {
    console.error('Error loading daily moods:', error);
    return {};
  }
};

// Get the mood for one particular date.
export const getDayMood = async (dateKey) => {
  const moods = await getAllDayMoods();
  return moods[dateKey] || null;
};

// Set or change the mood for a date.
export const setDayMood = async (dateKey, moodId) => {
  try {
    const moods = await getAllDayMoods();

    if (moodId) {
      moods[dateKey] = moodId;
    } else {
      delete moods[dateKey];
    }

    await AsyncStorage.setItem(
      DAILY_MOODS_KEY,
      JSON.stringify(moods)
    );

    return true;
  } catch (error) {
    console.error('Error saving daily mood:', error);
    return false;
  }
};

// Remove a day's mood.
export const removeDayMood = async (dateKey) => {
  return setDayMood(dateKey, null);
};
