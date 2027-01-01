
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Pressable,
    ScrollView,
    StatusBar,
    Image,
    ActivityIndicator,
    Platform,
    useWindowDimensions,
} from 'react-native';

import ProfileHeader from '../../components/ProfileHeader';
import { Fonts } from '../../common/Fonts';
import { Utils } from '../../common/Utils';
import { getValidAccessToken } from '../../services/APIconfig';
import Header from '../../components/Header';
import { Colors } from '../../common/Colors';
import { Images } from '../../common/Images';
import ScreenShell from '../../components/ScreenShell';
import TablerIcon, { TablerIconName } from '../../components/TablerIcon';
import * as ProfileServices from '../../services/ProfileServices';
import CommonModal from '../../components/LogoutModal';
import { getScreenBottomPadding, SECTION_GAP } from '../../constants/layout';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    isGuestUser,
    isProfileComplete,
    navigateToCompleteDetails,
    promoteToFullUser,
    resolveAccessLikeProfile,
    signOutToChangeNumber,
} from '../../services/guestAuth';
import LinearGradient from 'react-native-linear-gradient';
import { goBackToHomeTab, openHomeStackScreen } from '../../navigation/navigationUtils';
import { clearThrottle, shouldRunThrottled } from '../../utils/fetchThrottle';
import { useLocation } from '../../context/LocationContext';
import {
    getInstalledAppVersion,
    getProfileUpdateState,
    openStoreUrl,
    subscribeAppUpdate,
} from '../../services/appVersionService';

type MenuEntry = {
    id: number;
    title: string;
    icon: TablerIconName;
};

const PROFILE_REFRESH_KEY = 'profile-page-access';

/** Skip setState when a focus refresh returns the same profile. New object identity was retriggering the loader. */
const userSignature = (profile: any) => {
    if (!profile) return '';
    const diseases = Array.isArray(profile.health_diseases)
        ? profile.health_diseases
            .map((item: any) => item?.id ?? item?.name ?? item)
            .join(',')
        : '';
    return [
        profile.id ?? profile.customer_id ?? '',
        profile.first_name ?? '',
        profile.last_name ?? '',
        profile.email ?? '',
        profile.phone_number ?? '',
        profile.profile_picture ?? '',
        profile.result ?? profile.prakriti_type ?? profile.dominant_prakriti ?? '',
        profile.prakriti_progress ?? '',
        diseases,
    ].join('|');
};

const accountMenu: MenuEntry[] = [
    { id: 1, title: 'My Orders', icon: 'receipt' },
    { id: 2, title: 'My Appointments', icon: 'calendar' },
    { id: 10, title: 'My Plans', icon: 'certificate' },
    { id: 14, title: 'My Diets', icon: 'salad-filled' },
    { id: 15, title: 'My Referrals', icon: 'stethoscope' },
    { id: 3, title: 'Medical Records', icon: 'file-medical' },
    { id: 4, title: 'Patient Details', icon: 'users' },
    { id: 5, title: 'Saved Addresses', icon: 'map-pin' },
    { id: 6, title: 'Favourite Doctors', icon: 'heart' },
    { id: 7, title: 'Wishlist', icon: 'heart-filled' },
    { id: 8, title: 'My Rewards', icon: 'trophy' },
    { id: 9, title: 'Cart', icon: 'shopping-cart' },
];

const preferenceMenu: MenuEntry[] = [
    { id: 11, title: 'Payments', icon: 'credit-card' },
    { id: 12, title: 'Settings', icon: 'settings' },
    { id: 14, title: 'Need help?', icon: 'help' },
];

