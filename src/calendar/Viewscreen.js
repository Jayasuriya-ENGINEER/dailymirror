import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';

import {
  getEntries,
  getDateKey,
  getDayMood,
} from '../utils/storage';
import useTheme from '../theme/useTheme';
import {
  getMoodSticker,
  getMoodName,
  getMoodStyle,
} from '../stickerpack/moodStickers';

// Backward compatibility with old entries
const getImages = (entry) =>
  entry?.imageUris ||
  (entry?.imageUri ? [entry.imageUri] : []);

const getAudios = (entry) =>
  entry?.audioAttachments ||
  (entry?.audioUri
    ? [{
        id: 'legacy_audio',
        name: 'Audio attachment',
        uri: entry.audioUri,
      }]
    : []);

const formatDate = (dateString) => {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
};

// Individual audio player component
function AudioAttachment({ audio, colors }) {
  const player = useAudioPlayer(audio.uri);
  const status = useAudioPlayerStatus(player);

  const togglePlayback = () => {
    if (status.playing) {
      player.pause();
    } else {
      if (status.didJustFinish) {
        player.seekTo(0);
      }
      player.play();
    }
  };

  return (
    <View style={[
      styles.audioCard,
      {
        backgroundColor: colors.surfaceSecondary,
        borderColor: colors.border,
      },
    ]}>
      <View style={styles.audioInfo}>
        <View style={[
          styles.audioIcon,
          { backgroundColor: colors.surface },
        ]}>
          <Ionicons
            name="musical-notes"
            size={22}
            color={colors.primary}
          />
        </View>

        <View style={{ flex: 1 }}>
          <Text
            style={[styles.audioName, { color: colors.text }]}
            numberOfLines={1}
          >
            {audio.name || 'Audio attachment'}
          </Text>

          <Text style={[
            styles.audioSubtitle,
            { color: colors.textSecondary },
          ]}>
            {status.playing ? 'Now playing' : 'Audio memory'}
          </Text>
        </View>

        <TouchableOpacity
          onPress={togglePlayback}
          style={[
            styles.playButton,
            { backgroundColor: colors.primary },
          ]}
        >
          <Ionicons
            name={status.playing ? 'pause' : 'play'}
            size={20}
            color={colors.primaryText}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function Viewscreen({ navigation, route }) {
  const { colors } = useTheme();
  const initialEntryId = route.params?.entryId;

  const [entries, setEntries] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dailyMoodId, setDailyMoodId] = useState(null);
  const [moodStyle, setMoodStyle] = useState('cloud');

  useEffect(() => {
    const loadEntries = async () => {
      try {
        const allEntries = await getEntries();

        // Sort entries chronologically
        const sortedEntries = allEntries
          .filter(entry => entry.date)
          .sort(
            (a, b) => new Date(a.date) - new Date(b.date)
          );

        setEntries(sortedEntries);

        const selectedIndex = sortedEntries.findIndex(
          entry => String(entry.id) === String(initialEntryId)
        );

        setCurrentIndex(
          selectedIndex >= 0 ? selectedIndex : 0
        );
      } catch (error) {
        console.error('Error loading diary:', error);
      } finally {
        setLoading(false);
      }
    };

    loadEntries();
  }, [initialEntryId]);

  const currentEntry = entries[currentIndex];

  useEffect(() => {
    const loadMood = async () => {
      if (!currentEntry?.date) {
        setDailyMoodId(null);
        return;
      }

      try {
        const dateKey = getDateKey(currentEntry.date);

        const [mood, style] = await Promise.all([
          getDayMood(dateKey),
          getMoodStyle(),
        ]);

        setDailyMoodId(mood);
        setMoodStyle(style || 'cloud');
      } catch (error) {
        console.error('Error loading mood:', error);
      }
    };

    loadMood();
  }, [currentEntry?.date]);

  const images = currentEntry ? getImages(currentEntry) : [];
  const audios = currentEntry ? getAudios(currentEntry) : [];

  const previousEntry = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    }
  };

  const nextEntry = () => {
    if (currentIndex < entries.length - 1) {
      setCurrentIndex(currentIndex + 1);
    }
  };

  const handleEdit = () => {
    navigation.getParent()?.navigate('Home', {
      screen: 'FreshNote',
      params: {
        entry: currentEntry,
        isEditing: true,
      },
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={[
        styles.center,
        { backgroundColor: colors.background },
      ]}>
        <ActivityIndicator color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!currentEntry) {
    return (
      <SafeAreaView style={[
        styles.center,
        { backgroundColor: colors.background },
      ]}>
        <Text style={{ color: colors.text }}>
          No diary entry found.
        </Text>

        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={{ color: colors.primary, marginTop: 15 }}>
            Go back
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const entryDate = new Date(currentEntry.date);

  const dateLabel = formatDate(
    currentEntry.date.split('T')[0]
  ).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: colors.background },
      ]}
      edges={['top', 'left', 'right']}
    >
      {/* Top navigation */}
      <View style={[
        styles.header,
        { borderBottomColor: colors.border },
      ]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.headerButton}
        >
          <Ionicons
            name="chevron-back"
            size={25}
            color={colors.text}
          />
        </TouchableOpacity>

        <Text style={[styles.headerTitle, { color: colors.text }]}>
          My Diary
        </Text>

        <TouchableOpacity
          onPress={handleEdit}
          style={styles.editButton}
        >
          <Ionicons
            name="create-outline"
            size={20}
            color={colors.primary}
          />
          <Text style={[
            styles.editText,
            { color: colors.primary },
          ]}>
            Edit
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Date */}
        <Text style={[
          styles.dateLabel,
          { color: colors.textSecondary },
        ]}>
          {dateLabel}
        </Text>

        <Text style={[
          styles.timeLabel,
          { color: colors.muted },
        ]}>
          Written at {entryDate.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>

        {/* Daily Mood Indicator */}
        {dailyMoodId && (
          <View
            style={[
              styles.moodContainer,
              {
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
              },
            ]}
          >
            <Image
              source={getMoodSticker(dailyMoodId, moodStyle)}
              style={styles.moodSticker}
              resizeMode="contain"
            />

            <View style={styles.moodInfo}>
              <Text
                style={[
                  styles.moodLabel,
                  { color: colors.text },
                ]}
              >
                {getMoodName(dailyMoodId)}
              </Text>

              <Text
                style={[
                  styles.moodSubtitle,
                  { color: colors.textSecondary },
                ]}
              >
                Today's mood
              </Text>
            </View>
          </View>
        )}

        {/* Images */}
        {images.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[
                styles.sectionTitle,
                { color: colors.text },
              ]}>
                Photos
              </Text>

              <Text style={[
                styles.sectionCount,
                { color: colors.textSecondary },
              ]}>
                {images.length}
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.imageGallery}
            >
              {images.map((uri, index) => (
                <Image
                  key={`${uri}_${index}`}
                  source={{ uri }}
                  style={styles.galleryImage}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          </View>
        )}

        {/* Audio */}
        {audios.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[
                styles.sectionTitle,
                { color: colors.text },
              ]}>
                Audio memories
              </Text>

              <Text style={[
                styles.sectionCount,
                { color: colors.textSecondary },
              ]}>
                {audios.length}
              </Text>
            </View>

            {audios.map(audio => (
              <AudioAttachment
                key={audio.id}
                audio={audio}
                colors={colors}
              />
            ))}
          </View>
        )}

        {/* Spotify attachment indicator */}
        {currentEntry.spotifyUri && (
          <View style={[
            styles.spotifyCard,
            { backgroundColor: colors.surface },
          ]}>
            <Ionicons
              name="logo-spotify"
              size={23}
              color="#1DB954"
            />

            <Text style={{ color: colors.text, marginLeft: 10 }}>
              Spotify track attached
            </Text>
          </View>
        )}

        {/* Diary text */}
        <View style={styles.diarySection}>
          <Text style={[
            styles.sectionTitle,
            { color: colors.text },
          ]}>
            Your thoughts
          </Text>

          <Text style={[
            styles.diaryText,
            { color: colors.text },
          ]}>
            {currentEntry.text || 'No written text in this entry.'}
          </Text>
        </View>

        {/* Entry position */}
        <Text style={[
          styles.positionText,
          { color: colors.muted },
        ]}>
          Memory {currentIndex + 1} of {entries.length}
        </Text>

        {/* Previous / Next navigation */}
        <View style={styles.navigationRow}>
          <TouchableOpacity
            onPress={previousEntry}
            disabled={currentIndex === 0}
            style={[
              styles.navigationButton,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: currentIndex === 0 ? 0.35 : 1,
              },
            ]}
          >
            <Ionicons
              name="arrow-back"
              size={18}
              color={colors.text}
            />

            <Text style={[
              styles.navigationText,
              { color: colors.text },
            ]}>
              Previous
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={nextEntry}
            disabled={currentIndex === entries.length - 1}
            style={[
              styles.navigationButton,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: currentIndex === entries.length - 1 ? 0.35 : 1,
              },
            ]}
          >
            <Text style={[
              styles.navigationText,
              { color: colors.text },
            ]}>
              Next
            </Text>

            <Ionicons
              name="arrow-forward"
              size={18}
              color={colors.text}
            />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  header: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },

  headerButton: {
    padding: 5,
    width: 65,
  },

  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },

  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    width: 65,
  },

  editText: {
    fontSize: 14,
    fontWeight: '600',
  },

  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 25,
    paddingBottom: 40,
  },

  dateLabel: {
    fontSize: 22,
    fontWeight: '700',
  },

  timeLabel: {
    fontSize: 12,
    marginTop: 7,
  },

  moodContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 22,
    gap: 14,
  },

  moodSticker: {
    width: 65,
    height: 65,
  },

  moodInfo: {
    flex: 1,
    justifyContent: 'center',
  },

  moodLabel: {
    fontSize: 16,
    fontWeight: '700',
  },

  moodSubtitle: {
    fontSize: 12,
    marginTop: 4,
  },

  section: {
    marginTop: 28,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 13,
    gap: 9,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
  },

  sectionCount: {
    fontSize: 12,
  },

  imageGallery: {
    gap: 12,
    paddingRight: 10,
  },

  galleryImage: {
    width: 235,
    height: 230,
    borderRadius: 14,
    backgroundColor: '#DDDDDD',
  },

  audioCard: {
    padding: 13,
    borderRadius: 13,
    marginBottom: 10,
    borderWidth: 1,
  },

  audioInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  audioIcon: {
    width: 43,
    height: 43,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  audioName: {
    fontSize: 14,
    fontWeight: '600',
  },

  audioSubtitle: {
    fontSize: 11,
    marginTop: 4,
  },

  playButton: {
    width: 38,
    height: 38,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },

  spotifyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 12,
    marginTop: 20,
  },

  diarySection: {
    marginTop: 30,
  },

  diaryText: {
    fontSize: 17,
    lineHeight: 29,
    marginTop: 15,
    letterSpacing: 0.2,
  },

  positionText: {
    textAlign: 'center',
    fontSize: 12,
    marginTop: 35,
  },

  navigationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
    gap: 12,
  },

  navigationButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },

  navigationText: {
    fontSize: 13,
    fontWeight: '600',
  },
});