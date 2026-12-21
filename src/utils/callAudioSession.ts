import { NativeModules, Platform } from 'react-native';

const CallAudioNative = NativeModules.CallAudio as
  | { start: () => void; stop: () => void }
  | undefined;

/** Keep call audio alive while the app is in the background. Android uses a foreground service. */
export const startCallAudioSession = () => {
  if (Platform.OS !== 'android') return;
  try {
    CallAudioNative?.start();
  } catch (e) {
    console.log('CALL_AUDIO_START_ERROR =>', e);
  }
};

export const stopCallAudioSession = () => {
  if (Platform.OS !== 'android') return;
  try {
    CallAudioNative?.stop();
  } catch (e) {
    console.log('CALL_AUDIO_STOP_ERROR =>', e);
  }
};
