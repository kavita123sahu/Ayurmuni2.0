import { AppState, Platform } from 'react-native';
import { AppEventsLogger, Settings } from 'react-native-fbsdk-next';
import {
  getMetaAppId,
  getMetaClientToken,
  isMetaConfigured,
} from '../config/thirdParty';

let started = false;
let watchingAppState = false;

/**
 * Meta restricts health and wellness advertisers. Condition names, symptoms,
 * dosha results, medicine names and test results must stay out of events.
 * Only ids, counts, prices, currency, and screen names are allowed through.
 */
const ALLOWED_PARAM_KEYS = new Set([
  'platform',
  'fb_registration_method',
  'registration_method',
  'method',
  'fb_content_id',
  'fb_content_type',
  'content_id',
  'content_type',
  'content_ids',
  'fb_currency',
  'fb_num_items',
  'fb_order_id',
  'order_id',
  'variant_id',
  'quantity',
  'added_quantity',
  'price',
  'value',
  '_valueToSum',
  'click_source',
  'screen',
  'doctor_id',
  'appointment_id',
]);

const safeParams = (params?: Record<string, string | number>) => {
  if (!params) return undefined;
  const safe: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (ALLOWED_PARAM_KEYS.has(key)) {
      safe[key] = value;
    }
  }
  return Object.keys(safe).length ? safe : undefined;
};

const flushMetaEvents = () => {
  try {
    AppEventsLogger.flush();
  } catch {
    // Event upload must never surface in the UI.
  }
};

const logAppOpen = () => {
  try {
    AppEventsLogger.logEvent('ayurmuni_app_open', {
      platform: Platform.OS,
    });
    flushMetaEvents();
  } catch {
    // Event upload must never surface in the UI.
  }
};

const watchForegroundFlush = () => {
  if (watchingAppState) return;
  watchingAppState = true;
  AppState.addEventListener('change', nextState => {
    if (nextState === 'active') {
      flushMetaEvents();
    }
  });
};

/**
 * Starts Meta App Events with the production credentials in thirdParty.ts.
 * Debug and release use the same Meta app on iOS and Android.
 * Advertiser ID collection stays off: this app does not request tracking permission.
 */
export const initMetaAppEvents = () => {
  if (started || !isMetaConfigured()) return;
  started = true;
  try {
    Settings.setAppID(getMetaAppId());
    Settings.setClientToken(getMetaClientToken());
    Settings.setAutoLogAppEventsEnabled(true);
    Settings.setAdvertiserIDCollectionEnabled(false);
    Settings.initializeSDK();
    AppEventsLogger.setFlushBehavior('auto');
    logAppOpen();
    watchForegroundFlush();
  } catch {
    started = false;
  }
};

/** Optional custom event. Does nothing until Meta credentials are configured. */
export const trackMetaEvent = (
  name: string,
  params?: Record<string, string | number>,
) => {
  const eventName = String(name || '').trim();
  if (!eventName || !started) return;
  const safe = safeParams(params);
  try {
    if (safe) {
      AppEventsLogger.logEvent(eventName, safe);
    } else {
      AppEventsLogger.logEvent(eventName);
    }
    flushMetaEvents();
  } catch {
    // Tracking must never surface in the UI.
  }
};

/** Standard Meta Purchase. Does nothing until Meta credentials are configured. */
export const trackMetaPurchase = (
  value: number,
  params?: Record<string, string | number>,
) => {
  if (!started) return;
  const amount = Number(value) || 0;
  try {
    AppEventsLogger.logPurchase(amount, 'INR', safeParams(params));
    flushMetaEvents();
  } catch {
    trackMetaEvent(
      AppEventsLogger.AppEvents?.Purchased || 'fb_mobile_purchase',
      params,
    );
  }
};

export type MetaAddToCartDetails = {
  variantId: string | number;
  quantity: number;
  previousQuantity?: number;
  clickSource?: string;
  productName?: string;
  price?: number;
};

/**
 * Standard Meta AddToCart event. Params show in Events Manager / dataset:
 * product id, qty, price, and the screen where the user tapped.
 * Product names are left out because Meta treats medicine names as health data.
 */
export const trackMetaAddToCart = (details: MetaAddToCartDetails) => {
  if (!started) return;
  const variantId = String(details.variantId || '').trim();
  if (!variantId) return;

  const nextQty = Math.max(0, Number(details.quantity) || 0);
  const previousQty = Math.max(0, Number(details.previousQuantity) || 0);
  const addedQty = Math.max(1, nextQty - previousQty);
  const clickSource = String(details.clickSource || 'unknown').trim() || 'unknown';
  const price = Number(details.price);
  const valueToSum = Number.isFinite(price) && price > 0 ? price * addedQty : 0;

  const params: Record<string, string | number> = {
    fb_content_id: variantId,
    fb_content_type: 'product',
    fb_currency: 'INR',
    fb_num_items: addedQty,
    variant_id: variantId,
    quantity: nextQty,
    added_quantity: addedQty,
    click_source: clickSource,
    screen: clickSource,
    platform: Platform.OS,
  };
  if (valueToSum > 0) {
    params._valueToSum = valueToSum;
    params.price = price;
  }

  const eventName =
    AppEventsLogger.AppEvents?.AddedToCart || 'fb_mobile_add_to_cart';

  try {
    if (valueToSum > 0) {
      AppEventsLogger.logEvent(eventName, valueToSum, params);
    } else {
      AppEventsLogger.logEvent(eventName, params);
    }
    flushMetaEvents();
  } catch {
    // Tracking must never surface in the UI.
  }
};
