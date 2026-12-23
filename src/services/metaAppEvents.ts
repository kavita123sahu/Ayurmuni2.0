import { AppState, Platform } from 'react-native';
import { AppEventsLogger, Settings } from 'react-native-fbsdk-next';
import {
  getMetaAppId,
  getMetaClientToken,
  isMetaConfigured,
} from '../config/thirdParty';

let started = false;
let watchingAppState = false;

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
  try {
    if (params && Object.keys(params).length) {
      AppEventsLogger.logEvent(eventName, params);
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
    AppEventsLogger.logPurchase(amount, 'INR', params);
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
 * product id, name, qty, price, and the screen where the user tapped.
 */
export const trackMetaAddToCart = (details: MetaAddToCartDetails) => {
  if (!started) return;
  const variantId = String(details.variantId || '').trim();
  if (!variantId) return;

  const nextQty = Math.max(0, Number(details.quantity) || 0);
  const previousQty = Math.max(0, Number(details.previousQuantity) || 0);
  const addedQty = Math.max(1, nextQty - previousQty);
  const clickSource = String(details.clickSource || 'unknown').trim() || 'unknown';
  const productName = String(details.productName || '').trim();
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
  if (productName) {
    params.fb_description = productName;
    params.product_name = productName;
  }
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
