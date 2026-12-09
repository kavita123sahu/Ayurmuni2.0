/** Body posted when an iOS FCM token is created or refreshed. */
export const IOS_FCM_DEVICE_ENDPOINT = 'notifications/push/device/';

export const buildIosFcmDeviceBody = (token: string) => ({
  fcm_token: String(token || '').trim(),
  platform: 'ios' as const,
  provider: 'fcm' as const,
});
