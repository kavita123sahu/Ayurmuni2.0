import { AppEventsLogger, Settings } from 'react-native-fbsdk-next';
import { getMetaAppId, getMetaClientToken } from '../config/thirdParty';

let started = false;

/**
 * Starts Meta App Events. Failures are swallowed so checkout, calls,
 * and the rest of the app keep running if the placeholder id is still set.
 */
export const initMetaAppEvents = () => {
  if (started) return;
  started = true;
  try {
    Settings.setAppID(getMetaAppId());
    Settings.setClientToken(getMetaClientToken());
    Settings.setAutoLogAppEventsEnabled(true);
    Settings.setAdvertiserIDCollectionEnabled(true);
    Settings.initializeSDK();
  } catch {
    started = false;
  }
};

/** Optional custom event. Does nothing if the SDK is not ready. */
export const trackMetaEvent = (
  name: string,
  params?: Record<string, string | number>,
) => {
  const eventName = String(name || '').trim();
  if (!eventName) return;
  try {
    if (params && Object.keys(params).length) {
      AppEventsLogger.logEvent(eventName, params);
      return;
    }
    AppEventsLogger.logEvent(eventName);
  } catch {
    // Tracking must never surface in the UI.
  }
};