const MenuRow = memo(function MenuRow({
    item,
    isLast,
    onPress,
}: {
    item: MenuEntry;
    isLast?: boolean;
    onPress: (item: MenuEntry) => void;
}) {
    return (
        <Pressable
            style={({ pressed }) => [
                styles.card,
                isLast && styles.cardLast,
                pressed && styles.cardPressed,
            ]}
            onPress={() => onPress(item)}
            android_ripple={{ color: '#E8F3F1' }}
        >
            <View style={[styles.iconContainer, { backgroundColor: '#E8F3F1' }]}>
                <TablerIcon name={item.icon} size={18} color="#1B5E54" />
            </View>
            <Text style={styles.menuTitle}>{item.title}</Text>
            <TablerIcon name="chevron-right" size={18} color="#CBD5E1" />
        </Pressable>
    );
});

const MenuSection = memo(function MenuSection({
    title,
    items,
    onPress,
}: {
    title: string;
    items: MenuEntry[];
    onPress: (item: MenuEntry) => void;
}) {
    return (
        <View style={styles.wrapper}>
            <Text style={styles.sectionTitle}>{title}</Text>
            <View style={styles.menuGroup} collapsable={false}>
                {items.map((item, index) => (
                    <MenuRow
                        key={item.id}
                        item={item}
                        isLast={index === items.length - 1}
                        onPress={onPress}
                    />
                ))}
            </View>
        </View>
    );
});

