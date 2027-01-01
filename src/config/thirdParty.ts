/**
 * All third-party SDK credentials in one place.
 * Change values here only — do not scatter keys across services.
 */

export const ThirdParty = {
  /** Agora video call (react-native-agora) */
  agora: {
    appId: 'b717053bd3f14a819ffd0c7b6490f169',
  },

  /** OneSignal push */
  oneSignal: {
    appId: '5c79696d-81e8-46a7-922d-b0b08eef4e57',
  },

  /**
   * Meta App Events. Debug and release use this same production app.
   * Keep these two values in sync with:
   * - android/app/src/main/res/values/strings.xml
   * - ios/AyurmuniApp/Info.plist
   */
  meta: {
    appId: '29407295668898110',
    clientToken: '751c13f9f2df657ba27d30b1253faf6e',
  },

  /** One Google key for the map, geocoding, and place names. */
  google: {
    mapsApiKey: 'AIzaSyC6Z-IW1Fr-o4eqzCxgAbjHRa7tmU31RKA',
  },

  /**
   * Cashfree checkout environment must match the account that created
   * payment_session_id. Book-slot orders are live (same as the website).
   */
  cashfree: {
    // Testing App ID — kept commented, not used in production.
    appId: 'TEST11316999e2fd8b8aca2f940e69d699961311',
    // environment: 'SANDBOX' as 'SANDBOX' | 'PRODUCTION',
    // appId: '148750689ebe54f366053a284766057841',
    appSecret: '',
    environment: 'PRODUCTION' as 'SANDBOX' | 'PRODUCTION',
    allowClientCreateOrder: false,
    allowedPaymentMethods: 'cc,dc,nb,upi,app,emi,paylater',
  },

  /** ICICI PayPhi native SDK */
  payphi: {
    merchantId: '100000000007164',
    appId: '80bc18249511f868',
    secretKey: 'db06cca0-838b-4e01-8b20-6ac446ffb6bd',
    aggregatorID: 'A100000000007164',
    environment: 'INT' as 'INT' | 'PROD',
    authRedirectBase:
      'https://pgpayuat.icicibank.com/tsp/pg/api/v2/authRedirect',
    merchantName: 'Ayurmuni',
  },
} as const;

export const getAgoraAppId = () => ThirdParty.agora.appId;

export const getOneSignalAppId = () => ThirdParty.oneSignal.appId;

export const getMetaAppId = () => ThirdParty.meta.appId;

export const getMetaClientToken = () => ThirdParty.meta.clientToken;

const META_PLACEHOLDER_APP_ID = '000000000000000';
const META_PLACEHOLDER_CLIENT_TOKEN = 'PLACEHOLDER_META_CLIENT_TOKEN';

/** True only when both Meta values are real production credentials. */
export const isMetaConfigured = () => {
  const appId = String(getMetaAppId() || '').trim();
  const clientToken = String(getMetaClientToken() || '').trim();
  return (
    /^\d{5,}$/.test(appId) &&
    appId !== META_PLACEHOLDER_APP_ID &&
    clientToken.length >= 8 &&
    clientToken !== META_PLACEHOLDER_CLIENT_TOKEN
  );
};

export const getGoogleMapsApiKey = () => ThirdParty.google.mapsApiKey;

/** Same key as maps. Location calls must not switch to a second key. */
export const getGooglePlacesApiKey = () => ThirdParty.google.mapsApiKey;

export const getCashfreeCredentials = () => {
  let appSecret = ThirdParty.cashfree.appSecret;
  if (!appSecret) {
    try {
      // Optional local override (gitignored)
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const local = require('./cashfree.local');
      appSecret = String(local?.CASHFREE_APP_SECRET ?? '').trim();
    } catch {
      appSecret = '';
    }
  }
  return {
    appId: ThirdParty.cashfree.appId,
    appSecret,
    environment: ThirdParty.cashfree.environment,
  };
};

export const getPayphiCredentials = () => ({
  merchantId: ThirdParty.payphi.merchantId,
  appId: ThirdParty.payphi.appId,
  secretKey: ThirdParty.payphi.secretKey,
  aggregatorID: ThirdParty.payphi.aggregatorID,
  environment: ThirdParty.payphi.environment,
  authRedirectBase: ThirdParty.payphi.authRedirectBase,
  merchantName: ThirdParty.payphi.merchantName,
});

export type PayphiCredentialSet = ReturnType<typeof getPayphiCredentials>;
export type CashfreeClientConfig = ReturnType<typeof getCashfreeCredentials>;
