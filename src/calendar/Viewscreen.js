import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import SpotifyMark from '../components/SpotifyMark';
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
import { openSpotifyLink } from '../utils/spotifyLinks';
import {
  getMoodSticker,
  getMoodStyle,
} from '../stickerpack/moodStickers';

// Keep legacy entries readable; their original media order was not stored.
const getContentBlocks = entry => {
  if (Array.isArray(entry?.contentBlocks) && entry.contentBlocks.length > 0) {
    const blocks = [...entry.contentBlocks];
    if (entry.spotifyUri && !blocks.some(block => block.type === 'spotify')) {
      blocks.push({ id: 'legacy_spotify', type: 'spotify', uri: entry.spotifyUri });
    }
    return blocks;
  }

  const blocks = [];
  if (entry?.text) blocks.push({ id: 'legacy_text', type: 'text', text: entry.text });
  const images = entry?.imageUris || (entry?.imageUri ? [entry.imageUri] : []);
  images.forEach((uri, index) => blocks.push({
    id: `legacy_image_${index}`,
    type: 'image',
    uri,
  }));
  const audios = entry?.audioAttachments || (entry?.audioUri
    ? [{ id: 'legacy_audio', name: 'Audio attachment', uri: entry.audioUri }]
    : []);
  audios.forEach(audio => blocks.push({ ...audio, type: 'audio' }));
  if (entry?.spotifyUri) {
    blocks.push({ id: 'legacy_spotify', type: 'spotify', uri: entry.spotifyUri });
  }
  return blocks;
};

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
  const { colors, accent } = useTheme();
  const initialEntryId = route.params?.entryId;

  const [entries, setEntries] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dailyMoodId, setDailyMoodId] = useState(null);
  const [moodStyle, setMoodStyle] = useState('cloud');
  const [imageSizes, setImageSizes] = useState({});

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

  useFocusEffect(useCallback(() => {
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
  }, [currentEntry?.date]));

  const contentBlocks = currentEntry ? getContentBlocks(currentEntry) : [];
  const moodId = dailyMoodId || currentEntry?.moodId;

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
        { backgroundColor: colors.surface },
      ]}>
        <ActivityIndicator color={accent} />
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
          <Text style={{ color: accent, marginTop: 15 }}>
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
        { backgroundColor: colors.surface },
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
            color={accent}
          />
          <Text style={[
            styles.editText,
            { color: accent },
          ]}>
            Edit
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.editorContent}
      >
        <View style={styles.entryMetaRow}>
          <View style={styles.entryDateGroup}>
            <Text style={[styles.dateLabel, { color: colors.textSecondary }]}>
              {dateLabel}
            </Text>
            <Text style={[styles.timeLabel, { color: colors.muted }]}>
              Written at {entryDate.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          </View>

          {moodId && (
            <Image
              source={getMoodSticker(moodId, moodStyle)}
              style={styles.headerMoodSticker}
              resizeMode="contain"
            />
          )}
        </View>

        {currentEntry.title ? (
          <Text style={[styles.diaryTitle, { color: colors.text }]}>
            {currentEntry.title}
          </Text>
        ) : null}

        {contentBlocks.map(block => {
          if (block.type === 'text') {
            return block.text ? (
              <Text key={block.id} style={[styles.diaryText, { color: colors.text }]}>
                {block.text}
              </Text>
            ) : null;
          }

          if (block.type === 'image') {
            const size = imageSizes[block.uri];
            const width = block.width || size?.width;
            const height = block.height || size?.height;
            const ratio = block.width && block.height
              ? block.width / block.height
              : width && height
                ? width / height
              : 1;
            return (
              <Image
                key={block.id || block.uri}
                source={{ uri: block.uri }}
                style={[styles.diaryImage, { aspectRatio: ratio }]}
                resizeMode="contain"
                onLoad={({ nativeEvent }) => {
                  if (block.width && block.height) return;
                  const { width: imageWidth, height: imageHeight } = nativeEvent.source;
                  setImageSizes(previous => ({
                    ...previous,
                    [block.uri]: { width: imageWidth, height: imageHeight },
                  }));
                }}
              />
            );
          }

          if (block.type === 'audio') {
            return (
              <AudioAttachment
                key={block.id || block.uri}
                audio={block}
                colors={colors}
              />
            );
          }

          if (block.type === 'spotify') {
            return (
              <TouchableOpacity
                key={block.id || block.uri}
                accessibilityRole="button"
                accessibilityLabel="Open Spotify link"
                style={[styles.spotifyCard, { backgroundColor: colors.surface }]}
                onPress={() => openSpotifyLink(block.uri).catch(() => {
                  Alert.alert('Could not open Spotify', 'Check that this Spotify link is valid and try again.');
                })}
              >
                <SpotifyMark size={25} />
                <Text style={{ color: colors.text, marginLeft: 10, flex: 1 }}>
                  Open Spotify link
                </Text>
                <Ionicons name="open-outline" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            );
          }

          return null;
        })}

        {/* Spotify attachment indicator */}
        {currentEntry.spotifyUri && !contentBlocks.some(block => block.type === 'spotify') && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open Spotify link"
            style={[styles.spotifyCard, { backgroundColor: colors.surface }]}
            onPress={() => openSpotifyLink(currentEntry.spotifyUri).catch(() => {
              Alert.alert('Could not open Spotify', 'Check that this Spotify link is valid and try again.');
            })}
          >
            <SpotifyMark size={23} />

            <Text style={{ color: colors.text, marginLeft: 10, flex: 1 }}>
              Open Spotify link
            </Text>
            <Ionicons name="open-outline" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        )}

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

  editorContent: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 44,
  },

  dateLabel: {
    fontSize: 13,
    fontWeight: '600',
  },

  timeLabel: {
    fontSize: 12,
    marginTop: 5,
  },

  entryMetaRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  entryDateGroup: {
    flex: 1,
  },

  headerMoodSticker: {
    width: 60,
    height: 60,
    marginLeft: 12,
  },

  audioCard: {
    padding: 11,
    borderRadius: 14,
    marginBottom: 18,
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

  diaryTitle: {
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '700',
    marginTop: 28,
    marginBottom: 22,
  },

  diaryText: {
    fontSize: 18,
    lineHeight: 28,
    marginBottom: 18,
  },

  diaryImage: {
    width: '100%',
    maxHeight: 520,
    borderRadius: 4,
    marginBottom: 22,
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