const ProfilePage = ({ navigation }: any) => {
    const insets = useSafeAreaInsets();
    const { width: windowWidth } = useWindowDimensions();
    const tabClearance = getScreenBottomPadding(insets);
    const { clearLocationSession } = useLocation();
    // Pin 2-col chip width (iOS % + gap overflows the row).
    const lockedChipWidth = Math.floor((windowWidth - 40 - 10) / 2);

    const [logoutVisible, setLogoutVisible] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [appVersion, setAppVersion] = useState('');
    const [showUpdateButton, setShowUpdateButton] = useState(false);
    const [updateStoreUrl, setUpdateStoreUrl] = useState('');
    const [user, setUser] = useState<any>(null);
    /** null = resolving access; avoids flashing wrong UI */
    const [isGuest, setIsGuest] = useState<boolean | null>(null);
    const userRef = useRef(user);
    const isGuestRef = useRef(isGuest);
    userRef.current = user;
    isGuestRef.current = isGuest;

    const applyAccess = useCallback((guest: boolean, nextUser: any) => {
        setIsGuest(prev => (prev === guest ? prev : guest));
        setUser(prev =>
            userSignature(prev) === userSignature(nextUser) ? prev : nextUser,
        );
    }, []);

    useFocusEffect(
        useCallback(() => {
            let cancelled = false;
            let acquiredNetwork = false;
            let finished = false;

            const loadUser = async () => {
                try {
                    const token = await getValidAccessToken();
                    if (cancelled) return;
                    if (!token) {
                        applyAccess(true, null);
                        finished = true;
                        return;
                    }

                    // Paint from storage first so rows are tappable before the network returns
                    const cached = await Utils.getData('_USER_INFO');
                    if (cancelled) return;
                    const guestFlag = await isGuestUser();
                    if (cancelled) return;
                    if (guestFlag && !isProfileComplete(cached)) {
                        applyAccess(true, null);
                    } else if (cached) {
                        applyAccess(false, cached);
                    }

                    const allowNetwork = shouldRunThrottled(PROFILE_REFRESH_KEY, 8_000);
                    acquiredNetwork = allowNetwork;
                    if (!allowNetwork) {
                        finished = true;
                        return;
                    }

                    const { level, profile, isComplete } =
                        await resolveAccessLikeProfile();
                    if (cancelled) return;

                    if (isComplete || level === 'full' || isProfileComplete(profile)) {
                        if (isGuestRef.current !== false) {
                            await promoteToFullUser();
                        }
                        if (cancelled) return;
                        applyAccess(false, profile);
                        finished = true;
                        return;
                    }

                    const guest = level === 'guest' && (await isGuestUser());
                    if (cancelled) return;
                    applyAccess(!!guest, guest ? null : profile);
                    finished = true;
                } catch (error) {
                    console.log('Profile access resolve error:', error);
                    finished = true;
                    if (cancelled) return;
                    const cached = await Utils.getData('_USER_INFO');
                    if (isProfileComplete(cached) || cached?.first_name) {
                        if (isGuestRef.current !== false) {
                            await promoteToFullUser();
                        }
                        if (!cancelled) applyAccess(false, cached);
                    } else if (!userRef.current) {
                        const guest = await isGuestUser();
                        if (!cancelled) applyAccess(!!guest, guest ? null : cached);
                    }
                }
            };

            loadUser();
            return () => {
                cancelled = true;
                // A blur mid-request must not burn the throttle window
                if (acquiredNetwork && !finished) {
                    clearThrottle(PROFILE_REFRESH_KEY);
                }
            };
        }, [applyAccess]),
    );

    const openLogout = useCallback(() => setLogoutVisible(true), []);

    const refreshAppUpdateUi = useCallback(async () => {
        const installed = await getInstalledAppVersion();
        if (installed?.current_version) {
            setAppVersion(installed.current_version);
        }

        const updateState = await getProfileUpdateState();
        setShowUpdateButton(updateState.showUpdateButton);
        setUpdateStoreUrl(String(updateState.pending?.store_url || ''));
    }, []);

    useEffect(() => {
        refreshAppUpdateUi();
        return subscribeAppUpdate(() => {
            refreshAppUpdateUi();
        });
    }, [refreshAppUpdateUi]);

    useFocusEffect(
        useCallback(() => {
            refreshAppUpdateUi();
        }, [refreshAppUpdateUi]),
    );

    const handleProfileUpdate = useCallback(async () => {
        await openStoreUrl(updateStoreUrl);
    }, [updateStoreUrl]);
    const openingRef = useRef(false);

    const openScreen = useCallback(
        (screen: string) => {
            if (openingRef.current) return;
            openingRef.current = true;
            openHomeStackScreen(navigation, screen);
            setTimeout(() => {
                openingRef.current = false;
            }, 450);
        },
        [navigation],
    );

    const handleNavigation = useCallback(
        (item: MenuEntry) => {
            switch (item.title) {
                case 'Patient Details':
                    openScreen('PatientDetails');
                    break;
                case 'My Appointments':
                case 'My Appointments':
                    openScreen('Appointments');
                    break;
                case 'My Orders':
                case 'Order History':
                    openScreen('OrderHistory');
                    break;
                case 'Saved Addresses':
                    openScreen('ManageAdrees');
                    break;
                case 'Medical Records':
                    openScreen('MedicalRecords');
                    break;
                case 'Favourite Doctors':
                    openScreen('FavDoctors');
                    break;
                case 'Wishlist':
                    openScreen('Wishlist');
                    break;
                case 'My Rewards':
                    openScreen('Rewards');
                    break;
                case 'Mentor':
                    openScreen('Mentor');
                    break;
                case 'Cart':
                    openScreen('MyCart');
                    break;
                case 'My Plans':
                    openScreen('MyPlansScreen');
                    break;
                case 'My Diets':
                    openScreen('MyDietsScreen');
                    break;
                case 'My Referrals':
                    openScreen('ReferralsScreen');
                    break;
                case 'Payments':
                    openScreen('PaymentsScreen');
                    break;
                case 'Settings':
                    openScreen('Settings');
                    break;
                // case 'Privacy Center':
                //     openScreen('PrivacyCenter');
                //     break;
                case 'Feedback & Information':
                    openScreen('FeedbackInformation');
                    break;
                case 'Need help?':
                case 'FAQ':
                    openScreen('HelpCenterScreen');
                    break;
                default:
                    break;
            }
        },
        [openScreen],
    );

    const handleLogout = useCallback(async () => {
        if (loggingOut) return;
        setLoggingOut(true);
        try {
            await signOutToChangeNumber(navigation, { clearLocationSession });
        } finally {
            setLoggingOut(false);
            setLogoutVisible(false);
        }
    }, [navigation, clearLocationSession, loggingOut]);

    const refreshUser = useCallback(async () => {
        try {
            const res: any = await ProfileServices.user_profile();
            if (res?.status === 200 || res?.success) {
                const next = res?.data ?? res;
                if (next) {
                    applyAccess(false, next);
                    await Utils.storeData('_USER_INFO', next);
                }
                return;
            }
        } catch {
            // fall through to cache
        }
        const info = await Utils.getData('_USER_INFO');
        if (info) applyAccess(false, info);
    }, [applyAccess]);

    if (isGuest === null) {
        return (
            <View
                style={{
                    flex: 1,
                    justifyContent: 'center',
                    alignItems: 'center',
                    backgroundColor: Colors.background,
                }}
            >
                <ActivityIndicator size="small" color={Colors.primaryColor} />
            </View>
        );
    }

    if (isGuest) {
        const unlockSteps = [
            {
                id: 'profile',
                icon: 'user' as TablerIconName,
                title: 'Your profile',
                subtitle: 'Name, DOB & essentials',
            },
            {
                id: 'prakriti',
                icon: 'ingredient' as TablerIconName,
                title: 'Prakriti assessment',
                subtitle: 'Personalised wellness map',
            },
        ];

        const lockedPreviews = [
            { icon: 'calendar' as TablerIconName, label: 'Appointments' },
            { icon: 'receipt' as TablerIconName, label: 'Orders' },
            { icon: 'heart' as TablerIconName, label: 'Wishlist' },
            { icon: 'map-pin' as TablerIconName, label: 'Addresses' },
        ];

        const topPad = Math.max(insets.top, Platform.OS === 'ios' ? 44 : 0) + 12;

        return (
            <>
                <StatusBar
                    barStyle="light-content"
                    backgroundColor="#0B3D32"
                    translucent={Platform.OS === 'android'}
                />
                <View style={styles.guestRoot}>
                    <ScrollView
                        style={styles.guestScrollView}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                        removeClippedSubviews={false}
                        bounces={false}
                        alwaysBounceHorizontal={false}
                        contentInsetAdjustmentBehavior="never"
                        automaticallyAdjustContentInsets={false}
                        contentInset={{ top: 0, left: 0, right: 0, bottom: 0 }}
                        contentContainerStyle={[
                            styles.guestScroll,
                            { paddingBottom: tabClearance + 28 },
                        ]}
                    >
                        {/*
                          iOS clips children when LinearGradient has overflow+radius.
                          Clip on a plain View; keep gradient full-bleed under status bar.
                        */}
                        <View style={styles.guestHeroClip}>
                            <LinearGradient
                                colors={['#0B3D32', '#0D614E', '#1A7A62']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.guestHeroBand}
                            >
                                <View style={styles.guestHeroOrnament} pointerEvents="none" />
                                <View style={styles.guestHeroOrnamentSoft} pointerEvents="none" />

                                <View style={[styles.guestHeroInner, { paddingTop: topPad }]}>
                                    <View style={styles.guestTopRow}>
                                        <View style={styles.guestBrandCol}>
                                            <Text style={styles.guestBrand} numberOfLines={1}>
                                                AYURMUNI
                                            </Text>
                                            <Text style={styles.guestTopLabel} numberOfLines={1}>
                                                Guest session
                                            </Text>
                                        </View>
                                        <View style={styles.guestLivePill}>
                                            <View style={styles.guestLiveDot} />
                                            <Text style={styles.guestLiveText} numberOfLines={1}>
                                                Browsing
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.guestMonogramWrap}>
                                        <View style={styles.guestMonogramRing}>
                                            <View style={styles.guestMonogramInner}>
                                                <Image
                                                    source={Images.FinalLogo}
                                                    style={styles.guestLogo}
                                                    resizeMode="contain"
                                                />
                                            </View>
                                        </View>
                                    </View>

                                    <Text style={styles.guestHeroHeadline}>
                                        Your wellness{'\n'}space awaits
                                    </Text>
                                    <Text style={styles.guestHeroCopy}>
                                        Explore the app freely. Unlock your private account —
                                        appointments, orders, and preferences — with a short setup.
                                    </Text>
                                </View>
                            </LinearGradient>
                        </View>

                        <View style={styles.guestBody}>
                            <View style={styles.guestUnlockCard}>
                                <Text style={styles.guestUnlockEyebrow}>UNLOCK FULL ACCESS</Text>
                                <Text style={styles.guestUnlockTitle}>
                                    Two quiet steps. Full Ayurmuni.
                                </Text>

                                {unlockSteps.map((step, index) => (
                                    <View
                                        key={step.id}
                                        style={[
                                            styles.guestStepRow,
                                            index < unlockSteps.length - 1 &&
                                            styles.guestStepDivider,
                                        ]}
                                    >
                                        <View style={styles.guestStepIcon}>
                                            <TablerIcon
                                                name={step.icon}
                                                size={18}
                                                color={Colors.primaryColor}
                                            />
                                        </View>
                                        <View style={styles.guestStepCopy}>
                                            <Text style={styles.guestStepTitle}>{step.title}</Text>
                                            <Text style={styles.guestStepSub}>{step.subtitle}</Text>
                                        </View>
                                        <Text style={styles.guestStepIndex}>0{index + 1}</Text>
                                    </View>
                                ))}

                                <Pressable
                                    style={styles.guestCta}
                                    onPress={() =>
                                        navigateToCompleteDetails(
                                            'Complete your profile and prakriti assessment to continue.',
                                        )
                                    }
                                >
                                    <LinearGradient
                                        colors={['#0D614E', '#14876A']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.guestCtaGradient}
                                    >
                                        <Text style={styles.guestCtaText}>Complete details</Text>
                                        <TablerIcon name="arrow-right" size={18} color="#FFFFFF" />
                                    </LinearGradient>
                                </Pressable>
                            </View>

                            <Text style={styles.guestLockedLabel}>Waiting behind the lock</Text>
                            <View style={styles.guestLockedRow}>
                                {lockedPreviews.map(item => (
                                    <View
                                        key={item.label}
                                        style={[
                                            styles.guestLockedChip,
                                            { width: lockedChipWidth },
                                        ]}
                                    >
                                        <View style={styles.guestLockedIcon}>
                                            <TablerIcon
                                                name={item.icon}
                                                size={16}
                                                color="#8AA399"
                                            />
                                        </View>
                                        <Text
                                            style={styles.guestLockedChipText}
                                            numberOfLines={1}
                                        >
                                            {item.label}
                                        </Text>
                                        <TablerIcon name="lock" size={12} color="#B7C4BE" />
                                    </View>
                                ))}
                            </View>

                            <Pressable style={styles.guestExitBtn} onPress={openLogout}>
                                <TablerIcon name="logout" size={16} color="#8B6B6B" />
                                <Text style={styles.guestExitText}>
                                    Sign out of guest session
                                </Text>
                            </Pressable>
                        </View>
                    </ScrollView>
                </View>

                {logoutVisible && (
                    <CommonModal
                        visible={logoutVisible}
                        icon="👋"
                        title="Logout"
                        subtitle="Are you sure you want to logout from Ayurmuni?"
                        cancelText="No"
                        confirmText="Yes, Logout"
                        loading={loggingOut}
                        onClose={() => {
                            if (loggingOut) return;
                            setLogoutVisible(false);
                        }}
                        onConfirm={handleLogout}
                    />
                )}
            </>
        );
    }

    const firstName = String(user?.first_name || '').trim();
    const profileGreeting = firstName ? `Hi, ${firstName}!` : 'Hi there!';

    return (
        <>
            <ScreenShell contentStyle={styles.shellContent}>
                <Header
                    title={profileGreeting}
                    subtitle="Your healthcare journey, personalized"
                    onBack={() => goBackToHomeTab(navigation)}
                />

                <ScrollView
                    style={styles.scrollArea}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={[
                        styles.scrollContent,
                        { paddingBottom: tabClearance },
                    ]}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag"
                    removeClippedSubviews={false}
                    nestedScrollEnabled={false}
                >

                    <ProfileHeader
                        user={user}
                        navigation={navigation}
                        onUserUpdated={refreshUser}
                    />

                    <MenuSection
                        title="My Care"
                        items={accountMenu}
                        onPress={handleNavigation}
                    />

                    <MenuSection
                        title="Preferences"
                        items={preferenceMenu}
                        onPress={handleNavigation}
                    />

                    <Pressable
                        style={({ pressed }) => [
                            styles.logoutBtn,
                            pressed && styles.logoutBtnPressed,
                        ]}
                        onPress={openLogout}
                    >
                        <TablerIcon name="logout" size={18} color={Colors.errorColor} />
                        <Text style={styles.logoutText}>Logout</Text>
                    </Pressable>

                    {showUpdateButton && (
                        <Pressable
                            style={({ pressed }) => [
                                styles.updateBtn,
                                pressed && styles.updateBtnPressed,
                            ]}
                            onPress={handleProfileUpdate}
                        >
                            <TablerIcon name="download" size={18} color={Colors.primaryColor} />
                            <Text style={styles.updateText}>Update App</Text>
                        </Pressable>
                    )}

                    <Text style={styles.version}>
                        {appVersion ? `APP VERSION ${appVersion}` : 'APP VERSION'}
                    </Text>
                </ScrollView>
            </ScreenShell>

            {logoutVisible && (
                <CommonModal
                    visible={logoutVisible}
                    icon="👋"
                    title="Logout"
                    subtitle="Are you sure you want to logout from Ayurmuni?"
                    cancelText="No"
                    confirmText="Yes, Logout"
                    loading={loggingOut}
                    onClose={() => {
                        if (loggingOut) return;
                        setLogoutVisible(false);
                    }}
                    onConfirm={handleLogout}
                />
            )}
        </>
    );
};

