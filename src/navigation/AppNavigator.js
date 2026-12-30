
import React, { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';

import HomeStack from '../homepage/HomeStack';
import CalendarStack from '../calendar/CalendarStack';
import ProfileStack from '../profile/ProfileStack';
import { PasscodeGate } from '../profile/PasscodeScreens';
import { PasscodeLockProvider, usePasscodeLock } from '../profile/PasscodeLockContext';

import { ThemeProvider, useThemeContext } from '../theme/ThemeContext';
import { getOrCreateAppFirstLaunchAt } from '../utils/storage';
import { refreshDiaryNotificationSchedule } from '../utils/diaryReminders';

const Tab = createBottomTabNavigator();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export default function AppNavigator() {
  const navigationRef = useRef(null);
  const pendingReminderRef = useRef(null);
  const lastHandledRef = useRef({ key: null, at: 0 });

  const openReminder = useCallback(response => {
    const data = response?.notification?.request?.content?.data;
    if (!['daily-diary-reminder', 'daily-morning-quote'].includes(data?.reminderTag)) return;

    const identifier = response.notification.request.identifier;
    const key = `${identifier}:${response.actionIdentifier || 'default'}`;
    const now = Date.now();
    if (lastHandledRef.current.key === key && now - lastHandledRef.current.at < 2000) return;
    lastHandledRef.current = { key, at: now };

    const params = typeof data.writingPrompt === 'string'
      ? { writingPrompt: data.writingPrompt }
      : {};
    if (navigationRef.current?.isReady()) {
      navigationRef.current.navigate('Home', {
        screen: 'FreshNote',
        params,
      });
      Notifications.clearLastNotificationResponse().catch(() => {});
    } else {
      pendingReminderRef.current = { params };
    }
  }, []);

  useEffect(() => {
    getOrCreateAppFirstLaunchAt();
    refreshDiaryNotificationSchedule().catch(error => {
      console.error('Could not refresh quote notifications:', error);
    });
    const subscription = Notifications.addNotificationResponseReceivedListener(openReminder);
    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse) openReminder(lastResponse);
    return () => subscription.remove();
  }, [openReminder]);

  const handleNavigationReady = () => {
    if (!pendingReminderRef.current || !navigationRef.current?.isReady()) return;
    navigationRef.current.navigate('Home', {
      screen: 'FreshNote',
      params: pendingReminderRef.current.params,
    });
    pendingReminderRef.current = null;
    Notifications.clearLastNotificationResponse().catch(() => {});
  };

  return (
    <PasscodeLockProvider>
      <ThemeProvider>
        <PasscodeLockBoundary>
          <NavigationContainer ref={navigationRef} onReady={handleNavigationReady}>
            <ThemedTabs />
          </NavigationContainer>
        </PasscodeLockBoundary>
      </ThemeProvider>
    </PasscodeLockProvider>
  );
}

function PasscodeLockBoundary({ children }) {
  const { ready, isLocked, loadError, unlock, refreshLockStatus } = usePasscodeLock();

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (isLocked) {
    return (
      <PasscodeGate
        loadError={loadError}
        onUnlock={unlock}
        onRetry={() => refreshLockStatus({ lockIfConfigured: true })}
      />
    );
  }

  return children;
}

function ThemedTabs() {
  const { navbarAppearance, accent } = useThemeContext();
  const isDarkNavbar = navbarAppearance === 'dark';

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: accent,
        tabBarInactiveTintColor: isDarkNavbar ? '#A5AAB5' : '#8B8791',
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
        tabBarStyle: {
          height: 100,
          paddingTop: 6,
          paddingBottom: 6,
          borderTopColor: isDarkNavbar ? '#353B48' : '#E9E6EC',
          backgroundColor: isDarkNavbar ? '#202530' : '#FFFFFF',
        },
        tabBarIcon: ({ focused, color, size }) => {
          const icons = {
            Home: focused ? 'home' : 'home-outline',
            Calendar: focused ? 'calendar' : 'calendar-outline',
            Profile: focused ? 'person' : 'person-outline',
          };
          return <Ionicons name={icons[route.name]} size={size} color={color} />;
        },
      })}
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
        component={ProfileStack}
      />
    </Tab.Navigator>
  );
}
