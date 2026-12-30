import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import useTheme from '../theme/useTheme';
import {
  createPasscodeCredential,
  isPasscodeLockSupported,
  removePasscodeCredential,
  savePasscodeCredential,
  verifyPasscode,
  verifyRecoveryWords,
} from '../utils/passcodeLock';
import { usePasscodeLock } from './PasscodeLockContext';

const validPasscode = value => /^\d{4,6}$/.test(value);

function PasscodeInput({ value, onChangeText, onSubmitEditing, placeholder = '4 to 6 digits' }) {
  const { colors, accent } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={text => onChangeText(text.replace(/\D/g, '').slice(0, 6))}
      onSubmitEditing={onSubmitEditing}
      keyboardType="number-pad"
      returnKeyType="done"
      secureTextEntry
      maxLength={6}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      selectionColor={accent}
      style={[styles.passcodeInput, { color: colors.text, borderColor: colors.border }]}
      accessibilityLabel="Passcode, four to six digits"
    />
  );
}

function RecoveryCodeDisplay({ words, onContinue, busy, error }) {
  const { colors, accent } = useTheme();
  return (
    <>
      <View style={[styles.recoveryNotice, { backgroundColor: `${accent}15` }]}>
        <Ionicons name="shield-checkmark-outline" size={22} color={accent} />
        <Text style={[styles.recoveryNoticeText, { color: colors.text }]}>
          Write these seven words down in order and keep the paper somewhere safe. This code is shown only once.
        </Text>
      </View>
      <View style={[styles.wordList, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {words.map((word, index) => (
          <View key={`${index}-${word}`} style={[styles.wordRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.wordNumber, { color: colors.muted }]}>{index + 1}.</Text>
            <Text selectable style={[styles.wordValue, { color: colors.text }]}>{word}</Text>
          </View>
        ))}
      </View>
      {!!error && <Text style={styles.errorText}>{error}</Text>}
      <ActionButton title="I've written it down" onPress={onContinue} disabled={busy} busy={busy} />
    </>
  );
}

function ActionButton({ title, onPress, disabled = false, busy = false, secondary = false }) {
  const { colors, accent } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      activeOpacity={0.82}
      style={[
        styles.actionButton,
        { backgroundColor: secondary ? colors.surfaceSecondary : accent },
        disabled && styles.disabledButton,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={secondary ? accent : colors.primaryText} />
      ) : (
        <Text style={[styles.actionButtonText, { color: secondary ? colors.text : colors.primaryText }]}>
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
}

export function PasscodeLockScreen({ navigation }) {
  const { colors, accent } = useTheme();
  const { isConfigured, refreshLockStatus } = usePasscodeLock();
  const [supported, setSupported] = useState(true);
  const [flow, setFlow] = useState('overview');
  const [action, setAction] = useState('create');
  const [passcode, setPasscode] = useState('');
  const [firstPasscode, setFirstPasscode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingCredential, setPendingCredential] = useState(null);
  const [recoveryWords, setRecoveryWords] = useState([]);

  useEffect(() => {
    let active = true;
    isPasscodeLockSupported().then(value => {
      if (active) setSupported(value);
    }).catch(() => {
      if (active) setSupported(false);
    });
    return () => { active = false; };
  }, []);

  const startCreate = () => {
    setAction('create');
    setPasscode('');
    setFirstPasscode('');
    setError('');
    setFlow('new-passcode');
  };

  const startChange = () => {
    setAction('change');
    setPasscode('');
    setError('');
    setFlow('current-passcode');
  };

  const startDisable = () => {
    setAction('disable');
    setPasscode('');
    setError('');
    setFlow('current-passcode');
  };

  const submitPasscode = async () => {
    setError('');
    if (flow === 'current-passcode') {
      setBusy(true);
      try {
        if (!(await verifyPasscode(passcode))) {
          setError('That passcode does not match. Try again.');
          setPasscode('');
          return;
        }
        if (action === 'disable') {
          await removePasscodeCredential();
          await refreshLockStatus();
          setFlow('overview');
          return;
        }
        setPasscode('');
        setFlow('new-passcode');
      } catch {
        setError('Passcode storage could not be reached. Try again.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!validPasscode(passcode)) {
      setError('Use 4 to 6 numbers for your passcode.');
      return;
    }
    if (flow === 'new-passcode') {
      setFirstPasscode(passcode);
      setPasscode('');
      setFlow('confirm-passcode');
      return;
    }
    if (passcode !== firstPasscode) {
      setError('Those passcodes do not match. Enter the new passcode again.');
      setPasscode('');
      setFlow('new-passcode');
      return;
    }

    setBusy(true);
    try {
      const prepared = await createPasscodeCredential(passcode);
      setPendingCredential(prepared.credential);
      setRecoveryWords(prepared.recoveryWords);
      setPasscode('');
      setFlow('recovery-code');
    } catch {
      setError('A new passcode could not be prepared. Please try again.');
      setFlow('new-passcode');
    } finally {
      setBusy(false);
    }
  };

  const saveCredential = async () => {
    if (!pendingCredential) return;
    setBusy(true);
    try {
      await savePasscodeCredential(pendingCredential);
      await refreshLockStatus();
      setPendingCredential(null);
      setRecoveryWords([]);
      setFlow('overview');
    } catch {
      setError('The passcode could not be saved securely. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const isRecovery = flow === 'recovery-code';
  const title = isRecovery
    ? 'Your recovery code'
    : flow === 'overview'
      ? 'Passcode Lock'
      : flow === 'current-passcode'
        ? action === 'disable' ? 'Turn off passcode lock' : 'Verify current passcode'
        : flow === 'confirm-passcode'
          ? 'Confirm new passcode'
          : 'Create a passcode';

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.screenContent} keyboardShouldPersistTaps="handled">
        <View style={styles.topBar}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => flow === 'overview' ? navigation.goBack() : setFlow('overview')}
            style={styles.backButton}
          >
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.screenTitle, { color: colors.text }]}>{title}</Text>
          <View style={styles.topBarSpacer} />
        </View>

        {flow === 'overview' && (
          <>
            <View style={[styles.statusCard, { backgroundColor: colors.surface }]}>
              <View style={[styles.statusIcon, { backgroundColor: `${accent}20` }]}>
                <Ionicons name={isConfigured ? 'lock-closed' : 'lock-open-outline'} size={23} color={accent} />
              </View>
              <View style={styles.statusCopy}>
                <Text style={[styles.statusTitle, { color: colors.text }]}>
                  {!supported
                    ? 'Passcode lock is available in the mobile app'
                    : isConfigured ? 'Passcode lock is on' : 'Add a passcode to this device'}
                </Text>
                <Text style={[styles.statusDescription, { color: colors.textSecondary }]}>
                  {!supported
                    ? 'Secure device storage is not available on this platform.'
                    : isConfigured ? 'The app locks when it leaves the foreground.' : 'Choose a 4 to 6 digit number.'}
                </Text>
              </View>
            </View>

            {!supported ? null : !isConfigured ? (
              <ActionButton title="Create passcode" onPress={startCreate} />
            ) : (
              <>
                <ActionButton title="Change passcode" onPress={startChange} />
                <ActionButton title="Turn off passcode lock" onPress={startDisable} secondary />
              </>
            )}

            <View style={[styles.infoCard, { backgroundColor: colors.surfaceSecondary }]}>
              <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                Each new passcode gets a fresh seven-word recovery code. Write it down in order; it cannot be shown again.
              </Text>
              <Text style={[styles.infoText, styles.securityNote, { color: colors.textSecondary }]}>
                This locks access to the app on this device. Diary entries and media files are not encrypted by the passcode.
              </Text>
            </View>
          </>
        )}

        {flow === 'current-passcode' && (
          <>
            <Text style={[styles.bodyText, { color: colors.textSecondary }]}>Enter the current passcode to continue.</Text>
            <PasscodeInput value={passcode} onChangeText={setPasscode} onSubmitEditing={submitPasscode} />
            {!!error && <Text style={styles.errorText}>{error}</Text>}
            <ActionButton title={action === 'disable' ? 'Turn off lock' : 'Continue'} onPress={submitPasscode} disabled={!validPasscode(passcode) || busy} busy={busy} />
          </>
        )}

        {flow === 'new-passcode' && (
          <>
            <Text style={[styles.bodyText, { color: colors.textSecondary }]}>Choose a new number with 4 to 6 digits.</Text>
            <PasscodeInput value={passcode} onChangeText={setPasscode} onSubmitEditing={submitPasscode} />
            {!!error && <Text style={styles.errorText}>{error}</Text>}
            <ActionButton title="Continue" onPress={submitPasscode} disabled={!validPasscode(passcode) || busy} busy={busy} />
          </>
        )}

        {flow === 'confirm-passcode' && (
          <>
            <Text style={[styles.bodyText, { color: colors.textSecondary }]}>Enter the new passcode one more time.</Text>
            <PasscodeInput value={passcode} onChangeText={setPasscode} onSubmitEditing={submitPasscode} />
            {!!error && <Text style={styles.errorText}>{error}</Text>}
            <ActionButton title="Create recovery code" onPress={submitPasscode} disabled={!validPasscode(passcode) || busy} busy={busy} />
          </>
        )}

        {isRecovery && (
          <RecoveryCodeDisplay words={recoveryWords} onContinue={saveCredential} busy={busy} error={error} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export function PasscodeGate({ onUnlock, loadError, onRetry }) {
  const { colors, accent } = useTheme();
  const [flow, setFlow] = useState('unlock');
  const [passcode, setPasscode] = useState('');
  const [firstPasscode, setFirstPasscode] = useState('');
  const [recoveryWords, setRecoveryWords] = useState(Array(7).fill(''));
  const [newCredential, setNewCredential] = useState(null);
  const [shownRecoveryWords, setShownRecoveryWords] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const wordInputs = useRef([]);

  const unlockWithPasscode = async () => {
    setBusy(true);
    setError('');
    try {
      if (await verifyPasscode(passcode)) {
        Keyboard.dismiss();
        onUnlock();
      } else {
        setError('That passcode does not match. Try again.');
        setPasscode('');
      }
    } catch {
      setError('Secure passcode storage could not be reached.');
    } finally {
      setBusy(false);
    }
  };

  const verifyRecovery = async () => {
    setBusy(true);
    setError('');
    try {
      if (await verifyRecoveryWords(recoveryWords)) {
        Keyboard.dismiss();
        setFlow('new-passcode');
      } else {
        setError('The seven words do not match in that order. Check the numbers and try again.');
      }
    } catch {
      setError('Secure recovery data could not be reached.');
    } finally {
      setBusy(false);
    }
  };

  const submitNewPasscode = async () => {
    setError('');
    if (!validPasscode(passcode)) {
      setError('Use 4 to 6 numbers for your new passcode.');
      return;
    }
    if (flow === 'new-passcode') {
      setFirstPasscode(passcode);
      setPasscode('');
      setFlow('confirm-new-passcode');
      return;
    }
    if (passcode !== firstPasscode) {
      setError('Those passcodes do not match. Start again.');
      setPasscode('');
      setFlow('new-passcode');
      return;
    }

    setBusy(true);
    try {
      const prepared = await createPasscodeCredential(passcode);
      setNewCredential(prepared.credential);
      setShownRecoveryWords(prepared.recoveryWords);
      setPasscode('');
      setFlow('recovery-code');
    } catch {
      setError('A new passcode could not be prepared. Please try again.');
      setFlow('new-passcode');
    } finally {
      setBusy(false);
    }
  };

  const saveRecoveryAndUnlock = async () => {
    if (!newCredential) return;
    setBusy(true);
    try {
      await savePasscodeCredential(newCredential);
      Keyboard.dismiss();
      onUnlock();
    } catch {
      setError('The new passcode could not be saved securely. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const updateWord = (index, value) => {
    const cleaned = value.toLowerCase().replace(/[^a-z]/g, '').slice(0, 20);
    setRecoveryWords(previous => previous.map((word, wordIndex) => wordIndex === index ? cleaned : word));
  };

  return (
    <SafeAreaView style={[styles.screen, styles.gateScreen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.gateContent} keyboardShouldPersistTaps="handled">
        <View style={[styles.gateIcon, { backgroundColor: `${accent}20` }]}>
          <Ionicons name="lock-closed" size={31} color={accent} />
        </View>
        <Text style={[styles.gateTitle, { color: colors.text }]}>
          {flow === 'unlock' ? 'Your diary is locked' : flow === 'recovery' ? 'Enter your recovery code' : flow === 'recovery-code' ? 'Save your new recovery code' : 'Create a new passcode'}
        </Text>
        <Text style={[styles.gateDescription, { color: colors.textSecondary }]}>
          {flow === 'unlock'
            ? 'Enter your passcode to continue.'
            : flow === 'recovery'
              ? 'Enter all seven words in the exact numbered order.'
              : flow === 'recovery-code'
                ? 'Write these words down in order before continuing.'
                : 'Choose a new passcode with 4 to 6 digits.'}
        </Text>

        {loadError && (
          <View style={[styles.loadErrorCard, { backgroundColor: colors.surfaceSecondary }]}>
            <Text style={[styles.infoText, { color: colors.textSecondary }]}>The passcode could not be checked safely. Retry secure storage access.</Text>
            <ActionButton title="Retry" onPress={onRetry} secondary />
          </View>
        )}

        {!loadError && flow === 'unlock' && (
          <>
            <PasscodeInput value={passcode} onChangeText={setPasscode} onSubmitEditing={unlockWithPasscode} />
            {!!error && <Text style={styles.errorText}>{error}</Text>}
            <ActionButton title="Unlock" onPress={unlockWithPasscode} disabled={!validPasscode(passcode) || busy} busy={busy} />
            <TouchableOpacity accessibilityRole="button" onPress={() => { setError(''); setFlow('recovery'); }} style={styles.linkButton}>
              <Text style={[styles.linkText, { color: accent }]}>Forgot passcode?</Text>
            </TouchableOpacity>
          </>
        )}

        {!loadError && flow === 'recovery' && (
          <>
            <View style={styles.recoveryFields}>
              {recoveryWords.map((word, index) => (
                <View key={`recovery-${index}`} style={styles.recoveryFieldRow}>
                  <Text style={[styles.recoveryFieldNumber, { color: colors.textSecondary }]}>{index + 1}.</Text>
                  <TextInput
                    ref={ref => { wordInputs.current[index] = ref; }}
                    value={word}
                    onChangeText={value => updateWord(index, value)}
                    onSubmitEditing={() => index < 6 ? wordInputs.current[index + 1]?.focus() : verifyRecovery()}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="default"
                    returnKeyType={index === 6 ? 'done' : 'next'}
                    maxLength={20}
                    placeholder={`Word ${index + 1}`}
                    placeholderTextColor={colors.muted}
                    style={[styles.recoveryInput, { color: colors.text, borderColor: colors.border }]}
                    accessibilityLabel={`Recovery word ${index + 1}`}
                  />
                </View>
              ))}
            </View>
            {!!error && <Text style={styles.errorText}>{error}</Text>}
            <ActionButton title="Verify recovery code" onPress={verifyRecovery} disabled={recoveryWords.some(word => !word) || busy} busy={busy} />
            <TouchableOpacity accessibilityRole="button" onPress={() => { setFlow('unlock'); setError(''); }} style={styles.linkButton}>
              <Text style={[styles.linkText, { color: accent }]}>Back to passcode</Text>
            </TouchableOpacity>
          </>
        )}

        {!loadError && (flow === 'new-passcode' || flow === 'confirm-new-passcode') && (
          <>
            <PasscodeInput value={passcode} onChangeText={setPasscode} onSubmitEditing={submitNewPasscode} />
            {!!error && <Text style={styles.errorText}>{error}</Text>}
            <ActionButton title={flow === 'new-passcode' ? 'Continue' : 'Create recovery code'} onPress={submitNewPasscode} disabled={!validPasscode(passcode) || busy} busy={busy} />
          </>
        )}

        {!loadError && flow === 'recovery-code' && (
          <RecoveryCodeDisplay words={shownRecoveryWords} onContinue={saveRecoveryAndUnlock} busy={busy} error={error} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  screenContent: { flexGrow: 1, paddingHorizontal: 22, paddingBottom: 30 },
  topBar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { width: 40, height: 44, justifyContent: 'center' },
  topBarSpacer: { width: 40 },
  screenTitle: { fontSize: 20, fontWeight: '700' },
  statusCard: { flexDirection: 'row', alignItems: 'center', padding: 17, borderRadius: 18, marginTop: 14, marginBottom: 18 },
  statusIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  statusCopy: { flex: 1 },
  statusTitle: { fontSize: 15, fontWeight: '700' },
  statusDescription: { fontSize: 12, lineHeight: 18, marginTop: 4 },
  bodyText: { fontSize: 14, lineHeight: 21, marginTop: 24, marginBottom: 12 },
  passcodeInput: { minHeight: 58, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, fontSize: 24, fontWeight: '700', letterSpacing: 9, textAlign: 'center', marginTop: 15, marginBottom: 8 },
  actionButton: { minHeight: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 12 },
  actionButtonText: { fontSize: 15, fontWeight: '700' },
  disabledButton: { opacity: 0.5 },
  infoCard: { padding: 16, borderRadius: 15, marginTop: 22 },
  infoText: { fontSize: 12, lineHeight: 18 },
  securityNote: { marginTop: 11 },
  recoveryNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 14, padding: 14, marginTop: 15, marginBottom: 14 },
  recoveryNoticeText: { flex: 1, fontSize: 13, lineHeight: 19 },
  wordList: { borderWidth: 1, borderRadius: 15, paddingHorizontal: 14, marginBottom: 6 },
  wordRow: { minHeight: 39, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  wordNumber: { width: 33, fontSize: 13, fontWeight: '600' },
  wordValue: { fontSize: 15, fontWeight: '700', letterSpacing: 0.3 },
  errorText: { fontSize: 13, lineHeight: 19, color: '#D84C4C', marginTop: 11 },
  gateScreen: { justifyContent: 'center' },
  gateContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 25, paddingVertical: 28 },
  gateIcon: { width: 62, height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 20 },
  gateTitle: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
  gateDescription: { fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 9, marginBottom: 12 },
  linkButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 7 },
  linkText: { fontSize: 14, fontWeight: '700' },
  recoveryFields: { marginTop: 13 },
  recoveryFieldRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  recoveryFieldNumber: { width: 34, fontSize: 13, fontWeight: '700' },
  recoveryInput: { flex: 1, minHeight: 43, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, fontSize: 14 },
  loadErrorCard: { borderRadius: 15, padding: 16, marginTop: 16 },
});
