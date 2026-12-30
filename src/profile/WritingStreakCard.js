import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import useTheme from '../theme/useTheme';
import { getDateKey } from '../utils/storage';

const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const getCurrentStreak = dateSet => {
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!dateSet.has(getDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let count = 0;
  while (dateSet.has(getDateKey(cursor))) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
};

export default function WritingStreakCard({ entries, style }) {
  const { colors, accent } = useTheme();
  const todayKey = getDateKey(new Date());
  const dateSet = useMemo(() => new Set(
    (entries || [])
      .filter(entry => entry.date && (
        entry.title?.trim() ||
        entry.text?.trim() ||
        entry.imageUris?.length ||
        entry.audioAttachments?.length ||
        entry.imageUri ||
        entry.audioUri
      ))
      .map(entry => getDateKey(entry.date))
  ), [entries]);

  const weekDays = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return WEEKDAY_LABELS.map((label, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return { label, key: getDateKey(date), dayNumber: date.getDate() };
    });
  }, []);

  const daysWrittenThisWeek = weekDays.filter(day => dateSet.has(day.key)).length;
  const streak = getCurrentStreak(dateSet);

  return (
    <View style={[styles.card, style, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.heading}>
        <View style={[styles.icon, { backgroundColor: `${accent}20` }]}>
          <Ionicons name="flame" size={22} color={accent} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>YOUR WRITING RHYTHM</Text>
          <Text style={[styles.title, { color: colors.text }]}>
            {streak === 0 ? 'A fresh start today' : streak === 1 ? '1 day in a row' : `${streak} days in a row`}
          </Text>
        </View>
        <Text style={[styles.weekCount, { color: accent }]}>{daysWrittenThisWeek}/7</Text>
      </View>

      <View style={styles.weekRow}>
        {weekDays.map(day => {
          const completed = dateSet.has(day.key);
          const isToday = day.key === todayKey;
          return (
            <View key={day.key} style={styles.weekDay}>
              <Text style={[styles.weekLabel, { color: colors.muted }]}>{day.label}</Text>
              <View style={[
                styles.weekMarker,
                { backgroundColor: completed ? accent : colors.surfaceSecondary },
                isToday && { borderColor: accent, borderWidth: 1.5 },
              ]}>
                {completed ? (
                  <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                ) : (
                  <Text style={[styles.weekNumber, { color: colors.textSecondary }]}>{day.dayNumber}</Text>
                )}
              </View>
            </View>
          );
        })}
      </View>

      <Text style={[styles.note, { color: colors.textSecondary }]}>
        {dateSet.has(todayKey)
          ? `You showed up today. Your ${streak}-day writing rhythm is safe for tonight.`
          : streak > 0
            ? `A few lines tonight can keep your ${streak}-day writing rhythm going.`
            : 'Start gently: one small note is enough to begin your writing rhythm.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 18, marginBottom: 16 },
  heading: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  copy: { flex: 1 },
  eyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  title: { fontSize: 18, fontWeight: '700', marginTop: 3 },
  weekCount: { fontSize: 17, fontWeight: '700' },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 },
  weekDay: { alignItems: 'center', gap: 7 },
  weekLabel: { fontSize: 11, fontWeight: '600' },
  weekMarker: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  weekNumber: { fontSize: 12, fontWeight: '600' },
  note: { fontSize: 12, lineHeight: 18, marginTop: 16 },
});
