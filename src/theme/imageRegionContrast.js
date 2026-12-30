import { Image } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { getColors } from 'react-native-image-colors';

// Small controls such as the theme icon occupy only a few percent of the screen.
const MIN_REGION = 0.01;

const colorBrightness = color => {
  if (typeof color !== 'string') return null;
  const match = color.match(/^#([\da-f]{6})$/i);
  if (!match) return null;
  const hex = match[1];
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000;
};

const getImageSize = source => new Promise((resolve, reject) => {
  const resolved = typeof source === 'number'
    ? Image.resolveAssetSource(source)
    : source;
  if (!resolved?.uri) return reject(new Error('Image source is unavailable'));
  Image.getSize(resolved.uri, (width, height) => resolve({
    uri: resolved.uri,
    width,
    height,
  }), reject);
});

// Region bounds use screen layout units. Translate them through ImageBackground's
// cover scale and crop so the sampled pixels match the visible area on any device.
export async function getImageRegionTextColor(source, viewport, region) {
  let cropUri;
  try {
    if (!source || !viewport?.width || !viewport?.height || !region?.width || !region?.height) return null;
    // Load on demand so an older development build without this native module
    // can still open the app and use the existing theme-based contrast fallback.
    const ImageManipulator = await import('expo-image-manipulator');
    const image = await getImageSize(source);
    const scale = Math.max(viewport.width / image.width, viewport.height / image.height);
    const renderedWidth = image.width * scale;
    const renderedHeight = image.height * scale;
    const cropX = (renderedWidth - viewport.width) / 2;
    const cropY = (renderedHeight - viewport.height) / 2;
    const left = Math.max(0, Math.min(1, region.x / viewport.width));
    const top = Math.max(0, Math.min(1, region.y / viewport.height));
    const right = Math.max(left, Math.min(1, (region.x + region.width) / viewport.width));
    const bottom = Math.max(top, Math.min(1, (region.y + region.height) / viewport.height));
    if (right - left < MIN_REGION || bottom - top < MIN_REGION) return null;

    const originX = Math.max(0, Math.floor((left * viewport.width + cropX) / scale));
    const originY = Math.max(0, Math.floor((top * viewport.height + cropY) / scale));
    const width = Math.max(1, Math.min(image.width - originX, Math.ceil((right - left) * viewport.width / scale)));
    const height = Math.max(1, Math.min(image.height - originY, Math.ceil((bottom - top) * viewport.height / scale)));
    const result = await ImageManipulator.manipulateAsync(image.uri, [
      { crop: { originX, originY, width, height } },
      { resize: { width: 32, height: 32 } },
    ], { compress: 0.25, format: ImageManipulator.SaveFormat.JPEG });
    cropUri = result.uri;

    const palette = await getColors(cropUri, { cache: false });
    // The crop is already limited to the control's backdrop. Its average is a
    // steadier contrast signal than a palette's dominant accent color.
    const candidates = [palette.average, palette.background, palette.dominant, palette.primary];
    const brightness = candidates.map(colorBrightness).find(value => value !== null);
    // HomeScreen darkens the photo with a 22% black overlay before rendering.
    const displayedBrightness = brightness === undefined ? null : brightness * 0.78;
    return displayedBrightness === null ? null : displayedBrightness < 145 ? '#FFFFFF' : '#222222';
  } catch (error) {
    console.warn('Could not sample image region for text contrast:', error);
    return null;
  } finally {
    if (cropUri) FileSystem.deleteAsync(cropUri, { idempotent: true }).catch(() => {});
  }
}