export default ProfilePage;

const styles = StyleSheet.create({
    shellContent: {
        flex: 1,
        paddingTop: 0,
    },
    scrollArea: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        paddingTop: 4,
    },
    guestRoot: {
        flex: 1,
        backgroundColor: '#F4F1EA',
        overflow: 'hidden',
    },
    guestScrollView: {
        flex: 1,
        width: '100%',
    },
    guestScroll: {
        flexGrow: 1,
        width: '100%',
    },
    guestHeroClip: {
        width: '100%',
        alignSelf: 'stretch',
        overflow: 'hidden',
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    guestHeroBand: {
        width: '100%',
        alignSelf: 'stretch',
    },
    guestHeroInner: {
        width: '100%',
        paddingHorizontal: 24,
        paddingBottom: 36,
    },
    guestHeroOrnament: {
        position: 'absolute',
        width: 220,
        height: 220,
        borderRadius: 110,
        backgroundColor: 'rgba(232,199,123,0.12)',
        top: -60,
        right: -40,
    },
    guestHeroOrnamentSoft: {
        position: 'absolute',
        width: 160,
        height: 160,
        borderRadius: 80,
        backgroundColor: 'rgba(255,255,255,0.06)',
        bottom: 20,
        left: -50,
    },
    guestTopRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 28,
        gap: 12,
        width: '100%',
    },
    guestBrandCol: {
        flex: 1,
        minWidth: 0,
        flexShrink: 1,
        paddingRight: 4,
    },
    guestBrand: {
        fontSize: 11,
        letterSpacing: 2.5,
        color: 'rgba(232,199,123,0.95)',
        fontFamily: Fonts.PoppinsSemiBold,
        paddingRight: 4,
    },
    guestTopLabel: {
        marginTop: 4,
        fontSize: 13,
        color: 'rgba(255,255,255,0.72)',
        fontFamily: Fonts.PoppinsRegular,
    },
    guestLivePill: {
        flexGrow: 0,
        flexShrink: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.12)',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.16)',
    },
    guestLiveDot: {
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: '#E8C77B',
    },
    guestLiveText: {
        fontSize: 11,
        color: '#F7F3EA',
        fontFamily: Fonts.PoppinsMedium,
    },
    guestMonogramWrap: {
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    guestMonogramRing: {
        width: 84,
        height: 84,
        borderRadius: 42,
        padding: 2,
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
        backgroundColor: '#C9A227',
        overflow: 'hidden',
    },
    guestMonogramInner: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#0B3D32',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(232,199,123,0.35)',
        overflow: 'hidden',
    },
    guestLogo: {
        width: 52,
        height: 52,
    },
    guestHeroHeadline: {
        fontSize: 30,
        lineHeight: 38,
        color: '#FFFFFF',
        fontFamily: Fonts.PoppinsSemiBold,
        textAlign: 'center',
    },
    guestHeroCopy: {
        marginTop: 12,
        fontSize: 14,
        lineHeight: 22,
        color: 'rgba(247,243,234,0.82)',
        fontFamily: Fonts.PoppinsRegular,
        textAlign: 'center',
        paddingHorizontal: 8,
    },
    guestBody: {
        width: '100%',
        paddingHorizontal: 20,
        marginTop: -18,
    },
    guestUnlockCard: {
        backgroundColor: '#FFFcf7',
        borderRadius: 24,
        padding: 20,
        borderWidth: 1,
        borderColor: 'rgba(13,97,78,0.08)',
        shadowColor: '#0B3D32',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 6,
    },
    guestUnlockEyebrow: {
        fontSize: 11,
        letterSpacing: 1.4,
        color: Colors.primaryColor,
        fontFamily: Fonts.PoppinsSemiBold,
    },
    guestUnlockTitle: {
        marginTop: 6,
        marginBottom: 18,
        fontSize: 20,
        lineHeight: 28,
        color: '#14231F',
        fontFamily: Fonts.PoppinsSemiBold,
    },
    guestStepRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        gap: 12,
    },
    guestStepDivider: {
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(13,97,78,0.08)',
    },
    guestStepIcon: {
        width: 40,
        height: 40,
        borderRadius: 14,
        backgroundColor: '#E8F3EF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    guestStepCopy: {
        flex: 1,
        minWidth: 0,
    },
    guestStepTitle: {
        fontSize: 14,
        color: '#1A2E28',
        fontFamily: Fonts.PoppinsSemiBold,
    },
    guestStepSub: {
        marginTop: 2,
        fontSize: 12,
        color: '#6B7C76',
        fontFamily: Fonts.PoppinsRegular,
    },
    guestStepIndex: {
        fontSize: 12,
        color: '#C9A227',
        fontFamily: Fonts.PoppinsSemiBold,
        letterSpacing: 1,
    },
    guestCta: {
        marginTop: 18,
        borderRadius: 16,
        overflow: 'hidden',
    },
    guestCtaGradient: {
        minHeight: 54,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingHorizontal: 18,
    },
    guestCtaText: {
        fontSize: 15,
        color: '#FFFFFF',
        fontFamily: Fonts.PoppinsSemiBold,
    },
    guestLockedLabel: {
        marginTop: 28,
        marginBottom: 12,
        fontSize: 12,
        letterSpacing: 1.2,
        color: '#8AA399',
        fontFamily: Fonts.PoppinsSemiBold,
        textAlign: 'center',
    },
    guestLockedRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        rowGap: 10,
    },
    guestLockedChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(255,252,247,0.9)',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: 'rgba(13,97,78,0.07)',
    },
    guestLockedIcon: {
        width: 30,
        height: 30,
        borderRadius: 10,
        backgroundColor: '#Eef3F0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    guestLockedChipText: {
        flex: 1,
        minWidth: 0,
        fontSize: 12,
        color: '#6B7C76',
        fontFamily: Fonts.PoppinsMedium,
    },
    guestExitBtn: {
        marginTop: 28,
        marginBottom: 12,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    guestExitText: {
        fontSize: 13,
        color: '#8B6B6B',
        fontFamily: Fonts.PoppinsMedium,
    },
    wrapper: {
        marginTop: 12,
    },
    sectionTitle: {
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        marginBottom: 6,
        color: '#64748B',
        letterSpacing: 0.3,
        textTransform: 'uppercase',
    },
    menuGroup: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        overflow: 'hidden',
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#F1F5F9',
    },
    cardLast: {
        borderBottomWidth: 0,
    },
    cardPressed: {
        backgroundColor: '#F4F8F7',
    },
    cardLocked: {
        backgroundColor: '#FAFAFA',
    },
    iconContainer: {
        width: 36,
        height: 36,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    menuTitle: {
        flex: 1,
        fontSize: 14,
        color: Colors.textColor,
        fontFamily: Fonts.PoppinsMedium,
    },
    menuTitleLocked: {
        color: '#94A3B8',
    },
    lockPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 20,
    },
    lockText: {
        fontSize: 11,
        color: '#64748B',
        fontFamily: Fonts.PoppinsMedium,
    },
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginTop: 12,
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FFCECE',
    },
    logoutBtnPressed: {
        backgroundColor: '#FDE8E8',
    },
    logoutText: {
        fontSize: 14,
        color: Colors.errorColor,
        fontFamily: Fonts.PoppinsMedium,
    },
    updateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginTop: 10,
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: '#F3FAF7',
        borderWidth: 1,
        borderColor: '#CDEADF',
    },
    updateBtnPressed: {
        backgroundColor: '#E7F5F0',
    },
    updateText: {
        fontSize: 14,
        color: Colors.primaryColor,
        fontFamily: Fonts.PoppinsMedium,
    },
    version: {
        textAlign: 'center',
        fontFamily: Fonts.PoppinsMedium,
        fontSize: 12,
        marginTop: 8,
        paddingVertical: 4,
        color: '#A1A1AA',
    },
    guestHero: {
        marginTop: SECTION_GAP,
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 22,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#0D614E',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 16,
        elevation: 4,
    },
    guestHeroTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    guestAvatar: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: '#E8F3F1',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#C6E7DF',
    },
    guestBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#E8F3F1',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },
    guestBadgeText: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0D614E',
    },
    guestHeroTitle: {
        fontSize: 22,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        marginBottom: 8,
    },
    guestHeroSubtitle: {
        fontSize: 14,
        lineHeight: 22,
        fontFamily: Fonts.PoppinsRegular,
        color: '#64748B',
        marginBottom: 14,
    },
    guestPerks: {
        marginBottom: 18,
        gap: 8,
    },
    perkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    perkText: {
        fontSize: 13,
        fontFamily: Fonts.PoppinsMedium,
        color: '#334155',
    },
    exitGuestBtn: {
        marginTop: 14,
        paddingVertical: 10,
        alignItems: 'center',
    },
    exitGuestText: {
        fontSize: 14,
        color: '#64748B',
        fontFamily: Fonts.PoppinsMedium,
    },
    exploreSection: {
        marginTop: SECTION_GAP,
    },
    exploreTitle: {
        fontSize: 18,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#111',
        marginBottom: 12,
    },
    exploreGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        justifyContent: 'space-between',
    },
    exploreCard: {
        width: '31%',
        minWidth: 100,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 12,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        alignItems: 'center',
    },
    exploreIconWrap: {
        width: 44,
        height: 44,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 8,
    },
    exploreCardTitle: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        textAlign: 'center',
    },
    exploreCardSub: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsRegular,
        color: '#94A3B8',
        textAlign: 'center',
        marginTop: 2,
    },
});