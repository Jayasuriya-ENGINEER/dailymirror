import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, Alert, Image, ScrollView, Linking, Keyboard,
  Modal, Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import SpotifyMark from '../components/SpotifyMark';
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
  getMoodHintDismissed,
  getOrCreateAppFirstLaunchAt,
  setDayMood,
  setMoodHintDismissed,
} from '../utils/storage';
import { refreshDiaryNotificationSchedule } from '../utils/diaryReminders';
import { normalizeSpotifyLink, openSpotifyLink } from '../utils/spotifyLinks';

import {
  MOODS,
  MOOD_STICKER_PACKS,
  getMoodSticker,
  getMoodName,
  getMoodStyle,
  setMoodStyle,
} from '../stickerpack/moodStickers';
import useTheme from '../theme/useTheme';
import {
  WRITING_TEMPLATES,
  TEMPLATE_ANSWERS_BLOCK_ID,
  formatTemplateAnswers,
} from './writingTemplates';

const createTextBlock = (text = '') => ({
  id: `text_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  type: 'text',
  text,
});

const MOOD_HINT_DURATION_MS = 2 * 24 * 60 * 60 * 1000;

const createInitialContentBlocks = entry => {
  if (Array.isArray(entry?.contentBlocks) && entry.contentBlocks.length > 0) {
    const blocks = entry.contentBlocks
      .filter(block => !block.id?.startsWith(TEMPLATE_ANSWERS_BLOCK_ID))
      .map(block => ({
      ...block,
      id: block.id || `${block.type || 'block'}_${Math.random().toString(36).slice(2, 8)}`,
    }));
    if (entry.spotifyUri && !blocks.some(block => block.type === 'spotify')) {
      blocks.push({ id: 'legacy_spotify', type: 'spotify', uri: entry.spotifyUri });
    }
    return blocks;
  }

  const blocks = [];
  if (entry?.text) blocks.push(createTextBlock(entry.text));
  const images = entry?.imageUris || (entry?.imageUri ? [entry.imageUri] : []);
  images.forEach(uri => blocks.push({
    id: `image_${Math.random().toString(36).slice(2, 8)}`,
    type: 'image',
    uri,
  }));
  const audio = entry?.audioAttachments || (entry?.audioUri
    ? [{ id: 'legacy_audio', name: 'Audio attachment', uri: entry.audioUri }]
    : []);
  audio.forEach(item => blocks.push({
    id: item.id || `audio_${Math.random().toString(36).slice(2, 8)}`,
    type: 'audio',
    name: item.name || 'Audio attachment',
    uri: item.uri,
  }));
  if (entry?.spotifyUri) {
    blocks.push({ id: 'legacy_spotify', type: 'spotify', uri: entry.spotifyUri });
  }

  return blocks.length > 0 ? blocks : [createTextBlock()];
};

export default function FreshNoteScreen({ navigation, route }) {
  const { accent, colors } = useTheme();
  const editingEntry = route.params?.entry;
  const writingPrompt = route.params?.writingPrompt;

  // Preserve the original date when editing an entry.
  const [entryDate] = useState(
    () => editingEntry?.date || new Date().toISOString()
  );

  const dateKey = getDateKey(entryDate);

  const [title, setTitle] = useState(editingEntry?.title || '');
  const [contentBlocks, setContentBlocks] = useState(
    () => createInitialContentBlocks(editingEntry)
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState(editingEntry?.templateId || null);
  const [templateAnswers, setTemplateAnswers] = useState(() => {
    if (!editingEntry?.templateId) return editingEntry?.templateAnswers || {};
    const savedAnswers = editingEntry.templateAnswers || {};
    return savedAnswers[editingEntry.templateId]
      ? savedAnswers
      : { [editingEntry.templateId]: savedAnswers };
  });
  const [showTemplateSuggestions, setShowTemplateSuggestions] = useState(
    !editingEntry && !title && !(editingEntry?.text || '').trim()
  );
  const [templateWritingMode, setTemplateWritingMode] = useState('questions');
  const activeTextBlockId = useRef(null);
  const textInputRefs = useRef({});
  const [pendingFocusId, setPendingFocusId] = useState(null);
  const imageUris = contentBlocks
    .filter(block => block.type === 'image')
    .map(block => block.uri);
  const audioAttachments = contentBlocks
    .filter(block => block.type === 'audio')
    .map(block => ({ id: block.id, name: block.name, uri: block.uri }));
  const selectedTemplate = WRITING_TEMPLATES.find(template => template.id === selectedTemplateId);

  const chooseTemplate = templateId => {
    setSelectedTemplateId(templateId);
    setTemplateWritingMode('questions');
    setShowTemplateSuggestions(false);
    Keyboard.dismiss();
  };

  const [isRecording, setIsRecording] = useState(false);

  const [selectedMoodId, setSelectedMoodId] = useState(
    editingEntry?.moodId || '001'
  );

  const [moodStyle, setMoodStyleState] = useState('cloud');
  const [showMoodPicker, setShowMoodPicker] = useState(!editingEntry);
  const [showAllMoodPacks, setShowAllMoodPacks] = useState(false);
  const [showMoodHint, setShowMoodHint] = useState(false);
  const [showSpotifyModal, setShowSpotifyModal] = useState(false);
  const [spotifyInput, setSpotifyInput] = useState('');
  const [spotifyError, setSpotifyError] = useState('');

  const [activeAudioUri, setActiveAudioUri] = useState(null);
  const [shouldPlay, setShouldPlay] = useState(false);

  // Navigation & save toast state
  const [allowNavigation, setAllowNavigation] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState(null);
  const [showSavedToast, setShowSavedToast] = useState(false);

  const isSavingRef = useRef(false);
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTranslateY = useRef(new Animated.Value(12)).current;

  // Recorder
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  // Player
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

  // --- MOOD LOGIC ---
  useFocusEffect(useCallback(() => {
    const loadMoodData = async () => {
      try {
        const [savedMood, savedStyle] = await Promise.all([
          getDayMood(dateKey),
          getMoodStyle(),
        ]);

        // Editing entry mood takes priority.
        setSelectedMoodId(
          editingEntry?.moodId || savedMood || '001'
        );

        setMoodStyleState(savedStyle);
      } catch (error) {
        console.error('Error loading mood:', error);
      }
    };

    loadMoodData();
  }, [dateKey, editingEntry?.moodId]));

  useFocusEffect(useCallback(() => {
    let active = true;
    let expiryTimer;

    const loadMoodHint = async () => {
      try {
        const [firstLaunchAt, dismissed] = await Promise.all([
          getOrCreateAppFirstLaunchAt(),
          getMoodHintDismissed(),
        ]);
        if (!active) return;

        const remaining = firstLaunchAt + MOOD_HINT_DURATION_MS - Date.now();
        if (!dismissed && remaining > 0) {
          setShowMoodHint(true);
          expiryTimer = setTimeout(() => setShowMoodHint(false), remaining);
        } else {
          setShowMoodHint(false);
        }
      } catch (error) {
        console.error('Could not load mood guidance:', error);
        if (active) setShowMoodHint(false);
      }
    };

    loadMoodHint();
    return () => {
      active = false;
      clearTimeout(expiryTimer);
    };
  }, []));

  // --- MOOD PICKER LOGIC ---
  const selectMood = (moodId) => {
    setSelectedMoodId(moodId);
    setShowMoodPicker(false);
    setShowMoodHint(false);
    setMoodHintDismissed();
  };

  const openMoodPicker = () => {
    setShowMoodPicker(true);
    if (showMoodHint) {
      setShowMoodHint(false);
      setMoodHintDismissed();
    }
  };

  const insertMediaBlocks = (mediaBlocks) => {
    if (!mediaBlocks.length) return;
    setShowTemplateSuggestions(false);
    const nextTextBlock = createTextBlock();
    const activeId = activeTextBlockId.current;

    setContentBlocks(previous => {
      let index = previous.findIndex(block => block.id === activeId);
      if (index < 0) {
        for (let cursor = previous.length - 1; cursor >= 0; cursor -= 1) {
          if (previous[cursor].type === 'text') {
            index = cursor;
            break;
          }
        }
      }

      if (index < 0) index = previous.length - 1;
      const target = previous[index];
      const targetIsEmpty = target?.type === 'text' && !target.text.trim();
      const insertionIndex = targetIsEmpty ? index : index + 1;
      const before = previous.slice(0, insertionIndex);
      const after = previous.slice(targetIsEmpty ? index + 1 : insertionIndex);

      return [...before, ...mediaBlocks, nextTextBlock, ...after];
    });

    activeTextBlockId.current = nextTextBlock.id;
    setPendingFocusId(nextTextBlock.id);
  };

  useEffect(() => {
    if (!pendingFocusId) return;
    const timeout = setTimeout(() => {
      textInputRefs.current[pendingFocusId]?.focus();
      setPendingFocusId(null);
    }, 80);
    return () => clearTimeout(timeout);
  }, [pendingFocusId, contentBlocks]);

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

      const selectedImages = result.assets.slice(0, remaining).map(asset => ({
        id: `image_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        type: 'image',
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
      }));

      insertMediaBlocks(selectedImages);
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

      if (audioAttachments.length >= 7) {
        Alert.alert(
          'Audio limit reached',
          'Maximum 7 audio files allowed per note.'
        );
        return;
      }

      insertMediaBlocks([{
        id: `recording_${Date.now()}`,
        type: 'audio',
        name: `Recording ${audioAttachments.length + 1}.m4a`,
        uri: recordingUri,
      }]);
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

      insertMediaBlocks(selectedFiles.map(file => ({
        ...file,
        type: 'audio',
      })).slice(0, remaining));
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

  const pauseAudio = () => {
    player.pause();
  };

  const deleteAudio = (id) => {
    const attachment = audioAttachments.find(item => item.id === id);

    if (attachment?.uri === activeAudioUri) {
      player.pause();
      setActiveAudioUri(null);
      setShouldPlay(false);
    }

    setContentBlocks(previous =>
      previous.filter(block => !(block.type === 'audio' && block.id === id))
    );
  };

  const deleteImage = (id) => {
    setContentBlocks(previous =>
      previous.filter(block => !(block.type === 'image' && block.id === id))
    );
  };

  const addSpotifyLink = () => {
    const uri = normalizeSpotifyLink(spotifyInput);
    if (!uri) {
      setSpotifyError('Paste a Spotify track, album, playlist, artist, show, or episode link.');
      return;
    }

    insertMediaBlocks([{
      id: `spotify_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      type: 'spotify',
      uri,
    }]);
    setSpotifyInput('');
    setSpotifyError('');
    setShowSpotifyModal(false);
    Keyboard.dismiss();
  };

  const deleteSpotifyLink = id => {
    setContentBlocks(previous => previous.filter(block => block.id !== id));
  };

  // ------ HELPER FUNCTIONS ------
  const getExtension = (name, fallback) => {
    const match = name?.match(/\.([a-zA-Z0-9]+)$/);
    return match ? match[1].toLowerCase() : fallback;
  };

  const triggerSavedToast = () =>
    new Promise((resolve) => {
      setShowSavedToast(true);
      toastOpacity.setValue(0);
      toastTranslateY.setValue(12);

      Animated.parallel([
        Animated.timing(toastOpacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(toastTranslateY, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setTimeout(() => {
          Animated.timing(toastOpacity, {
            toValue: 0,
            duration: 150,
            useNativeDriver: true,
          }).start(() => {
            setShowSavedToast(false);
            resolve();
          });
        }, 700);
      });
    });

  // --- AUTO-SAVE LOGIC ---
  const handleAutoSave = useCallback(async () => {
    if (isRecording) {
      throw new Error('Please stop recording before leaving.');
    }

    // Save the daily mood independently.
    const moodSaved = await setDayMood(dateKey, selectedMoodId);

    if (!moodSaved) {
      throw new Error("Couldn't save today's mood.");
    }

    // A mood-only day does not need a diary entry.
    const templateBlocks = WRITING_TEMPLATES
      .map(template => ({
        template,
        text: formatTemplateAnswers(template, templateAnswers[template.id]),
      }))
      .filter(item => item.text);
    const hasContent = title.trim() !== '' || templateBlocks.length > 0 || contentBlocks.some(block =>
      (block.type === 'text' && block.text.trim() !== '') ||
      block.type === 'image' ||
      block.type === 'audio' ||
      block.type === 'spotify'
    );

    if (!hasContent && !editingEntry) {
      return false;
    }

    // Copy media in order and keep that order in the saved entry.
    const finalContentBlocks = [];
    const blocksToSave = contentBlocks.filter(block => !block.id?.startsWith(TEMPLATE_ANSWERS_BLOCK_ID));
    templateBlocks.forEach(({ template, text }) => blocksToSave.push({
      id: `${TEMPLATE_ANSWERS_BLOCK_ID}_${template.id}`,
      type: 'text',
      text,
    }));
    for (const block of blocksToSave) {
      if (block.type === 'image') {
        let uri = block.uri;
        if (!uri.includes('/assets/file_')) {
          uri = await copyAssetToApp(uri, getExtension(uri, 'jpg'));
        }
        if (!uri) throw new Error('Failed to save an image.');
        finalContentBlocks.push({ ...block, uri });
      } else if (block.type === 'audio') {
        let uri = block.uri;
        if (!uri.includes('/assets/file_')) {
          uri = await copyAssetToApp(uri, getExtension(block.name, 'm4a'));
        }
        if (!uri) throw new Error(`Failed to save ${block.name}`);
        finalContentBlocks.push({ ...block, uri });
      } else {
        finalContentBlocks.push(block);
      }
    }

    const finalImageUris = finalContentBlocks
      .filter(block => block.type === 'image')
      .map(block => block.uri);
    const finalAudioAttachments = finalContentBlocks
      .filter(block => block.type === 'audio')
      .map(({ id, name, uri }) => ({ id, name, uri }));
    const spotifyUri = finalContentBlocks.find(block => block.type === 'spotify')?.uri || null;
    const finalText = finalContentBlocks
      .filter(block => block.type === 'text')
      .map(block => block.text)
      .join('\n');

    const newEntry = {
      ...(editingEntry || {}),
      id: editingEntry?.id || Date.now().toString(),
      date: entryDate,
      title,
      text: finalText,
      contentBlocks: finalContentBlocks,
      imageUris: finalImageUris,
      audioAttachments: finalAudioAttachments,
      spotifyUri,
      moodId: selectedMoodId,
      templateId: selectedTemplateId,
      templateAnswers,
    };

    const success = editingEntry
      ? await updateEntry(newEntry)
      : await saveEntry(newEntry);

    if (!success) {
      throw new Error("Couldn't save your diary entry.");
    }

    // Keep the copied paths in state.
    setContentBlocks(finalContentBlocks);
    refreshDiaryNotificationSchedule().catch(error => {
      console.error('Could not update the streak reminder:', error);
    });

    return true;
  }, [
    isRecording,
    dateKey,
    selectedMoodId,
    title,
    contentBlocks,
    selectedTemplateId,
    templateAnswers,
    editingEntry,
    entryDate,
  ]);

  const handleBeforeRemove = useCallback(
    ({ data }) => {
      if (isSavingRef.current) return;

      isSavingRef.current = true;

      (async () => {
        try {
          const entryWasSaved = await handleAutoSave();

          if (entryWasSaved) {
            await triggerSavedToast();
          }

          // Save completed. Allow navigation now.
          setPendingNavigation(data.action);
          setAllowNavigation(true);
        } catch (error) {
          console.error('Auto-save error:', error);

          Alert.alert(
            'Unable to save',
            `${error.message}\n\nYour note is still open. Please try again.`
          );

          isSavingRef.current = false;
        }
      })();
    },
    [handleAutoSave]
  );

  usePreventRemove(!allowNavigation, handleBeforeRemove);

  // Dispatch the original navigation action only after
  // the navigation guard has been disabled.
  useEffect(() => {
    if (allowNavigation && pendingNavigation) {
      navigation.dispatch(pendingNavigation);
    }
  }, [allowNavigation, pendingNavigation, navigation]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.surface }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* HEADER */}
        <View style={[styles.topBar, { backgroundColor: colors.surface }]}>
          <View style={styles.headerDateGroup}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>

            <Text style={[styles.dateText, { color: colors.textSecondary }]}>
              {new Date(entryDate).toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </Text>
          </View>

          <View style={styles.rightHeaderActions}>
            <View style={styles.moodActionWrap}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={showMoodHint ? 'Pick your mood' : 'Change today’s mood'}
                style={[
                  styles.moodIconButton,
                  showMoodHint && { borderColor: accent, borderWidth: 2, borderRadius: 20 },
                ]}
                onPress={openMoodPicker}
              >
                {selectedMoodId ? (
                  <Image
                    source={getMoodSticker(selectedMoodId, moodStyle)}
                    style={styles.headerMoodSticker}
                    resizeMode="contain"
                  />
                ) : (
                  <Ionicons name="happy-outline" size={34} color={accent} />
                )}
              </TouchableOpacity>
              {showMoodHint && (
                <View style={[styles.moodHint, { backgroundColor: colors.surface, borderColor: accent }]}>
                  <Text style={[styles.moodHintText, { color: colors.text }]}>Pick your mood</Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* NOTE EDITOR */}
        <ScrollView
          style={[styles.editorArea, { backgroundColor: colors.surface }]}
          contentContainerStyle={styles.editorContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TextInput
            style={[styles.titleInput, { color: colors.text }]}
            placeholder="Title"
            placeholderTextColor={colors.muted}
            value={title}
            onChangeText={value => {
              setTitle(value);
              if (value.trim()) setShowTemplateSuggestions(false);
            }}
            returnKeyType="next"
            autoFocus={!editingEntry}
          />

          {showTemplateSuggestions && !editingEntry ? (
            <View style={styles.suggestionsSection}>
              <Text style={[styles.suggestionsHeading, { color: colors.text }]}>Not sure what to write?</Text>
              <Text style={[styles.suggestionsSubtitle, { color: colors.textSecondary }]}>Pick a little inspiration to get started.</Text>
              <View style={styles.templateGrid}>
                {WRITING_TEMPLATES.map(template => (
                  <TouchableOpacity
                    key={template.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Start a ${template.title}`}
                    style={[styles.templateCard, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
                    onPress={() => chooseTemplate(template.id)}
                  >
                    <Image source={template.image} style={styles.templateImage} resizeMode="contain" />
                    <Text style={[styles.templateTitle, { color: colors.text }]}>{template.title}</Text>
                    <Text style={[styles.templateDescription, { color: colors.textSecondary }]}>{template.description}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                style={[styles.writeFreelyButton, { borderColor: colors.border }]}
                onPress={() => {
                  setShowTemplateSuggestions(false);
                  setTemplateWritingMode('free');
                }}
              >
                <Ionicons name="create-outline" size={19} color={accent} />
                <Text style={[styles.writeFreelyText, { color: accent }]}>Write freely</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {selectedTemplate && !showTemplateSuggestions && (
            <View style={styles.activeTemplateSection}>
              <View style={styles.activeTemplateHeader}>
                <View style={styles.activeTemplateName}>
                  <Image source={selectedTemplate.image} style={styles.activeTemplateImage} resizeMode="contain" />
                  <Text style={[styles.activeTemplateTitle, { color: colors.text }]}>{selectedTemplate.title}</Text>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => setShowTemplateSuggestions(true)}
                  style={styles.changeTemplateButton}
                >
                  <Text style={[styles.changeTemplateText, { color: accent }]}>Change</Text>
                </TouchableOpacity>
              </View>
              {templateWritingMode === 'questions' ? (
                <>
                  {selectedTemplate.questions.map((question, index) => (
                    <View key={`${selectedTemplate.id}-${index}`} style={[styles.questionCard, { backgroundColor: colors.surfaceSecondary }]}>
                      <Text style={[styles.questionText, { color: colors.text }]}>{question}</Text>
                      <TextInput
                        style={[styles.answerInput, { color: colors.text, borderColor: colors.border }]}
                        placeholder="Write a little or leave this blank"
                        placeholderTextColor={colors.muted}
                        value={templateAnswers[selectedTemplate.id]?.[index] || ''}
                        onChangeText={value => setTemplateAnswers(previous => ({
                          ...previous,
                          [selectedTemplate.id]: {
                            ...(previous[selectedTemplate.id] || {}),
                            [index]: value,
                          },
                        }))}
                        multiline
                        textAlignVertical="top"
                      />
                    </View>
                  ))}
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={[styles.writeFreelyButton, { borderColor: colors.border }]}
                    onPress={() => setTemplateWritingMode('free')}
                  >
                    <Ionicons name="create-outline" size={19} color={accent} />
                    <Text style={[styles.writeFreelyText, { color: accent }]}>Write freely</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.backToQuestionsButton}
                  onPress={() => setTemplateWritingMode('questions')}
                >
                  <Text style={[styles.changeTemplateText, { color: accent }]}>Back to {selectedTemplate.title} questions</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {contentBlocks.filter(block => !block.id?.startsWith(TEMPLATE_ANSWERS_BLOCK_ID)).map(block => {
            if (block.type === 'text') {
              const firstTextBlock = contentBlocks.find(item => item.type === 'text')?.id === block.id;
              return (
                <TextInput
                  key={block.id}
                  ref={ref => { textInputRefs.current[block.id] = ref; }}
                  style={[styles.textInput, { color: colors.text }]}
                  placeholder={firstTextBlock
                    ? writingPrompt || 'What happened today...'
                    : 'Continue your story...'}
                  placeholderTextColor={colors.muted}
                  multiline
                  textAlignVertical="top"
                  value={block.text}
                  onFocus={() => { activeTextBlockId.current = block.id; }}
                  onChangeText={value => {
                    if (value.trim()) setShowTemplateSuggestions(false);
                    setContentBlocks(previous => previous.map(item => item.id === block.id
                      ? { ...item, text: value }
                      : item
                    ));
                  }}
                />
              );
            }

            if (block.type === 'image') {
              const ratio = block.width && block.height
                ? block.width / block.height
                : 1;
              return (
                <View key={block.id} style={styles.imageBlock}>
                  <Image
                    source={{ uri: block.uri }}
                    style={[styles.imagePreview, { aspectRatio: ratio }]}
                    resizeMode="contain"
                    onLoad={({ nativeEvent }) => {
                      if (block.width && block.height) return;
                      const { width, height } = nativeEvent.source;
                      setContentBlocks(previous => previous.map(item =>
                        item.id === block.id ? { ...item, width, height } : item
                      ));
                    }}
                  />
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Remove photo"
                    style={styles.deleteMedia}
                    onPress={() => deleteImage(block.id)}
                  >
                    <Ionicons name="close-circle" size={26} color="#E05C5C" />
                  </TouchableOpacity>
                </View>
              );
            }

            if (block.type === 'audio') {
              return (
                <View key={block.id} style={[styles.audioContainer, { backgroundColor: colors.surfaceSecondary }]}>
                  <Ionicons name="musical-notes" size={22} color={accent} />
                  <Text style={[styles.audioText, { color: colors.text }]} numberOfLines={1}>
                    {block.name}
                  </Text>
                  <TouchableOpacity
                    style={styles.audioPlayButton}
                    onPress={() => {
                      if (activeAudioUri === block.uri && isPlaying) pauseAudio();
                      else playAudio(block.uri);
                    }}
                  >
                    <Ionicons
                      name={activeAudioUri === block.uri && isPlaying ? 'pause-circle' : 'play-circle'}
                      size={32}
                      color={accent}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => deleteAudio(block.id)}>
                    <Ionicons name="trash-outline" size={20} color="#E05C5C" />
                  </TouchableOpacity>
                </View>
              );
            }

            if (block.type === 'spotify') {
              return (
                <View key={block.id} style={[styles.spotifyBlock, { backgroundColor: colors.surfaceSecondary }]}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Open Spotify link"
                    style={styles.spotifyOpenButton}
                    onPress={() => openSpotifyLink(block.uri).catch(() => {
                      Alert.alert('Could not open Spotify', 'Check that this Spotify link is valid and try again.');
                    })}
                  >
                    <SpotifyMark size={30} />
                    <View style={styles.spotifyCopy}>
                      <Text style={[styles.spotifyTitle, { color: colors.text }]}>Spotify</Text>
                      <Text style={[styles.spotifySubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                        Tap to open this link
                      </Text>
                    </View>
                    <Ionicons name="open-outline" size={19} color={colors.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Remove Spotify link"
                    onPress={() => deleteSpotifyLink(block.id)}
                    style={styles.spotifyDeleteButton}
                  >
                    <Ionicons name="close-circle" size={23} color="#E05C5C" />
                  </TouchableOpacity>
                </View>
              );
            }
            return null;
          })}
        </ScrollView>

        {/* BOTTOM ACTION BAR */}
        <View style={[styles.quickActions, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <TouchableOpacity
            style={styles.actionIcon}
            onPress={pickImage}
          >
            <Ionicons name="image-outline" size={26} color={accent} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionIcon}
            onPress={pickAudio}
          >
            <Ionicons name="musical-notes-outline" size={26} color={accent} />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Add Spotify link"
            style={styles.actionIcon}
            onPress={() => {
              setSpotifyInput('');
              setSpotifyError('');
              setShowSpotifyModal(true);
            }}
          >
            <SpotifyMark size={26} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionIcon}
            onPress={isRecording ? stopRecording : startRecording}
          >
            <Ionicons
              name={isRecording ? 'stop-circle' : 'mic-outline'}
              size={26}
              color={isRecording ? '#E05C5C' : accent}
            />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* SAVED TOAST PROMPT */}
      {showSavedToast && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.savedToast,
            {
              opacity: toastOpacity,
              transform: [{ translateY: toastTranslateY }],
            },
          ]}
        >
          <Ionicons name="checkmark-circle" size={18} color="#4ADE80" />
          <Text style={styles.savedToastText}>Saved successfully</Text>
        </Animated.View>
      )}

      {/* SPOTIFY LINK MODAL */}
      <Modal
        visible={showSpotifyModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSpotifyModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.spotifyModalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.spotifyModal, { backgroundColor: colors.surface }]}>
            <View style={styles.spotifyModalHeader}>
              <View style={styles.spotifyModalTitleGroup}>
                <SpotifyMark size={24} />
                <Text style={[styles.spotifyModalTitle, { color: colors.text }]}>Add Spotify link</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close Spotify link dialog"
                onPress={() => setShowSpotifyModal(false)}
              >
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.spotifyModalDescription, { color: colors.textSecondary }]}>
              Paste a Spotify track, album, playlist, or other share link.
            </Text>
            <TextInput
              autoFocus
              value={spotifyInput}
              onChangeText={value => {
                setSpotifyInput(value);
                if (spotifyError) setSpotifyError('');
              }}
              placeholder="https://open.spotify.com/track/..."
              placeholderTextColor={colors.muted}
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={addSpotifyLink}
              style={[styles.spotifyUrlInput, { color: colors.text, borderColor: colors.border }]}
            />
            {!!spotifyError && <Text style={styles.spotifyError}>{spotifyError}</Text>}
            <View style={styles.spotifyModalActions}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => {
                  setShowSpotifyModal(false);
                  Keyboard.dismiss();
                }}
                style={styles.spotifyCancelButton}
              >
                <Text style={[styles.spotifyCancelText, { color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={addSpotifyLink}
                style={[styles.spotifyAddButton, { backgroundColor: accent }]}
              >
                <Text style={[styles.spotifyAddText, { color: colors.primaryText }]}>Add link</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MOOD PICKER MODAL */}
      <Modal
        visible={showMoodPicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMoodPicker(false)}
      >
        <View style={styles.moodModalOverlay}>
          <View style={styles.moodModal}>
            <View style={styles.moodModalHeader}>
              <Text style={styles.moodModalTitle}>
                How&apos;s your day?
              </Text>
              <TouchableOpacity onPress={() => setShowAllMoodPacks(value => !value)}>
                <Text style={styles.moreMoodPacks}>{showAllMoodPacks ? 'MOODS' : 'MORE'}</Text>
              </TouchableOpacity>
            </View>

            {showAllMoodPacks ? (
              <ScrollView style={styles.moodPackList} showsVerticalScrollIndicator={false}>
                {MOOD_STICKER_PACKS.map(pack => (
                  <TouchableOpacity
                    key={pack.id}
                    style={[styles.moodPackOption, moodStyle === pack.id && { borderColor: accent, backgroundColor: colors.surfaceSecondary }]}
                    onPress={async () => {
                      const saved = await setMoodStyle(pack.id);
                      if (saved) {
                        setMoodStyleState(pack.id);
                        setShowAllMoodPacks(false);
                      }
                    }}
                  >
                    <Image source={getMoodSticker('001', pack.id)} style={styles.moodPackPreview} resizeMode="contain" />
                    <Text style={styles.moodPackName}>{pack.name}</Text>
                    {moodStyle === pack.id && <Ionicons name="checkmark-circle" size={20} color={accent} />}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <>
            <View style={styles.moodGrid}>
              {MOODS.map((mood) => {
                const isSelected = selectedMoodId === mood.id;
                return (
                  <TouchableOpacity
                    key={mood.id}
                    style={[
                      styles.moodItem,
                      isSelected && [styles.selectedMoodItem, {
                        backgroundColor: colors.surfaceSecondary,
                        borderColor: accent,
                      }],
                    ]}
                    onPress={() => selectMood(mood.id)}
                  >
                    <Image
                      source={getMoodSticker(mood.id, moodStyle)}
                      style={styles.moodItemImage}
                      resizeMode="contain"
                    />
                    <Text style={styles.moodItemName}>
                      {getMoodName(mood.id)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {selectedMoodId && (
              <TouchableOpacity
                style={styles.clearMoodButton}
                onPress={() => selectMood(null)}
              >
                <Text style={styles.clearMoodText}>
                  Clear today&apos;s mood
                </Text>
              </TouchableOpacity>
            )}
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  flex: { flex: 1 },

  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 4,
    minHeight: 68,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },

  headerDateGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },

  iconButton: {
    padding: 4,
  },

  rightHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  moodIconButton: {
    width: 68,
    height: 68,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 0,
  },

  moodActionWrap: { position: 'relative' },

  moodHint: {
    position: 'absolute',
    zIndex: 10,
    top: 62,
    right: -5,
    minWidth: 112,
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 5,
    elevation: 4,
  },

  moodHintText: { fontSize: 12, fontWeight: '700' },

  headerMoodSticker: {
    width: 64,
    height: 64,
  },

  dateText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
  },

  editorArea: {
    flex: 1,
  },

  editorContent: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 44,
  },

  titleInput: {
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '700',
    padding: 0,
    marginBottom: 22,
  },

  textInput: {
    fontSize: 18,
    lineHeight: 28,
    minHeight: 90,
    padding: 0,
    marginBottom: 18,
  },

  suggestionsSection: { marginBottom: 22 },
  suggestionsHeading: { fontSize: 23, lineHeight: 30, fontWeight: '700' },
  suggestionsSubtitle: { fontSize: 14, lineHeight: 20, marginTop: 3, marginBottom: 17 },
  templateGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  templateCard: {
    width: '48.3%', minHeight: 174, borderRadius: 18, borderWidth: 1,
    padding: 12, marginBottom: 12,
  },
  templateImage: { width: 72, height: 68, alignSelf: 'center', marginBottom: 6 },
  templateTitle: { fontSize: 14, lineHeight: 18, fontWeight: '700' },
  templateDescription: { fontSize: 11, lineHeight: 15, marginTop: 4 },
  writeFreelyButton: {
    minHeight: 48, borderWidth: 1, borderRadius: 15, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16,
  },
  writeFreelyText: { fontSize: 14, fontWeight: '700' },
  activeTemplateSection: { marginBottom: 16 },
  activeTemplateHeader: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  activeTemplateName: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8 },
  activeTemplateImage: { width: 46, height: 44 },
  activeTemplateTitle: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  changeTemplateButton: { paddingHorizontal: 10, paddingVertical: 8 },
  changeTemplateText: { fontSize: 13, fontWeight: '700' },
  questionCard: { borderRadius: 16, padding: 14, marginBottom: 11 },
  questionText: { fontSize: 15, lineHeight: 21, fontWeight: '700', marginBottom: 9 },
  answerInput: { minHeight: 72, borderWidth: 1, borderRadius: 12, padding: 10, fontSize: 15, lineHeight: 22 },
  backToQuestionsButton: { alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 4 },

  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderTopWidth: 1,
  },

  actionIcon: {
    padding: 9,
  },

  imageBlock: {
    position: 'relative',
    width: '100%',
    marginBottom: 22,
  },

  imagePreview: {
    width: '100%',
    maxHeight: 520,
    borderRadius: 4,
    backgroundColor: 'transparent',
  },

  deleteMedia: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 14,
  },

  audioContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 15,
    marginBottom: 18,
  },

  audioText: {
    flex: 1,
    fontWeight: '500',
  },

  audioPlayButton: {
    padding: 0,
  },

  spotifyBlock: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 15,
    marginBottom: 18,
    paddingLeft: 13,
    paddingRight: 8,
  },

  spotifyOpenButton: {
    flex: 1,
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },

  spotifyCopy: { flex: 1 },
  spotifyTitle: { fontSize: 14, fontWeight: '700' },
  spotifySubtitle: { fontSize: 11, marginTop: 3 },
  spotifyDeleteButton: { padding: 8 },
  spotifyModalOverlay: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.42)',
    paddingHorizontal: 20,
  },
  spotifyModal: { borderRadius: 20, padding: 20 },
  spotifyModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  spotifyModalTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  spotifyModalTitle: { fontSize: 18, fontWeight: '700' },
  spotifyModalDescription: { fontSize: 13, lineHeight: 19, marginTop: 10 },
  spotifyUrlInput: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, marginTop: 14, fontSize: 14 },
  spotifyError: { color: '#D84C4C', fontSize: 12, lineHeight: 18, marginTop: 8 },
  spotifyModalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 16 },
  spotifyCancelButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 13 },
  spotifyCancelText: { fontSize: 14, fontWeight: '600' },
  spotifyAddButton: { minHeight: 42, minWidth: 102, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12 },
  spotifyAddText: { fontSize: 14, fontWeight: '700' },

  savedToast: {
    position: 'absolute',
    bottom: 85,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#222222',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
  },

  savedToastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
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

  moreMoodPacks: { fontSize: 13, color: '#777', fontWeight: '600', padding: 4 },
  moodPackList: { maxHeight: 360 },
  moodPackOption: {
    minHeight: 62, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10,
    borderWidth: 1, borderColor: '#eee', borderRadius: 12, marginBottom: 8,
  },
  moodPackPreview: { width: 42, height: 42, marginRight: 12 },
  moodPackName: { flex: 1, fontSize: 15, color: '#333', fontWeight: '600' },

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
    borderColor: 'transparent',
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
