
import React, { useState } from 'react';

import {
  View,
  Text,
  Image,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Pressable,
  Dimensions,
  ActivityIndicator,
  Alert,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import { useThemeContext } from '../theme/ThemeContext';
import { generateThemeFromImage } from '../theme/colorExtractor';
import { themeImages } from '../theme/themeImages';

const SCREEN_HEIGHT = Dimensions.get('window').height;

export default function ThemeSelector({ visible, onClose }) {
  const {
    navbarAppearance,
    accent,
    changeNavbarAppearance,
    applyGeneratedTheme,
  } = useThemeContext();

  const [processing, setProcessing] = useState(false);
  const [processingId, setProcessingId] = useState(null);

  // Generate a colour theme from a bundled photo.
  const selectPhotoTheme = async (theme) => {
    if (processing) return;

    try {
      setProcessing(true);
      setProcessingId(theme.id);

      // Resolve the bundled image into a URI.
      const imageAsset = Image.resolveAssetSource(theme.image);

      if (!imageAsset?.uri) {
        throw new Error('Unable to load this theme image.');
      }

      const generatedTheme = await generateThemeFromImage(
        imageAsset.uri
      );

      // Give the generated theme a readable name.
      const themeToApply = {
        ...generatedTheme,
        name: theme.name,
      };

      const success = await applyGeneratedTheme(
  themeToApply,
  {
    backgroundImageId: theme.id,
  }
);

      if (!success) {
        throw new Error('Unable to save the generated theme.');
      }

      onClose();
    } catch (error) {
      console.error('Photo theme error:', error);

      Alert.alert(
        'Theme Error',
        error.message || 'Unable to generate this theme.'
      );
    } finally {
      setProcessing(false);
      setProcessingId(null);
    }
  };

  // Generate a theme from a photo in the device gallery.
  const selectFromLibrary = async () => {
    if (processing) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.7,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      setProcessing(true);
      setProcessingId('library');

      const imageUri = result.assets[0].uri;

      const generatedTheme = await generateThemeFromImage(imageUri);

      const success = await applyGeneratedTheme(
  generatedTheme,
  {
    imageUri,
  }
);

      if (!success) {
        throw new Error('Unable to save the generated theme.');
      }

      onClose();
    } catch (error) {
      console.error('Gallery theme error:', error);

      Alert.alert(
        'Theme Error',
        error.message || 'Unable to generate the theme.'
      );
    } finally {
      setProcessing(false);
      setProcessingId(null);
    }
  };

  const selectNavbarAppearance = async (appearance) => {
    const success = await changeNavbarAppearance(appearance);
    if (!success) Alert.alert('Error', 'Unable to change the navigation bar appearance.');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modalRoot}>
        <Pressable
          style={styles.backdrop}
          onPress={() => {
            if (!processing) onClose();
          }}
        />

        <View style={styles.menuCard}>
          <View style={styles.handle} />

          {/* HEADER */}
          <View style={styles.header}>
            <View>
              <Text style={styles.heading}>
                Choose your theme
              </Text>

              <Text style={styles.subtitle}>
                Make your diary feel like yours.
              </Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              disabled={processing}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={23} color="#333" />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* PHOTO THEMES */}
            <Text style={styles.sectionLabel}>
              PHOTO THEMES
            </Text>

            <Text style={styles.sectionDescription}>
              Choose a photo to create your diary&apos;s colour palette.
            </Text>

            <View style={styles.photoGrid}>
              {themeImages.map((theme) => {
                const isProcessingThis = processingId === theme.id;

                return (
                  <TouchableOpacity
                    key={theme.id}
                    style={styles.photoCard}
                    onPress={() => selectPhotoTheme(theme)}
                    disabled={processing}
                    activeOpacity={0.8}
                  >
                    <View style={styles.photoContainer}>
                      <Image
                        source={theme.image}
                        style={styles.photo}
                        resizeMode="cover"
                      />

                      {isProcessingThis && (
                        <View style={styles.photoLoading}>
                          <ActivityIndicator
                            size="large"
                            color="#FFFFFF"
                          />
                        </View>
                      )}
                    </View>

                    <Text style={styles.photoName}>
                      {theme.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* BOTTOM NAVIGATION APPEARANCE */}
            <Text style={styles.sectionLabel}>
              BOTTOM NAVIGATION
            </Text>
            <Text style={styles.sectionDescription}>
              Choose a light or dark bar. The home glass panel will match it.
            </Text>
            <View style={styles.navbarOptions}>
              {[
                { id: 'light', label: 'Light', color: '#FFFFFF', textColor: '#333333' },
                { id: 'dark', label: 'Dark', color: '#202530', textColor: '#FFFFFF' },
              ].map(option => {
                const selected = navbarAppearance === option.id;
                return (
                  <TouchableOpacity
                    key={option.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.navbarOption, selected && styles.selectedNavbarOption, selected && { borderColor: accent }]}
                    onPress={() => selectNavbarAppearance(option.id)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.navbarSwatch, { backgroundColor: option.color }]}>
                      <Ionicons name="home" size={20} color={option.textColor} />
                    </View>
                    <Text style={styles.navbarOptionLabel}>{option.label}</Text>
                    {selected && <Ionicons name="checkmark-circle" size={18} color={accent} />}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* DEVICE GALLERY */}
            <Text style={styles.sectionLabel}>
              YOUR OWN THEME
            </Text>

            <TouchableOpacity
              style={styles.libraryButton}
              onPress={selectFromLibrary}
              disabled={processing}
              activeOpacity={0.8}
            >
              <View style={styles.libraryIcon}>
                <Ionicons
                  name="images-outline"
                  size={25}
                  color="#8D6680"
                />
              </View>

              <View style={styles.libraryTextContainer}>
                <Text style={styles.libraryTitle}>
                  Choose from Library
                </Text>

                <Text style={styles.librarySubtitle}>
                  Create a colour theme from your photo
                </Text>
              </View>

              <Ionicons
                name="chevron-forward"
                size={21}
                color="#888"
              />
            </TouchableOpacity>

            {processing && (
              <View style={styles.processingContainer}>
                <ActivityIndicator
                  size="small"
                  color={accent}
                />

                <Text style={styles.processingText}>
                  Creating your theme...
                </Text>
              </View>
            )}

            <Text style={styles.footerText}>
              Your selected theme is saved automatically.
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },

  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },

  menuCard: {
    height: SCREEN_HEIGHT * 0.75,
    backgroundColor: '#FFF9FC',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 20,
    elevation: 25,
  },

  handle: {
    width: 42,
    height: 5,
    borderRadius: 5,
    backgroundColor: '#D8CDD3',
    alignSelf: 'center',
    marginBottom: 20,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 22,
  },

  heading: {
    fontSize: 21,
    fontWeight: '700',
    color: '#382A32',
  },

  subtitle: {
    fontSize: 12,
    color: '#927B87',
    marginTop: 4,
  },

  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F0E5EB',
    justifyContent: 'center',
    alignItems: 'center',
  },

  scrollContent: {
    paddingBottom: 25,
  },

  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#9B8290',
    marginBottom: 10,
    marginTop: 8,
  },

  sectionDescription: {
    fontSize: 12,
    color: '#927B87',
    marginBottom: 14,
  },

  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 22,
  },

  photoCard: {
    width: '31.5%',
    marginBottom: 15,
  },

  photoContainer: {
    height: 135,
    borderRadius: 13,
    overflow: 'hidden',
    backgroundColor: '#F0E5EB',
  },

  photo: {
    width: '100%',
    height: '100%',
  },

  photoLoading: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  photoName: {
    fontSize: 11,
    fontWeight: '600',
    color: '#42333C',
    textAlign: 'center',
    marginTop: 7,
  },

  navbarOptions: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 26,
  },

  navbarOption: {
    flex: 1,
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#F0E6EB',
    backgroundColor: '#FFFFFF',
  },

  selectedNavbarOption: {
    borderColor: '#B97898',
  },

  navbarSwatch: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(80, 70, 90, 0.12)',
  },

  navbarOptionLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#42333C',
  },

  libraryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 14,
    borderWidth: 1,
    borderColor: '#EFE3E9',
  },

  libraryIcon: {
    width: 45,
    height: 45,
    borderRadius: 13,
    backgroundColor: '#F6EAF0',
    justifyContent: 'center',
    alignItems: 'center',
  },

  libraryTextContainer: {
    flex: 1,
    marginLeft: 12,
  },

  libraryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#42333C',
  },

  librarySubtitle: {
    fontSize: 11,
    color: '#998590',
    marginTop: 4,
  },

  processingContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
    marginTop: 18,
  },

  processingText: {
    fontSize: 12,
    color: '#927B87',
  },

  footerText: {
    textAlign: 'center',
    color: '#A18D98',
    fontSize: 11,
    marginTop: 22,
  },
});
