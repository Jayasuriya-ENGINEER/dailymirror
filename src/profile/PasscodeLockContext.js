import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { hasPasscodeLock } from '../utils/passcodeLock';

const PasscodeLockContext = createContext(null);

export function PasscodeLockProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [isConfigured, setIsConfigured] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const configuredRef = useRef(false);

  const refreshLockStatus = useCallback(async ({ lockIfConfigured = false } = {}) => {
    try {
      const configured = await hasPasscodeLock();
      configuredRef.current = configured;
      setIsConfigured(configured);
      setIsLocked(configured && lockIfConfigured);
      setLoadError(false);
      setReady(true);
      return configured;
    } catch (error) {
      console.error('Could not check passcode lock:', error);
      configuredRef.current = true;
      setIsConfigured(true);
      setIsLocked(true);
      setLoadError(true);
      setReady(true);
      return false;
    }
  }, []);

  useEffect(() => {
    refreshLockStatus({ lockIfConfigured: true });
  }, [refreshLockStatus]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active' && configuredRef.current) {
        setIsLocked(true);
      }
    });
    return () => subscription.remove();
  }, []);

  const unlock = useCallback(() => {
    setLoadError(false);
    setIsLocked(false);
  }, []);

  const value = {
    ready,
    isConfigured,
    isLocked,
    loadError,
    unlock,
    refreshLockStatus,
  };

  return (
    <PasscodeLockContext.Provider value={value}>
      {children}
    </PasscodeLockContext.Provider>
  );
}

export const usePasscodeLock = () => {
  const context = useContext(PasscodeLockContext);
  if (!context) throw new Error('usePasscodeLock must be used inside PasscodeLockProvider.');
  return context;
};
