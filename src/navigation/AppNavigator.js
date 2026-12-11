
import React from 'react';

import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';

import HomeStack from '../homepage/HomeStack';
import CalendarStack from '../calendar/CalendarStack';
import ProfileScreen from '../profile/ProfileScreen';

import { ThemeProvider } from '../theme/ThemeContext';

const Tab = createBottomTabNavigator();

export default function AppNavigator() {
  return (
    <ThemeProvider>
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: '#000',
            tabBarInactiveTintColor: 'gray',
          }}
        >
          <Tab.Screen
            name="Calendar"
            component={CalendarStack}
          />

          <Tab.Screen
            name="Home"
            component={HomeStack}
          />

          <Tab.Screen
            name="Profile"
            component={ProfileScreen}
          />
        </Tab.Navigator>
      </NavigationContainer>
    </ThemeProvider>
  );
}
