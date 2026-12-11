import AsyncStorage from '@react-native-async-storage/async-storage';

export const MOOD_STYLE_KEY = '@daily_mirror_mood_style';

export const MOODS = [
  { id: '001', name: 'Happy' },
  { id: '002', name: 'Sad' },
  { id: '003', name: 'Angry' },
  { id: '004', name: 'Calm' },
  { id: '005', name: 'Tired' },
  { id: '006', name: 'Excited' },
  { id: '007', name: 'Workout' },
  { id: '008', name: 'Hearty' },
];

export const MOOD_STICKERS = {
  '001': {
    cloud: require('./cloud/C_001.webp'),
    soul: require('./soul/G_001.webp'),
  },
  '002': {
    cloud: require('./cloud/C_002.webp'),
    soul: require('./soul/G_002.webp'),
  },
  '003': {
    cloud: require('./cloud/C_003.webp'),
    soul: require('./soul/G_003.webp'),
  },
  '004': {
    cloud: require('./cloud/C_004.webp'),
    soul: require('./soul/G_004.webp'),
  },
  '005': {
    cloud: require('./cloud/C_005.webp'),
    soul: require('./soul/G_005.webp'),
  },
  '006': {
    cloud: require('./cloud/C_006.webp'),
    soul: require('./soul/G_006.webp'),
  },
  '007': {
    cloud: require('./cloud/C_007.webp'),
    soul: require('./soul/G_007.webp'),
  },
  '008': {
    cloud: require('./cloud/C_008.webp'),
    soul: require('./soul/G_008.webp'),
  },
};

export const getMoodSticker = (moodId, style = 'cloud') => {
  if (!moodId || !MOOD_STICKERS[moodId]) {
    return null;
  }

  return MOOD_STICKERS[moodId][style] || null;
};

export const getMoodName = (moodId) => {
  return MOODS.find(mood => mood.id === moodId)?.name || '';
};

// Read the user's selected sticker style
export const getMoodStyle = async () => {
  try {
    const savedStyle = await AsyncStorage.getItem(MOOD_STYLE_KEY);

    return savedStyle === 'soul' ? 'soul' : 'cloud';
  } catch (error) {
    console.error('Error loading mood style:', error);
    return 'cloud';
  }
};

// Save the user's selected sticker style
export const setMoodStyle = async (style) => {
  if (!['cloud', 'soul'].includes(style)) {
    return false;
  }

  try {
    await AsyncStorage.setItem(MOOD_STYLE_KEY, style);
    return true;
  } catch (error) {
    console.error('Error saving mood style:', error);
    return false;
  }
};