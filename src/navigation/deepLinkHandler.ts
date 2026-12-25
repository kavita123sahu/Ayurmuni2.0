/**
 * Runtime deep-link handling for cold start, background, and post-login resume.
 * Navigation stays on the existing HomeStack screens used by push notifications.
 */

import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CommonActions } from '@react-navigation/native';
import { showSuccessToast } from '../config/Key';
import { isAuthenticated } from '../services/guestAuth';
import { navigationRef } from './navigationRef';
import {
  parseDeepLink,
  type DeepLinkTarget,
} from './deepLinkParser';

const PENDING_KEY = '_PENDING_DEEP_LINK';
const DUPLICATE_WINDOW_MS = 1200;

let started = false;
let lastHandledUrl = '';
let lastHandledAt = 0;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let linkingSubscription: { remove: () => void } | null = null;

const getRootRouteName = (): string => {
  if (!navigationRef.isReady()) return '';
  const state = navigationRef.getRootState();
  const route = state?.routes?.[state.index ?? 0];
  return String(route?.name || '');
};

const isSplashActive = () => {
  const root = getRootRouteName();
  return !root || root === 'SplashStack' || root === 'Splash';
};

const savePendingUrl = async (url: string) => {
  try {
    await AsyncStorage.setItem(PENDING_KEY, url);
  } catch {
    // Storage failures must not crash navigation.
  }
};

const readPendingUrl = async (): Promise<string> => {
  try {
    return String((await AsyncStorage.getItem(PENDING_KEY)) || '').trim();
  } catch {
    return '';
  }
};

const clearPendingUrl = async () => {
  try {
    await AsyncStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
};

const navigateToLogin = () => {
  if (!navigationRef.isReady()) return;
  navigationRef.dispatch(
    CommonActions.navigate({
      name: 'AuthStack',
      params: { screen: 'Login' },
    }),
  );
};

const openTarget = (destination: DeepLinkTarget) => {
  if (!navigationRef.isReady()) return;

  if (destination.screen === 'TabStack') {
    navigationRef.dispatch(
      CommonActions.navigate({
        name: 'HomeStack',
        params: {
          screen: 'TabStack',
          params: { screen: destination.tabScreen || 'Home' },
        },
      }),
    );
    return;
  }

  navigationRef.dispatch(
    CommonActions.navigate({
      name: 'HomeStack',
      params: {
        screen: destination.screen,
        params: destination.params,
      },
    }),
  );
};

const explainFailure = (reason: string) => {
  if (reason === 'invalid') {
    showSuccessToast('This link is invalid or incomplete.', 'error');
    return;
  }
  if (reason === 'unknown') {
    showSuccessToast('This link is no longer available in the app.', 'error');
  }
};

const applyParsedUrl = async (url: string): Promise<boolean> => {
  const parsed = parseDeepLink(url);
  if (!parsed.ok) {
    if (parsed.reason !== 'unsupported' && parsed.reason !== 'empty') {
      explainFailure(parsed.reason);
    }
    await clearPendingUrl();
    return false;
  }

  const loggedIn = await isAuthenticated();
  if (!loggedIn) {
    await savePendingUrl(url);
    if (!isSplashActive()) {
      navigateToLogin();
    }
    return false;
  }

  if (isSplashActive() || getRootRouteName() === 'AuthStack' || getRootRouteName() === 'Welcome') {
    await savePendingUrl(url);
    return false;
  }

  openTarget(parsed.target);
  await clearPendingUrl();
  return true;
};

export const handleIncomingDeepLink = async (rawUrl?: string | null) => {
  const url = String(rawUrl || '').trim();
  if (!url) return;

  const now = Date.now();
  if (url === lastHandledUrl && now - lastHandledAt < DUPLICATE_WINDOW_MS) {
    return;
  }
  lastHandledUrl = url;
  lastHandledAt = now;

  try {
    await applyParsedUrl(url);
  } catch {
    showSuccessToast('Unable to open this link right now.', 'error');
  }
};

export const flushPendingDeepLink = async () => {
  if (!navigationRef.isReady() || isSplashActive()) {
    schedulePendingFlush();
    return;
  }

  const pending = await readPendingUrl();
  if (!pending) return;

  const loggedIn = await isAuthenticated();
  if (!loggedIn) {
    if (getRootRouteName() !== 'AuthStack') {
      navigateToLogin();
    }
    return;
  }

  if (getRootRouteName() === 'AuthStack' || getRootRouteName() === 'Welcome') {
    return;
  }

  await applyParsedUrl(pending);
};

const schedulePendingFlush = () => {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushPendingDeepLink();
  }, 400);
};

/** Call after splash / OTP / guest skip has landed the user inside the app. */
export const resumeDeepLinkAfterAuth = async () => {
  const pending = await readPendingUrl();
  if (!pending) return;
  schedulePendingFlush();
};

export const startDeepLinkListener = () => {
  if (started) return;
  started = true;

  Linking.getInitialURL()
    .then(url => {
      if (url) void handleIncomingDeepLink(url);
    })
    .catch(() => undefined);

  linkingSubscription = Linking.addEventListener('url', event => {
    void handleIncomingDeepLink(event?.url);
  });
};

export const stopDeepLinkListener = () => {
  linkingSubscription?.remove();
  linkingSubscription = null;
  started = false;
};

export const peekPendingDeepLink = readPendingUrl;

/** Used by tests / debug only. */
export const __resetDeepLinkHandlerForTests = () => {
  lastHandledUrl = '';
  lastHandledAt = 0;
};
