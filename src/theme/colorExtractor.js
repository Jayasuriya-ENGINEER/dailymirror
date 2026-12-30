
import { getColors } from 'react-native-image-colors';

// Convert a colour into a valid hexadecimal value.
const normalizeHex = (color, fallback) => {
  if (typeof color !== 'string') return fallback;

  const value = color.trim();

  if (/^#[0-9a-fA-F]{6}$/.test(value)) {
    return value.toUpperCase();
  }

  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    return (
      '#' +
      value[1] + value[1] +
      value[2] + value[2] +
      value[3] + value[3]
    ).toUpperCase();
  }

  return fallback;
};

// Mix two colours.
const mixColors = (color1, color2, amount) => {
  const hex1 = color1.replace('#', '');
  const hex2 = color2.replace('#', '');

  const result = [0, 2, 4].map(index => {
    const first = parseInt(hex1.slice(index, index + 2), 16);
    const second = parseInt(hex2.slice(index, index + 2), 16);

    return Math.round(
      first * (1 - amount) + second * amount
    ).toString(16).padStart(2, '0');
  });

  return '#' + result.join('').toUpperCase();
};

// Calculate brightness.
const getBrightness = hex => {
  const value = hex.replace('#', '');

  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);

  return (r * 299 + g * 587 + b * 114) / 1000;
};

export const generateThemeFromImage = async (imageUri) => {

  const fallback = '#D9A8BD';

  try {

    const result = await getColors(imageUri, {
      fallback,
      cache: true,
      key: imageUri,
    });

    // Support Android and iOS result formats.
    const candidates = [
      result.vibrant,
      result.lightVibrant,
      result.darkVibrant,
      result.primary,
      result.secondary,
      result.dominant,
      result.background,
      result.muted,
      result.lightMuted,
      result.average,
      result.detail,
    ];

    const extracted = candidates
      .map(color => normalizeHex(color, null))
      .filter(Boolean);

    const unique = [...new Set(extracted)];

    const dominant = unique[0] || fallback;

    const primary =
      unique.find(color => getBrightness(color) < 190)
      || mixColors(dominant, '#65445A', 0.45);

    // Generate a light, readable theme even from dark photographs.
    const background = mixColors(
      dominant,
      '#FFFFFF',
      0.91
    );

    const surface = mixColors(
      dominant,
      '#FFFFFF',
      0.96
    );

    const surfaceSecondary = mixColors(
      dominant,
      '#FFFFFF',
      0.78
    );

    const text =
      getBrightness(background) > 145
        ? '#302832'
        : '#FFFFFF';

    const textSecondary = mixColors(
      text,
      background,
      0.35
    );

    const theme = {
      id: 'custom',
      name: 'My Photo Theme',
      // Use the original photo's dominant tone to choose legible home text.
      isDark: getBrightness(dominant) < 145,

      background,
      surface,
      surfaceSecondary,

      text,
      textSecondary,

      muted: mixColors(background, text, 0.25),

      primary,
      accent: primary,
      primaryText: '#FFFFFF',

      border: mixColors(background, primary, 0.18),

      danger: '#D45B68',
      success: '#4F9565',

      calendarSelected: primary,
      calendarToday: primary,

      preview: [
        background,
        surfaceSecondary,
        primary,
      ],
    };

    return theme;

  } catch (error) {

    console.error('Image colour extraction error:', error);

    throw new Error(
      'Could not extract colours from this image. Please try another photograph.'
    );
  }
};
