import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// Import Screens
import HomeScreen from '../homepage/HomeScreen';
import FreshNoteScreen from '../homepage/FreshNoteScreen';
import SpotifyTrackScreen from '../homepage/SpotifyTrackScreen';

const Stack = createNativeStackNavigator();

export default function HomeStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="HomeMain" component={HomeScreen} />
      <Stack.Screen name="FreshNote" component={FreshNoteScreen} />
      <Stack.Screen name="SpotifyTrack" component={SpotifyTrackScreen} />
    </Stack.Navigator>
  );
}