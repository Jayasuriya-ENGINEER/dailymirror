import { Linking } from 'react-native';

const SPOTIFY_TYPES = 'track|album|playlist|artist|show|episode|audiobook|user|collection|folder';

export const normalizeSpotifyLink = value => {
  const input = String(value || '').trim();
  if (!input) return null;

  if (new RegExp(`^spotify:(?:${SPOTIFY_TYPES}):[a-zA-Z0-9]+$`, 'i').test(input)) {
    return input;
  }

  let candidate = input;
  if (/^(?:open\.spotify\.com|www\.open\.spotify\.com|spotify\.link)\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  } else if (!/^https?:\/\//i.test(candidate)) {
    return null;
  }

  const match = candidate.match(/^https?:\/\/([^/?#]+)(\/[^?#]*)?([?#].*)?$/i);
  if (!match) return null;

  const host = match[1].toLowerCase().replace(/^www\./, '');
  const path = match[2] || '/';
  const suffix = match[3] || '';
  if (host !== 'open.spotify.com' && host !== 'spotify.link') return null;

  if (host === 'open.spotify.com') {
    const resourcePath = path.replace(/^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?/i, '/');
    if (!new RegExp(`^/(?:${SPOTIFY_TYPES})/[a-zA-Z0-9]+(?:/|$)`, 'i').test(resourcePath)) {
      return null;
    }
  }

  return `https://${host}${path}${suffix}`;
};

const getSpotifyAppUri = link => {
  const match = link.match(/^https:\/\/open\.spotify\.com\/(?:intl-[^/]+\/)?(track|album|playlist|artist|show|episode|audiobook)\/([a-zA-Z0-9]+)/i);
  return match ? `spotify:${match[1].toLowerCase()}:${match[2]}` : null;
};

export const openSpotifyLink = async value => {
  const link = normalizeSpotifyLink(value);
  if (!link) throw new Error('This is not a supported Spotify link.');

  const appUri = link.startsWith('spotify:') ? link : getSpotifyAppUri(link);
  if (appUri) {
    try {
      await Linking.openURL(appUri);
      return;
    } catch {
      // Open the HTTPS Universal Link when the Spotify app is not available.
    }
  }

  const uriMatch = link.match(/^spotify:([a-z]+):([a-zA-Z0-9]+)$/i);
  const fallbackLink = uriMatch
    ? `https://open.spotify.com/${uriMatch[1].toLowerCase()}/${uriMatch[2]}`
    : link;
  await Linking.openURL(fallbackLink);
};
