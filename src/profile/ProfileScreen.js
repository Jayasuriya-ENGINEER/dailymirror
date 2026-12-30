import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Image,
  Modal,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { zip, unzip } from 'react-native-zip-archive';

import {
  copyAssetToApp,
  deleteAsset,
  getEntries,
  getAllDataString,
  getProfilePhoto,
  overwriteAllData,
  setProfilePhoto,
  getAssetsDir,
} from '../utils/storage';
import useTheme from '../theme/useTheme';
import WritingStreakCard from './WritingStreakCard';
import {
  getMoodSticker,
  getMoodStyle,
  MOOD_STICKER_PACKS,
  setMoodStyle,
} from '../stickerpack/moodStickers';

export default function ProfileScreen({ navigation }) {
  const { colors, accent } = useTheme();
  const [totalNotes, setTotalNotes] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [profilePhoto, setProfilePhotoState] = useState(null);
  const [profileEntries, setProfileEntries] = useState([]);
  const [moodStyle, setMoodStyleState] = useState('cloud');
  const [showStickerPacks, setShowStickerPacks] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const loadStats = async () => {
        const [entries, savedPhoto] = await Promise.all([getEntries(), getProfilePhoto()]);
        setProfileEntries(entries);
        setTotalNotes(entries.length);
        setMoodStyleState(await getMoodStyle());
        setProfilePhotoState(savedPhoto);
      };
      loadStats();
    }, [])
  );

  const handleChooseProfilePhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets?.[0]?.uri) return;

      const sourceUri = result.assets[0].uri;
      const extension = sourceUri.split('?')[0].split('.').pop() || 'jpg';
      const storedUri = await copyAssetToApp(sourceUri, extension);
      if (!storedUri) throw new Error('Could not save this photo on your device.');

      const previousPhoto = profilePhoto;
      const saved = await setProfilePhoto(storedUri);
      if (!saved) {
        await deleteAsset(storedUri);
        throw new Error('Could not save your profile photo. Please try again.');
      }

      setProfilePhotoState(storedUri);
      if (previousPhoto && previousPhoto !== storedUri) await deleteAsset(previousPhoto);
    } catch (error) {
      console.error('Profile photo update failed:', error);
      Alert.alert('Photo not updated', error.message || 'Please try choosing another photo.');
    }
  };

  // --- EXPORT LOGIC (Using legacy FileSystem API) ---
  const handleExport = async () => {
    try {
      setIsExporting(true);
      const dataString = await getAllDataString();
      const entries = JSON.parse(dataString);

      // 1. Create a temporary directory
      const tempDir = `${FileSystem.cacheDirectory}backup_temp`;
      await FileSystem.deleteAsync(tempDir, { idempotent: true }); // Clean up if exists
      await FileSystem.makeDirectoryAsync(tempDir);

      // 2. Create assets subdirectory
      const assetsBackupDir = `${tempDir}/assets`;
      await FileSystem.makeDirectoryAsync(assetsBackupDir);

      // 3. Create the data.json file inside it
      const jsonFilePath = `${tempDir}/data.json`;
      await FileSystem.writeAsStringAsync(jsonFilePath, dataString);

      // 4. Copy all asset files referenced in entries
      for (const entry of entries) {
        if (entry.imageUri) {
          try {
            const fileName = entry.imageUri.split('/').pop();
            const destPath = `${assetsBackupDir}/${fileName}`;
            await FileSystem.copyAsync({
              from: entry.imageUri,
              to: destPath
            });
          } catch (err) {
            console.warn("Could not copy image file:", entry.imageUri, err);
          }
        }

        if (entry.audioUri) {
          try {
            const fileName = entry.audioUri.split('/').pop();
            const destPath = `${assetsBackupDir}/${fileName}`;
            await FileSystem.copyAsync({
              from: entry.audioUri,
              to: destPath
            });
          } catch (err) {
            console.warn("Could not copy audio file:", entry.audioUri, err);
          }
        }
      }

      // 5. Zip the folder
      const zipPath = `${FileSystem.cacheDirectory}mydiary-backup-${new Date().toISOString().split('T')[0]}.zip`;
      await zip(tempDir, zipPath);

      // 6. Share the ZIP file
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(zipPath);
      } else {
        Alert.alert("Error", "Sharing is not available on this device.");
      }

      // 7. Cleanup
      await FileSystem.deleteAsync(tempDir, { idempotent: true });

    } catch (error) {
      console.error("Export failed:", error);
      Alert.alert("Export Failed", error.message || "There was an error creating your backup. Please make sure you have enough storage space.");
    } finally {
      setIsExporting(false);
    }
  };

  // --- IMPORT LOGIC (Using legacy FileSystem API) ---
  const handleImport = async () => {
    try {
      setIsImporting(true);
      // 1. Pick ZIP file
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/zip',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        setIsImporting(false);
        return;
      }

      // 2. Unzip the selected file to a temp directory
      const tempDir = `${FileSystem.cacheDirectory}import_temp`;
      await FileSystem.deleteAsync(tempDir, { idempotent: true });
      await FileSystem.makeDirectoryAsync(tempDir);

      // Use the correct property for the file URI
      const fileUri = result.assets[0].uri || result.uri;
      await unzip(fileUri, tempDir);

      // 3. Read the data.json file
      const jsonFilePath = `${tempDir}/data.json`;
      const fileInfo = await FileSystem.getInfoAsync(jsonFilePath);
      if (!fileInfo.exists) {
        Alert.alert("Invalid Backup", "The ZIP file does not contain a valid data.json file.");
        await FileSystem.deleteAsync(tempDir, { idempotent: true });
        setIsImporting(false);
        return;
      }

      const importedDataString = await FileSystem.readAsStringAsync(jsonFilePath);
      const importedEntries = JSON.parse(importedDataString);

      // 4. Get the assets directory from the backup
      const backupAssetsDir = `${tempDir}/assets`;

      // 5. Ensure our app's assets directory exists
      const appAssetsDir = await getAssetsDir();

      // 6. Ask for confirmation
      Alert.alert(
        "Confirm Import",
        "This will replace all your current notes. Are you sure?",
        [
          { text: "Cancel", style: "cancel", onPress: async () => {
              await FileSystem.deleteAsync(tempDir, { idempotent: true });
              setIsImporting(false);
            }
          },
          {
            text: "Import",
            style: "destructive",
            onPress: async () => {
              try {
                // Validate imported data structure
                if (!Array.isArray(importedEntries)) {
                  throw new Error("Invalid data format in backup file");
                }

                // Copy asset files first
                const backupAssetsInfo = await FileSystem.getInfoAsync(backupAssetsDir);
                if (backupAssetsInfo.exists && backupAssetsInfo.isDirectory) {
                  const backupFiles = await FileSystem.readDirectoryAsync(backupAssetsDir);
                  for (const fileName of backupFiles) {
                    try {
                      const sourcePath = `${backupAssetsDir}/${fileName}`;
                      const destPath = `${appAssetsDir.uri}/${fileName}`;
                      // Make sure destination directory exists
                      await FileSystem.makeDirectoryAsync(appAssetsDir.uri, { intermediates: true });
                      await FileSystem.copyAsync({
                        from: sourcePath,
                        to: destPath
                      });
                    } catch (copyError) {
                      console.warn(`Failed to copy file ${fileName}:`, copyError);
                      // Continue with other files even if one fails
                    }
                  }
                }

                // Update the data with new asset paths
                const updatedEntries = importedEntries.map(entry => {
                  // Validate entry structure
                  if (!entry || typeof entry !== 'object') {
                    return entry;
                  }

                  const updatedEntry = { ...entry };

                  // Update image URI to point to the correct location in our app
                  if (entry.imageUri) {
                    // Extract filename correctly from various URI formats
                    const imagePathComponents = entry.imageUri.split('/');
                    const fileName = imagePathComponents[imagePathComponents.length - 1];
                    if (fileName) {
                      updatedEntry.imageUri = `${appAssetsDir.uri}/${fileName}`;
                    } else {
                      // If we can't parse the filename, keep original or remove
                      delete updatedEntry.imageUri;
                    }
                  }

                  // Update audio URI to point to the correct location in our app
                  if (entry.audioUri) {
                    // Extract filename correctly from various URI formats
                    const audioPathComponents = entry.audioUri.split('/');
                    const fileName = audioPathComponents[audioPathComponents.length - 1];
                    if (fileName) {
                      updatedEntry.audioUri = `${appAssetsDir.uri}/${fileName}`;
                    } else {
                      // If we can't parse the filename, keep original or remove
                      delete updatedEntry.audioUri;
                    }
                  }

                  return updatedEntry;
                });

                // Save the updated data
                const success = await overwriteAllData(JSON.stringify(updatedEntries));
                if (success) {
                  Alert.alert("Success", "Data imported successfully!");
                  const entries = await getEntries();
                  setProfileEntries(entries);
                  setTotalNotes(entries.length);
                } else {
                  throw new Error("Failed to save imported data");
                }
              } catch (error) {
                console.error("Error during import:", error);
                Alert.alert("Import Error", "There was an error importing your data: " + (error.message || "Unknown error"));
              } finally {
                // Cleanup temp folder
                try {
                  await FileSystem.deleteAsync(tempDir, { idempotent: true });
                } catch (cleanupError) {
                  console.warn("Failed to cleanup temp directory:", cleanupError);
                }
                setIsImporting(false);
              }
            }
          }
        ]
      );

    } catch (error) {
      console.error("Import failed:", error);
      Alert.alert("Import Failed", error.message || "There was an error reading the file. Please make sure you selected a valid backup ZIP file.");
      setIsImporting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.profileContent} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Profile</Text>
      </View>

      <View style={[styles.statsCard, { backgroundColor: colors.surface }]}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={profilePhoto ? 'Change profile photo' : 'Add profile photo'}
          onPress={handleChooseProfilePhoto}
          activeOpacity={0.8}
          style={[styles.avatarCircle, { backgroundColor: accent }]}
        >
          {profilePhoto ? (
            <Image source={{ uri: profilePhoto }} style={styles.avatarImage} resizeMode="cover" />
          ) : (
            <Ionicons name="person" size={38} color={colors.primaryText} />
          )}
          <View style={[styles.avatarEditBadge, { backgroundColor: colors.surface, borderColor: colors.surface }]}>
            <Ionicons name="camera" size={13} color={accent} />
          </View>
        </TouchableOpacity>
        <View style={styles.statsInfo}>
          <Text style={[styles.statsName, { color: colors.text }]}>My Diary</Text>
          <Text style={[styles.statsSubtext, { color: colors.textSecondary }]}>Total Notes: {totalNotes}</Text>
          <TouchableOpacity onPress={handleChooseProfilePhoto} activeOpacity={0.75}>
            <Text style={[styles.photoAction, { color: accent }]}>
              {profilePhoto ? 'Change photo' : 'Add a profile photo'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <WritingStreakCard entries={profileEntries} style={styles.profileStreakCard} />

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Personalize</Text>
        <TouchableOpacity
          style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => setShowStickerPacks(true)}
          activeOpacity={0.75}
        >
          <View style={styles.rowLeft}>
            <Image
              source={getMoodSticker('001', moodStyle)}
              style={styles.packButtonSticker}
              resizeMode="contain"
            />
            <View style={styles.ritualRowCopy}>
              <Text style={[styles.rowText, { color: colors.text }]}>Mood Sticker Pack</Text>
              <Text style={[styles.ritualSubtitle, { color: colors.textSecondary }]}>
                Currently using {MOOD_STICKER_PACKS.find(pack => pack.id === moodStyle)?.name || 'Cloud'} stickers
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Writing habit</Text>

        <TouchableOpacity
          style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => navigation.navigate('NotificationManagement')}
          activeOpacity={0.75}
        >
          <View style={styles.rowLeft}>
            <Ionicons name="notifications-outline" size={24} color={accent} />
            <View style={styles.ritualRowCopy}>
              <Text style={[styles.rowText, { color: colors.text }]}>Notification Management</Text>
              <Text style={[styles.ritualSubtitle, { color: colors.textSecondary }]}>
                Manage morning quotes and evening reminders
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => navigation.navigate('DailyQuotes')}
          activeOpacity={0.75}
        >
          <View style={styles.rowLeft}>
            <Ionicons name="sparkles-outline" size={24} color={accent} />
            <View style={styles.ritualRowCopy}>
              <Text style={[styles.rowText, { color: colors.text }]}>Daily Quotes</Text>
              <Text style={[styles.ritualSubtitle, { color: colors.textSecondary }]}>
                A thought and writing prompt for today
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Data & Backup</Text>

        <TouchableOpacity style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={handleExport} disabled={isExporting}>
          <View style={styles.rowLeft}>
            <Ionicons name="cloud-download-outline" size={24} color={accent} />
            <Text style={[styles.rowText, { color: colors.text }]}>{isExporting ? "Exporting..." : "Export Backup (ZIP)"}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={handleImport} disabled={isImporting}>
          <View style={styles.rowLeft}>
            <Ionicons name="cloud-upload-outline" size={24} color={accent} />
            <Text style={[styles.rowText, { color: colors.text }]}>{isImporting ? "Importing..." : "Import Backup (ZIP)"}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Security</Text>
        
        <TouchableOpacity
          style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => navigation.navigate('PasscodeLock')}
        >
          <View style={styles.rowLeft}>
            <Ionicons name="lock-closed-outline" size={24} color={accent} />
            <View style={styles.ritualRowCopy}>
              <Text style={[styles.rowText, { color: colors.text }]}>Passcode Lock</Text>
              <Text style={[styles.ritualSubtitle, { color: colors.textSecondary }]}>
                Lock this diary on your device
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </TouchableOpacity>
      </View>
      </ScrollView>

      <Modal
        visible={showStickerPacks}
        transparent
        animationType="fade"
        onRequestClose={() => setShowStickerPacks(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.packModal, { backgroundColor: colors.surface }]}>
            <View style={styles.packModalHeader}>
              <View>
                <Text style={[styles.packModalTitle, { color: colors.text }]}>Mood Sticker Pack</Text>
                <Text style={[styles.packModalSubtitle, { color: colors.textSecondary }]}>Choose the style you like</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close sticker packs"
                onPress={() => setShowStickerPacks(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {MOOD_STICKER_PACKS.map(pack => {
                const selected = moodStyle === pack.id;
                return (
                  <TouchableOpacity
                    key={pack.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={async () => {
                      const saved = await setMoodStyle(pack.id);
                      if (!saved) {
                        Alert.alert('Could not save sticker pack', 'Please try again.');
                        return;
                      }
                      setMoodStyleState(pack.id);
                      setShowStickerPacks(false);
                    }}
                    style={[
                      styles.packOption,
                      { borderColor: selected ? accent : colors.border },
                      selected && { backgroundColor: colors.surfaceSecondary },
                    ]}
                  >
                    <Image source={getMoodSticker('001', pack.id)} style={styles.packPreview} resizeMode="contain" />
                    <Text style={[styles.packName, { color: colors.text }]}>{pack.name}</Text>
                    <View style={styles.packSamples}>
                      {['002', '004', '006'].map(moodId => (
                        <Image
                          key={moodId}
                          source={getMoodSticker(moodId, pack.id)}
                          style={styles.packSample}
                          resizeMode="contain"
                        />
                      ))}
                    </View>
                    {selected && <Ionicons name="checkmark-circle" size={21} color={accent} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  profileContent: { paddingBottom: 24 },
  profileStreakCard: { marginHorizontal: 20, marginBottom: 26 },
  header: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 20 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#222' },
  
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    marginHorizontal: 20,
    padding: 20,
    borderRadius: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
    marginBottom: 14,
  },
  avatarCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#222',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
    overflow: 'visible',
  },
  avatarImage: { width: '100%', height: '100%', borderRadius: 35 },
  avatarEditBadge: {
    position: 'absolute',
    right: -3,
    bottom: -2,
    width: 25,
    height: 25,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  statsInfo: { flex: 1 },
  statsName: { fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 5 },
  statsSubtext: { fontSize: 14, color: '#888' },
  photoAction: { fontSize: 12, fontWeight: '600', marginTop: 8 },

  section: { marginBottom: 25 },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#888',
    textTransform: 'uppercase',
    marginLeft: 30,
    marginBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F0F0F0',
  },
  rowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  rowText: { fontSize: 16, color: '#333', marginLeft: 15 },
  ritualRowCopy: { flex: 1 },
  ritualSubtitle: { fontSize: 12, marginLeft: 15, marginTop: 4 },
  packButtonSticker: { width: 38, height: 38, marginRight: 12 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  packModal: { maxHeight: '82%', borderRadius: 22, padding: 20 },
  packModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  packModalTitle: { fontSize: 20, fontWeight: '700' },
  packModalSubtitle: { fontSize: 13, marginTop: 4 },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  packOption: {
    minHeight: 68,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: 9,
    flexDirection: 'row',
    alignItems: 'center',
  },
  packPreview: { width: 42, height: 42 },
  packName: { fontSize: 15, fontWeight: '600', marginLeft: 10, flex: 1 },
  packSamples: { flexDirection: 'row', marginRight: 6 },
  packSample: { width: 27, height: 27, marginLeft: 1 },
});
