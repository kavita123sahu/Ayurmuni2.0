import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Modal,
  Pressable,
} from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import TablerIcon from './TablerIcon';
import CartBadge from './CartBadge';
import { useCartCount } from '../hooks/Cart';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ADDRESS_UPDATED, AddressEvents, Utils } from '../common/Utils';
import { Fonts } from '../common/Fonts';
import { Colors } from '../common/Colors';
import * as _PROFILE_SERVICES from '../services/ProfileServices';
import LocationBottomSheet from './LocationBottomSheet';
import { useHomeData } from '../hooks/UseHomeData';
import { requireAuth, isGuestUser, isAuthenticated } from '../services/guestAuth';
import { useLocation } from '../context/LocationContext';
import { savedAddressToParsed } from '../services/locationService';
import { showSuccessToast } from '../config/Key';
import { useAppDispatch } from '../store/hooks';
import { fetchCart } from '../store/slices/cartSlice';
import { useUnreadNotificationCount } from '../hooks/useNotification';
import { DOSHA } from './Questionnaire/PrakritiQuestTheme';
import { shouldRunThrottled } from '../utils/fetchThrottle';
import { Images } from '../common/Images';
import { navigateToMyCart } from '../navigation/productNavigation';

interface AddressItem {
  id: string;
  type?: string;
  is_default: boolean;
  address_type: string;
  address_type_name: string;
  address_line_1?: string;
  city?: string;
  state?: string;
  zipcode?: string;
  is_deleted?: boolean;
}

type Props = {
  progress1?: number;
  progress2?: number;
};

const AVATAR = 36;
const RING = 42;
const STROKE = 2.5;

const resolvePrakritiName = (customer: any, fallback?: string) => {
    // Prefer `result` (prakriti/info API) and dominant_* over older cached type fields
    const raw =
        customer?.result ||
        customer?.dominant_prakriti ||
        customer?.prakriti_result ||
        customer?.prakriti_name ||
        customer?.prakriti_type ||
        customer?.prakriti ||
        customer?.dosha_type ||
        fallback ||
        '';
    return String(raw).trim();
};

const normalizePrakritiKey = (name: string) =>
  name
    .trim()
    .replace(/[_\s]+/g, '-')
    .replace(/-+/g, '-')
    .split('-')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join('-');

const getPrakritiTheme = (name: string) => {
  const key = name.toLowerCase();
  if (key.includes('vata') && key.includes('pitta')) {
    return { color: DOSHA.pitta.color, soft: '#FFF8EF', imageKey: 'Vata-Pitta' };
  }
  if (key.includes('pitta') && key.includes('kapha')) {
    return { color: DOSHA.pitta.color, soft: DOSHA.pitta.soft, imageKey: 'Pitta-Kapha' };
  }
  if (key.includes('vata') && key.includes('kapha')) {
    return { color: DOSHA.vata.color, soft: DOSHA.vata.soft, imageKey: 'Vata-Kapha' };
  }
  if (
    key.includes('tridosha') ||
    (key.includes('vata') && key.includes('pitta') && key.includes('kapha'))
  ) {
    return { color: Colors.primaryColor, soft: '#ECFDF5', imageKey: 'Tridosha' };
  }
  if (key.includes('vata')) {
    return { color: DOSHA.vata.color, soft: DOSHA.vata.soft, imageKey: 'Vata' };
  }
  if (key.includes('pitta')) {
    return { color: DOSHA.pitta.color, soft: DOSHA.pitta.soft, imageKey: 'Pitta' };
  }
  if (key.includes('kapha')) {
    return { color: DOSHA.kapha.color, soft: DOSHA.kapha.soft, imageKey: 'Kapha' };
  }
  return { color: Colors.primaryColor, soft: '#ECFDF5', imageKey: '' };
};

