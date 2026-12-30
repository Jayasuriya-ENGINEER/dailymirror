import AsyncStorage from '@react-native-async-storage/async-storage';

export const MOOD_STYLE_KEY = '@daily_mirror_mood_style';

export const MOOD_STICKER_PACKS = [
  { id: 'cloud', name: 'Cloud' },
  { id: 'ghost', name: 'Ghost' },
  { id: 'bunny', name: 'Bunny' },
  { id: 'cat', name: 'Cat' },
  { id: 'smile', name: 'Smile' },
  { id: 'soul', name: 'Soul' },
];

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
    ghost: require('./ghost/CG_001.webp'),
    bunny: require('./bunny/B_001.webp'),
    cat: require('./cat/CT_001.webp'),
    smile: require('./smile/S_001.webp'),
  },
  '002': {
    cloud: require('./cloud/C_002.webp'),
    soul: require('./soul/G_002.webp'),
    ghost: require('./ghost/CG_002.webp'),
    bunny: require('./bunny/B_002.webp'),
    cat: require('./cat/CT_002.webp'),
    smile: require('./smile/S_002.webp'),
  },
  '003': {
    cloud: require('./cloud/C_003.webp'),
    soul: require('./soul/G_003.webp'),
    ghost: require('./ghost/CG_003.webp'),
    bunny: require('./bunny/B_003.webp'),
    cat: require('./cat/CT_003.webp'),
    smile: require('./smile/S_003.webp'),
  },
  '004': {
    cloud: require('./cloud/C_004.webp'),
    soul: require('./soul/G_004.webp'),
    ghost: require('./ghost/CG_004.webp'),
    bunny: require('./bunny/B_004.webp'),
    cat: require('./cat/CT_004.webp'),
    smile: require('./smile/S_004.webp'),
  },
  '005': {
    cloud: require('./cloud/C_005.webp'),
    soul: require('./soul/G_005.webp'),
    ghost: require('./ghost/CG_005.webp'),
    bunny: require('./bunny/B_005.webp'),
    cat: require('./cat/CT_005.webp'),
    smile: require('./smile/S_005.webp'),
  },
  '006': {
    cloud: require('./cloud/C_006.webp'),
    soul: require('./soul/G_006.webp'),
    ghost: require('./ghost/CG_006.webp'),
    bunny: require('./bunny/B_006.webp'),
    cat: require('./cat/CT_006.webp'),
    smile: require('./smile/S_006.webp'),
  },
  '007': {
    cloud: require('./cloud/C_007.webp'),
    soul: require('./soul/G_007.webp'),
    ghost: require('./ghost/CG_007.webp'),
    bunny: require('./bunny/B_007.webp'),
    cat: require('./cat/CT_007.webp'),
    smile: require('./smile/S_007.webp'),
  },
  '008': {
    cloud: require('./cloud/C_008.webp'),
    soul: require('./soul/G_008.webp'),
    ghost: require('./ghost/CG_008.webp'),
    bunny: require('./bunny/B_008.webp'),
    cat: require('./cat/CT_008.webp'),
    smile: require('./smile/S_008.webp'),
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

    return MOOD_STICKER_PACKS.some(pack => pack.id === savedStyle)
      ? savedStyle
      : 'cloud';
  } catch (error) {
    console.error('Error loading mood style:', error);
    return 'cloud';
  }
};

// Save the user's selected sticker style
export const setMoodStyle = async (style) => {
  if (!MOOD_STICKER_PACKS.some(pack => pack.id === style)) {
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
