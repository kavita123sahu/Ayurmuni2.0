import React, { memo, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    StatusBar,
    RefreshControl,
    Linking,
    Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';

import { Colors } from '../../common/Colors';
import { Fonts } from '../../common/Fonts';
import { getDoctorSlots } from '../../services/ConsultServce';
import * as _CONSULT_SERVICES from '../../services/ConsultServce';
import { formatAppointmentTimeLabel } from '../../utils/appointmentUtils';
import {
    isSlotBookable,
    withSlotDate,
} from '../../utils/slotAvailabilityUtils';
import { getReviewsAll } from '../../services/ProductServices';
import AppHeader from '../../components/AppHeader';
import ReviewSection from '../../components/ReviewSecton';
import { requireAuth } from '../../services/guestAuth';
import { showSuccessToast } from '../../config/Key';
import TablerIcon, { TablerIconName } from '../../components/TablerIcon';
import { RupeeAmount } from '../../utils/currencyUtils';
import {
    getDoctorId,
    getDoctorFavoriteState,
    getFavoriteStateFromToggleResponse,
    getDoctorDisplayName,
    getDoctorRating,
    formatDoctorExperience,
    resolveDoctorProfileImageUri,
    resolveConsultationFee,
    resolveFollowupRemaining,
    isDietitian,
    isDoctorAvailable,
} from '../../utils/doctorUtils';
import DietitianBadge from '../../components/DietitianBadge';
import { logMetaViewContent } from '../../utils/metaEvents';
import DoctorAvatar from '../../components/DoctorAvatar';
import { handleShareAction } from '../../hooks/DownloadFuction';
import {
    getDoctorShareMessage,
    getDoctorShareUrl,
} from '../../utils/shareMessage';

/* -------------------------------------------------------------------------- */
/*                                   HELPERS                                  */
/* -------------------------------------------------------------------------- */

const MODE_META: Record<
    string,
    { label: string; icon: TablerIconName; bg: string; color: string }
> = {
    video: {
        label: 'Video',
        icon: 'video',
        bg: '#E0F2FE',
        color: '#0369A1',
    },
    chat: {
        label: 'Chat',
        icon: 'message',
        bg: '#F3E8FF',
        color: '#7E22CE',
    },
    audio: {
        label: 'Audio',
        icon: 'phone',
        bg: '#ECFDF5',
        color: '#047857',
    },
    voice: {
        label: 'Audio',
        icon: 'phone',
        bg: '#ECFDF5',
        color: '#047857',
    },
    in_person: {
        label: 'Clinic',
        icon: 'building',
        bg: '#FEF3C7',
        color: '#B45309',
    },
    clinic: {
        label: 'Clinic',
        icon: 'building',
        bg: '#FEF3C7',
        color: '#B45309',
    },
};

const formatEarliestDate = (value?: string | null) => {
    if (!value) return '';
    const raw = String(value).trim();
    const keyMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const d = keyMatch
        ? new Date(Number(keyMatch[1]), Number(keyMatch[2]) - 1, Number(keyMatch[3]))
        : new Date(raw);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
};

const toLocalDateKey = (date = new Date()) => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const toDateKey = (value?: string | null) => {
    if (!value) return '';
    const raw = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    return toLocalDateKey(d);
};

const shiftDateKey = (key: string, days: number) => {
    const [year, month, day] = key.split('-').map(Number);
    return toLocalDateKey(new Date(year, month - 1, day + days));
};

const NEXT_DATE_LOOKAHEAD_DAYS = 45;
const NEXT_DATE_BATCH = 5;

const dateHasBookableSlots = async (id: string, date: string) => {
    try {
        const res = await getDoctorSlots({ id, date });
        const slots = (res?.data?.slots || []).map((slot: any) =>
            withSlotDate(slot, date),
        );
        return slots.some((slot: any) => isSlotBookable(slot));
    } catch {
        return false;
    }
};

const findNextAvailableDateKey = async (
    id: string,
    todayKey: string,
    preferredKey?: string,
) => {
    if (preferredKey && preferredKey > todayKey) {
        if (await dateHasBookableSlots(id, preferredKey)) return preferredKey;
    }

    for (let offset = 1; offset <= NEXT_DATE_LOOKAHEAD_DAYS; offset += NEXT_DATE_BATCH) {
        const dates: string[] = [];
        for (
            let i = 0;
            i < NEXT_DATE_BATCH && offset + i <= NEXT_DATE_LOOKAHEAD_DAYS;
            i += 1
        ) {
            const date = shiftDateKey(todayKey, offset + i);
            if (date !== preferredKey) dates.push(date);
        }
        const results = await Promise.all(
            dates.map(async date => ((await dateHasBookableSlots(id, date)) ? date : '')),
        );
        const found = results.find(Boolean);
        if (found) return found;
    }
    return '';
};

const formatPreviewSlotTime = (slot: any) =>
    formatAppointmentTimeLabel(slot?.start_time || slot?.displayTime) ||
    String(slot?.start_time || slot?.displayTime || '').trim();

const toLabelList = (value: any): string[] => {
    if (value == null || value === '') return [];
    if (Array.isArray(value)) {
        return value
            .map(item => {
                if (typeof item === 'string') return item.trim();
                if (item?.name) return String(item.name).trim();
                if (item?.title) return String(item.title).trim();
                if (item?.label) return String(item.label).trim();
                return '';
            })
            .filter(Boolean);
    }
    if (typeof value === 'string') {
        return value
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
    }
    return [];
};

const resolveDoctorSpecializations = (doctor: any): string[] => {
    const candidates = [
        doctor?.doctor_specialization,
        doctor?.specializations,
        doctor?.specialization,
        doctor?.specialization_name,
        doctor?.speciality,
        doctor?.specialty,
    ];
    for (const c of candidates) {
        const list = toLabelList(c);
        if (list.length) return list;
    }
    return [];
};

const resolveDoctorHealthDiseases = (doctor: any): string[] =>
    toLabelList(doctor?.health_diseases);

const resolveConsultationModes = (doctor: any): string[] => {
    const raw =
        doctor?.consultation_modes ||
        doctor?.consultation_mode ||
        doctor?.modes ||
        [];
    if (Array.isArray(raw)) {
        return raw.map(m => String(m).toLowerCase().trim()).filter(Boolean);
    }
    if (typeof raw === 'string') {
        return raw
            .split(',')
            .map(s => s.toLowerCase().trim())
            .filter(Boolean);
    }
    return [];
};

const resolveLanguages = (doctor: any): string[] => {
    const list = toLabelList(
        doctor?.languages_spoken ||
        doctor?.preferred_languages ||
        doctor?.languages ||
        doctor?.language,
    );
    return list;
};

/* -------------------------------------------------------------------------- */
/*                              REUSABLE COMPONENTS                           */
/* -------------------------------------------------------------------------- */

const ConditionGrid = memo(({ items }: { items: string[] }) => {
    if (!items?.length) return null;
    return (
        <View style={styles.conditionGrid}>
            {items.map((item, index) => (
                <View key={`${item}-${index}`} style={styles.conditionSlot}>
                    <View style={styles.conditionCell}>
                        <View style={styles.conditionDot} />
                        <Text style={styles.conditionText} numberOfLines={2}>
                            {item}
                        </Text>
                    </View>
                </View>
            ))}
        </View>
    );
});

const ChipRow = memo(
    ({
        items,
        tone = 'green',
    }: {
        items: string[];
        tone?: 'green' | 'amber' | 'blue' | 'slate';
    }) => {
        if (!items?.length) return null;
        const toneStyle =
            tone === 'amber'
                ? styles.tagAmber
                : tone === 'blue'
                    ? styles.tagBlue
                    : tone === 'slate'
                        ? styles.tagSlate
                        : styles.tagGreen;
        const textStyle =
            tone === 'amber'
                ? styles.tagAmberText
                : tone === 'blue'
                    ? styles.tagBlueText
                    : tone === 'slate'
                        ? styles.tagSlateText
                        : styles.tagGreenText;

        return (
            <View style={styles.tagsWrapper}>
                {items.map((item, index) => (
                    <View key={`${item}-${index}`} style={[styles.tag, toneStyle]}>
                        <Text style={[styles.tagText, textStyle]}>{item}</Text>
                    </View>
                ))}
            </View>
        );
    },
);

/* -------------------------------------------------------------------------- */
/*                                MAIN SCREEN                                 */
/* -------------------------------------------------------------------------- */

const DoctorProfile = ({ navigation, route }: any) => {
    const rawDoctorParam =
        route?.params?.doctorData ??
        route?.params?.doctor ??
        route?.params?.doctorId ??
        route?.params?.id;

    const doctorData = useMemo(() => {
        if (rawDoctorParam == null || rawDoctorParam === '') return null;
        if (typeof rawDoctorParam === 'string' || typeof rawDoctorParam === 'number') {
            const id = String(rawDoctorParam).trim();
            return id ? { id, doctor_id: id } : null;
        }
        if (typeof rawDoctorParam === 'object') {
            const id = String(
                rawDoctorParam.id ??
                rawDoctorParam.doctor_id ??
                rawDoctorParam.doctorId ??
                '',
            ).trim();
            if (!id && !rawDoctorParam.full_name && !rawDoctorParam.doctor_name) {
                return rawDoctorParam;
            }
            return {
                ...rawDoctorParam,
                id: id || rawDoctorParam.id,
                doctor_id:
                    rawDoctorParam.doctor_id ||
                    rawDoctorParam.doctorId ||
                    id ||
                    rawDoctorParam.id,
            };
        }
        return null;
    }, [rawDoctorParam]);

    const insets = useSafeAreaInsets();
    const footerBottomPad = Math.max(insets.bottom, 8);

    const [refreshing, setRefreshing] = useState(false);
    const [showFullAbout, setShowFullAbout] = useState(false);
    const [isFavourite, setIsFavourite] = useState(
        getDoctorFavoriteState(doctorData),
    );
    const [showAllConditions, setShowAllConditions] = useState(false);

    const [doctorDetails, setDoctorDetails] = useState<any>(null);
    const [patientReviews, setPatientReviews] = useState<any[] | null>(null);
    const [todaySlots, setTodaySlots] = useState<any[]>([]);
    const [slotsPreviewReady, setSlotsPreviewReady] = useState(false);
    const [nextAvailableDateKey, setNextAvailableDateKey] = useState('');

    const doctor = useMemo(
        () => ({
            ...(doctorData && typeof doctorData === 'object' ? doctorData : {}),
            ...doctorDetails,
        }),
        [doctorData, doctorDetails],
    );

    const doctorName = useMemo(() => getDoctorDisplayName(doctor), [doctor]);
    const dietitian = useMemo(
        () => isDietitian(doctor) || isDietitian(rawDoctorParam),
        [doctor, rawDoctorParam],
    );
    const ratingValue = useMemo(() => getDoctorRating(doctor), [doctor]);
    const profileImageUri = useMemo(
        () => resolveDoctorProfileImageUri(doctor),
        [doctor],
    );

    const experienceLabel = useMemo(() => {
        const raw =
            doctor?.experience_display ||
            doctor?.experience_years ||
            doctor?.experience ||
            0;
        return formatDoctorExperience(raw);
    }, [doctor]);

    const reviewCount = useMemo(
        () => Number(doctor?.total_reviews || patientReviews?.length || 0),
        [doctor?.total_reviews, patientReviews],
    );

    const qualification = useMemo(
        () =>
            String(
                doctor?.qualification ||
                doctor?.designation ||
                doctor?.degree ||
                '',
            ).trim(),
        [doctor],
    );

    const locationLabel = useMemo(() => {
        const city = String(doctor?.city || '').trim();
        const state = String(doctor?.state || '').trim();
        if (city && state) return `${city}, ${state}`;
        return state || '';
    }, [doctor]);

    const isVerified = Boolean(doctor?.is_verified);
    const hasAvailability = Boolean(doctor?.has_availability);
    const slotsCount = Number(doctor?.available_slots_count || 0);
    const canBook = isDoctorAvailable(doctor);
    const nextAvailableDateLabel = formatEarliestDate(
        nextAvailableDateKey ||
            (slotsPreviewReady && todaySlots.length === 0
                ? doctor?.earliest_available_date
                : ''),
    );
    const showNextAvailableDate =
        slotsPreviewReady &&
        todaySlots.length === 0 &&
        Boolean(nextAvailableDateLabel) &&
        toDateKey(nextAvailableDateKey || doctor?.earliest_available_date) >
            toLocalDateKey();

    const consultationModes = useMemo(
        () => resolveConsultationModes(doctor),
        [doctor],
    );
    const languages = useMemo(() => resolveLanguages(doctor), [doctor]);
    const specializations = useMemo(
        () => resolveDoctorSpecializations(doctor),
        [doctor],
    );
    const healthDiseases = useMemo(
        () => resolveDoctorHealthDiseases(doctor),
        [doctor],
    );

    const visibleConditions = showAllConditions
        ? healthDiseases
        : healthDiseases.slice(0, 2);
    const hiddenConditions = Math.max(0, healthDiseases.length - 2);

    const consultFee = resolveConsultationFee(doctor);
    const followupFee = doctor?.followup_fee ?? doctor?.follow_up_fee;
    const followupRemaining = resolveFollowupRemaining(doctor);

    const aboutText = useMemo(
        () =>
            String(doctor?.bio || doctor?.about || doctor?.description || '')
                .replace(/\r\n/g, '\n')
                .trim(),
        [doctor?.bio, doctor?.about, doctor?.description],
    );
    const shouldTruncate = aboutText.length > 160;
    const truncatedAbout = useMemo(() => {
        if (!shouldTruncate || showFullAbout) return aboutText;
        const cut = aboutText.slice(0, 150);
        const lastSpace = cut.lastIndexOf(' ');
        return (lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trimEnd();
    }, [aboutText, shouldTruncate, showFullAbout]);

    const reviews = useMemo(() => {
        if (patientReviews !== null) return patientReviews;
        if (Array.isArray(doctor?.reviews)) return doctor.reviews;
        return [];
    }, [patientReviews, doctor?.reviews]);

    const pickDoctorField = useCallback(
        (...keys: string[]) => {
            for (const key of keys) {
                const value = doctor?.[key];
                if (value == null) continue;
                if (typeof value === 'string' && value.trim()) return value.trim();
                if (typeof value === 'number' && Number.isFinite(value)) {
                    return String(value);
                }
            }
            return '';
        },
        [doctor],
    );

    const socialAccounts = useMemo(() => {
        const social =
            doctor?.social_media ||
            doctor?.social_links ||
            doctor?.social ||
            doctor?.socials ||
            {};

        const entries: {
            label: string;
            url: string;
            bg: string
            icon: 'facebook' | 'instagram' | 'twitter' | 'linkedin';
        }[] = [
                {
                    label: 'Facebook',
                    icon: 'facebook',
                    bg: '#1877F2',
                    url:
                        pickDoctorField('facebook', 'facebook_url') ||
                        String(social?.facebook || social?.fb || ''),
                },
                {
                    label: 'Instagram',
                    icon: 'instagram',

                    bg: '#E4405F',
                    url:
                        pickDoctorField('instagram', 'instagram_url') ||
                        String(social?.instagram || social?.ig || ''),
                },
                {
                    label: 'X',
                    icon: 'twitter',
                    bg: '#1DA1F2',
                    url:
                        pickDoctorField('twitter', 'twitter_url', 'x_url') ||
                        String(social?.twitter || social?.x || ''),
                },
                {
                    label: 'LinkedIn',
                    icon: 'linkedin',
                    bg: '#0A66C2',
                    url:
                        pickDoctorField('linkedin', 'linkedin_url') ||
                        String(social?.linkedin || ''),
                },
            ];
        return entries.filter(item => String(item.url || '').trim());
    }, [doctor, pickDoctorField]);

    const getDoctorDetails = useCallback(async () => {
        const id =
            getDoctorId(doctorData) || doctorData?.id || doctorData?.doctor_id;
        if (!id) return;
        try {
            const res = await getDoctorSlots({ id: String(id) });
            if (res?.data) {
                setDoctorDetails(res?.data);
            } else if (res?.success === false) {
                showSuccessToast(res?.message || 'Doctor not found', 'error');
            }
        } catch (error) {
            console.log('DOCTOR DETAILS ERROR =>', error);
        }
    }, [doctorData]);

    const fetchAvailabilityPreview = useCallback(async () => {
        const id =
            getDoctorId(doctorData) || doctorData?.id || doctorData?.doctor_id;
        if (!id) return;
        const todayKey = toLocalDateKey();
        setSlotsPreviewReady(false);
        setNextAvailableDateKey('');
        try {
            const res = await getDoctorSlots({
                id: String(id),
                date: todayKey,
            });
            const slots = (res?.data?.slots || []).map((slot: any) =>
                withSlotDate(slot, todayKey),
            );
            const bookableToday = slots.filter((slot: any) => isSlotBookable(slot));
            setTodaySlots(bookableToday);
            if (bookableToday.length === 0) {
                const preferredKey = toDateKey(
                    res?.data?.earliest_available_date ||
                        doctorData?.earliest_available_date,
                );
                const nextKey = await findNextAvailableDateKey(
                    String(id),
                    todayKey,
                    preferredKey,
                );
                setNextAvailableDateKey(nextKey);
            }
        } catch (error) {
            console.log('DOCTOR AVAILABILITY PREVIEW ERROR =>', error);
            setTodaySlots([]);
            setNextAvailableDateKey('');
        } finally {
            setSlotsPreviewReady(true);
        }
    }, [doctorData]);

    const fetchDoctorReviews = useCallback(async () => {
        const id =
            getDoctorId(doctorData) || doctorData?.id || doctorData?.doctor_id;
        if (!id) return;
        try {
            const res = await getReviewsAll({
                entity_type: 'doctor',
                doctor_id: String(id),
            });
            const list =
                res?.data?.results ||
                res?.data?.reviews ||
                res?.data ||
                [];
            setPatientReviews(Array.isArray(list) ? list : []);
        } catch (error) {
            console.log('DOCTOR REVIEWS ERROR =>', error);
        }
    }, [doctorData]);

    useEffect(() => {
        const id =
            getDoctorId(doctorData) || doctorData?.id || doctorData?.doctor_id;
        if (id) {
            getDoctorDetails();
            fetchDoctorReviews();
            fetchAvailabilityPreview();
        }
    }, [doctorData, getDoctorDetails, fetchDoctorReviews, fetchAvailabilityPreview]);

    const doctorViewTrackedRef = useRef('');
    useEffect(() => {
        const id = String(
            getDoctorId(doctor) || doctor?.id || doctor?.doctor_id || '',
        ).trim();
        if (!id || doctorViewTrackedRef.current === id) return;
        doctorViewTrackedRef.current = id;
        logMetaViewContent({
            contentId: id,
            contentType: 'doctor',
            name: getDoctorDisplayName(doctor),
            price: Number(resolveConsultationFee(doctor) || 0),
            source: 'doctor_profile',
        });
    }, [doctor, doctor?.id, doctor?.doctor_id]);

    const handleFavourite = async () => {
        const doctorId = getDoctorId(doctor);
        if (!doctorId) {
            showSuccessToast('Doctor unavailable', 'error');
            return;
        }
        if (!(await requireAuth('Please log in to save favourite doctors'))) {
            return;
        }

        const prev = isFavourite;
        setIsFavourite(!prev);

        try {
            const response = await _CONSULT_SERVICES.ToggleFavDoctor(
                doctorId,
                'POST',
            );
            if (!response?.success) {
                setIsFavourite(prev);
                showSuccessToast(
                    response?.message || 'Failed to update favourite',
                    'error',
                );
                return;
            }
            const next = getFavoriteStateFromToggleResponse(response);
            if (next !== undefined) {
                setIsFavourite(next);
            } else {
                showSuccessToast(response?.message || 'Favourite updated', 'success');
            }
        } catch {
            setIsFavourite(prev);
            showSuccessToast('Failed to update favourite status', 'error');
        }
    };

    const handleRefresh = useCallback(async () => {
        try {
            setRefreshing(true);
            const { bumpGlobalRefresh } = await import('../../utils/forceRefresh');
            bumpGlobalRefresh();
            await Promise.all([
                getDoctorDetails(),
                fetchDoctorReviews(),
                fetchAvailabilityPreview(),
            ]);
        } finally {
            setRefreshing(false);
        }
    }, [getDoctorDetails, fetchDoctorReviews, fetchAvailabilityPreview]);

    useEffect(() => {
        setIsFavourite(getDoctorFavoriteState(doctor));
    }, [
        doctor?.is_favorite,
        doctor?.is_favourite,
        doctor?.id,
        doctor?.doctor_id,
    ]);

    const handleBookAppointment = useCallback(async () => {
        if (!canBook) return;
        if (!(await requireAuth('Please log in to book an appointment'))) return;
        if (doctorDetails) {
            // Pass follow-up remaining so slot/checkout can apply free follow-up fee
            navigation.navigate('DoctorSlot', {
                doctorDetails: {
                    ...doctorDetails,
                    followup_count: followupRemaining ?? doctorDetails.followup_count,
                    remaining_followups:
                        followupRemaining ?? doctorDetails.remaining_followups,
                    is_follow_up: (followupRemaining ?? 0) > 0,
                },
            });
        }
    }, [canBook, navigation, doctorDetails, followupRemaining]);

    const openSocial = useCallback((url: string) => {
        const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
        Linking.openURL(href).catch(() => { });
    }, []);

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
            <StatusBar backgroundColor="#FFFFFF" barStyle="dark-content" />

            <AppHeader
                title={dietitian ? 'Dietitian Details' : 'Doctor Details'}
                onLeftPress={() => navigation.goBack()}
                secondaryRightIconName="share"
                onSecondaryRightPress={() => {
                    const doctorId =
                        getDoctorId(doctor) || doctor?.id || doctor?.doctor_id;
                    const url = getDoctorShareUrl(doctorId);
                    if (!url) {
                        showSuccessToast('Doctor link unavailable', 'error');
                        return;
                    }
                    handleShareAction({
                        type: 'native',
                        message: getDoctorShareMessage({
                            name: doctorName,
                            specialty: specializations[0] || qualification,
                            fee: consultFee,
                            dietitian,
                            url,
                        }),
                    });
                }}
                rightIconName={isFavourite ? 'heart-filled' : 'heart'}
                rightIconColor={isFavourite ? Colors.primaryColor : '#0F172A'}
                onRightPress={handleFavourite}
            />

            <ScrollView
                style={styles.scrollView}
                showsVerticalScrollIndicator={false}
                contentInsetAdjustmentBehavior="never"
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={handleRefresh}
                        colors={[Colors.primaryColor]}
                        tintColor={Colors.primaryColor}
                    />
                }
            >
                {/* Hero — identity first */}
                <View style={[styles.heroCard, { backgroundColor: '#E8F8F2' }]}>
                    <LinearGradient
                        colors={['#E8F8F2', '#FFFFFF']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0, y: 1 }}
                        style={StyleSheet.absoluteFillObject}
                        pointerEvents="none"
                    />
                    <View style={styles.heroRow}>
                        <View style={styles.avatarCol}>
                            <View style={styles.avatarWrap}>
                                <View style={styles.avatarRing}>
                                    <DoctorAvatar
                                        uri={profileImageUri}
                                        doctor={doctor}
                                        fill
                                        shape="rounded"
                                        borderRadius={18}
                                    />
                                </View>
                                {isVerified ? (
                                    <View style={styles.verifiedCorner}>
                                        <TablerIcon
                                            name="shield"
                                            size={10}
                                            color="#FFFFFF"
                                        />
                                    </View>
                                ) : null}
                            </View>
                        </View>

                        <View style={styles.heroInfo}>
                            <Text style={styles.doctorName} numberOfLines={2}>
                                {doctorName}
                            </Text>

                            <View style={styles.nameMetaRow}>
                                <DietitianBadge visible={dietitian} size="sm" />
                                {ratingValue > 0 ? (
                                    <View style={styles.ratingPill}>
                                        <TablerIcon
                                            name="star-filled"
                                            size={10}
                                            color="#FFFFFF"
                                        />
                                        <Text style={styles.ratingText}>
                                            {ratingValue.toFixed(1)}
                                        </Text>
                                    </View>
                                ) : null}
                                {reviewCount > 0 ? (
                                    <Text style={styles.reviewCount}>
                                        {reviewCount}{' '}
                                        {reviewCount === 1 ? 'review' : 'reviews'}
                                    </Text>
                                ) : null}
                            </View>

                            {!!qualification && (
                                <Text
                                    style={styles.qualification}
                                    numberOfLines={2}
                                    ellipsizeMode="tail"
                                >
                                    {qualification}
                                </Text>
                            )}
                            {specializations.length > 0 ? (
                                <Text
                                    style={styles.qualification}
                                    numberOfLines={2}
                                    ellipsizeMode="tail"
                                >
                                    {specializations.slice(0, 2).join(' · ')}
                                </Text>
                            ) : null}

                            <View style={styles.heroChipRow}>
                                <View style={styles.expChip}>
                                    <TablerIcon
                                        name="briefcase"
                                        size={11}
                                        color={Colors.primaryColor}
                                    />
                                    <Text style={styles.expChipText}>{experienceLabel}</Text>
                                </View>
                                {!!locationLabel && (
                                    <View style={[styles.expChip, styles.locChipFlex]}>
                                        <TablerIcon
                                            name="map-pin"
                                            size={11}
                                            color={Colors.primaryColor}
                                        />
                                        <Text
                                            style={styles.expChipText}
                                            numberOfLines={1}
                                            ellipsizeMode="tail"
                                        >
                                            {locationLabel}
                                        </Text>
                                    </View>
                                )}
                            </View>
                        </View>
                    </View>

                    {/* Fee + mode — one compact strip */}
                    <View style={styles.feeStrip}>
                        <View style={styles.feeBlock}>
                            <Text style={styles.feeLabel}>Consultation</Text>
                            <RupeeAmount
                                value={consultFee}
                                style={styles.feeValue}
                                iconSize={15}
                                iconColor={Colors.primaryColor}
                            />
                        </View>

                        {followupFee != null && Number(followupFee) >= 0 ? (
                            <>
                                <View style={styles.feeDivider} />
                                <View style={styles.feeBlock}>
                                    <Text style={styles.feeLabel}>Follow-up</Text>
                                    <RupeeAmount
                                        value={followupFee}
                                        style={styles.feeValueSecondary}
                                        iconSize={14}
                                        iconColor={Colors.primaryColor}
                                    />
                                </View>
                            </>
                        ) : null}

                        {consultationModes.length > 0 ? (
                            <>
                                <View style={styles.feeDivider} />
                                <View style={styles.feeBlock}>
                                    <Text style={styles.feeLabel}>Mode</Text>
                                    <View style={styles.modeInline}>
                                        <TablerIcon name="video" size={13} color="#475569" />
                                        <Text style={styles.modeInlineText} numberOfLines={1}>
                                            Video
                                        </Text>
                                    </View>
                                </View>
                            </>
                        ) : null}
                    </View>

                    <TouchableOpacity
                        activeOpacity={0.88}
                        style={styles.packageLink}
                        onPress={() => navigation.navigate('PackagesScreen')}
                    >
                        <TablerIcon name="certificate" size={14} color="#fff" />
                        <Text style={styles.packageLinkText}>
                            Save with Care Plans — view packages
                        </Text>
                        <TablerIcon name="chevron-right" size={14} color="#fff" />
                    </TouchableOpacity>
                </View>

                {/* Availability preview on doctor details — booking stays on DoctorSlot */}
                {(todaySlots.length > 0 ||
                    hasAvailability ||
                    slotsCount > 0 ||
                    showNextAvailableDate) && (
                    <View
                        style={[
                            styles.availBanner,
                            {
                                backgroundColor:
                                    todaySlots.length > 0 || hasAvailability
                                        ? '#ECFDF5'
                                        : '#FEF3C7',
                            },
                        ]}
                    >
                        <LinearGradient
                            colors={
                                todaySlots.length > 0 || hasAvailability
                                    ? ['#ECFDF5', '#D1FAE5']
                                    : ['#FEF3C7', '#FDE68A']
                            }
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={StyleSheet.absoluteFillObject}
                            pointerEvents="none"
                        />
                        <View style={styles.availHeader}>
                            <View style={styles.availLeft}>
                                <View
                                    style={[
                                        styles.availDot,
                                        {
                                            backgroundColor:
                                                todaySlots.length > 0 ||
                                                hasAvailability
                                                    ? '#16A34A'
                                                    : '#D97706',
                                        },
                                    ]}
                                />
                                <View style={styles.availCopy}>
                                    <Text style={styles.availTitle}>
                                        {todaySlots.length > 0
                                            ? "Today's slots available"
                                            : slotsPreviewReady
                                                ? 'No slots available today'
                                                : hasAvailability
                                                    ? 'Available for booking'
                                                    : 'Limited availability'}
                                    </Text>
                                    {todaySlots.length > 0 ||
                                    !slotsPreviewReady ||
                                    showNextAvailableDate ? (
                                        <Text style={styles.availSub}>
                                            {todaySlots.length > 0
                                                ? `First slot: ${formatPreviewSlotTime(todaySlots[0])}`
                                                : !slotsPreviewReady
                                                  ? 'Loading today’s slots...'
                                                  : `Next available: ${nextAvailableDateLabel}`}
                                        </Text>
                                    ) : null}
                                </View>
                            </View>
                            <TablerIcon
                                name="calendar"
                                size={18}
                                color={
                                    todaySlots.length > 0 || hasAvailability
                                        ? '#15803D'
                                        : '#B45309'
                                }
                            />
                        </View>
                    </View>
                )}

                {/* Trust metrics — early, under booking signal */}
                <View style={styles.trustStrip}>
                    <View style={styles.trustItem}>
                        <Text style={styles.trustValue}>{experienceLabel}</Text>
                        <Text style={styles.trustLabel}>Experience</Text>
                    </View>
                    <View style={styles.trustDivider} />
                    <View style={styles.trustItem}>
                        <Text style={styles.trustValue}>
                            {ratingValue.toFixed(1)}
                        </Text>
                        <Text style={styles.trustLabel}>Rating</Text>
                    </View>
                    <View style={styles.trustDivider} />
                    <View style={styles.trustItem}>
                        <Text style={styles.trustValue}>{reviewCount}</Text>
                        <Text style={styles.trustLabel}>Reviews</Text>
                    </View>
                </View>

                {healthDiseases.length > 0 ? (
                    <View style={styles.card}>
                        <View style={styles.sectionTitleRow}>
                            <View style={[styles.sectionIcon, { backgroundColor: '#EAF8F4' }]}>
                                <TablerIcon
                                    name="heart-handshake"
                                    size={14}
                                    color={Colors.primaryColor}
                                />
                            </View>
                            <Text style={styles.sectionHeaderInline}>
                                Treats conditions
                            </Text>
                            <Text style={styles.countHint}>{healthDiseases.length}</Text>
                        </View>
                        <ConditionGrid items={visibleConditions} />
                        {hiddenConditions > 0 || showAllConditions ? (
                            <TouchableOpacity
                                onPress={() => setShowAllConditions(v => !v)}
                                style={styles.moreBtn}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.moreBtnText}>
                                    {showAllConditions
                                        ? 'Show less'
                                        : `Show ${hiddenConditions} more`}
                                </Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : null}

                {languages.length > 0 ? (
                    <View style={styles.card}>
                        <Text style={styles.sectionHeader}>Languages</Text>
                        <ChipRow items={languages} tone="slate" />
                    </View>
                ) : null}

                {aboutText ? (
                    <View style={styles.card}>
                        <View style={styles.sectionTitleRow}>
                            <View style={[styles.sectionIcon, { backgroundColor: '#EAF8F4' }]}>
                                <TablerIcon name="notes" size={14} color={Colors.primaryColor} />
                            </View>
                            <Text style={styles.sectionHeaderInline}>
                                {dietitian ? 'About dietitian' : 'About doctor'}
                            </Text>
                        </View>
                        <Text style={styles.aboutText}>
                            {truncatedAbout}
                            {shouldTruncate ? (
                                <Text
                                    onPress={() => setShowFullAbout(v => !v)}
                                    style={styles.readMore}
                                >
                                    {showFullAbout ? ' less' : ' ... more'}
                                </Text>
                            ) : null}
                        </Text>
                    </View>
                ) : null}

                {specializations.length > 0 ? (
                    <View style={styles.card}>
                        <View style={styles.sectionTitleRow}>
                            <View style={[styles.sectionIcon, { backgroundColor: '#EEF2FF' }]}>
                                <TablerIcon name="stethoscope" size={14} color="#4F46E5" />
                            </View>
                            <Text style={styles.sectionHeaderInline}>Specializations</Text>
                        </View>
                        <ChipRow items={specializations} tone="blue" />
                    </View>
                ) : null}



                {socialAccounts.length > 0 ? (
                    <View style={styles.card}>
                        <Text style={styles.sectionHeaderInline}>Social Account</Text>
                        <View style={styles.socialRow}>
                            {socialAccounts.map(item => (
                                <TouchableOpacity
                                    key={item.label}
                                    style={styles.socialBtn}
                                    activeOpacity={0.8}
                                    onPress={() => openSocial(item.url)}
                                >
                                    <TablerIcon
                                        name={item.icon}
                                        size={22}
                                        color={item?.bg}
                                    />
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                ) : null}

                {/* Reviews — hide whole section when empty */}
                {Array.isArray(reviews) && reviews.length > 0 ? (
                    <View style={styles.card}>
                        <ReviewSection
                            navigation={navigation}
                            reviews={reviews}
                            entityType="doctor"
                            doctorId={String(
                                getDoctorId(doctor) ||
                                doctorData?.id ||
                                doctorData?.doctor_id ||
                                '',
                            )}
                            title="Ratings & Reviews"
                        />
                    </View>
                ) : null}

                <View style={{ height: 108 }} />
            </ScrollView>

            <View style={[styles.stickyBar, { paddingBottom: footerBottomPad }]}>
                <View style={styles.stickyRow}>
                    <View style={styles.stickyPriceBox}>
                        <RupeeAmount
                            value={consultFee}
                            style={styles.stickyPrice}
                            iconSize={16}
                            iconColor={Colors.primaryColor}
                        />
                        <Text style={styles.stickyHint}>
                            {(followupRemaining ?? 0) > 0
                                ? `${followupRemaining} follow-up left`
                                : todaySlots.length > 0
                                    ? `First slot ${formatPreviewSlotTime(todaySlots[0])}`
                                    : showNextAvailableDate
                                      ? `Next available ${nextAvailableDateLabel}`
                                      : hasAvailability && slotsCount > 0
                                        ? 'Today’s slots'
                                        : 'Consult fee'}
                        </Text>
                    </View>

                    <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={handleBookAppointment}
                        disabled={!doctorDetails || !canBook}
                        style={[
                            styles.primaryBtnWrap,
                            {
                                backgroundColor:
                                    doctorDetails && canBook ? '#0D614E' : '#6c9180',
                            },
                        ]}
                    >
                        <LinearGradient
                            colors={
                                doctorDetails && canBook
                                    ? ['#0D614E', '#14937A']
                                    : ['#6c9180', '#6c9180']
                            }
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={StyleSheet.absoluteFillObject}
                            pointerEvents="none"
                        />
                        <View style={styles.primaryBtn}>
                            <TablerIcon name="calendar" size={16} color="#FFFFFF" />
                            <Text style={styles.primaryBtnText} numberOfLines={1}>
                                {canBook ? 'Book appointment' : 'Not available'}
                            </Text>
                        </View>
                    </TouchableOpacity>
                </View>
            </View>
        </SafeAreaView>
    );
};

export default DoctorProfile;

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#F4F7F6',
    },
    scrollView: { flex: 1 },
    scrollContent: { paddingBottom: 8 },

    heroCard: {
        paddingHorizontal: 14,
        paddingTop: 14,
        paddingBottom: 12,
        position: 'relative',
        overflow: 'hidden',
    },
    heroRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 14,
        zIndex: 1,
    },
    avatarCol: {
        alignItems: 'center',
        gap: 8,
        flexShrink: 0,
    },
    avatarWrap: {
        width: 88,
        height: 88,
        position: 'relative',
    },
    avatarRing: {
        width: 88,
        height: 88,
        borderRadius: 20,
        padding: 3,
        backgroundColor: '#FFFFFF',
        borderWidth: 2,
        borderColor: '#A7E0CF',
        overflow: 'hidden',
    },
    avatar: {
        width: '100%',
        height: '100%',
        borderRadius: 18,
        resizeMode: 'cover',
    },
    avatarFallback: {
        flex: 1,
        borderRadius: 18,
        backgroundColor: '#DFE5E7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarLetter: {
        fontSize: 32,
        color: '#FFFFFF',
        fontFamily: Fonts.PoppinsBold,
    },
    verifiedCorner: {
        position: 'absolute',
        right: -2,
        bottom: -2,
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: Colors.primaryColor,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#FFFFFF',
        zIndex: 2,
    },
    heroInfo: {
        flex: 1,
        minWidth: 0,
        paddingTop: 0,
        gap: 4,
        overflow: 'hidden',
    },
    nameMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
    },
    ratingPill: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#15803D',
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 6,
        gap: 3,
        flexShrink: 0,
    },
    ratingText: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FFFFFF',
        includeFontPadding: false,
        lineHeight: 14,
    },
    reviewCount: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
        includeFontPadding: false,
    },
    doctorName: {
        fontSize: 17,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        lineHeight: 22,
        includeFontPadding: false,
        flexShrink: 1,
    },
    qualification: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
        lineHeight: 16,
        includeFontPadding: false,
        flexShrink: 1,
    },
    heroChipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 2,
    },
    expChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#ECF8F3',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        maxWidth: '100%',
        flexShrink: 1,
    },
    locChipFlex: {
        flexShrink: 1,
        minWidth: 0,
        maxWidth: '100%',
    },
    expChipText: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsSemiBold,
        color: Colors.primaryColor,
        includeFontPadding: false,
        flexShrink: 1,
    },
    locChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FFF7ED',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        maxWidth: '70%',
    },
    locChipText: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#B45309',
        includeFontPadding: false,
        flexShrink: 1,
    },

    feeStrip: {
        marginTop: 12,
        flexDirection: 'row',
        flexWrap: 'nowrap',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#D7EBE3',
        paddingVertical: 10,
        paddingHorizontal: 12,
        zIndex: 1,
    },
    feeBlock: {
        flex: 1,
        minWidth: 0,
    },
    feeDivider: {
        width: 1,
        height: 28,
        backgroundColor: '#E2E8F0',
        marginHorizontal: 10,
        flexShrink: 0,
    },
    feeLabel: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsMedium,
        color: '#94A3B8',
        marginBottom: 2,
        includeFontPadding: false,
    },
    feeValue: {
        fontSize: 18,
        fontFamily: Fonts.PoppinsBold,
        color: Colors.primaryColor,
        includeFontPadding: false,
    },
    feeValueSecondary: {
        fontSize: 15,
        fontFamily: Fonts.PoppinsSemiBold,
        color: Colors.primaryColor,
        includeFontPadding: false,
    },
    followupValue: {
        fontSize: 16,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#334155',
        includeFontPadding: false,
    },
    modeInline: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    modeInlineText: {
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#334155',
        includeFontPadding: false,
    },
    packageLink: {
        marginTop: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'stretch',
        backgroundColor: Colors.primaryColor,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        zIndex: 1,
    },
    packageLinkText: {
        flex: 1,
        minWidth: 0,
        fontSize: 12,
        fontFamily: Fonts.PoppinsMedium,
        color: '#fff',
        includeFontPadding: false,
    },

    availBanner: {
        marginTop: 10,
        marginHorizontal: 12,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 11,
        overflow: 'hidden',
        position: 'relative',
    },
    availHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        zIndex: 1,
    },
    availLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
        minWidth: 0,
        zIndex: 1,
    },
    availCopy: {
        flex: 1,
        minWidth: 0,
    },
    availDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        flexShrink: 0,
    },
    availTitle: {
        fontSize: 13,
        lineHeight: 18,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#14532D',
        includeFontPadding: false,
    },
    availSub: {
        marginTop: 1,
        fontSize: 11,
        lineHeight: 15,
        fontFamily: Fonts.PoppinsMedium,
        color: '#3F6212',
        includeFontPadding: false,
    },

    card: {
        marginTop: 10,
        marginHorizontal: 12,
        paddingHorizontal: 12,
        paddingTop: 12,
        paddingBottom: 12,
        borderRadius: 14,
        backgroundColor: '#FFFFFF',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: '#E8EEF2',
    },
    sectionHeader: {
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        marginBottom: 8,
        includeFontPadding: false,
    },
    sectionHeaderInline: {
        fontSize: 14,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        includeFontPadding: false,
        flex: 1,
    },
    sectionTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    sectionIcon: {
        width: 28,
        height: 28,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    countHint: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#94A3B8',
    },

    modeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    modeChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    modeChipText: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        includeFontPadding: false,
    },
    langBlock: {
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#EEF2F0',
    },

    trustStrip: {
        marginTop: 10,
        marginHorizontal: 12,
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: '#E8EEF2',
        paddingVertical: 12,
        paddingHorizontal: 8,
    },
    trustItem: {
        flex: 1,
        alignItems: 'center',
        gap: 2,
    },
    trustIcon: {
        width: 32,
        height: 32,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 2,
    },
    trustDivider: {
        width: StyleSheet.hairlineWidth,
        backgroundColor: '#E2E8F0',
        marginVertical: 2,
    },
    trustValue: {
        fontSize: 14,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        includeFontPadding: false,
        textAlign: 'center',
    },
    trustLabel: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsMedium,
        color: '#94A3B8',
        includeFontPadding: false,
    },

    aboutText: {
        fontSize: 12,
        lineHeight: 19,
        fontFamily: Fonts.PoppinsRegular,
        color: '#475569',
    },
    readMore: {
        color: Colors.primaryColor,
        fontFamily: Fonts.PoppinsSemiBold,
        fontSize: 12,
    },
    emptyText: {
        fontSize: 12,
        color: '#94A3B8',
        fontFamily: Fonts.PoppinsMedium,
    },

    tagsWrapper: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    tag: {
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderWidth: 1,
    },
    tagGreen: {
        backgroundColor: '#F0FDFA',
        borderColor: '#99F6E4',
    },
    tagAmber: {
        backgroundColor: '#FFFBEB',
        borderColor: '#FDE68A',
    },
    tagBlue: {
        backgroundColor: '#EEF2FF',
        borderColor: '#C7D2FE',
    },
    tagSlate: {
        backgroundColor: '#F8FAFC',
        borderColor: '#E2E8F0',
    },
    tagText: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsMedium,
        includeFontPadding: false,
    },
    tagGreenText: { color: Colors.primaryColor },
    tagAmberText: { color: '#B45309' },
    tagBlueText: { color: '#4338CA' },
    tagSlateText: { color: '#475569' },
    conditionGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginHorizontal: -4,
        marginBottom: -8,
    },
    conditionSlot: {
        width: '50%',
        paddingHorizontal: 4,
        paddingBottom: 8,
    },
    conditionCell: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 40,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: '#F3FAF7',
        borderWidth: 1,
        borderColor: '#D7EBE3',
    },
    conditionDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: Colors.primaryColor,
    },
    conditionText: {
        flex: 1,
        fontSize: 12,
        lineHeight: 16,
        color: '#134E4A',
        fontFamily: Fonts.PoppinsMedium,
        includeFontPadding: false,
    },
    moreBtn: {
        marginTop: 8,
        minHeight: 36,
        borderRadius: 10,
        backgroundColor: '#F3FAF7',
        borderWidth: 1,
        borderColor: '#D7EBE3',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
    },
    moreBtnText: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: Colors.primaryColor,
    },

    specGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        borderWidth: 1,
        borderColor: '#EEF2F0',
        borderRadius: 10,
        overflow: 'hidden',
        backgroundColor: '#F8FAF9',
    },
    specCell: {
        width: '50%',
        paddingHorizontal: 10,
        paddingVertical: 9,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#EEF2F0',
    },
    specCellLeft: {
        borderRightWidth: StyleSheet.hairlineWidth,
        borderRightColor: '#EEF2F0',
    },
    specCellFull: {
        width: '100%',
        borderRightWidth: 0,
    },
    specLabel: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
        marginBottom: 2,
        includeFontPadding: false,
    },
    specValue: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        lineHeight: 16,
    },
    socialRow: {
        marginTop: 10,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    socialBtn: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#F0FDFA',
        borderWidth: 1,
        borderColor: '#CCFBF1',
        alignItems: 'center',
        justifyContent: 'center',
    },

    stickyBar: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: '#FFFFFF',
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#E8F2EE',
        paddingTop: 8,
        paddingHorizontal: 12,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
        elevation: 8,
    },
    stickyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    stickyPriceBox: {
        minWidth: 88,
        maxWidth: '34%',
        flexShrink: 1,
    },
    stickyPrice: {
        fontSize: 18,
        fontFamily: Fonts.PoppinsBold,
        color: Colors.primaryColor,
        includeFontPadding: false,
    },
    stickyHint: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsMedium,
        color: '#94A3B8',
        includeFontPadding: false,
    },
    primaryBtnWrap: {
        flex: 1,
        minWidth: 0,
        borderRadius: 12,
        overflow: 'hidden',
        position: 'relative',
    },
    primaryBtn: {
        minHeight: 50,
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 14,
        zIndex: 1,
    },
    primaryBtnText: {
        fontSize: 14,
        lineHeight: 18,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FFFFFF',
        includeFontPadding: false,
        flexShrink: 1,
    },
});