const ProgressRing = ({
  progress,
  color,
  children,
}: {
  progress: number;
  color: string;
  children: React.ReactNode;
}) => {
  const size = RING;
  const radius = (size - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, progress));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <View style={styles.ringWrap}>
      <Svg width={size} height={size} style={styles.ringSvg}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#E8EEF0"
          strokeWidth={STROKE}
          fill="none"
        />
        <G rotation="-90" originX={size / 2} originY={size / 2}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </G>
      </Svg>
      <View style={styles.ringInner}>{children}</View>
    </View>
  );
};

const HomeHeader = ({
    progress1 = 0,
}: Props) => {
    const navigation = useNavigation<any>();
    const stackNavigation = navigation.getParent?.() || navigation;
    const insets = useSafeAreaInsets();
    const dispatch = useAppDispatch();
    const cartCount = useCartCount();
    const { unreadCount } = useUnreadNotificationCount();
    const [localAddresses, setLocalAddresses] = useState<AddressItem[]>([]);
    const [showSheet, setShowSheet] = useState(false);
    const [avatarChoiceVisible, setAvatarChoiceVisible] = useState(false);
    const [prakritiResultName, setPrakritiResultName] = useState('');
    const [isGuest, setIsGuest] = useState(false);
    const [stablePrakritiProgress, setStablePrakritiProgress] = useState(
        Math.max(0, Math.min(100, Math.round(Number(progress1) || 0))),
    );

    const { customerData, fetchCustomerData } = useHomeData();

    const PRAKRITI_RESULT_KEY = 'PRAKRITI_RESULT_NAME';

    useEffect(() => {
        let cancelled = false;
        isGuestUser().then(guest => {
            if (!cancelled) setIsGuest(guest);
        });
        return () => {
            cancelled = true;
        };
    }, [customerData]);

    // Hold last known progress so soft profile reloads don't flash "Deliver to"
    useEffect(() => {
        const next = Math.max(0, Math.min(100, Math.round(Number(progress1) || 0)));
        if (customerData != null || next > 0) {
            setStablePrakritiProgress(next);
        }
    }, [progress1, customerData]);

    const {
        currentAddress,
        deliveryLocation,
        loadingLocation,
        locationEnabled,
        setDeliveryLocation,
    } = useLocation();

  const savedAddresses = localAddresses || [];

  const defaultAddress = useMemo(
    () => savedAddresses.find(item => item?.is_default) || savedAddresses[0] || null,
    [savedAddresses],
  );

    // Live / user-chosen delivery first, then saved default, then raw GPS
    const activeLocation = useMemo(() => {
        if (deliveryLocation) {
            return deliveryLocation;
        }
        if (locationEnabled && currentAddress) {
            return currentAddress;
        }
        if (defaultAddress) {
            return savedAddressToParsed(defaultAddress);
        }
        return null;
    }, [deliveryLocation, currentAddress, defaultAddress, locationEnabled]);

    const shortAddress = useMemo(() => {
        if (loadingLocation && !activeLocation) {
            return 'Detecting location...';
        }
        if (activeLocation) {
            const area =
                activeLocation.address_line_1 ||
                activeLocation.city ||
                activeLocation.formatted_address ||
                '';
            const suffix =
                activeLocation.city && area !== activeLocation.city
                    ? `, ${activeLocation.city}`
                    : activeLocation.state
                        ? `, ${activeLocation.state}`
                        : '';
            const text = `${area}${suffix}`.trim();
            if (text) return text.slice(0, 44);
        }
        if (defaultAddress && !deliveryLocation) {
            const line =
                defaultAddress.address_line_1 ||
                (defaultAddress as any).address ||
                defaultAddress.address_type_name ||
                defaultAddress.address_type ||
                '';
            const city = defaultAddress.city || '';
            const text = [line, city].filter(Boolean).join(', ');
            return (text || 'Saved address').slice(0, 44);
        }
        if (!locationEnabled) {
            return 'Select location';
        }
        return 'Select location';
    }, [
        activeLocation,
        defaultAddress,
        deliveryLocation,
        loadingLocation,
        locationEnabled,
    ]);

    const prakritiProgress = stablePrakritiProgress;
    const isPrakritiComplete = prakritiProgress >= 100;

    // API-loaded label wins — customerData often keeps a stale prakriti_type after retake
    const prakritiName = useMemo(() => {
        const resolved =
            prakritiResultName || resolvePrakritiName(customerData);
        return resolved ? normalizePrakritiKey(resolved) : '';
    }, [customerData, prakritiResultName]);

    const theme = useMemo(
        () => getPrakritiTheme(prakritiName),
        [prakritiName],
    );

    // When assessment is done, always show prakriti (name or "Prakriti done")
    const locationSubtext = isPrakritiComplete
        ? prakritiName
        : 'Deliver to';

  const profileImage = customerData?.profile_picture || '';
  const firstLetter = customerData?.first_name?.charAt(0)?.toUpperCase() || '';
  const addressCount = Array.isArray(customerData?.addresses)
    ? customerData.addresses.filter((item: AddressItem) => item?.is_deleted !== true).length
    : 0;

    useFocusEffect(
        useCallback(() => {
            // Soft refresh profile/cart on focus (throttled)
            if (shouldRunThrottled('home-header-focus', 45_000)) {
                fetchCustomerData(false);
                dispatch(fetchCart(false));
            }
            // Re-read prakriti on focus. The mount effect uses the same
            // throttle so opening Home does not fire this request twice.
            let cancelled = false;
            (async () => {
                if (!isPrakritiComplete) return;
                if (!shouldRunThrottled('prakriti-info', 3_000)) return;
                try {
                    const res: any = await _PROFILE_SERVICES.get_prakriti_info();
                    const apiName = resolvePrakritiName(
                        res?.data,
                        res?.data?.result || res?.data?.dominant_prakriti,
                    );
                    if (!cancelled && apiName) {
                        setPrakritiResultName(prev =>
                            prev === apiName ? prev : apiName,
                        );
                        await Utils.storeData(PRAKRITI_RESULT_KEY, String(apiName));
                    }
                } catch {
                    // keep last known label
                }
            })();
            return () => {
                cancelled = true;
            };
        }, [fetchCustomerData, dispatch, isPrakritiComplete]),
    );

  useEffect(() => {
    const onAddressUpdated = () => {
      fetchCustomerData();
    };
    const subscription = AddressEvents.addListener(
      ADDRESS_UPDATED,
      onAddressUpdated,
    );
    return () => {
      subscription.remove();
    };
  }, [fetchCustomerData]);

    useEffect(() => {
        if (Array.isArray(customerData?.addresses)) {
            setLocalAddresses(
                customerData.addresses.filter(
                    (item: AddressItem) => item?.is_deleted !== true,
                ),
            );
        } else {
            // Logout / new guest session — drop previous user's addresses
            setLocalAddresses([]);
        }
    }, [customerData]);

    useEffect(() => {
        let cancelled = false;
        const loadPrakritiName = async () => {
            if (!isPrakritiComplete) {
                if (!cancelled) setPrakritiResultName('');
                return;
            }

            // Same throttle as Home focus so profile refresh does not
            // start a second prakriti request. Keep the name already shown.
            if (!shouldRunThrottled('prakriti-info', 3_000)) return;
            let apiName = '';
            try {
                const res: any = await _PROFILE_SERVICES.get_prakriti_info();
                apiName = resolvePrakritiName(
                    res?.data,
                    res?.data?.result || res?.data?.dominant_prakriti,
                );
            } catch {
                // fall through to customer / storage
            }

            const fromCustomer = resolvePrakritiName(customerData);
            const next = apiName || fromCustomer;

            if (!cancelled && next) {
                setPrakritiResultName(prev => (prev === next ? prev : next));
                try {
                    await Utils.storeData(PRAKRITI_RESULT_KEY, String(next));
                } catch {
                    // ignore
                }
                return;
            }

            try {
                const stored = await Utils.getData(PRAKRITI_RESULT_KEY);
                if (!cancelled && stored) {
                    setPrakritiResultName(prev =>
                        prev === String(stored) ? prev : String(stored),
                    );
                }
            } catch {
                // ignore
            }
        };
        loadPrakritiName();
        return () => {
            cancelled = true;
        };
    }, [isPrakritiComplete, customerData]);

  const UpdateDefaultAddress = useCallback(
    async (item: AddressItem) => {
      if (item?.is_default) return;

      const previousAddresses = [...localAddresses];
      setLocalAddresses(prev =>
        prev.map(address => ({
          ...address,
          is_default: address.id === item.id,
        })),
      );
      try {
        const res: any = await _PROFILE_SERVICES.UpdateAddresses(item.id, {
          is_default: true,
        });

                if (res?.success || res?.status === 200) {
                    setShowSheet(false);
                    await setDeliveryLocation(savedAddressToParsed(item));
                    await fetchCustomerData();
                    AddressEvents.emit(ADDRESS_UPDATED, res);
                    return;
                }
                setLocalAddresses(previousAddresses);
                showSuccessToast(
                    res?.message || 'Could not update selected address',
                    'error',
                );
            } catch (error: any) {
                setLocalAddresses(previousAddresses);
                console.log('DEFAULT_ADDRESS_ERROR', error);
                showSuccessToast(
                    error?.message || 'Could not update selected address',
                    'error',
                );
            }
        },
        [fetchCustomerData, setDeliveryLocation, localAddresses],
    );

  const openProfile = useCallback(() => {
    stackNavigation.navigate('TabStack', { screen: 'Profile' });
  }, [stackNavigation]);

    const openPrakriti = useCallback(async () => {
        if (isPrakritiComplete) {
            stackNavigation.navigate('PrakritiProfile');
            return;
        }
        // Guest / incomplete profile → same CompleteDetails gate as cart/book
        if (
            !(await requireAuth(
                'Complete your profile to start prakriti assessment',
            ))
        ) {
            return;
        }
        stackNavigation.navigate('PatientFAQ', { allowBack: true });
    }, [isPrakritiComplete, stackNavigation]);

    const openAvatar = useCallback(() => {
        if (isPrakritiComplete) {
            openProfile();
            return;
        }
        setAvatarChoiceVisible(true);
    }, [isPrakritiComplete, openProfile]);

    const closeAvatarChoice = useCallback(() => {
        setAvatarChoiceVisible(false);
    }, []);

    const chooseCompletePrakriti = useCallback(() => {
        setAvatarChoiceVisible(false);
        setTimeout(async () => {
            if (
                !(await requireAuth(
                    'Complete your profile to start prakriti assessment',
                ))
            ) {
                return;
            }
            stackNavigation.navigate('PatientFAQ', { allowBack: true });
        }, 220);
    }, [stackNavigation]);

    const chooseViewProfile = useCallback(() => {
        setAvatarChoiceVisible(false);
        setTimeout(async () => {
            if (!(await isAuthenticated())) {
                await requireAuth('Please log in to view your profile');
                return;
            }
            openProfile();
        }, 220);
    }, [openProfile]);

    const openLocationSheet = useCallback(() => {
        setShowSheet(true);
    }, []);

  const ringColor = isPrakritiComplete
    ? theme.color
    : prakritiProgress > 0
      ? Colors.primaryColor
      : '#CBD5E1';

    return (
        <View style={styles.container}>
            <View style={styles.topRow}>
                <View style={styles.leftSection}>
                    <TouchableOpacity
                        style={styles.avatarPress}
                        onPress={openAvatar}
                        activeOpacity={0.85}
                    >
                        <ProgressRing progress={prakritiProgress} color={ringColor}>
                            {profileImage ? (
                                <Image
                                    source={{ uri: profileImage }}
                                    style={styles.profileImage}
                                />
                            ) : isGuest ? (
                                <Image
                                    source={Images.logoRound}
                                    style={styles.profileImage}
                                />
                            ) : (
                                <View
                                    style={[
                                        styles.profileFallback,
                                        isPrakritiComplete && {
                                            backgroundColor: theme.color,
                                        },
                                    ]}
                                >
                                    <Text style={styles.profileText}>
                                        {firstLetter || ''}
                                    </Text>
                                </View>
                            )}
                        </ProgressRing>

            {!isPrakritiComplete ? (
              <View style={styles.percentBadge}>
                <Text style={styles.percentText}>{prakritiProgress}%</Text>
              </View>
            ) : null}
          </TouchableOpacity>

                    <View style={styles.locationContainer}>
                        <TouchableOpacity
                            onPress={
                                isPrakritiComplete
                                    ? openPrakriti
                                    : openLocationSheet
                            }
                            activeOpacity={0.85}
                        >
                            <Text
                                style={[
                                    styles.locationLabel,
                                    isPrakritiComplete && {
                                        color: theme.color,
                                    },
                                ]}
                                numberOfLines={1}
                            >
                                {locationSubtext}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.locationRow}
                            onPress={openLocationSheet}
                            activeOpacity={0.85}
                        >
                            <Text
                                style={styles.locationText}
                                numberOfLines={1}
                                ellipsizeMode="tail"
                            >
                                {shortAddress}
                            </Text>
                            <TablerIcon
                                name="chevron-down"
                                size={14}
                                color="#0F172A"
                            />
                        </TouchableOpacity>
                    </View>
                </View>

        <View style={styles.rightIcons}>
          <TouchableOpacity
            style={styles.iconHit}
            onPress={() => navigateToMyCart(navigation)}
            activeOpacity={0.8}
          >
            <View style={styles.iconBtn}>
              <TablerIcon
                name="shopping-cart"
                size={18}
                color={Colors.primaryColor}
              />
            </View>
            <CartBadge count={cartCount} style={styles.notifyBadge} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconHit}
            activeOpacity={0.8}
            onPress={async () => {
              if (await requireAuth('Please log in to view notifications')) {
                stackNavigation.navigate('Notifications');
              }
            }}
          >
            <View style={styles.iconBtn}>
              <TablerIcon name="bell" size={18} color="#0F172A" />
            </View>
            <CartBadge count={unreadCount} style={styles.notifyBadge} />
          </TouchableOpacity>


          
        </View>
      </View>

      <Modal
        visible={avatarChoiceVisible}
        transparent
        animationType="fade"
        onRequestClose={closeAvatarChoice}
      >
        <View style={styles.choiceRoot}>
          <Pressable style={styles.choiceBackdrop} onPress={closeAvatarChoice} />
          <View style={[styles.choiceCard, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
            <View style={styles.choiceHandle} />
            <View style={styles.choiceHeader}>
              <View style={styles.choiceHeaderText}>
                <Text style={styles.choiceEyebrow}>Prakriti</Text>
                <Text style={styles.choiceTitle}>Where would you like to go?</Text>
                <Text style={styles.choiceSubtitle}>
                  Your assessment is {prakritiProgress}% complete. Choose what to open.
                </Text>
              </View>
              <TouchableOpacity
                onPress={closeAvatarChoice}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.choiceClose}
              >
                <TablerIcon name="x" size={16} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={styles.choiceTrack}>
              <View
                style={[
                  styles.choiceFill,
                  { width: `${Math.max(prakritiProgress, 4)}%` },
                ]}
              />
            </View>

            <TouchableOpacity
              activeOpacity={0.88}
              onPress={chooseCompletePrakriti}
              style={styles.choicePrimary}
            >
              <View style={styles.choiceIconPrimary}>
                <TablerIcon name="leaf" size={18} color="#FFFFFF" />
              </View>
              <View style={styles.choiceCopy}>
                <Text style={styles.choicePrimaryTitle}>Complete Prakriti</Text>
                <Text style={styles.choicePrimaryHint}>Continue your dosha assessment</Text>
              </View>
              <TablerIcon name="chevron-right" size={18} color="#E7F3EF" />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.88}
              onPress={chooseViewProfile}
              style={styles.choiceSecondary}
            >
              <View style={styles.choiceIconSecondary}>
                <TablerIcon name="user" size={18} color={Colors.primaryColor} />
              </View>
              <View style={styles.choiceCopy}>
                <Text style={styles.choiceSecondaryTitle}>View profile</Text>
                <Text style={styles.choiceSecondaryHint}>Open your account</Text>
              </View>
              <TablerIcon name="chevron-right" size={18} color="#94A3B8" />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <LocationBottomSheet
        visible={showSheet}
        onClose={() => setShowSheet(false)}
        currentAddress={currentAddress}
        loadingLocation={loadingLocation}
        savedAddresses={savedAddresses}
        addressCount={addressCount}
        onSelectAddress={UpdateDefaultAddress}
        onViewAll={() => {
          setShowSheet(false);
          stackNavigation.navigate('ManageAdrees');
        }}
      />
    </View>
  );
};

