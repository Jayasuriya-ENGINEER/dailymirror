
import React, { useState, useCallback, useMemo } from 'react';

import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
} from 'react-native';

import { Calendar } from 'react-native-calendars';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { getEntries } from '../utils/storage';
import useTheme from '../theme/useTheme';

const formatDate = (dateString) => {
  const [year, month, day] = dateString.split('-').map(Number);

  return new Date(year, month - 1, day, 12);
};

const getImages = (entry) =>
  entry.imageUris ||
  (entry.imageUri ? [entry.imageUri] : []);

const getAudios = (entry) =>
  entry.audioAttachments ||
  (entry.audioUri
    ? [{
        id: 'legacy_audio',
        name: 'Audio attachment',
        uri: entry.audioUri,
      }]
    : []);

export default function CalendarScreen({ navigation }) {
  const { colors } = useTheme();

  const [selectedDate, setSelectedDate] = useState(
    new Date().toLocaleDateString('en-CA')
  );

  const [allEntries, setAllEntries] = useState([]);

  const loadCalendarData = useCallback(async () => {
    const entries = await getEntries();

    setAllEntries(entries);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCalendarData();
    }, [loadCalendarData])
  );

  const dayEntries = useMemo(() => {
    return allEntries
      .filter(entry => entry.date?.startsWith(selectedDate))
      .sort(
        (a, b) => new Date(a.date) - new Date(b.date)
      );
  }, [allEntries, selectedDate]);

  const markedDates = useMemo(() => {
    const marks = {};

    allEntries.forEach(entry => {
      if (!entry.date) return;

      const date = entry.date.split('T')[0];

      marks[date] = {
        marked: true,
        dotColor: colors.primary,
      };
    });

    marks[selectedDate] = {
      ...marks[selectedDate],
      selected: true,
      selectedColor: colors.calendarSelected,
      selectedTextColor: '#FFFFFF',
    };

    return marks;
  }, [allEntries, selectedDate, colors]);

  const handleDayPress = (day) => {
    setSelectedDate(day.dateString);
  };

  const openDiary = (entry) => {
    navigation.navigate('Viewscreen', {
      entryId: entry.id,
    });
  };

  const selectedDateLabel = formatDate(selectedDate)
    .toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });

  const renderEntry = ({ item }) => {
    const images = getImages(item);
    const audios = getAudios(item);

    return (
      <TouchableOpacity
        style={[
          styles.noteCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
        activeOpacity={0.75}
        onPress={() => openDiary(item)}
      >
        <View style={styles.cardTop}>
          <Text style={[styles.noteTime, { color: colors.primary }]}>
            {new Date(item.date).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>

          <Ionicons
            name="chevron-forward"
            size={19}
            color={colors.muted}
          />
        </View>

        <Text
          style={[styles.noteText, { color: colors.text }]}
          numberOfLines={3}
        >
          {item.text || 'Media diary'}
        </Text>

        <View style={styles.attachmentRow}>
          {images.length > 0 && (
            <View style={styles.attachmentItem}>
              <Ionicons
                name="images-outline"
                size={16}
                color={colors.textSecondary}
              />
              <Text style={[styles.attachmentText, { color: colors.textSecondary }]}>
                {images.length}
              </Text>
            </View>
          )}

          {audios.length > 0 && (
            <View style={styles.attachmentItem}>
              <Ionicons
                name="musical-notes-outline"
                size={16}
                color={colors.textSecondary}
              />
              <Text style={[styles.attachmentText, { color: colors.textSecondary }]}>
                {audios.length}
              </Text>
            </View>
          )}

          {item.spotifyUri && (
            <Ionicons
              name="logo-spotify"
              size={17}
              color="#1DB954"
            />
          )}

          <View style={styles.viewHint}>
            <Text style={[styles.viewHintText, { color: colors.primary }]}>
              View diary
            </Text>
            <Ionicons
              name="arrow-forward"
              size={14}
              color={colors.primary}
            />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['top', 'left', 'right']}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>
          Calendar
        </Text>

        <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
          Your days, collected in one place.
        </Text>
      </View>

      <View style={[
        styles.calendarContainer,
        { backgroundColor: colors.surface },
      ]}>
        <Calendar
          current={selectedDate}
          onDayPress={handleDayPress}
          markedDates={markedDates}
          enableSwipeMonths
          theme={{
            backgroundColor: colors.surface,
            calendarBackground: colors.surface,
            textSectionTitleColor: colors.textSecondary,
            selectedDayBackgroundColor: colors.calendarSelected,
            selectedDayTextColor: '#FFFFFF',
            todayTextColor: colors.calendarToday,
            dayTextColor: colors.text,
            textDisabledColor: colors.muted,
            dotColor: colors.primary,
            selectedDotColor: '#FFFFFF',
            arrowColor: colors.primary,
            monthTextColor: colors.text,
            textMonthFontWeight: 'bold',
            textDayFontSize: 15,
            textMonthFontSize: 19,
          }}
        />
      </View>

      {/* Selected date preview panel */}
      <View style={[
        styles.entriesContainer,
        { backgroundColor: colors.background },
      ]}>
        <View style={styles.panelHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.subtitle, { color: colors.text }]}>
              {selectedDateLabel}
            </Text>

            <Text style={[
              styles.entryCount,
              { color: colors.textSecondary },
            ]}>
              {dayEntries.length} {dayEntries.length === 1 ? 'memory' : 'memories'}
            </Text>
          </View>

          <View style={[
            styles.panelIndicator,
            { backgroundColor: colors.surfaceSecondary },
          ]}>
            <Ionicons
              name="chevron-up"
              size={18}
              color={colors.textSecondary}
            />
          </View>
        </View>

        <FlatList
          data={dayEntries}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderEntry}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons
                name="book-outline"
                size={34}
                color={colors.muted}
              />

              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No memories yet
              </Text>

              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Nothing was written on this day.
              </Text>
            </View>
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 15,
  },

  title: {
    fontSize: 28,
    fontWeight: 'bold',
  },

  headerSubtitle: {
    fontSize: 13,
    marginTop: 5,
  },

  calendarContainer: {
    marginHorizontal: 12,
    borderRadius: 16,
    overflow: 'hidden',
  },

  entriesContainer: {
    flex: 1,
    marginTop: 15,
    paddingHorizontal: 20,
    paddingTop: 15,
  },

  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },

  subtitle: {
    fontSize: 18,
    fontWeight: '700',
  },

  entryCount: {
    fontSize: 12,
    marginTop: 4,
  },

  panelIndicator: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },

  listContent: {
    paddingBottom: 25,
  },

  noteCard: {
    padding: 16,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
  },

  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },

  noteTime: {
    fontSize: 12,
    fontWeight: '700',
  },

  noteText: {
    fontSize: 15,
    lineHeight: 22,
  },

  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 13,
    gap: 12,
  },

  attachmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  attachmentText: {
    fontSize: 12,
  },

  viewHint: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  viewHintText: {
    fontSize: 12,
    fontWeight: '600',
  },

  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 35,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
  },

  emptyText: {
    fontSize: 13,
    marginTop: 6,
  },
});
