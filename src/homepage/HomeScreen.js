import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  PanResponder,
  Dimensions,
  ScrollView,
  TouchableWithoutFeedback,
  Image,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAudioPlayer } from 'expo-audio';

import { getEntries } from '../utils/storage';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const PEEK_HEIGHT = 72;
const PANEL_HEIGHT = SCREEN_HEIGHT * 0.85;
// translateY: 0 = fully open, CLOSED_Y = only PEEK_HEIGHT visible
const OPEN_Y = 0;
const CLOSED_Y = PANEL_HEIGHT - PEEK_HEIGHT;

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

export default function HomeScreen({ navigation }) {
  const [latestNote, setLatestNote] = useState(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [playingNoteId, setPlayingNoteId] = useState(null);

  // Initialize audio player
  const audioPlayer = useAudioPlayer();

  const panY = useRef(new Animated.Value(CLOSED_Y)).current;
  const settledY = useRef(CLOSED_Y);   // where the panel last settled
  const dragStartY = useRef(CLOSED_Y); // where the current drag began

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const entries = await getEntries();
        setLatestNote(entries.length > 0 ? entries[0] : null);
      })();
    }, [])
  );

  // Play audio for a note
  const playNoteAudio = async (audioUri, noteId) => {
    if (!audioUri) return;
    
    try {
      // If already playing this note, stop it
      if (playingNoteId === noteId) {
        await audioPlayer.stop();
        setPlayingNoteId(null);
        return;
      }
      
      // Stop any currently playing audio
      if (playingNoteId) {
        await audioPlayer.stop();
      }
      
      // Play the new audio
      await audioPlayer.loadAsync({ uri: audioUri });
      await audioPlayer.play();
      setPlayingNoteId(noteId);
      
      // Reset playing state when audio finishes
      audioPlayer.setOnPlaybackStatusUpdate((status) => {
        if (status.didJustFinish) {
          setPlayingNoteId(null);
        }
      });
    } catch (error) {
      console.error('Error playing audio:', error);
    }
  };

  const snapPanel = useCallback(
    (toValue) => {
      settledY.current = toValue;
      setIsPanelOpen(toValue === OPEN_Y);
      Animated.spring(panY, {
        toValue,
        useNativeDriver: true,
        bounciness: 4,
        speed: 12,
      }).start();
    },
    [panY]
  );

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dy) > 5 && Math.abs(g.dy) > Math.abs(g.dx),

      onPanResponderGrant: () => {
        // If a spring is mid-flight, start from where it actually is
        panY.stopAnimation((v) => {
          dragStartY.current = v;
        });
      },

      onPanResponderMove: (_, g) => {
        panY.setValue(clamp(dragStartY.current + g.dy, OPEN_Y, CLOSED_Y));
      },

      onPanResponderRelease: (_, g) => {
        const endY = clamp(dragStartY.current + g.dy, OPEN_Y, CLOSED_Y);

        if (Math.abs(g.dy) < 5 && Math.abs(g.vy) < 0.1) {
          // tap toggles
          snapPanel(settledY.current === OPEN_Y ? CLOSED_Y : OPEN_Y);
        } else if (g.vy < -0.5) {
          snapPanel(OPEN_Y); // fast flick up
        } else if (g.vy > 0.5) {
          snapPanel(CLOSED_Y); // fast flick down
        } else {
          snapPanel(endY < CLOSED_Y / 2 ? OPEN_Y : CLOSED_Y); // nearest end
        }
      },

      onPanResponderTerminate: () => snapPanel(settledY.current),
    })
  ).current;

  const backdropOpacity = panY.interpolate({
    inputRange: [OPEN_Y, CLOSED_Y],
    outputRange: [0.35, 0],
    extrapolate: 'clamp',
  });

  const plusOpacity = panY.interpolate({
    inputRange: [OPEN_Y, CLOSED_Y],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* --- BACKGROUND HOME SCREEN --- */}
      <View style={styles.backgroundContainer}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.iconButton}>
            <Ionicons name="calendar-outline" size={26} color="#333" />
          </TouchableOpacity>
          <Text style={styles.dateText}>
            {new Date().toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </Text>
          <TouchableOpacity style={styles.iconButton}>
            <Ionicons name="person-circle-outline" size={28} color="#333" />
          </TouchableOpacity>
        </View>

        <View style={styles.centerContent}>
          <Text style={styles.promptText}>What made you happy today?</Text>
          <View style={styles.cursorPlaceholder} />
          <Text style={styles.subText}>
            Tap the plus button to start writing your thoughts...
          </Text>
        </View>
      </View>

      {/* --- BACKDROP (tap to close) --- */}
      {latestNote && (
        <TouchableWithoutFeedback onPress={() => snapPanel(CLOSED_Y)}>
          <Animated.View
            pointerEvents={isPanelOpen ? 'auto' : 'none'}
            style={[
              StyleSheet.absoluteFill,
              styles.backdrop,
              { opacity: backdropOpacity },
            ]}
          />
        </TouchableWithoutFeedback>
      )}

      {/* --- SLIDE-UP PANEL --- */}
      {latestNote && (
        <Animated.View
          style={[styles.panelContainer, { transform: [{ translateY: panY }] }]}
          // while peeking, the whole card is draggable
          {...(isPanelOpen ? {} : panResponder.panHandlers)}
        >
          {/* handle is always draggable, even when open */}
          <View style={styles.dragHandleArea} {...panResponder.panHandlers}>
            <View style={styles.dragIndicator} />
            <Text style={styles.noteDate}>
              Today's Note •{' '}
              {new Date(latestNote.date).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          </View>

          <ScrollView
            style={styles.panelContent}
            contentContainerStyle={{ paddingBottom: 120 }}
            showsVerticalScrollIndicator={false}
            scrollEnabled={isPanelOpen}
            bounces={false}
          >
            <Text style={styles.noteText}>
              {latestNote.text}
            </Text>

            {/* Display Image if it exists */}
            {latestNote.imageUri && (
              <Image
                source={{ uri: latestNote.imageUri }}
                style={{ width: '100%', height: 200, borderRadius: 15, marginTop: 15 }}
                resizeMode="cover"
              />
            )}

            {/* Display Audio if it exists */}
            {latestNote.audioUri && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 15, backgroundColor: '#F0F0F0', padding: 15, borderRadius: 10 }}>
                <Ionicons name="musical-notes" size={20} color="#FF8C00" />
                <Text style={{ flex: 1, marginLeft: 10, color: '#333' }}>Audio note</Text>
                <TouchableOpacity onPress={() => playNoteAudio(latestNote.audioUri, latestNote.id)}>
                  <Ionicons
                    name={playingNoteId === latestNote.id ? "stop" : "play"}
                    size={24}
                    color="#333"
                  />
                </TouchableOpacity>
              </View>
            )}

            {/* Display Spotify Track if it exists */}
            {latestNote.spotifyUri && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 15, backgroundColor: '#F0F9E8', padding: 15, borderRadius: 10 }}>
                <Ionicons name="logo-spotify" size={20} color="#1DB954" />
                <Text style={{ flex: 1, marginLeft: 10, color: '#333' }}>Spotify track</Text>
                <TouchableOpacity onPress={() => Linking.openURL(latestNote.spotifyUri)}>
                  <Ionicons name="open-outline" size={24} color="#1DB954" />
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </Animated.View>
      )}

      {/* --- FLOATING PLUS BUTTON --- */}
      <Animated.View
        pointerEvents={isPanelOpen ? 'none' : 'auto'}
        style={[styles.plusWrap, { opacity: plusOpacity }]}
      >
        <TouchableOpacity
          style={styles.plusButton}
          onPress={() => navigation.navigate('FreshNote')}
        >
          <Ionicons name="add" size={40} color="#fff" />
        </TouchableOpacity>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAFAFA',
  },
  backgroundContainer: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
  },
  iconButton: { padding: 5 },
  dateText: { fontSize: 16, fontWeight: '600', color: '#666' },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingBottom: 80,
  },
  promptText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#222',
    textAlign: 'center',
    lineHeight: 42,
    marginBottom: 10,
  },
  cursorPlaceholder: {
    width: 4,
    height: 35,
    backgroundColor: '#FF8C00',
    marginTop: 10,
    marginBottom: 20,
  },
  subText: {
    fontSize: 16,
    color: '#888',
    textAlign: 'center',
    lineHeight: 24,
    marginTop: 10,
  },

  backdrop: {
    backgroundColor: '#000',
    zIndex: 15,
  },

  plusWrap: {
    position: 'absolute',
    bottom: 100,
    alignSelf: 'center',
    zIndex: 30,
    elevation: 30,
  },
  plusButton: {
    width: 70,
    height: 70,
    backgroundColor: '#222',
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },

  // --- SLIDE-UP PANEL ---
  panelContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: PANEL_HEIGHT,
    backgroundColor: '#FFF',
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 20,
    zIndex: 20,
  },
  dragHandleArea: {
    paddingTop: 15,
    paddingBottom: 15,
    paddingHorizontal: 25,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  dragIndicator: {
    width: 40,
    height: 5,
    backgroundColor: '#E0E0E0',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 15,
  },
  noteDate: {
    fontSize: 14,
    color: '#FF8C00',
    fontWeight: 'bold',
  },
  panelContent: {
    flex: 1,
    paddingHorizontal: 25,
    paddingTop: 15,
  },
  noteText: {
    fontSize: 18,
    color: '#333',
    lineHeight: 28,
  },
});