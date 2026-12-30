import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

export default function SpotifyMark({ size = 24, color = '#1DB954' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel="Spotify">
      <Circle cx="12" cy="12" r="12" fill={color} />
      <Path
        d="M5.4 9.1c4.7-1.4 9.9-.9 13.5 1.3M6.2 12.5c3.8-1.1 8-.7 11 1M7 15.7c3-.8 6.2-.5 8.6.8"
        fill="none"
        stroke="#fff"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </Svg>
  );
}
