import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { getDateKey } from './storage';
import { prepareUpcomingMoodQuotes } from './quoteEngine';

const REMINDER_SETTINGS_KEY = '@daily_mirror_diary_reminder';
const REMINDER_TAG = 'daily-diary-reminder';
const MORNING_QUOTE_TAG = 'daily-morning-quote';
const ANDROID_CHANNEL_ID = 'diary-reminders';
const MORNING_HOUR = 8;

export const DEFAULT_DIARY_REMINDER = {
  enabled: false,
  hour: 20,
  minute: 30,
  weekdays: [1, 2, 3, 4, 5, 6, 7],
};

const normalizeSettings = value => {
  const hour = Number(value?.hour);
  const minute = Number(value?.minute);
  const weekdays = Array.isArray(value?.weekdays)
    ? [...new Set(value.weekdays.map(Number).filter(day => day >= 1 && day <= 7))].sort((a, b) => a - b)
    : DEFAULT_DIARY_REMINDER.weekdays;

  return {
    enabled: value?.enabled === true,
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23
      ? hour
      : DEFAULT_DIARY_REMINDER.hour,
    minute: Number.isInteger(minute) && minute >= 0 && minute <= 59
      ? minute
      : DEFAULT_DIARY_REMINDER.minute,
    weekdays,
  };
};

export const getDiaryReminderSettings = async () => {
  try {
    const saved = await AsyncStorage.getItem(REMINDER_SETTINGS_KEY);
    return saved
      ? normalizeSettings(JSON.parse(saved))
      : { ...DEFAULT_DIARY_REMINDER };
  } catch (error) {
    console.error('Could not load diary reminder settings:', error);
    return { ...DEFAULT_DIARY_REMINDER };
  }
};

const getPermission = async () => {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Diary reminders',
      description: 'Gentle reminders to write in your diary',
      importance: AndroidImportance.DEFAULT,
      vibrationPattern: [0, 120],
      lightColor: '#9277BE',
    });
  }

  const current = await Notifications.getPermissionsAsync();
  if (current.granted || current.status === 'granted') return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted || requested.status === 'granted';
};

const getExistingReminderIds = async () => {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled
    .filter(item => [REMINDER_TAG, MORNING_QUOTE_TAG].includes(item.content.data?.reminderTag))
    .map(item => item.identifier);
};

const getWritingPrompt = quote => quote.categoryId === 'motivation'
  ? 'Write one small thing about today. One line is enough.'
  : 'What does this thought bring to mind today?';

const scheduleNotifications = async settings => {
  const ids = [];
  const upcomingQuotes = await prepareUpcomingMoodQuotes(7);
  const now = Date.now();

  try {
    for (const { date, quote } of upcomingQuotes) {
      const morning = new Date(date.getFullYear(), date.getMonth(), date.getDate(), MORNING_HOUR, 0);
      const weekday = date.getDay() + 1;
      const notificationData = {
        quoteId: quote.id,
        quoteDate: getDateKey(date),
        writingPrompt: getWritingPrompt(quote),
      };

      if (morning.getTime() > now) {
        ids.push(await Notifications.scheduleNotificationAsync({
          content: {
            title: 'A thought for your morning',
            body: quote.text,
            data: { ...notificationData, reminderTag: MORNING_QUOTE_TAG },
            sound: true,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: morning,
            ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
          },
        }));
      }

      const evening = new Date(date.getFullYear(), date.getMonth(), date.getDate(), settings.hour, settings.minute);
      if (settings.weekdays.includes(weekday) && evening.getTime() > now) {
        ids.push(await Notifications.scheduleNotificationAsync({
          content: {
            title: 'A thought for your evening',
            body: quote.text,
            data: { ...notificationData, reminderTag: REMINDER_TAG },
            sound: true,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: evening,
            ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
          },
        }));
      }
    }
  } catch (error) {
    await Promise.all(ids.map(id =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
    ));
    throw error;
  }

  return ids;
};

export const refreshDiaryNotificationSchedule = async settings => {
  const normalized = settings || await getDiaryReminderSettings();
  if (!normalized.enabled || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return;

  try {
    const permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted && permissions.status !== 'granted') return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: 'Diary moments',
        description: 'Morning quotes and evening diary reminders',
        importance: AndroidImportance.DEFAULT,
        vibrationPattern: [0, 120],
        lightColor: '#9277BE',
      });
    }

    const existingIds = await getExistingReminderIds();
    const newIds = await scheduleNotifications(normalized);
    await Promise.all(existingIds.map(id =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
    ));
    return newIds;
  } catch (error) {
    console.error('Could not refresh diary notification schedule:', error);
  }
};

export const saveDiaryReminderSettings = async settings => {
  const normalized = normalizeSettings(settings);
  if (normalized.enabled && normalized.weekdays.length === 0) {
    return { ok: false, reason: 'choose-days' };
  }

  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return { ok: false, reason: 'unsupported-platform' };
  }

  let existingIds = [];
  let newIds = [];
  try {
    existingIds = await getExistingReminderIds();

    if (normalized.enabled && !(await getPermission())) {
      return { ok: false, reason: 'permission-denied' };
    }

    if (normalized.enabled) newIds = await scheduleNotifications(normalized);

    await AsyncStorage.setItem(
      REMINDER_SETTINGS_KEY,
      JSON.stringify(normalized)
    );

    await Promise.all(existingIds.map(id =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
    ));

    return { ok: true, settings: normalized };
  } catch (error) {
    await Promise.all(newIds.map(id =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
    ));
    console.error('Could not save diary reminder settings:', error);
    return { ok: false, reason: 'schedule-failed', error };
  }
};
