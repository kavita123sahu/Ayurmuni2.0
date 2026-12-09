import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { apiClient } from './APIconfig';
import { Utils } from '../common/Utils';
import {
  IOS_FCM_DEVICE_ENDPOINT,
  buildIosFcmDeviceBody,
} from '../utils/applePushPayload';

type ApplePushNative = {
  requestPermission: () => Promise<boolean>;
  registerIfAllowed: () => Promise<boolean>;
  getToken: () => Promise<string>;
};

const native = NativeModules.ApplePushToken as ApplePushNative | undefined;

let refreshAttached = false;
let lastSentToken = '';

const wait = (ms: number) =>
  new Promise<void>(resolve => {
    setTimeout(resolve, ms);
  });

/** Send the current FCM token to the backend. Safe to call again after refresh. */
export const sendIosFcmToken = async (token: string): Promise<boolean> => {
  const body = buildIosFcmDeviceBody(token);
  if (!body.fcm_token || body.fcm_token === lastSentToken) {
    return Boolean(body.fcm_token);
  }
  const auth = await Utils.getData('_TOKEN');
  if (!auth) {
    return false;
  }
  try {
    const response = await apiClient(
      IOS_FCM_DEVICE_ENDPOINT,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      true,
    );
    if (response?.success === false) {
      console.warn('[APNs] device token was not saved', response?.message);
      return false;
    }
    lastSentToken = body.fcm_token;
    console.log('[APNs] FCM token saved, length', body.fcm_token.length);
    return true;
  } catch (error) {
    console.warn('[APNs] device token request failed', error);
    return false;
  }
};

const readTokenWithRetry = async (): Promise<string | null> => {
  if (!native?.getToken) return null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      const token = await native.getToken();
      if (token) return token;
    } catch {
      // APNs registration can finish a moment after permission is granted.
    }
    await wait(1000);
  }
  return null;
};

const attachRefreshListener = () => {
  if (refreshAttached || Platform.OS !== 'ios' || !native) return;
  refreshAttached = true;
  const emitter = new NativeEventEmitter(NativeModules.ApplePushToken);
  emitter.addListener('ApplePushTokenRefresh', (event: { token?: string }) => {
    const token = String(event?.token || '');
    if (!token || token === lastSentToken) return;
    void sendIosFcmToken(token);
  });
};

/**
 * iPhone only, no permission dialog. Used when the user already allowed notifications.
 * Android push is left on its current path.
 */
export const registerIosFirebasePushIfAllowed = async (): Promise<string | null> => {
  if (Platform.OS !== 'ios' || !native?.registerIfAllowed) {
    return null;
  }
  attachRefreshListener();
  try {
    const allowed = await native.registerIfAllowed();
    if (!allowed) {
      return null;
    }
    const token = await readTokenWithRetry();
    if (!token) {
      return null;
    }
    await sendIosFcmToken(token);
    return token;
  } catch (error) {
    console.warn('[APNs] existing permission registration failed', error);
    return null;
  }
};

/**
 * iPhone only: permission, APNs registration, FCM token, then backend sync.
 * Android push is left on its current path.
 */
export const registerIosFirebasePush = async (): Promise<string | null> => {
  if (Platform.OS !== 'ios' || !native?.requestPermission) {
    return null;
  }
  attachRefreshListener();
  try {
    const granted = await native.requestPermission();
    if (!granted) {
      console.warn('[APNs] notification permission was not granted');
      return null;
    }
    const token = await readTokenWithRetry();
    if (!token) {
      console.warn('[APNs] FCM token was not ready');
      return null;
    }
    await sendIosFcmToken(token);
    return token;
  } catch (error) {
    console.warn('[APNs] registration failed', error);
    return null;
  }
};
