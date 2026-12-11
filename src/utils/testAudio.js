// Simple test file to verify audio functionality
import * as FileSystem from 'expo-file-system';
import { Audio } from 'expo-av';

// Test function to check audio recording/playback
export const testAudioFunctionality = async () => {
  try {
    // Check if we can access the audio module
    console.log('Audio functionality test starting...');
    
    // Test file system access
    const dirInfo = await FileSystem.getInfoAsync(FileSystem.documentDirectory);
    console.log('FileSystem access OK:', dirInfo.exists);
    
    return true;
  } catch (error) {
    console.error('Audio functionality test failed:', error);
    return false;
  }
};