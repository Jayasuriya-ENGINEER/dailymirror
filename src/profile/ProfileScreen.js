import React, { useState, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Alert 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { zip, unzip } from 'react-native-zip-archive';

import { getEntries, getAllDataString, overwriteAllData, getAssetsDir } from '../utils/storage';

export default function ProfileScreen() {
  const [totalNotes, setTotalNotes] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const loadStats = async () => {
        const entries = await getEntries();
        setTotalNotes(entries.length);
      };
      loadStats();
    }, [])
  );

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
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Profile</Text>
      </View>

      <View style={styles.statsCard}>
        <View style={styles.avatarCircle}>
          <Ionicons name="person" size={40} color="#FFF" />
        </View>
        <View style={styles.statsInfo}>
          <Text style={styles.statsName}>My Diary</Text>
          <Text style={styles.statsSubtext}>Total Notes: {totalNotes}</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Data & Backup</Text>

        <TouchableOpacity style={styles.row} onPress={handleExport} disabled={isExporting}>
          <View style={styles.rowLeft}>
            <Ionicons name="cloud-download-outline" size={24} color="#333" />
            <Text style={styles.rowText}>{isExporting ? "Exporting..." : "Export Backup (ZIP)"}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#CCC" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.row} onPress={handleImport} disabled={isImporting}>
          <View style={styles.rowLeft}>
            <Ionicons name="cloud-upload-outline" size={24} color="#333" />
            <Text style={styles.rowText}>{isImporting ? "Importing..." : "Import Backup (ZIP)"}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#CCC" />
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Security</Text>
        
        <TouchableOpacity style={styles.row} onPress={() => Alert.alert("Coming Soon", "Passcode lock will be added soon.")}>
          <View style={styles.rowLeft}>
            <Ionicons name="lock-closed-outline" size={24} color="#333" />
            <Text style={styles.rowText}>Passcode Lock</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#CCC" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAFA' },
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
    marginBottom: 30,
  },
  avatarCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#222',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  statsInfo: { flex: 1 },
  statsName: { fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 5 },
  statsSubtext: { fontSize: 14, color: '#888' },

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
  rowLeft: { flexDirection: 'row', alignItems: 'center' },
  rowText: { fontSize: 16, color: '#333', marginLeft: 15 },
});