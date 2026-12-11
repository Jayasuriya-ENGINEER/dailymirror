import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, Alert, Image, ScrollView, Linking,
  Modal
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import Entypo from '@expo/vector-icons/Entypo';

import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import {
  useAudioRecorder,
  useAudioPlayer,
  useAudioPlayerStatus,
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
} from 'expo-audio';

import {
  saveEntry,
  updateEntry,
  copyAssetToApp,
  getDateKey,
  getDayMood,
  setDayMood,
} from '../utils/storage';


import {
  MOODS,
  getMoodSticker,
  getMoodName,
  getMoodStyle,
} from '../stickerpack/moodStickers';

export default function FreshNoteScreen({ navigation, route }) {

  const editingEntry = route.params?.entry;
  const isEditing = Boolean(editingEntry);


  // Preserve the original date when editing an entry.
  const [entryDate] = useState(
    () => editingEntry?.date || new Date().toISOString()
  );

  const dateKey = getDateKey(entryDate);

  const [dayMoodId, setDayMoodId] = useState(null);


  const [noteText, setNoteText] = useState(
    editingEntry?.text || ''
  );

  const [imageUris, setImageUris] = useState(
    editingEntry?.imageUris ||
    (editingEntry?.imageUri ? [editingEntry.imageUri] : [])
  );

  const [audioAttachments, setAudioAttachments] = useState(
    editingEntry?.audioAttachments ||
    (editingEntry?.audioUri
      ? [{
          id: 'legacy_audio',
          name: 'Audio attachment',
          uri: editingEntry.audioUri
        }]
      : [])
  );

  const [isRecording, setIsRecording] = useState(false);

  const [selectedMoodId, setSelectedMoodId] = useState(
    editingEntry?.moodId || null
  );

  const [moodStyle, setMoodStyleState] = useState('cloud');

  const [showMoodPicker, setShowMoodPicker] = useState(false);

  const [activeAudioUri, setActiveAudioUri] = useState(null);
  const [shouldPlay, setShouldPlay] = useState(false);

  // Recorder
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  // Player (null source is fine; it updates when audioUri changes)
  const player = useAudioPlayer(activeAudioUri);
  const status = useAudioPlayerStatus(player);

  const isPlaying = status.playing;

  // Rewind when playback finishes
  useEffect(() => {
    if (status.didJustFinish) {
      player.seekTo(0);
    }
  }, [status.didJustFinish]);

  // Stop recording if the screen is closed mid-recording
  useEffect(() => {
    return () => {
      try {
        if (audioRecorder.isRecording) {
          audioRecorder.stop().catch(() => {});
        }
      } catch (e) {}
    };
  }, []);

  // --- IMAGE LOGIC ---
  const pickImage = async () => {
    try {
      const remaining = 7 - imageUris.length;

      if (remaining <= 0) {
        Alert.alert(
          'Image limit reached',
          'You can attach a maximum of 7 images per note.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        quality: 0.8,
      });

      if (result.canceled) return;

      const selectedImages = result.assets.map(asset => asset.uri);

      setImageUris(previous => [
        ...previous,
        ...selectedImages,
      ].slice(0, 7));

    } catch (error) {
      console.error('Image picker error:', error);
      Alert.alert('Error', 'Unable to select images.');
    }
  };

  // --- AUDIO LOGIC ---
  const startRecording = async () => {
    try {
      const { granted, canAskAgain } =
        await AudioModule.requestRecordingPermissionsAsync();

      if (!granted) {
        Alert.alert(
          'Permission Required',
          canAskAgain
            ? 'Microphone permission is required to record audio. Please tap the mic again and choose Allow.'
            : 'Microphone permission was denied. Enable it in Settings > Permissions > Microphone.',
          canAskAgain
            ? [{ text: 'OK' }]
            : [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Open Settings', onPress: () => Linking.openSettings() },
              ]
        );
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setIsRecording(true);
    } catch (err) {
      console.error('Failed to start recording', err);
      Alert.alert('Error', 'Failed to start recording: ' + (err.message || 'Unknown error'));
    }
  };

  const stopRecording = async () => {
    try {
      await audioRecorder.stop();
      setIsRecording(false);

      const recordingUri = audioRecorder.uri;

      await setAudioModeAsync({
        allowsRecording: false,
      });

      if (!recordingUri) {
        Alert.alert('Error', 'Recording file was not created.');
        return;
      }

      setAudioAttachments(previous => {
        if (previous.length >= 7) {
          Alert.alert(
            'Audio limit reached',
            'Maximum 7 audio files allowed per note.'
          );
          return previous;
        }

        return [
          ...previous,
          {
            id: `recording_${Date.now()}`,
            name: `Recording ${previous.length + 1}.m4a`,
            uri: recordingUri,
          },
        ];
      });

    } catch (error) {
      console.error('Recording error:', error);
      setIsRecording(false);
      Alert.alert('Error', 'Unable to stop recording.');
    }
  };

  // Import audio from device storage
  const pickAudio = async () => {
    try {
      const remaining = 7 - audioAttachments.length;

      if (remaining <= 0) {
        Alert.alert(
          'Audio limit reached',
          'You can attach a maximum of 7 audio files per note.'
        );
        return;
      }

      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        multiple: true,
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;

      const selectedFiles = result.assets.map(file => ({
        id: `audio_${Date.now()}_${Math.random()}`,
        name: file.name || 'Audio attachment',
        uri: file.uri,
      }));

      setAudioAttachments(previous => [
        ...previous,
        ...selectedFiles,
      ].slice(0, 7));

    } catch (error) {
      console.error('Audio picker error:', error);
      Alert.alert('Error', 'Unable to import audio files.');
    }
  };

  const playAudio = (uri) => {
    setActiveAudioUri(uri);
    setShouldPlay(true);
  };

  useEffect(() => {
    if (activeAudioUri && shouldPlay) {
      player.play();
      setShouldPlay(false);
    }
  }, [activeAudioUri, shouldPlay]);

  useEffect(() => {
    if (status.didJustFinish) {
      player.seekTo(0);
    }
  }, [status.didJustFinish]);

  const pauseAudio = () => {
    player.pause();
  };

  const deleteAudio = (id) => {
    const attachment = audioAttachments.find(
      item => item.id === id
    );

    if (attachment?.uri === activeAudioUri) {
      player.pause();
      setActiveAudioUri(null);
      setShouldPlay(false);
    }

    setAudioAttachments(previous =>
      previous.filter(item => item.id !== id)
    );
  };

  const deleteImage = (uri) => {
    setImageUris(previous =>
      previous.filter(item => item !== uri)
    );
  };


  // ------ HELPER FUNCTIONS ------
  const getExtension = (name, fallback) => {
    const match = name?.match(/\.([a-zA-Z0-9]+)$/);
    return match ? match[1].toLowerCase() : fallback;
  };

  // --- SAVE LOGIC ---
  const handleSave = async () => {
    if (
      noteText.trim() === '' &&
      imageUris.length === 0 &&
      audioAttachments.length === 0
    ) {
      Alert.alert(
        'Empty Note',
        'Please write something or add an attachment.'
      );
      return;
    }

    if (isRecording) {
      Alert.alert(
        'Recording in progress',
        'Please stop recording before saving.'
      );
      return;
    }

    try {
      // Copy images
      const finalImageUris = [];

      for (const uri of imageUris) {
        const extension = getExtension(uri, 'jpg');

        const copiedUri = await copyAssetToApp(uri, extension);

        if (!copiedUri) {
          throw new Error('Failed to save an image.');
        }

        finalImageUris.push(copiedUri);
      }

      // Copy audio
      const finalAudioAttachments = [];

      for (const audio of audioAttachments) {
        const extension = getExtension(audio.name, 'm4a');

        const copiedUri = await copyAssetToApp(
          audio.uri,
          extension
        );

        if (!copiedUri) {
          throw new Error(`Failed to save ${audio.name}`);
        }

        finalAudioAttachments.push({
          id: audio.id,
          name: audio.name,
          uri: copiedUri,
        });
      }

      const newEntry = {
        ...(editingEntry || {}),
        id: editingEntry?.id || Date.now().toString(),
        date: entryDate,
        text: noteText,
        imageUris: finalImageUris,
        audioAttachments: finalAudioAttachments,
        moodId: selectedMoodId,
      };

      // Save the daily mood
      const moodSaved = await setDayMood(
        dateKey,
        selectedMoodId
      );

      if (!moodSaved) {
        throw new Error("Could not save today's mood.");
      }

      // Save diary entry
      const success = isEditing
        ? await updateEntry(newEntry)
        : await saveEntry(newEntry);

      if (!success) {
        await setDayMood(dateKey, dayMoodId);

        throw new Error('Could not save your note.');
      }

      setDayMoodId(selectedMoodId);

      navigation.goBack();

    } catch (error) {
      console.error('Save error:', error);

      Alert.alert(
        'Save Error',
        error.message || 'Unable to save your note.'
      );
    }
  };

  return null;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0',
  },
  iconButton: { padding: 5 },
  dateText: { fontSize: 16, fontWeight: '600', color: '#666' },
  saveButton: { padding: 5 },
  saveText: { fontSize: 16, fontWeight: 'bold', color: '#FF8C00' },
  editorArea: { flex: 1, padding: 20 },
  textInput: { fontSize: 18, lineHeight: 28, color: '#333', minHeight: 150 },

  mediaContainer: { marginTop: 20, position: 'relative', alignSelf: 'flex-start' },
  imagePreview: { width: 150, height: 150, borderRadius: 10 },
  deleteMedia: { position: 'absolute', top: -10, right: -10, backgroundColor: '#fff', borderRadius: 12 },

  audioContainer: {
    backgroundColor: '#F0F0F0', padding: 15, borderRadius: 10, marginTop: 15,
  },
  audioHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  audioText: { flex: 1, marginLeft: 10, color: '#333', fontWeight: '500' },
  audioControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
  audioControlButton: { marginRight: 20 },

  quickActions: {
    flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 15,
    paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: '#f0f0f0', backgroundColor: '#FAFAFA',
  },
  actionIcon: { padding: 10 },

  attachmentSection: {
    marginTop: 20,
  },

  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 12,
  },

  imageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },

  mediaContainer: {
    position: 'relative',
    marginBottom: 5,
  },

  imagePreview: {
    width: 100,
    height: 100,
    borderRadius: 10,
  },

  deleteMedia: {
    position: 'absolute',
    top: -9,
    right: -9,
    backgroundColor: '#fff',
    borderRadius: 12,
  },

  audioContainer: {
    backgroundColor: '#F0F0F0',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },

  audioHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },

  audioText: {
    flex: 1,
    marginLeft: 10,
    color: '#333',
    fontWeight: '500',
  },

  audioControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  audioControlButton: {
    marginRight: 25,
  },
  moodSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F7F7',
    padding: 12,
    borderRadius: 14,
    marginBottom: 22,
    gap: 12,
  },

  selectedMoodImage: {
    width: 48,
    height: 48,
  },

  moodSelectorTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },

  moodSelectorSubtitle: {
    fontSize: 12,
    color: '#888',
    marginTop: 3,
  },

  moodSelectorPlaceholder: {
    flex: 1,
    fontSize: 14,
    color: '#888',
  },

  moodModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  moodModal: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
  },

  moodModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },

  moodModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },

  moodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },

  moodItem: {
    width: '23%',
    alignItems: 'center',
    paddingVertical: 10,
    marginBottom: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },

  selectedMoodItem: {
    backgroundColor: '#F1EDFF',
    borderColor: '#A99AEF',
  },

  moodItemImage: {
    width: 62,
    height: 62,
  },

  moodItemName: {
    fontSize: 11,
    color: '#555',
    marginTop: 5,
  },

  clearMoodButton: {
    alignSelf: 'center',
    padding: 12,
    marginTop: 8,
  },

  clearMoodText: {
    color: '#E05C5C',
    fontSize: 13,
    fontWeight: '600',
  },
});