import { NativeModules, Platform } from 'react-native';

export const OTP_LEN = 4;

/** Pull a 4-digit code from typed input or a full SMS body. */
export const extractOtpDigits = (value: string, length = OTP_LEN): string => {
  const raw = String(value ?? '');
  const isolated = raw.match(new RegExp(`(?<!\\d)\\d{${length}}(?!\\d)`));
  return (isolated ? isolated[0] : raw.replace(/[^0-9]/g, '')).slice(0, length);
};

/** Android SMS User Consent — system Allow/Deny, no READ_SMS. */
export const startOtpSmsConsent = (): Promise<boolean> => {
  if (Platform.OS !== 'android') {
    return Promise.resolve(false);
  }
  const otpSms = NativeModules.OtpSms;
  if (!otpSms?.startListening) {
    return Promise.resolve(false);
  }
  return Promise.resolve(otpSms.startListening())
    .then(() => true)
    .catch(() => false);
};

/** OTP captured after the user taps Allow, including SMS that arrived before this screen mounted. */
export const consumeLastOtpCode = (): Promise<string> => {
  if (Platform.OS !== 'android') {
    return Promise.resolve('');
  }
  const otpSms = NativeModules.OtpSms;
  if (!otpSms?.getLastCode) {
    return Promise.resolve('');
  }
  return Promise.resolve(otpSms.getLastCode())
    .then((code: unknown) => extractOtpDigits(String(code ?? '')))
    .catch(() => '');
};

export const stopOtpSmsConsent = (): void => {
  if (Platform.OS !== 'android') {
    return;
  }
  NativeModules.OtpSms?.stopListening?.();
};