export default React.memo(HomeHeader);

const styles = StyleSheet.create({
  container: {
    paddingTop: 8,
    paddingRight: 10,
    paddingBottom: 6,
    backgroundColor: '#FFFFFF',
    overflow: 'visible',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: RING,
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  avatarPress: {
    width: RING,
    height: RING,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ringWrap: {
    width: RING,
    height: RING,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ringSvg: {
    position: 'absolute',
  },
  ringInner: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    overflow: 'hidden',
    backgroundColor: Colors.primaryColor,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileImage: {
    width: '100%',
    height: '100%',
    borderRadius: AVATAR / 2,
    resizeMode: 'cover',
  },
  profileFallback: {
    width: '100%',
    height: '100%',
    borderRadius: AVATAR / 2,
    backgroundColor: Colors.primaryColor,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileText: {
    fontSize: 14,
    fontFamily: Fonts.PoppinsSemiBold,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  percentBadge: {
    position: 'absolute',
    right: -4,
    bottom: -1,
    minWidth: 24,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: Colors.primaryColor,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  percentText: {
    fontSize: 8,
    lineHeight: 10,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  locationContainer: {
    flex: 1,
    minWidth: 0,
    marginLeft: 8,
    justifyContent: 'center',
  },
  locationLabel: {
    fontSize: 10,
    lineHeight: 13,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
    includeFontPadding: false,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
    gap: 2,
    minWidth: 0,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  locationText: {
    fontSize: 13,
    lineHeight: 17,
    fontFamily: Fonts.PoppinsSemiBold,
    color: '#0F172A',
    flexShrink: 1,
    includeFontPadding: false,
  },
  rightIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    overflow: 'visible',
  },
  notifyBadge: {
    top: 0,
    right: 0,
  },
  choiceRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  choiceBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.46)',
  },
  choiceCard: {
    backgroundColor: '#FBF8F3',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    borderTopWidth: 1,
    borderColor: '#E7D7C3',
  },
  choiceHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D6CBBC',
    marginBottom: 16,
  },
  choiceHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  choiceHeaderText: {
    flex: 1,
  },
  choiceEyebrow: {
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: '#8A6A45',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  choiceTitle: {
    marginTop: 4,
    fontSize: 20,
    lineHeight: 26,
    color: '#1C1917',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  choiceSubtitle: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: '#57534E',
    fontFamily: Fonts.PoppinsRegular,
  },
  choiceClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E7E5E4',
  },
  choiceTrack: {
    marginTop: 16,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E7E0D6',
    overflow: 'hidden',
  },
  choiceFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: Colors.primaryColor,
  },
  choicePrimary: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.primaryColor,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  choiceSecondary: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#E7E0D6',
  },
  choiceIconPrimary: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceIconSecondary: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#E7F3EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceCopy: {
    flex: 1,
    minWidth: 0,
  },
  choicePrimaryTitle: {
    fontSize: 15,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  choicePrimaryHint: {
    marginTop: 2,
    fontSize: 12,
    color: '#D7EBE4',
    fontFamily: Fonts.PoppinsRegular,
  },
  choiceSecondaryTitle: {
    fontSize: 15,
    color: '#1C1917',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  choiceSecondaryHint: {
    marginTop: 2,
    fontSize: 12,
    color: '#78716C',
    fontFamily: Fonts.PoppinsRegular,
  },
  iconHit: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  iconBtn: {
    height: 36,
    width: 36,
    borderRadius: 11,
    backgroundColor: '#F4F7F6',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E8E6',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
