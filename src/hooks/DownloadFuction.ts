
import { Platform, Share as NativeShare } from 'react-native';
import Share, {
  Social,
} from 'react-native-share';
import Clipboard from '@react-native-clipboard/clipboard';

export const handleShareAction = async ({
  type,
  message,
  onComplete,
}: {
  type: string;
  message: string;
  onComplete?: () => void;
}) => {
  try {
    if (type === 'copy') {
      Clipboard.setString(message);
      onComplete?.();
      return;
    }

    if (type === 'message' || type === 'native' || type === 'sheet') {
      // iOS popover share can fail to present; the system share sheet is reliable.
      const sharedUrl = String(message || '')
        .split('\n')
        .map(line => line.trim())
        .find(line => /^https?:\/\//i.test(line));
      if (Platform.OS === 'ios') {
        await NativeShare.share(
          sharedUrl ? { message, url: sharedUrl } : { message },
        );
      } else {
        await Share.open({
          message,
          failOnCancel: false,
        });
      }

      onComplete?.();
      return;
    }

    const shareOptions: any = {
      message,
    };

    if (type === 'whatsapp') {
      shareOptions.social =
        Social.Whatsapp;
    } else if (type === 'email') {
      shareOptions.social =
        Social.Email;

      shareOptions.subject =
        'Appointment Details';
    }

    await Share.shareSingle(
      shareOptions,
    );

    onComplete?.();
  } catch (error) {
    console.log(
      `SHARE ${type} ERROR =>`,
      error,
    );
  }
};
