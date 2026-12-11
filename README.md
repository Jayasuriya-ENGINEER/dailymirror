# MyDairy - Personal Diary Application

A beautiful, privacy-focused diary application built with React Native and Expo.

## Features

### 📝 Journaling
- Create rich text diary entries with timestamps
- Clean, distraction-free writing interface

### 📸 Media Support
- Attach images to your diary entries
- Import photos from your device or take new ones

### 🎵 Audio Support
- Record audio directly in the app
- Import audio files from device storage
- Play back audio recordings in your entries
- Full playback controls with visual feedback
- Add Spotify tracks by URL or browse in Spotify app

### 📅 Calendar View
- Browse your entries by date
- Visual calendar marking dates with entries
- Quick access to historical entries

### 💾 Backup & Restore
- Export all your entries as ZIP files
- Import previous backups to restore your data
- All media (images and audio) included in backups

### 🎨 Beautiful UI
- Slide-up panel for quick note viewing
- Intuitive navigation with bottom tabs
- Modern, clean design with thoughtful animations

## Technical Details

### Built With
- React Native
- Expo
- react-native-calendars
- expo-file-system
- expo-audio
- expo-image-picker
- expo-document-picker

### Data Storage
- Local storage using AsyncStorage
- Media files stored in app's document directory
- No cloud synchronization - your data stays private

### Permissions
- Camera (for taking photos)
- Microphone (for recording audio)
- Storage (for importing/exporting files)

## Getting Started

1. Clone the repository
2. Install dependencies:
   ```
   npm install
   ```
3. Start the development server:
   ```
   npx expo start
   ```
4. Launch on your device or simulator

## Screens

### Home Screen
- Quick note creation with floating action button
- Slide-up panel showing your latest entry
- Intuitive date display

### Calendar Screen
- Monthly view of your entries
- Tap any date to see entries from that day
- Visual indicators for days with entries

### Profile Screen
- Export your data as a ZIP backup
- Import data from a previous backup
- View app statistics

## File Structure
```
src/
├── homepage/
│   ├── FreshNoteScreen.js    # Create new entries
│   ├── HomeScreen.js         # Main dashboard
│   └── HomeStack.js          # Navigation stack
├── calendar/
│   └── CalendarScreen.js     # Calendar view
├── profile/
│   └── ProfileScreen.js      # Backup and settings
├── navigation/
│   ├── AppNavigator.js       # Main tab navigator
│   └── HomeStack.js          # Home screen stack
└── utils/
    └── storage.js            # Data persistence
```

## Recent Improvements

### Audio Support (Latest)
- Added complete audio recording, import, and playback functionality
- Fixed permission handling for microphone access
- Integrated audio with existing backup/restore system

### Enhanced Export/Import
- Fixed issues with media asset handling
- Improved error handling and user feedback
- More robust backup file processing

## Privacy

This app stores all your data locally on your device. No information is transmitted to any servers or third parties. Your diary entries, images, and audio recordings remain private to you.

## Contributing

Contributions are welcome! Feel free to submit issues or pull requests.

## License

This project is licensed under the MIT License - see the LICENSE file for details.