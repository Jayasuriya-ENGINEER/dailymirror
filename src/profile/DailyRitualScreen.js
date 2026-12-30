import React, { useCallback, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { getEntries } from '../utils/storage';
import {
  DEFAULT_DIARY_REMINDER,
  getDiaryReminderSettings,
  refreshDiaryNotificationSchedule,
  saveDiaryReminderSettings,
} from '../utils/diaryReminders';
import useTheme from '../theme/useTheme';
import WritingStreakCard from './WritingStreakCard';

const REMINDER_DAYS = [
  { label: 'M', weekday: 2 },
  { label: 'T', weekday: 3 },
  { label: 'W', weekday: 4 },
  { label: 'T', weekday: 5 },
  { label: 'F', weekday: 6 },
  { label: 'S', weekday: 7 },
  { label: 'S', weekday: 1 },
];

const formatReminderTime = ({ hour, minute }) =>
  new Date(2020, 0, 1, hour, minute).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

export default function DailyRitualScreen({ navigation }) {
  const { colors, accent } = useTheme();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reminderSettings, setReminderSettings] = useState(DEFAULT_DIARY_REMINDER);
  const [reminderDraft, setReminderDraft] = useState(DEFAULT_DIARY_REMINDER);
  const [timeDraft, setTimeDraft] = useState({
    hour: DEFAULT_DIARY_REMINDER.hour,
    minute: DEFAULT_DIARY_REMINDER.minute,
  });
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [savingReminder, setSavingReminder] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getEntries(), getDiaryReminderSettings()])
        .then(([savedEntries, savedReminder]) => {
          if (active) {
            setEntries(savedEntries);
            setReminderSettings(savedReminder);
            setReminderDraft(savedReminder);
            refreshDiaryNotificationSchedule(savedReminder);
          }
        })
        .catch(error => console.error('Could not load writing rhythm:', error))
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => { active = false; };
    }, [])
  );

  const persistReminder = async nextSettings => {
    if (savingReminder) return;
    setSavingReminder(true);
    try {
      const result = await saveDiaryReminderSettings(nextSettings);
      if (!result.ok) {
        if (result.reason === 'permission-denied') {
          Alert.alert(
            'Notifications are off',
            'Allow notifications in your device settings, then turn the reminder on again.',
            [
              { text: 'Not now', style: 'cancel' },
              { text: 'Open settings', onPress: () => Linking.openSettings() },
            ]
          );
          return;
        }

        const message = result.reason === 'choose-days'
            ? 'Choose at least one day for your reminder.'
            : result.reason === 'unsupported-platform'
              ? 'Scheduled reminders are available in the iOS and Android apps.'
              : 'The reminder could not be saved. Please try again.';
        Alert.alert('Reminder not saved', message);
        return;
      }

      setReminderSettings(result.settings);
      setReminderDraft(result.settings);
    } finally {
      setSavingReminder(false);
    }
  };

  const toggleReminder = enabled => {
    persistReminder({ ...reminderDraft, enabled });
  };

  const toggleReminderDay = weekday => {
    setReminderDraft(previous => {
      const weekdays = previous.weekdays.includes(weekday)
        ? previous.weekdays.filter(day => day !== weekday)
        : [...previous.weekdays, weekday].sort((a, b) => a - b);
      return { ...previous, weekdays };
    });
  };

  const changeTimePart = (part, amount) => {
    setTimeDraft(previous => {
      if (part === 'hour') {
        return { ...previous, hour: (previous.hour + amount + 24) % 24 };
      }
      const total = (previous.hour * 60 + previous.minute + amount + 1440) % 1440;
      return {
        hour: Math.floor(total / 60),
        minute: total % 60,
      };
    });
  };

  const reminderHasChanges =
    reminderDraft.hour !== reminderSettings.hour ||
    reminderDraft.minute !== reminderSettings.minute ||
    reminderDraft.weekdays.join(',') !== reminderSettings.weekdays.join(',');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Back to profile"
            onPress={() => navigation.goBack()}
            style={styles.backButton}
          >
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.pageTitle, { color: colors.text }]}>Notification Management</Text>
          <View style={styles.topBarSpacer} />
        </View>

        <Text style={[styles.intro, { color: colors.textSecondary }]}>
          A small pause for you, whenever you need it.
        </Text>

        <WritingStreakCard entries={entries} />

        <View style={[styles.reminderCard, { backgroundColor: colors.surface }]}>
          <View style={styles.reminderHeader}>
            <View style={[styles.reminderIcon, { backgroundColor: `${accent}20` }]}>
              <Ionicons name="notifications-outline" size={21} color={accent} />
            </View>
            <View style={styles.reminderHeadingCopy}>
              <Text style={[styles.reminderTitle, { color: colors.text }]}>Daily nudges</Text>
              <Text style={[styles.reminderDescription, { color: colors.textSecondary }]}>A quote in the morning and evening, with a gentle writing prompt.</Text>
            </View>
            <Switch
              value={reminderSettings.enabled}
              onValueChange={toggleReminder}
              disabled={savingReminder}
              trackColor={{ false: colors.border, true: accent }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Enable morning quotes and evening diary reminders"
            />
          </View>

          <Text style={[styles.morningSchedule, { color: colors.textSecondary }]}>
            MORNING QUOTE · 8:00 AM DAILY
          </Text>

          <View style={styles.reminderTimeRow}>
            <Text style={[styles.reminderFieldLabel, { color: colors.textSecondary }]}>EVENING REMINDER</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Reminder time ${formatReminderTime(reminderDraft)}`}
              onPress={() => {
                setTimeDraft({ hour: reminderDraft.hour, minute: reminderDraft.minute });
                setShowTimePicker(true);
              }}
              style={[styles.timeButton, { backgroundColor: colors.surfaceSecondary }]}
            >
              <Ionicons name="time-outline" size={17} color={accent} />
              <Text style={[styles.timeButtonText, { color: colors.text }]}>
                {formatReminderTime(reminderDraft)}
              </Text>
              <Ionicons name="chevron-down" size={15} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.reminderFieldLabel, { color: colors.textSecondary }]}>EVENING DAYS</Text>
          <View style={styles.reminderDaysRow}>
            {REMINDER_DAYS.map(day => {
              const selected = reminderDraft.weekdays.includes(day.weekday);
              return (
                <TouchableOpacity
                  key={day.weekday}
                  accessibilityRole="button"
                  accessibilityLabel={`${selected ? 'Remove' : 'Add'} ${day.label} day`}
                  accessibilityState={{ selected }}
                  onPress={() => toggleReminderDay(day.weekday)}
                  style={[
                    styles.reminderDay,
                    {
                      backgroundColor: selected ? accent : colors.surfaceSecondary,
                    },
                  ]}
                >
                  <Text style={[
                    styles.reminderDayText,
                    { color: selected ? colors.primaryText : colors.textSecondary },
                  ]}>
                    {day.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.reminderFooter}>
            <Text style={[styles.reminderStatus, { color: colors.textSecondary }]}>
              {reminderSettings.enabled
                ? `Quotes at 8:00 AM and ${formatReminderTime(reminderSettings)}.`
                : 'Off until you choose to turn it on.'}
            </Text>
            {(reminderHasChanges || !reminderSettings.enabled) && (
              <TouchableOpacity
                onPress={() => persistReminder({ ...reminderDraft, enabled: reminderSettings.enabled })}
                disabled={savingReminder}
                style={[styles.saveReminderButton, { backgroundColor: colors.surfaceSecondary }]}
              >
                {savingReminder ? (
                  <ActivityIndicator size="small" color={accent} />
                ) : (
                  <Text style={[styles.saveReminderText, { color: accent }]}>Save</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>

        <Text style={[styles.footerNote, { color: colors.muted }]}>
          Small entries count. Your rhythm is yours to shape.
        </Text>
      </ScrollView>

      {loading && (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator color={accent} />
        </View>
      )}

      <Modal
        visible={showTimePicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowTimePicker(false)}
      >
        <View style={styles.timeModalOverlay}>
          <View style={[styles.timeModalCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.timeModalTitle, { color: colors.text }]}>Choose a time</Text>
            <Text style={[styles.timeModalSubtitle, { color: colors.textSecondary }]}>Your reminder follows your device&apos;s local time.</Text>

            <View style={styles.timePickerRow}>
              <View style={styles.timePickerColumn}>
                <TouchableOpacity
                  accessibilityLabel="Increase hour"
                  onPress={() => changeTimePart('hour', 1)}
                  style={styles.timeStepButton}
                >
                  <Ionicons name="chevron-up" size={24} color={accent} />
                </TouchableOpacity>
                <Text style={[styles.timePickerNumber, { color: colors.text }]}>
                  {timeDraft.hour % 12 || 12}
                </Text>
                <Text style={[styles.timePickerUnit, { color: colors.muted }]}>HOUR</Text>
                <TouchableOpacity
                  accessibilityLabel="Decrease hour"
                  onPress={() => changeTimePart('hour', -1)}
                  style={styles.timeStepButton}
                >
                  <Ionicons name="chevron-down" size={24} color={accent} />
                </TouchableOpacity>
              </View>

              <Text style={[styles.timeColon, { color: colors.text }]}>:</Text>

              <View style={styles.timePickerColumn}>
                <TouchableOpacity
                  accessibilityLabel="Increase minutes by five"
                  onPress={() => changeTimePart('minute', 5)}
                  style={styles.timeStepButton}
                >
                  <Ionicons name="chevron-up" size={24} color={accent} />
                </TouchableOpacity>
                <Text style={[styles.timePickerNumber, { color: colors.text }]}>
                  {String(timeDraft.minute).padStart(2, '0')}
                </Text>
                <Text style={[styles.timePickerUnit, { color: colors.muted }]}>MIN</Text>
                <TouchableOpacity
                  accessibilityLabel="Decrease minutes by five"
                  onPress={() => changeTimePart('minute', -5)}
                  style={styles.timeStepButton}
                >
                  <Ionicons name="chevron-down" size={24} color={accent} />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Toggle AM or PM"
                onPress={() => changeTimePart('hour', 12)}
                style={[styles.periodButton, { backgroundColor: colors.surfaceSecondary }]}
              >
                <Text style={[styles.periodButtonText, { color: accent }]}>
                  {timeDraft.hour < 12 ? 'AM' : 'PM'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.timeModalActions}>
              <TouchableOpacity onPress={() => setShowTimePicker(false)} style={styles.timeModalAction}>
                <Text style={[styles.timeModalActionText, { color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setReminderDraft(previous => ({
                    ...previous,
                    hour: timeDraft.hour,
                    minute: timeDraft.minute,
                  }));
                  setShowTimePicker(false);
                }}
                style={[styles.confirmTimeButton, { backgroundColor: accent }]}
              >
                <Text style={[styles.confirmTimeText, { color: colors.primaryText }]}>Set time</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  topBar: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: { width: 38, height: 42, justifyContent: 'center' },
  topBarSpacer: { width: 38 },
  pageTitle: { fontSize: 21, fontWeight: '700' },
  intro: { fontSize: 14, lineHeight: 21, marginTop: 3, marginBottom: 20 },
  reminderCard: { borderRadius: 20, padding: 18, marginBottom: 16 },
  reminderHeader: { flexDirection: 'row', alignItems: 'center' },
  reminderIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  reminderHeadingCopy: { flex: 1, marginRight: 8 },
  reminderTitle: { fontSize: 15, fontWeight: '700' },
  reminderDescription: { fontSize: 11, lineHeight: 16, marginTop: 3 },
  morningSchedule: { fontSize: 10, fontWeight: '700', letterSpacing: 0.7, marginTop: 18 },
  reminderTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
    marginBottom: 16,
  },
  reminderFieldLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.7 },
  timeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 11,
  },
  timeButtonText: { fontSize: 13, fontWeight: '700' },
  reminderDaysRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  reminderDay: { width: 31, height: 31, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  reminderDayText: { fontSize: 11, fontWeight: '700' },
  reminderFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 15 },
  reminderStatus: { fontSize: 11, flex: 1, marginRight: 8 },
  saveReminderButton: { minWidth: 58, minHeight: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  saveReminderText: { fontSize: 12, fontWeight: '700' },
  timeModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  timeModalCard: { width: '100%', maxWidth: 360, borderRadius: 22, padding: 22 },
  timeModalTitle: { fontSize: 19, fontWeight: '700' },
  timeModalSubtitle: { fontSize: 12, marginTop: 5 },
  timePickerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 18, marginBottom: 20, gap: 12 },
  timePickerColumn: { alignItems: 'center', width: 70 },
  timeStepButton: { padding: 5 },
  timePickerNumber: { fontSize: 30, fontWeight: '700', minWidth: 54, textAlign: 'center' },
  timePickerUnit: { fontSize: 9, fontWeight: '700', letterSpacing: 0.7, marginTop: 3 },
  timeColon: { fontSize: 28, fontWeight: '600', marginBottom: 18 },
  periodButton: { minWidth: 48, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 10, alignItems: 'center', marginLeft: 2 },
  periodButtonText: { fontSize: 13, fontWeight: '700' },
  timeModalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10 },
  timeModalAction: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 },
  timeModalActionText: { fontSize: 13, fontWeight: '600' },
  confirmTimeButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12 },
  confirmTimeText: { fontSize: 13, fontWeight: '700' },
  footerNote: { textAlign: 'center', fontSize: 12, marginTop: 16 },
  loadingOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
