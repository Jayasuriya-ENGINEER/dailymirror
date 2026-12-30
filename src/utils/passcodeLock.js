import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const PASSCODE_LOCK_KEY = 'daily-mirror-passcode-lock';

// A compact 128-word list gives each seven-word code 49 bits of randomness.
const RECOVERY_WORDS = `
amber apple arrow artist autumn badge bamboo beach berry bicycle bird blanket blossom blue book breeze
bridge brook bubble cactus candle canyon captain carpet castle cedar cherry cloud clover coast cocoa comet
coral cotton cricket dawn delta desert diamond dinner dolphin dragon dream drift drum eagle earth echo
engine evening falcon feather field fire flame flower forest fountain fox friend galaxy garden ginger glass
glow gold grape grass green harbor harvest hazel hill honey horizon island ivory jasmine journey jungle
kettle kitten lagoon lantern lavender leaf lemon light lily maple meadow melody memory mint mirror moon
mountain music nectar night ocean olive orange orbit orchid otter paper pebble pepper petal picnic pillow
plum pocket poetry pond quartz rabbit rainbow river robin rose sail sand season shadow shell silver
`.trim().split(/\s+/);

const bytesToHex = bytes => Array.from(bytes)
  .map(byte => byte.toString(16).padStart(2, '0'))
  .join('');

const normalizeWords = words => words
  .map(word => String(word || '').trim().toLowerCase())
  .join(' ')
  .replace(/\s+/g, ' ');

const hashValue = (salt, value) => Crypto.digestStringAsync(
  Crypto.CryptoDigestAlgorithm.SHA512,
  `${salt}:${value}`
);

const readCredential = async () => {
  if (!(await SecureStore.isAvailableAsync())) return null;
  const stored = await SecureStore.getItemAsync(PASSCODE_LOCK_KEY);
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored);
    return parsed?.version === 1 ? parsed : null;
  } catch {
    throw new Error('The saved passcode data could not be read.');
  }
};

export const hasPasscodeLock = async () => Boolean(await readCredential());
export const isPasscodeLockSupported = () => SecureStore.isAvailableAsync();

export const createPasscodeCredential = async passcode => {
  if (!/^\d{4,6}$/.test(passcode)) {
    throw new Error('Choose a passcode with 4 to 6 digits.');
  }
  if (RECOVERY_WORDS.length !== 128) {
    throw new Error('The recovery word list is not configured correctly.');
  }

  const [passcodeSaltBytes, recoverySaltBytes, wordIndexes] = await Promise.all([
    Crypto.getRandomBytesAsync(16),
    Crypto.getRandomBytesAsync(16),
    Crypto.getRandomBytesAsync(7),
  ]);
  const recoveryWords = Array.from(wordIndexes, index => RECOVERY_WORDS[index & 0x7f]);
  const passcodeSalt = bytesToHex(passcodeSaltBytes);
  const recoverySalt = bytesToHex(recoverySaltBytes);
  const credential = {
    version: 1,
    passcodeSalt,
    passcodeHash: await hashValue(passcodeSalt, passcode),
    recoverySalt,
    recoveryHash: await hashValue(recoverySalt, normalizeWords(recoveryWords)),
  };

  return { credential, recoveryWords };
};

export const savePasscodeCredential = async credential => {
  if (!(await SecureStore.isAvailableAsync())) {
    throw new Error('Secure passcode storage is unavailable on this device.');
  }
  await SecureStore.setItemAsync(PASSCODE_LOCK_KEY, JSON.stringify(credential));
};

export const verifyPasscode = async passcode => {
  const credential = await readCredential();
  if (!credential || !/^\d{4,6}$/.test(passcode)) return false;
  return (await hashValue(credential.passcodeSalt, passcode)) === credential.passcodeHash;
};

export const verifyRecoveryWords = async words => {
  if (!Array.isArray(words) || words.length !== 7) return false;
  const normalized = words.map(word => String(word || '').trim().toLowerCase());
  if (normalized.some(word => !word || /\s/.test(word))) return false;

  const credential = await readCredential();
  if (!credential) return false;
  return (await hashValue(credential.recoverySalt, normalized.join(' '))) === credential.recoveryHash;
};

export const removePasscodeCredential = async () => {
  if (!(await SecureStore.isAvailableAsync())) return;
  await SecureStore.deleteItemAsync(PASSCODE_LOCK_KEY);
};
