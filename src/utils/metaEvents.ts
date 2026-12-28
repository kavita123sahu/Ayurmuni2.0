/**
 * Common Meta event logger.
 * Screens import from here only. SDK setup stays in src/services/metaAppEvents.ts
 * and credentials stay in src/config/thirdParty.ts.
 */
import { Platform } from 'react-native';
import { AppEventsLogger } from 'react-native-fbsdk-next';
import {
  initMetaAppEvents,
  trackMetaAddToCart,
  trackMetaEvent,
  trackMetaPurchase,
  type MetaAddToCartDetails,
} from '../services/metaAppEvents';

export { initMetaAppEvents, trackMetaAddToCart };
export type { MetaAddToCartDetails };

type MetaParams = Record<string, string | number>;

const withPlatform = (params?: MetaParams): MetaParams => ({
  platform: Platform.OS,
  ...(params || {}),
});

const standardName = (
  key: keyof NonNullable<typeof AppEventsLogger.AppEvents>,
  fallback: string,
) => AppEventsLogger.AppEvents?.[key] || fallback;

/** Custom event. Use this only when Meta has no matching standard event. */
export const logMetaEvent = (name: string, params?: MetaParams) => {
  trackMetaEvent(name, withPlatform(params));
};

export const logMetaAppOpen = () => {
  logMetaEvent('ayurmuni_app_open');
};

export const logMetaCompleteRegistration = (method = 'phone_otp') => {
  trackMetaEvent(
    standardName('CompletedRegistration', 'fb_mobile_complete_registration'),
    withPlatform({
      fb_registration_method: method,
      registration_method: method,
    }),
  );
};

export const logMetaLogin = (method = 'phone_otp') => {
  logMetaEvent('ayurmuni_login', { method });
};

export const logMetaSearch = (query: string, source: string) => {
  const search = String(query || '').trim();
  if (!search) return;
  trackMetaEvent(
    standardName('Searched', 'fb_mobile_search'),
    withPlatform({
      fb_search_string: search,
      search_string: search,
      click_source: source,
      screen: source,
    }),
  );
};

export const logMetaViewContent = (details: {
  contentId: string | number;
  contentType: string;
  name?: string;
  price?: number;
  source: string;
}) => {
  const contentId = String(details.contentId || '').trim();
  if (!contentId) return;
  const price = Number(details.price);
  const params: MetaParams = withPlatform({
    fb_content_id: contentId,
    fb_content_type: details.contentType,
    content_id: contentId,
    content_type: details.contentType,
    click_source: details.source,
    screen: details.source,
  });
  if (details.name) {
    params.fb_description = details.name;
    params.content_name = details.name;
  }
  if (Number.isFinite(price) && price > 0) {
    params.fb_currency = 'INR';
    params.price = price;
    params._valueToSum = price;
  }
  trackMetaEvent(standardName('ViewedContent', 'fb_mobile_content_view'), params);
};

export const logMetaAddToWishlist = (details: {
  contentId: string | number;
  name?: string;
  source: string;
}) => {
  const contentId = String(details.contentId || '').trim();
  if (!contentId) return;
  const params: MetaParams = withPlatform({
    fb_content_id: contentId,
    fb_content_type: 'product',
    content_id: contentId,
    click_source: details.source,
    screen: details.source,
  });
  if (details.name) {
    params.content_name = details.name;
  }
  trackMetaEvent(
    standardName('AddedToWishlist', 'fb_mobile_add_to_wishlist'),
    params,
  );
};

export const logMetaAddToCart = (details: MetaAddToCartDetails) => {
  trackMetaAddToCart(details);
};

export const logMetaInitiateCheckout = (details: {
  value: number;
  numItems: number;
  source: string;
  contentIds?: string;
}) => {
  const value = Number(details.value) || 0;
  const params: MetaParams = withPlatform({
    fb_currency: 'INR',
    fb_num_items: Number(details.numItems) || 0,
    value,
    click_source: details.source,
    screen: details.source,
  });
  if (details.contentIds) {
    params.fb_content_id = details.contentIds;
    params.content_ids = details.contentIds;
  }
  if (value > 0) {
    params._valueToSum = value;
  }
  trackMetaEvent(
    standardName('InitiatedCheckout', 'fb_mobile_initiated_checkout'),
    params,
  );
};

export const logMetaPurchase = (details: {
  value: number;
  orderId?: string;
  numItems?: number;
  source: string;
  contentIds?: string;
}) => {
  const value = Number(details.value) || 0;
  const params: MetaParams = withPlatform({
    fb_currency: 'INR',
    value,
    click_source: details.source,
    screen: details.source,
  });
  if (details.orderId) {
    params.order_id = details.orderId;
    params.fb_order_id = details.orderId;
  }
  if (details.numItems != null) {
    params.fb_num_items = Number(details.numItems) || 0;
  }
  if (details.contentIds) {
    params.fb_content_id = details.contentIds;
  }
  trackMetaPurchase(value, params);
};

export const logMetaSchedule = (details: {
  doctorId?: string | number;
  appointmentId?: string;
  value?: number;
  source: string;
}) => {
  const params: MetaParams = withPlatform({
    click_source: details.source,
    screen: details.source,
  });
  if (details.doctorId != null) {
    params.doctor_id = String(details.doctorId);
    params.fb_content_id = String(details.doctorId);
  }
  if (details.appointmentId) {
    params.appointment_id = details.appointmentId;
  }
  const value = Number(details.value);
  if (Number.isFinite(value) && value > 0) {
    params.fb_currency = 'INR';
    params.value = value;
    params._valueToSum = value;
  }
  trackMetaEvent(standardName('Schedule', 'Schedule'), params);
};
