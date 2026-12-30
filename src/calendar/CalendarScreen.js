
import React, {
  useState,
  useCallback,
  useMemo,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
} from 'react-native';

import { Calendar } from 'react-native-calendars';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import SpotifyMark from '../components/SpotifyMark';

import {
  getEntries,
  getAllDayMoods,
  getDateKey,
} from '../utils/storage';

import {
  getMoodSticker,
  getMoodName,
  getMoodStyle,
} from '../stickerpack/moodStickers';

import useTheme from '../theme/useTheme';


// --------------------------------------------------
// HELPER FUNCTIONS
// --------------------------------------------------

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


// --------------------------------------------------
// MAIN CALENDAR SCREEN
// --------------------------------------------------

export default function CalendarScreen({ navigation }) {
  const { colors, accent } = useTheme();

  const [selectedDate, setSelectedDate] = useState(
    () => getDateKey(new Date())
  );

  const [allEntries, setAllEntries] = useState([]);

  const [dailyMoods, setDailyMoods] = useState({});

  const [moodStyle, setMoodStyle] = useState('cloud');



  // --------------------------------------------------
  // LOAD ENTRIES AND MOODS
  // --------------------------------------------------

  const loadCalendarData = useCallback(async () => {
    try {
      const [entries, moods, style] = await Promise.all([
        getEntries(),
        getAllDayMoods(),
        getMoodStyle(),
      ]);

      setAllEntries(entries);
      setDailyMoods(moods);
      setMoodStyle(style);

    } catch (error) {
      console.error('Calendar loading error:', error);
    }
  }, []);


  // Refresh whenever calendar screen receives focus.
  useFocusEffect(
    useCallback(() => {
      loadCalendarData();
    }, [loadCalendarData])
  );


  // --------------------------------------------------
  // SELECTED DATE DATA
  // --------------------------------------------------

  const dayEntries = useMemo(() => {
    return allEntries
      .filter(entry =>
        entry.date &&
        getDateKey(entry.date) === selectedDate
      )
      .sort(
        (a, b) =>
          new Date(a.date) - new Date(b.date)
      );
  }, [allEntries, selectedDate]);


  const selectedMoodId = dailyMoods[selectedDate] || null;

  const selectedMoodSticker = selectedMoodId
    ? getMoodSticker(selectedMoodId, moodStyle)
    : null;

  const selectedMoodName = selectedMoodId
    ? getMoodName(selectedMoodId)
    : null;


  // --------------------------------------------------
  // CALENDAR MARKINGS
  // --------------------------------------------------

  const markedDates = useMemo(() => {
    const marks = {};

    // Mark dates containing diary entries.
    allEntries.forEach(entry => {
      if (!entry.date) return;

      const date = getDateKey(entry.date);

      marks[date] = {
        ...marks[date],
        marked: true,
      };
    });

    // Include mood-only days.
    Object.keys(dailyMoods).forEach(date => {
      marks[date] = {
        ...marks[date],
        hasMood: true,
      };
    });

    // Highlight the selected date.
    marks[selectedDate] = {
      ...marks[selectedDate],
      selected: true,
      selectedColor: accent,
      selectedTextColor: '#FFFFFF',
    };

    return marks;

  }, [allEntries, dailyMoods, selectedDate, accent]);


  // --------------------------------------------------
  // CUSTOM CALENDAR DAY
  // --------------------------------------------------

  const renderCalendarDay = ({
    date,
    state,
    marking,
    onPress,
    onLongPress,
  }) => {
    if (!date) return null;

    const moodId = dailyMoods[date.dateString];

    const moodImage = moodId
      ? getMoodSticker(moodId, moodStyle)
      : null;

    const isSelected = Boolean(marking?.selected);

    const isToday = state === 'today';

    const isDisabled = state === 'disabled';

    return (
      <TouchableOpacity
        activeOpacity={0.7}
        disabled={isDisabled}
        onPress={() => onPress?.(date)}
        onLongPress={() => onLongPress?.(date)}
        accessibilityRole="button"
        accessibilityLabel={
          `${date.dateString}${moodId ? `, ${getMoodName(moodId)}` : ''}`
        }
        style={styles.dayTouchable}
      >
        <View
          style={[
            styles.dayCircle,

            isSelected && {
              backgroundColor:
              accent,
            },

            isToday && !isSelected && {
              borderWidth: 1.5,
              borderColor: accent,
            },
          ]}
        >
          {moodImage ? (
            <Image
              source={moodImage}
              style={styles.calendarMoodSticker}
              resizeMode="contain"
            />
          ) : (
            <Text
              style={[
                styles.dayNumber,
                {
                  color: isDisabled
                    ? colors.muted
                    : isSelected
                      ? '#FFFFFF'
                      : colors.text,
                },
              ]}
            >
              {date.day}
            </Text>
          )}
        </View>

        {/* Small indicator for diary entries */}
        {marking?.marked && (
          <View
            style={[
              styles.entryDot,
              {
                backgroundColor: isSelected
                  ? '#FFFFFF'
                  : accent,
              },
            ]}
          />
        )}
      </TouchableOpacity>
    );
  };


  // --------------------------------------------------
  // NAVIGATION
  // --------------------------------------------------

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


  // --------------------------------------------------
  // RENDER DIARY ENTRY
  // --------------------------------------------------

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
          <Text
            style={[
              styles.noteTime,
              { color: accent },
            ]}
          >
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
          style={[
            styles.noteText,
            { color: colors.text },
          ]}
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

              <Text
                style={[
                  styles.attachmentText,
                  { color: colors.textSecondary },
                ]}
              >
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

              <Text
                style={[
                  styles.attachmentText,
                  { color: colors.textSecondary },
                ]}
              >
                {audios.length}
              </Text>
            </View>
          )}

          {item.spotifyUri && (
            <SpotifyMark size={17} />
          )}

          <View style={styles.viewHint}>
            <Text
              style={[
                styles.viewHintText,
                { color: accent },
              ]}
            >
              View diary
            </Text>

            <Ionicons
              name="arrow-forward"
              size={14}
              color={accent}
            />
          </View>

        </View>
      </TouchableOpacity>
    );
  };


  // --------------------------------------------------
  // MAIN UI
  // --------------------------------------------------

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: colors.background },
      ]}
      edges={['top', 'left', 'right']}
    >

      <ScrollView
        style={styles.pageScroll}
        showsVerticalScrollIndicator={false}
      >

      {/* HEADER */}

      <View style={styles.header}>
        <Text
          style={[
            styles.title,
            { color: colors.text },
          ]}
        >
          Calendar
        </Text>

        <Text
          style={[
            styles.headerSubtitle,
            { color: colors.textSecondary },
          ]}
        >
          Your days, collected in one place.
        </Text>
      </View>


      {/* CALENDAR */}

      <View
        style={[
          styles.calendarContainer,
          { backgroundColor: colors.surface },
        ]}
      >
        <Calendar
          current={selectedDate}
          onDayPress={handleDayPress}
          markedDates={markedDates}
          dayComponent={renderCalendarDay}
          enableSwipeMonths

          theme={{
            backgroundColor: colors.surface,
            calendarBackground: colors.surface,

            textSectionTitleColor: colors.textSecondary,

            selectedDayBackgroundColor: accent,

            selectedDayTextColor: '#FFFFFF',

            todayTextColor: colors.calendarToday,

            dayTextColor: colors.text,

            textDisabledColor: colors.muted,

            arrowColor: accent,

            monthTextColor: colors.text,

            textMonthFontWeight: 'bold',

            textDayHeaderFontWeight: '600',

            textDayHeaderFontSize: 13,

            textMonthFontSize: 19,
          }}
        />
      </View>


      {/* SELECTED DATE PANEL */}

      <View
        style={[
          styles.entriesContainer,
          { backgroundColor: colors.background },
        ]}
      >

        <View style={styles.panelHeader}>

          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.subtitle,
                { color: colors.text },
              ]}
            >
              {selectedDateLabel}
            </Text>

            <Text
              style={[
                styles.entryCount,
                { color: colors.textSecondary },
              ]}
            >
              {dayEntries.length}{' '}
              {dayEntries.length === 1
                ? 'memory'
                : 'memories'}
            </Text>
          </View>


          {/* SELECTED DAY MOOD */}

          {selectedMoodId && selectedMoodSticker && (
            <View style={styles.selectedMoodContainer}>
              <Image
                source={selectedMoodSticker}
                style={styles.selectedMoodImage}
                resizeMode="contain"
              />

              <Text
                style={[
                  styles.selectedMoodName,
                  { color: colors.textSecondary },
                ]}
              >
                {selectedMoodName}
              </Text>
            </View>
          )}

        </View>


        {/* DIARY ENTRIES */}

        <View style={styles.listContent}>
          {dayEntries.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons
                name={
                  selectedMoodId
                    ? 'happy-outline'
                    : 'book-outline'
                }
                size={34}
                color={colors.muted}
              />

              <Text
                style={[
                  styles.emptyTitle,
                  { color: colors.text },
                ]}
              >
                {selectedMoodId
                  ? 'Mood recorded'
                  : 'No memories yet'}
              </Text>

              <Text
                style={[
                  styles.emptyText,
                  { color: colors.textSecondary },
                ]}
              >
                {selectedMoodId
                  ? `You marked this day as ${selectedMoodName}.`
                  : 'Nothing was written on this day.'}
              </Text>
            </View>
          ) : dayEntries.map(item => (
            <React.Fragment key={String(item.id)}>
              {renderEntry({ item })}
            </React.Fragment>
          ))}
        </View>

      </View>

      </ScrollView>
    </SafeAreaView>
  );
}


// --------------------------------------------------
// STYLES
// --------------------------------------------------

const styles = StyleSheet.create({

  container: {
    flex: 1,
  },

  pageScroll: {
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


  // Calendar

  calendarContainer: {
    marginHorizontal: 12,
    borderRadius: 16,
    overflow: 'hidden',
    paddingBottom: 5,
  },

  dayTouchable: {
    width: 42,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  dayCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },

  dayNumber: {
    fontSize: 14,
    fontWeight: '500',
  },

  calendarMoodSticker: {
    width: 34,
    height: 34,
  },

  entryDot: {
    position: 'absolute',
    bottom: 0,
    width: 4,
    height: 4,
    borderRadius: 2,
  },


  // Selected date panel

  entriesContainer: {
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

  selectedMoodContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  selectedMoodImage: {
    width: 42,
    height: 42,
  },

  selectedMoodName: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },

  // Diary cards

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


  // Empty state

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
    textAlign: 'center',
  },

});
