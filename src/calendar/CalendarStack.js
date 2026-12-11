
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import CalendarScreen from './CalendarScreen';
import Viewscreen from './Viewscreen';

const Stack = createNativeStackNavigator();

export default function CalendarStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen
        name="CalendarMain"
        component={CalendarScreen}
      />

      <Stack.Screen
        name="Viewscreen"
        component={Viewscreen}
      />
    </Stack.Navigator>
  );
}
