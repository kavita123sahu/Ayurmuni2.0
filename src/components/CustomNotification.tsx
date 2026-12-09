import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts } from '../common/Fonts';
import { formatClockTime } from '../utils/appointmentUtils';
import TablerIcon, { TablerIconName } from './TablerIcon';

/** In-app banner only — auto-hides. Device tray notifications stay until swipe. */
const AUTO_HIDE_MS = 5000;

export type NotificationData = {
  title?: string;
  message?: string;
  headings?: string;
  contents?: string;
  name?: string;
  image?: string;
  type?: string;
  route?: string;
  screen?: string;
  event?: string;
  order_id?: string;
  appointment_id?: string;
  product_id?: string;
  diet_id?: string;
  doctor_id?: string;
  promotion_id?: string;
  [key: string]: any;
};

export type CustomNotificationRef = {
  show: (data: NotificationData) => void;
  hide: () => void;
};

type Props = {
  onPress?: (data: NotificationData) => void;
};

const formatNow = () => {
  try {
    return formatClockTime(new Date());
  } catch {
    return 'now';
  }
};

type IconLook = {
  name: TablerIconName;
  tint: string;
  wash: string;
};

const pickIcon = (data: NotificationData): IconLook => {
  const blob = `${data.type ?? ''} ${data.title ?? ''} ${data.headings ?? ''} ${data.message ?? ''} ${data.contents ?? ''}`.toLowerCase();
  if (blob.includes('appoint') || blob.includes('consult') || blob.includes('video')) {
    return { name: 'consult', tint: '#0D614E', wash: '#E7F4EF' };
  }
  if (blob.includes('order') || blob.includes('deliver') || blob.includes('ship')) {
    return { name: 'orders', tint: '#1D4ED8', wash: '#E8F1FF' };
  }
  if (blob.includes('pay') || blob.includes('refund') || blob.includes('wallet')) {
    return { name: 'payment', tint: '#047857', wash: '#E7F8F1' };
  }
  if (blob.includes('prescription') || blob.includes('medicine') || blob.includes('pill')) {
    return { name: 'prescription', tint: '#15803D', wash: '#E9F8EE' };
  }
  if (blob.includes('yoga') || blob.includes('diet') || blob.includes('leaf')) {
    return { name: 'leaf', tint: '#0F766E', wash: '#E6F7F4' };
  }
  return { name: 'notification', tint: '#A52238', wash: '#F8E8EB' };
};

const remoteImageUri = (image: unknown) => {
  if (typeof image !== 'string') return '';
  const uri = image.trim();
  if (!uri.startsWith('http')) return '';
  return uri;
};

/** Soft looping halo so the icon feels like a small GIF without a second banner. */
const LiveIcon = ({ look }: { look: IconLook }) => {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1.55],
  });
  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.38, 0],
  });

  return (
    <View style={styles.iconWrap}>
      <Animated.View
        style={[
          styles.pulse,
          {
            backgroundColor: look.tint,
            opacity: ringOpacity,
            transform: [{ scale }],
          },
        ]}
      />
      <View style={[styles.iconDisc, { backgroundColor: look.wash }]}>
        <TablerIcon name={look.name} size={26} color={look.tint} />
      </View>
    </View>
  );
};

const CustomNotification = forwardRef<CustomNotificationRef, Props>(
  ({ onPress }, ref) => {
    const insets = useSafeAreaInsets();
    const [visible, setVisible] = useState(false);
    const [notification, setNotification] = useState<NotificationData | null>(
      null,
    );
    const [shownAt, setShownAt] = useState('now');

    const translateY = useRef(new Animated.Value(-160)).current;
    const opacity = useRef(new Animated.Value(0)).current;
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearTimer = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const hide = useCallback(() => {
      clearTimer();
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: -160,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setVisible(false);
          setNotification(null);
        }
      });
    }, [opacity, translateY]);

    const show = useCallback(
      (data: NotificationData) => {
        clearTimer();
        setNotification(data);
        setShownAt(formatNow());
        setVisible(true);

        translateY.setValue(-160);
        opacity.setValue(0);

        Animated.parallel([
          Animated.spring(translateY, {
            toValue: 0,
            damping: 18,
            stiffness: 190,
            mass: 0.8,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 1,
            duration: 160,
            useNativeDriver: true,
          }),
        ]).start();

        timerRef.current = setTimeout(hide, AUTO_HIDE_MS);
      },
      [hide, opacity, translateY],
    );

    useImperativeHandle(ref, () => ({ show, hide }), [show, hide]);

    if (!visible || !notification) {
      return null;
    }

    const appName =
      String(notification.name ?? '').trim() || 'Ayurmuni';
    const headings =
      String(
        notification.headings ??
          notification.title ??
          '',
      ).trim() || 'New notification';
    const contents =
      String(
        notification.contents ??
          notification.message ??
          '',
      ).trim() || 'Tap to open';

    const handlePress = () => {
      clearTimer();
      const data = notification;
      hide();
      setTimeout(() => onPress?.(data), 220);
    };

    const look = pickIcon(notification);
    const picture = remoteImageUri(notification.image);

    return (
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.overlay,
          {
            top: Math.max(insets.top, 8) + 6,
            opacity,
            transform: [{ translateY }],
          },
        ]}
      >
        <Pressable
          onPress={handlePress}
          style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        >
          <View style={[styles.accent, { backgroundColor: look.tint }]} />
          {picture ? (
            <Image source={{ uri: picture }} style={styles.picture} />
          ) : (
            <LiveIcon look={look} />
          )}

          <View style={styles.textBlock}>
            <View style={styles.topRow}>
              <Text style={styles.appName} numberOfLines={1}>
                {appName}
              </Text>
              <Text style={styles.time}>{shownAt}</Text>
            </View>

            <Text style={styles.headings} numberOfLines={2}>
              {headings}
            </Text>
            <Text style={styles.contents} numberOfLines={3}>
              {contents}
            </Text>
          </View>
        </Pressable>
      </Animated.View>
    );
  },
);

export default CustomNotification;

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 999999,
    elevation: 999999,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFcf8',
    borderRadius: 22,
    paddingVertical: 14,
    paddingLeft: 16,
    paddingRight: 14,
    borderWidth: 1,
    borderColor: '#F3E6D8',
    overflow: 'hidden',
    shadowColor: '#7A3E2E',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 12,
  },
  cardPressed: {
    opacity: 0.94,
  },
  accent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
  },
  iconWrap: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulse: {
    position: 'absolute',
    width: 46,
    height: 46,
    borderRadius: 23,
  },
  iconDisc: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  picture: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: '#F3E6D8',
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  appName: {
    flex: 1,
    fontSize: 12,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
  },
  time: {
    marginLeft: 8,
    fontSize: 11,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsRegular,
  },
  headings: {
    fontSize: 15,
    lineHeight: 20,
    color: '#1C1917',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  contents: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 17,
    color: '#57534E',
    fontFamily: Fonts.PoppinsRegular,
  },
});
