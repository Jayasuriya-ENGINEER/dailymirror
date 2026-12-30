import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import ProfileScreen from './ProfileScreen';
import DailyRitualScreen from './DailyRitualScreen';
import DailyQuotesScreen from './DailyQuotesScreen';
import { PasscodeLockScreen } from './PasscodeScreens';

const Stack = createNativeStackNavigator();

export default function ProfileStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ProfileMain" component={ProfileScreen} />
      <Stack.Screen name="NotificationManagement" component={DailyRitualScreen} />
      <Stack.Screen name="DailyQuotes" component={DailyQuotesScreen} />
      <Stack.Screen name="PasscodeLock" component={PasscodeLockScreen} />
    </Stack.Navigator>
  );
}
