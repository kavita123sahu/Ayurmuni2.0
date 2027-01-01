
// import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
// import { useFocusEffect } from '@react-navigation/native';
// import {
//   View,
//   Text,
//   StyleSheet,
//   Image,
//   TouchableOpacity,
//   ScrollView,
//   StatusBar,
//   BackHandler,
//   Platform,
//   Pressable,
//   RefreshControl,
// } from 'react-native';
// import AppHeader from '../../components/AppHeader';
// import { Fonts } from '../../common/Fonts';
// import { Foundation, Ionicons } from '../../common/Vector';
// import { Colors } from '../../common/Colors';
// import * as _CONSULT_SERVICE from '../../services/ConsultServce';
// import { SafeAreaView } from 'react-native-safe-area-context';
// import { AppointmentDetailSkeleton } from '../../simmerScreen/ShimmerHook';
// import RescheduleModal from '../../components/RescheduleModal';
// import CancelAppointmentModal, {
//   formatCancellationReasonLabel,
// } from '../../components/CancelAppointModal';
// import { handleAppointmentAction } from '../../hooks/AppointmentData';
// import { showSuccessToast } from '../../config/Key';
// import { Utils } from '../../common/Utils';
// import FeedbackModal from '../../components/FeedbackModal';
// import TablerIcon from '../../components/TablerIcon';
// import {
//   buildVideoCallNavParams,
//   canOfferCancel,
//   canOfferReschedule,
//   isCancelRefundEligible,
//   formatAppointmentDateFull,
//   formatAppointmentStatusLabel,
//   getAppointmentIds,
//   getAppointmentPatientId,
//   resolveAppointmentLookupId,
//   resolveAppointmentDateTime,
//   isAppointmentInPast,
// } from '../../utils/appointmentUtils';
// import { useJoinWindow } from '../../hooks/useJoinWindow';
// import { getStatusStyle, shadow, Theme } from '../../common/DataInterface';
// import DoctorConsultationSection from '../../components/consult/DoctorConsultationSection';
// import { consultationHasPrescription } from '../../utils/prescriptionDetailUtils';
// import { hasPrescribedData } from '../../utils/doctorSlipUtils';
// import { formatRupee, RupeeAmount } from '../../utils/currencyUtils';
// import { SCREEN_THEME } from '../../constants/screenTheme';
// import CommonModal from '../../components/LogoutModal';
// import { usePatientData } from '../../hooks/usePatientData';
// import DoctorAvatar from '../../components/DoctorAvatar';
// import DietitianBadge from '../../components/DietitianBadge';
// import LinearGradient from 'react-native-linear-gradient';
// import PaymentHistoryTimeline from '../../components/PaymentHistoryTimeline';
// import { getPaymentHistory } from '../../utils/paymentHistoryUtils';

// const PrimaryButton = ({
//   title,
//   onPress,
//   page,
// }: {
//   title: string;
//   page: string;
//   onPress?: () => void;
// }) => {
//   return (
//     <TouchableOpacity
//       activeOpacity={0.85}
//       style={[
//         styles.primaryBtn,
//         { backgroundColor: page === 'appoint' ? Theme.emerald : Theme.danger },
//       ]}
//       onPress={onPress}
//     >
//       <View style={styles.content}>
//         <Ionicons name="videocam" size={18} color="#fff" />
//         <Text style={styles.primaryText}>{title}</Text>
//       </View>
//     </TouchableOpacity>
//   );
// };

// type Props = {
//   data: any;
//   refreshData: () => void;
//   navigation: any;
//   token: any;
// };

// const DoctorDetail = ({ data, refreshData, navigation, token }: Props) => {
//   const appointmentData = {
//     doctorName: data?.doctor?.doctor_name || '',
//     doctor_image: data?.doctor?.doctor_image || '',
//     consultationId: resolveAppointmentLookupId({
//       rawData: data,
//       appointment: data?.appointment,
//     }),
//     patientName: data?.appointment?.patient?.patient_name || '',
//     patientAvatar: data?.appointment?.patient?.patient_image || '',
//   };

//   const isLive =
//     String(data?.appointment?.call_status || '').toLowerCase() ===
//     'in_progress';
//   const appointmentStatusKey = String(
//     data?.appointment?.appointment_status || '',
//   )
//     .trim()
//     .toLowerCase();
//   const isTerminalStatus = [
//     'cancelled',
//     'canceled',
//     'missed',
//     'expired',
//     'no_show',
//     'noshow',
//     'rejected',
//     'cancellation_requested',
//   ].includes(appointmentStatusKey);
//   const joinAppointment = {
//     ...data,
//     appointment: data?.appointment,
//     status: data?.appointment?.appointment_status,
//     call_status: data?.appointment?.call_status,
//     date: data?.appointment?.appointment_date,
//     time: data?.appointment?.start_time,
//     endTime: data?.appointment?.end_time,
//     end_time: data?.appointment?.end_time,
//   };
//   // Same 5‑min → end_time window as Home banner / appointment list
//   const canJoin = useJoinWindow(joinAppointment, 5);
//   // Chat follows the same window; never after cancel
//   const canOpenChat =
//     !!appointmentData.consultationId && !isTerminalStatus && canJoin;

//   return (
//     <LinearGradient
//       colors={['#E8F8F2', '#FFFFFF']}
//       start={{ x: 0, y: 0 }}
//       end={{ x: 0, y: 1 }}
//       style={styles.heroCard}
//     >
//       <View style={styles.heroTopRow}>
//         <DoctorAvatar
//           uri={data?.doctor?.doctor_image}
//           name={data?.doctor?.doctor_name}
//           doctor={data?.doctor}
//           size={56}
//           shape="circle"
//           emptyMode="icon"
//         />
//         <View style={styles.heroInfo}>
//           <View style={styles.heroNameRow}>
//             <Text numberOfLines={2} style={styles.doctorName}>
//               {data?.doctor?.doctor_name}
//             </Text>
//             {canJoin && isLive ? (
//               <View style={styles.liveBadge}>
//                 <View style={styles.liveBadgeDot} />
//                 <Text style={styles.liveBadgeText}>LIVE</Text>
//               </View>
//             ) : null}
//           </View>
//           <DietitianBadge doctor={data} />
//           {!!data?.doctor?.doctor_specialization && (
//             <Text numberOfLines={1} style={styles.specialtyText}>
//               {Array.isArray(data?.doctor?.doctor_specialization)
//                 ? data.doctor.doctor_specialization.join(', ')
//                 : data?.doctor?.doctor_specialization}
//             </Text>
//           )}
//         </View>
//       </View>

//       <View style={styles.heroBody}>
//         <View style={styles.dateTimeBox}>
//           <View style={styles.dtItem}>
//             <View style={styles.iconCircle}>
//               <TablerIcon name="calendar" size={16} color={Colors.primaryColor} />
//             </View>
//             <View style={styles.textContainer}>
//               <Text style={styles.label}>DATE</Text>
//               <Text style={styles.value} numberOfLines={1}>
//                 {data?.appointment?.appointment_date}
//               </Text>
//             </View>
//           </View>

//           <View style={styles.dtDividerVertical} />

//           <View style={styles.dtItem}>
//             <View style={styles.iconCircle}>
//               <TablerIcon name="clock" size={16} color={Colors.primaryColor} />
//             </View>
//             <View style={styles.textContainer}>
//               <Text style={styles.label}>TIME</Text>
//               <Text style={styles.value} numberOfLines={1}>
//                 {data?.appointment?.start_time}
//               </Text>
//             </View>
//           </View>
//         </View>

//         <View style={styles.heroActions}>
//           {canJoin && (
//             <PrimaryButton
//               title={isLive ? 'Join Video Call · Live' : 'Join Video Call'}
//               page="appoint"
//               onPress={() => {
//                 navigation.navigate(
//                   'PatientVideoCallScreen',
//                   buildVideoCallNavParams(
//                     { rawData: data, appointment: data?.appointment },
//                     {
//                       role: 'patient',
//                       otherPartyName: appointmentData.doctorName,
//                       otherPartyImage: appointmentData.doctor_image,
//                     },
//                   ),
//                 );
//               }}
//             />
//           )}

//           {canOpenChat && (
//             <TouchableOpacity
//               activeOpacity={0.85}
//               style={styles.secondaryBtn}
//               onPress={() => {
//                 navigation.navigate('ChatScreen', {
//                   doctorName: data?.doctor?.doctor_name,
//                   doctorAvatar: data?.doctor?.doctor_image,
//                   patientName: data?.appointment?.patient?.patient_name,
//                   patientAvatar: data?.appointment?.patient?.patient_image,
//                   appointmentId: appointmentData.consultationId,
//                   role: 'patient',
//                   appointmentDate: data?.appointment?.appointment_date,
//                   chatContext: {
//                     call_status: data?.appointment?.call_status,
//                     appointment_status: data?.appointment?.appointment_status,
//                     appointment_date: data?.appointment?.appointment_date,
//                     follow_up:
//                       data?.appointment?.follow_up ||
//                       data?.prescription?.follow_up ||
//                       data?.follow_up,
//                   },
//                 });
//               }}
//             >
//               <Ionicons
//                 name="chatbubble-ellipses-outline"
//                 size={17}
//                 color={Theme.emerald}
//               />
//               <Text style={styles.secondaryText}>Chat with Doctor</Text>
//             </TouchableOpacity>
//           )}
//         </View>

//       </View>

//     </LinearGradient>
//   );
// };

// const AppointmentDetailScreen = ({ route, navigation }: any) => {
//   const routeLookupId = resolveAppointmentLookupId({
//     consultation_id: route.params?.consultation_id,
//     appointment_id:
//       route.params?.appointment_id ??
//       route.params?.appointmentId ??
//       route.params?.id,
//     id: route.params?.id ?? route.params?.appointmentId,
//   });

//   const [loading1, setLoading] = React.useState(true);
//   const [detail, setDetail] = React.useState<any>(null);
//   const [showRescheduleModal, setShowRescheduleModal] = useState(false);
//   const [token, setToken] = useState('');
//   const [showCancelModal, setShowCancelModal] = useState(false);
//   const [showActivatePatientModal, setShowActivatePatientModal] =
//     useState(false);
//   const [activatingPatient, setActivatingPatient] = useState(false);
//   const [refreshing, setRefreshing] = useState(false);
//   const { fetchPatients, switchPatient } = usePatientData();

//   const [showModal, setShowModal] = useState(false);

//   const alreadyReviewed = detail?.appointment?.review?.is_rated === true;

//   const shouldShowReviewModal =
//     detail?.appointment?.appointment_status?.toLowerCase() === 'completed' &&
//     !alreadyReviewed;

//   useEffect(() => {
//     if (!shouldShowReviewModal) return;
//     const timer = setTimeout(() => {
//       setShowModal(true);
//     }, 2000);
//     return () => clearTimeout(timer);
//   }, [shouldShowReviewModal]);

//   useEffect(() => {
//     if (!showModal) return;
//     const backHandler = BackHandler.addEventListener('hardwareBackPress', () => true);
//     return () => backHandler.remove();
//   }, [showModal]);

//   useLayoutEffect(() => {
//     navigation.setOptions({ gestureEnabled: !showModal });
//   }, [navigation, showModal]);

//   const openShareExperience = (rating: number) => {
//     if (alreadyReviewed) {
//       showSuccessToast('You have already reviewed this consultation', 'error');
//       return;
//     }

//     const reviewAppointmentId =
//       getAppointmentIds({
//         rawData: detail,
//         appointment: detail?.appointment,
//       }).appointmentId ||
//       detail?.appointment?.appointment_id ||
//       routeLookupId;

//     navigation.navigate('ShareExperienceScreen', {
//       entityType: 'doctor',
//       entityName: detail?.doctor?.doctor_name ?? 'Doctor',
//       entitySubtitle: detail?.doctor?.doctor_specialization ?? '',
//       appointmentId: reviewAppointmentId,
//       initialRating: rating,
//       initialReview: '',
//       initialImages: [],
//       isEdit: false,
//     });
//   };

//   const handleRatingContinue = (rating: number) => {
//     setShowModal(false);
//     openShareExperience(rating);
//   };

//   const fetchInFlightRef = useRef(false);

//   const fetchDetail = useCallback(async (opts?: { silent?: boolean }) => {
//     if (!routeLookupId) {
//       showSuccessToast('Appointment ID is missing', 'error');
//       setLoading(false);
//       setDetail(null);
//       return;
//     }

//     if (fetchInFlightRef.current) return;
//     fetchInFlightRef.current = true;

//     try {
//       if (!opts?.silent) {
//         setLoading(true);
//       }
//       const res = await _CONSULT_SERVICE.getAppointmentDetail(routeLookupId);
//       console.log('APPOINTMENT_DETAIL_RESPONSE', res);
//       if (!res?.success) {
//         showSuccessToast(res?.message || 'Appointment not found', 'error');
//         setDetail(null);
//         return;
//       }
//       setDetail(res?.data ?? null);
//     } catch (error) {
//       showSuccessToast('Something went wrong', 'error');
//     } finally {
//       fetchInFlightRef.current = false;
//       setLoading(false);
//     }
//   }, [routeLookupId]);

//   useEffect(() => {
//     const init = async () => {
//       const userToken = await Utils.getData('_TOKEN');
//       setToken(userToken);
//     };
//     init();
//     fetchDetail();
//   }, [fetchDetail]);

//   const skipFocusFetchRef = useRef(true);

//   useFocusEffect(
//     useCallback(() => {
//       // Skip the first focus (mount already fetches) to avoid double API call.
//       if (skipFocusFetchRef.current) {
//         skipFocusFetchRef.current = false;
//         return;
//       }
//       if (routeLookupId) {
//         fetchDetail({ silent: true });
//       }
//     }, [routeLookupId, fetchDetail]),
//   );

//   const normalizedAppointment = useMemo(() => {
//     if (!detail?.appointment) return null;
//     const item = detail;
//     const ids = getAppointmentIds({
//       rawData: detail,
//       appointment: detail?.appointment,
//     });

//     return {
//       consultation_id: ids.consultationId || ids.appointmentId,
//       appointment_id: ids.appointmentId || ids.consultationId,
//       doctorName: item.doctor?.doctor_name || '',
//       specialty: item.doctor?.doctor_specialization || 'General Physician',
//       date: item.appointment?.appointment_date,
//       time: item?.appointment?.start_time,
//       status: item?.appointment?.appointment_status,
//       call_status: item?.appointment?.call_status,
//       image: item.doctor?.doctor_image,
//       availability: item.availability || [],
//       rawData: item,
//     };
//   }, [detail]);

//   const hasPrescription = consultationHasPrescription(detail);
//   const appointmentStatus = normalizedAppointment?.status?.toLowerCase();
//   const showPrescriptionCta =
//     hasPrescription &&
//     [
//       'completed',
//       'cancelled',
//       'missed',
//       'expired',
//       'no_show',
//       'noshow',
//     ].includes(String(appointmentStatus || ''));

//   const scheduleFields = resolveAppointmentDateTime({
//     ...normalizedAppointment,
//     appointment: detail?.appointment,
//     rawData: detail,
//   });
//   const modifyItem = {
//     ...normalizedAppointment,
//     appointment: detail?.appointment,
//     rawData: detail,
//     status: appointmentStatus,
//   };
//   const showRescheduleBtn = canOfferReschedule(
//     appointmentStatus,
//     scheduleFields.date || normalizedAppointment?.date,
//     scheduleFields.time || normalizedAppointment?.time,
//     modifyItem,
//   );
//   const showCancelBtn = canOfferCancel(
//     appointmentStatus,
//     scheduleFields.date || normalizedAppointment?.date,
//     scheduleFields.time || normalizedAppointment?.time,
//   );
//   const showButtons = showRescheduleBtn || showCancelBtn;
//   const isRescheduleRequest = appointmentStatus === 'reschedule';

//   // Hide calendar for cancelled / terminal visits and once the slot is past.
//   const showAddToCalendar = useMemo(() => {
//     if (!detail?.appointment) return false;
//     const status = String(appointmentStatus || '').toLowerCase();
//     if (
//       [
//         'cancelled',
//         'canceled',
//         'missed',
//         'expired',
//         'no_show',
//         'noshow',
//         'rejected',
//         'cancellation_requested',
//         'completed',
//       ].includes(status)
//     ) {
//       return false;
//     }
//     return !isAppointmentInPast({
//       ...detail.appointment,
//       appointment: detail.appointment,
//       date: scheduleFields.date || detail.appointment.appointment_date,
//       time: scheduleFields.time || detail.appointment.start_time,
//       end_time: detail.appointment.end_time,
//       endTime: detail.appointment.end_time,
//     });
//   }, [detail, scheduleFields.date, scheduleFields.time, appointmentStatus]);

//   // status pill color mapping — luxury muted tones instead of loud flat colors
//   const statusStyleMap: Record<string, { bg: string; text: string }> = {
//     completed: { bg: Theme.emeraldSoft, text: Theme.emerald },
//     cancelled: { bg: Theme.dangerSoft, text: Theme.danger },
//     rescheduled: { bg: Theme.goldSoft, text: Theme.gold },
//     reschedule: { bg: Theme.goldSoft, text: Theme.gold },
//     confirmed: { bg: Theme.emeraldSoft, text: Theme.emerald },
//     pending: { bg: '#F1EEE7', text: Theme.subInk },
//   };

//   const statusStyle = useMemo(
//     () => getStatusStyle(appointmentStatus),
//     [appointmentStatus]

//   );

//   const handleReschedule = async (
//     appointmentId: string,
//     payload: {
//       action: string;
//       availability: string | number;
//       reschedule_reason?: string;
//       cancellation_reason?: string;
//       cancellation_reason_detail?: string;
//     }
//   ) => {
//     let payloadSend: any = { action: payload.action };

//     switch (payload.action) {
//       case 'reschedule':
//         payloadSend.availability = String(payload.availability);
//         payloadSend.reschedule_reason = payload.reschedule_reason;
//         break;
//       case 'confirm_reschedule':
//         payloadSend.availability = String(payload.availability);
//         break;
//       case 'cancel':
//         payloadSend.cancellation_reason = payload.cancellation_reason;
//         if (payload.cancellation_reason_detail) {
//           payloadSend.cancellation_reason_detail =
//             payload.cancellation_reason_detail;
//         }
//         break;
//     }

//     const res = await handleAppointmentAction({ appointmentId, payload: payloadSend });

//     if (res?.success) {
//       fetchDetail?.();
//       setShowRescheduleModal(false);
//       showSuccessToast(res.message, 'success');
//       return;
//     }

//     showSuccessToast(res?.message || 'You cannot reschedule multiple times', 'error');
//   };

//   const openCancelFlow = useCallback(async () => {
//     const patientId = getAppointmentPatientId(
//       detail?.appointment
//         ? { appointment: detail.appointment, patient: detail.appointment?.patient }
//         : detail,
//     );

//     if (!patientId) {
//       setShowCancelModal(true);
//       return;
//     }

//     const list = (await fetchPatients()) || [];
//     const active = list.find((p: any) => p?.is_active_profile);
//     const appointmentPatient = list.find(
//       (p: any) => String(p?.id) === String(patientId),
//     );
//     const isActiveProfile =
//       String(active?.id || '') === String(patientId) ||
//       appointmentPatient?.is_active_profile === true;

//     if (!isActiveProfile) {
//       setShowActivatePatientModal(true);
//       return;
//     }

//     setShowCancelModal(true);
//   }, [detail, fetchPatients]);

//   const confirmActivatePatientThenCancel = useCallback(async () => {
//     const patientId = getAppointmentPatientId(
//       detail?.appointment
//         ? { appointment: detail.appointment, patient: detail.appointment?.patient }
//         : detail,
//     );
//     if (!patientId) {
//       setShowActivatePatientModal(false);
//       setShowCancelModal(true);
//       return;
//     }

//     setActivatingPatient(true);
//     try {
//       const ok = await switchPatient(patientId);
//       if (!ok) {
//         showSuccessToast(
//           'Unable to activate this patient. Please try again.',
//           'error',
//         );
//         return;
//       }
//       setShowActivatePatientModal(false);
//       setShowCancelModal(true);
//     } finally {
//       setActivatingPatient(false);
//     }
//   }, [detail, switchPatient]);

//   const handleCancel = async (
//     appointmentId: string,
//     payload: {
//       action: string;
//       cancellation_reason: string;
//       cancellation_reason_detail?: string;
//     }
//   ) => {
//     try {
//       let payloadSend: any = {
//         action: 'cancel',
//         cancellation_reason: payload.cancellation_reason,
//       };
//       if (payload.cancellation_reason_detail) {
//         payloadSend.cancellation_reason_detail =
//           payload.cancellation_reason_detail;
//       }

//       const res = await handleAppointmentAction({
//         appointmentId,
//         payload: payloadSend,
//       });

//       setShowCancelModal(false);

//       if (res?.success) {
//         showSuccessToast(res?.message, 'success');
//         navigation.navigate('Appointments');
//         return;
//       }

//       showSuccessToast(res?.message || 'Something went wrong', 'error');
//     } catch (error: any) {
//       setShowCancelModal(false);
//       showSuccessToast(
//         error?.message || 'Something went wrong while cancelling',
//         'error',
//       );
//     }
//   };

//   const onRefresh = useCallback(async () => {
//     setRefreshing(true);
//     try {
//       await fetchDetail?.();
//     } catch (error) {
//       console.log('REFRESH_ERROR', error);
//     } finally {
//       setRefreshing(false);
//     }
//   }, [fetchDetail]);

//   const patient = detail?.appointment?.patient;
//   const appointment = detail?.appointment;

//   const formatLabel = (value?: string | null, field?: string) => {
//     if (!value) return '';
//     if (field === 'status' || String(value).toLowerCase() === 'cancellation_requested') {
//       return formatAppointmentStatusLabel(value);
//     }
//     return String(value)
//       .replace(/_/g, ' ')
//       .replace(/\b\w/g, char => char.toUpperCase());
//   };

//   const patientFields = [
//     { icon: 'person-outline', label: 'Name', value: patient?.patient_name },
//     { icon: 'people-outline', label: 'Relation', value: patient?.relation ?? patient?.patient_relation },
//     { icon: 'calendar-outline', label: 'Age', value: patient?.age },
//     { icon: 'body-outline', label: 'Gender', value: formatLabel(patient?.gender) },
//     { icon: 'call-outline', label: 'Phone', value: patient?.phone ?? patient?.phone_number },
//     { icon: 'mail-outline', label: 'Email', value: patient?.email },
//   ].filter(field => field.value !== undefined && field.value !== null && field.value !== '');

//   const paymentAmount =
//     // detail?.payment?.consultation_fee ??
//     detail?.payment?.amount ??
//     // appointment?.payment?.consultation_fee ??
//     appointment?.payment?.amount ??
//     null;
//   const paymentStatusValue =
//     detail?.payment?.status ||
//     appointment?.payment_status ||
//     appointment?.payment?.status ||
//     null;

//   const paymentHistory = getPaymentHistory(detail, appointment);

//   const appointmentFields = [
//     { icon: 'document-text-outline', label: 'Appointment ID', value: appointment?.appointment_id ?? appointment?.id },
//     { icon: 'calendar-outline', label: 'Date', value: appointment?.appointment_date },
//     { icon: 'time-outline', label: 'Start Time', value: appointment?.start_time },
//     { icon: 'time-outline', label: 'End Time', value: appointment?.end_time },
//     { icon: 'flag-outline', label: 'Status', value: formatLabel(appointment?.appointment_status, 'status') },
//     { icon: 'videocam-outline', label: 'Call Status', value: formatLabel(appointment?.call_status) },
//     {
//       icon: 'medkit-outline',
//       label: 'Consultation Type',
//       value: formatLabel(appointment?.consultation_type ?? appointment?.mode),
//     },
//     {
//       icon: 'cash-outline',
//       label: 'Consultation Fee',
//       value: paymentAmount != null ? paymentAmount : null,
//       // isAmount: true,
//       amountValue: paymentAmount,
//     },
//     {
//       icon: 'cash-outline',
//       label: 'Payment',
//       value: formatLabel(paymentStatusValue),
//     },
//     {
//       icon: 'repeat-outline',
//       label: 'Follow-up date',
//       value: (() => {
//         const fu =
//           appointment?.follow_up ||
//           detail?.prescription?.follow_up ||
//           detail?.follow_up ||
//           null;
//         const raw =
//           fu?.date ??
//           fu?.follow_up_date ??
//           appointment?.follow_up_date ??
//           detail?.follow_up_date ??
//           null;
//         if (!raw) {
//           if (fu?.schedule) return 'Scheduled';
//           return null;
//         }
//         return formatAppointmentDateFull(String(raw)) || String(raw);
//       })(),
//     },
//     {
//       icon: 'close-circle-outline',
//       label: 'Cancellation Reason',
//       value: formatCancellationReasonLabel(
//         appointment?.cancellation_reason_detail ||
//           appointment?.patient_cancellation_reason ||
//           appointment?.cancellation_reason,
//       ) || undefined,
//     },
//     { icon: 'refresh-outline', label: 'Reschedule Reason', value: appointment?.reschedule_reason },
//   ].filter(field => field.value !== undefined && field.value !== null && field.value !== '');

//   const renderInfoFields = (fields: typeof patientFields | typeof appointmentFields) =>
//     fields.map((field: any, index: number) => (
//       <React.Fragment key={field.label}>
//         {index > 0 ? <View style={styles.infoDivider} /> : null}
//         <View style={styles.infoRow}>
//           <View style={styles.infoLabelWrap}>
//             <View style={styles.infoIconCircle}>
//               <Ionicons name={field.icon as any} size={14} color={Theme.emerald} />
//             </View>
//             <Text style={styles.infoLabel}>{field.label}</Text>
//           </View>
//           {field.isAmount && field.amountValue != null ? (
//             <RupeeAmount
//               value={field.amountValue}
//               style={styles.infoValue}
//               iconSize={14}
//               iconColor={Theme.emerald}
//             />
//           ) : (
//             <Text style={styles.infoValue} numberOfLines={2}>
//               {String(field.value)}
//             </Text>
//           )}
//         </View>
//       </React.Fragment>
//     ));

//   return (
//     <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
//       <StatusBar
//         barStyle={SCREEN_THEME.statusBarStyle}
//         backgroundColor={SCREEN_THEME.statusBarBackground}
//       />

//       <AppHeader
//         title="Appointment Details"
//         onLeftPress={() => navigation.goBack()}
//       />

//       <ScrollView
//         showsVerticalScrollIndicator={false}
//         style={{ backgroundColor: SCREEN_THEME.screenBackground }}
//         refreshControl={
//           <RefreshControl
//             refreshing={refreshing}
//             onRefresh={onRefresh}
//             colors={['#0D614E']}
//             tintColor="#0D614E"
//           />
//         }>
//         {loading1 ? (
//           <AppointmentDetailSkeleton />
//         ) : (
//           <>
//             {!!normalizedAppointment?.status ? (
//               <View style={styles.statusRow}>
//                 <View style={[styles.statusPill, { backgroundColor: statusStyle.backgroundColor }]}>
//                   <View style={[styles.statusDot, { backgroundColor: statusStyle.color }]} />
//                   <Text style={[styles.statusPillText, { color: statusStyle.color }]}>
//                     {formatAppointmentStatusLabel(normalizedAppointment.status)}
//                   </Text>
//                 </View>
//               </View>
//             ) : null}

//             <DoctorDetail
//               refreshData={() => fetchDetail?.()}
//               data={detail}
//               token={token}
//               navigation={navigation}
//             />

//             <View style={styles.sectionHeaderRow}>
//               <Ionicons name="person-outline" size={15} color={Theme.gold} />
//               <Text style={styles.sectionTitle}>Patient Information</Text>
//             </View>
//             <View style={styles.card}>
//               {renderInfoFields(patientFields)}
//             </View>

//             {appointmentFields.length > 0 && (
//               <>
//                 <View style={styles.sectionHeaderRow}>
//                   <Ionicons name="clipboard-outline" size={15} color={Theme.gold} />
//                   <Text style={styles.sectionTitle}>Appointment Details</Text>
//                 </View>
//                 <View style={styles.card}>
//                   {renderInfoFields(appointmentFields)}
//                 </View>
//               </>
//             )}

//             {paymentHistory.length > 0 ? (
//               <>
//                 <View style={styles.sectionHeaderRow}>
//                   <Ionicons name="wallet-outline" size={15} color={Theme.gold} />
//                   <Text style={styles.sectionTitle}>Payment History</Text>
//                 </View>
//                 <View style={styles.card}>
//                   <PaymentHistoryTimeline history={paymentHistory} />
//                 </View>
//               </>
//             ) : null}

//             {!!detail?.appointment?.concern ? (
//               <>
//                 <View style={styles.sectionHeaderRow}>
//                   <Ionicons name="document-text-outline" size={15} color={Theme.gold} />
//                   <Text style={styles.sectionTitle}>Reason for Visit</Text>
//                 </View>

//                 <View style={styles.card}>
//                   <Text style={styles.reason}>{detail?.appointment?.concern}</Text>
//                 </View>
//               </>
//             ) : null}

//             {/* {(consultationHasPrescription(detail) ||
//               hasPrescribedData({
//                 prescription:
//                   detail?.prescription || detail?.appointment?.prescription,
//               }) || */}
//             {showPrescriptionCta ? (
//               <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
//                 <TouchableOpacity
//                   activeOpacity={0.88}
//                   style={styles.prescriptionBtn}
//                   onPress={() => {
//                     navigation.navigate('PrescriptionDetail', {
//                       appointment_id:
//                         appointment?.appointment_id ||
//                         appointment?.consultation_id ||
//                         routeLookupId,
//                       consultation_id:
//                         appointment?.consultation_id || routeLookupId,
//                     });
//                   }}
//                 >
//                   <TablerIcon name="prescription" size={18} color="#FFFFFF" />
//                   <Text style={styles.prescriptionBtnText}>
//                     View Prescription
//                   </Text>
//                   <TablerIcon name="chevron-right" size={16} color="#FFFFFF" />
//                 </TouchableOpacity>
//               </View>
//             ) : null}

//             {appointmentStatus === 'completed' ? (
//               <>
//                 <View style={styles.sectionHeaderRow}>
//                   <Ionicons name="star-outline" size={15} color={Theme.gold} />
//                   <Text style={styles.sectionTitle}>Your Review</Text>
//                 </View>

//                 <View style={styles.card}>
//                   {detail?.appointment?.review?.is_rated ? (
//                     <View>
//                       <View style={styles.ratingRow}>
//                         {Array.from({ length: 5 }).map((_, i) => (
//                           <Ionicons
//                             key={i}
//                             name={
//                               i < (detail?.appointment?.review?.rating || 0)
//                                 ? 'star'
//                                 : 'star-outline'
//                             }
//                             size={18}
//                             color={Theme.gold}
//                             style={{ marginRight: 3 }}
//                           />
//                         ))}
//                       </View>

//                       <Text style={styles.reviewText}>
//                         {detail?.appointment?.review?.review}
//                       </Text>

//                     </View>
//                   ) : (
//                     <Pressable
//                       style={styles.emptyReviewWrap}
//                       onPress={() => setShowModal(true)}
//                     >
//                       <Ionicons name="star-outline" size={26} color={Theme.divider} />
//                       <Text style={styles.emptyReview}>Tap to rate your consultation</Text>
//                     </Pressable>
//                   )}
//                 </View>
//               </>
//             ) : null}

//             {showAddToCalendar ? (
//               <View style={{ paddingHorizontal: 16, marginTop: showButtons ? 4 : 10 }}>
//                 <TouchableOpacity
//                   activeOpacity={0.85}
//                   style={styles.calendarBtn}
//                   onPress={() => {
//                     const appt = detail?.appointment ?? {};
//                     const doctor = detail?.doctor ?? {};
//                     const specialization = Array.isArray(
//                       doctor?.doctor_specialization,
//                     )
//                       ? doctor.doctor_specialization.join(', ')
//                       : doctor?.doctor_specialization ||
//                       doctor?.specialization ||
//                       doctor?.speciality ||
//                       '';
//                     navigation.navigate('AddCalendar', {
//                       appointment: {
//                         doctorName: doctor?.doctor_name,
//                         doctorImage: doctor?.doctor_image,
//                         specialization,
//                         date: appt?.appointment_date || appt?.date,
//                         startTime: appt?.start_time || appt?.time,
//                         endTime: appt?.end_time,
//                         concern: appt?.concern,
//                         hospitalName:
//                           doctor?.hospital_name || appt?.hospital_name,
//                         bookingId:
//                           appt?.consultation_id ||
//                           appt?.appointment_id ||
//                           appt?.id,
//                         status: appt?.appointment_status || appt?.status,
//                       },
//                     });
//                   }}
//                 >
//                   <View style={styles.calendarIconWrap}>
//                     <Ionicons name="calendar-outline" size={18} color={Theme.emerald} />
//                   </View>
//                   <View style={{ flex: 1 }}>
//                     <Text style={styles.calendarTitle}>Add to Calendar</Text>
//                     <Text style={styles.calendarSub}>Save this visit on your device</Text>
//                   </View>
//                   <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
//                 </TouchableOpacity>
//               </View>
//             ) : null}

//             {showButtons ? (
//               <View style={styles.actionRow}>
//                 {showRescheduleBtn ? (
//                   <TouchableOpacity
//                     activeOpacity={0.85}
//                     style={styles.rescheduleBtn}
//                     onPress={() => setShowRescheduleModal(true)}
//                   >
//                     <Ionicons name="time-outline" size={16} color={Theme.emerald} />
//                     <Text style={styles.rescheduleBtnText} numberOfLines={1}>
//                       {isRescheduleRequest ? 'Request Change' : 'Reschedule'}
//                     </Text>
//                   </TouchableOpacity>
//                 ) : null}

//                 {showCancelBtn ? (
//                   <TouchableOpacity
//                     activeOpacity={0.85}
//                     style={styles.cancelBtn}
//                     onPress={openCancelFlow}
//                   >
//                     <Text style={styles.cancelBtnText} numberOfLines={1}>
//                       Cancel
//                     </Text>
//                   </TouchableOpacity>
//                 ) : null}
//               </View>
//             ) : null}

//           </>
//         )}

//         <RescheduleModal
//           visible={showRescheduleModal && !!normalizedAppointment}
//           appointment={normalizedAppointment}
//           isRescheduleRequest={isRescheduleRequest}
//           onClose={() => setShowRescheduleModal(false)}
//           onSubmit={(payload) => {
//             const appointmentId =
//               normalizedAppointment?.appointment_id ||
//               normalizedAppointment?.consultation_id ||
//               routeLookupId;
//             if (!appointmentId) return;
//             handleReschedule(appointmentId, payload);
//             setShowRescheduleModal(false);
//           }}
//         />

//         <FeedbackModal
//           visible={showModal && !alreadyReviewed}
//           loading={false}
//           isEdit={false}
//           mode="continue"
//           initialRating={0}
//           onClose={() => {
//             setShowModal(false);
//           }}
//           onContinue={handleRatingContinue}
//         />

//         <CancelAppointmentModal
//           visible={showCancelModal}
//           onClose={() => setShowCancelModal(false)}
//           appointmentDate={
//             scheduleFields.date || normalizedAppointment?.date
//           }
//           appointmentTime={
//             scheduleFields.time || normalizedAppointment?.time
//           }
//           refundEligible={isCancelRefundEligible(
//             scheduleFields.date || normalizedAppointment?.date,
//             scheduleFields.time || normalizedAppointment?.time,
//           )}
//           onSubmit={(payload: any) => {
//             const appointmentId =
//               normalizedAppointment?.appointment_id ||
//               getAppointmentIds({
//                 rawData: detail,
//                 appointment: detail?.appointment,
//               }).appointmentId ||
//               normalizedAppointment?.consultation_id ||
//               routeLookupId;
//             if (!appointmentId) {
//               showSuccessToast('Appointment ID is missing', 'error');
//               return;
//             }
//             void handleCancel(String(appointmentId), payload);
//           }}
//         />

//         <CommonModal
//           visible={showActivatePatientModal}
//           title="Activate Patient"
//           subtitle={
//             detail?.appointment?.patient?.patient_name
//               ? `${detail.appointment.patient.patient_name} is not the active profile. Activate this patient to cancel the appointment.`
//               : 'This appointment belongs to an inactive patient profile. Activate that patient to cancel the appointment.'
//           }
//           icon="👤"
//           cancelText="Not now"
//           confirmText="Activate & continue"
//           loading={activatingPatient}
//           stackButtons
//           onClose={() => {
//             if (activatingPatient) return;
//             setShowActivatePatientModal(false);
//           }}
//           onConfirm={confirmActivatePatientThenCancel}
//         />
//       </ScrollView>
//     </SafeAreaView>
//   );
// };

// export default AppointmentDetailScreen;

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: SCREEN_THEME.screenBackground,
//   },

//   // ---------- Status pill (top) ----------
//   statusRow: {
//     paddingHorizontal: 16,
//     paddingTop: 8,
//   },
//   statusPill: {
//     alignSelf: 'flex-start',
//     flexDirection: 'row',
//     alignItems: 'center',
//     paddingVertical: 5,
//     paddingHorizontal: 10,
//     borderRadius: 16,
//   },
//   statusDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//     marginRight: 6,
//   },
//   statusPillText: {
//     fontSize: 11,
//     fontFamily: Fonts.PoppinsSemiBold,
//     textTransform: 'capitalize',
//     letterSpacing: 0.2,
//   },

//   sectionHeaderRow: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     marginTop: 16,
//     marginHorizontal: 16,
//     marginBottom: 6,
//   },

//   consultSectionWrap: {
//     marginHorizontal: 6,
//     marginTop: 8,
//   },

//   sectionTitle: {
//     marginLeft: 6,
//     fontSize: 12,
//     fontFamily: Fonts.PoppinsSemiBold,
//     color: Theme.ink,
//     letterSpacing: 0.5,
//     textTransform: 'uppercase',
//   },

//   card: {
//     backgroundColor: Theme.cardBg,
//     marginHorizontal: 16,
//     marginTop: 0,
//     paddingHorizontal: 14,
//     paddingVertical: 10,
//     borderRadius: 16,
//     borderWidth: 1,
//     borderColor: Theme.cardBorder,
//   },

//   // ---------- Hero (Doctor) card ----------
//   heroCard: {
//     marginHorizontal: 16,
//     marginTop: 10,
//     borderRadius: 16,
//     borderWidth: 1,
//     borderColor: '#D8EBE4',
//     padding: 12,
//     overflow: 'hidden',
//   },

//   heroTopRow: {
//     flexDirection: 'row',
//     alignItems: 'center',
//   },

//   heroAvatar: {
//     width: 56,
//     height: 56,
//     borderRadius: 14,
//     backgroundColor: '#EFE9DC',
//   },

//   heroInfo: {
//     flex: 1,
//     marginLeft: 12,
//     minWidth: 0,
//   },

//   heroNameRow: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     gap: 8,
//   },

//   heroBody: {
//     marginTop: 12,
//   },

//   heroActions: {
//     marginTop: 10,
//   },

//   row: {
//     flexDirection: 'row',
//     alignItems: 'center',
//   },

//   doctorName: {
//     flex: 1,
//     fontSize: 15,
//     fontFamily: Fonts.PoppinsSemiBold,
//     color: Theme.ink,
//     marginBottom: 2,
//   },

//   specialtyText: {
//     fontSize: 12,
//     fontFamily: Fonts.PoppinsMedium,
//     color: Theme.subInk,
//   },

//   liveBadge: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     backgroundColor: 'rgba(239,68,68,0.92)',
//     paddingHorizontal: 8,
//     paddingVertical: 3,
//     borderRadius: 12,
//   },

//   liveBadgeDot: {
//     width: 5,
//     height: 5,
//     borderRadius: 2.5,
//     backgroundColor: '#fff',
//     marginRight: 4,
//   },

//   liveBadgeText: {
//     fontSize: 9,
//     fontFamily: Fonts.PoppinsSemiBold,
//     color: '#fff',
//     letterSpacing: 0.4,
//   },

//   divider: {
//     height: 1,
//     backgroundColor: Theme.divider,
//     marginVertical: 10,
//   },

//   dateTimeBox: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     backgroundColor: '#FBF9F4',
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: Theme.divider,
//   },

//   dtItem: {
//     flex: 1,
//     flexDirection: 'row',
//     alignItems: 'center',
//     paddingVertical: 8,
//     paddingHorizontal: 10,
//   },

//   dtDividerVertical: {
//     width: 1,
//     height: 28,
//     backgroundColor: Theme.divider,
//   },

//   iconCircle: {
//     width: 28,
//     height: 28,
//     borderRadius: 8,
//     backgroundColor: Theme.goldSoft,
//     justifyContent: 'center',
//     alignItems: 'center',
//     marginRight: 8,
//   },

//   textContainer: {
//     flexDirection: 'column',
//     flex: 1,
//     minWidth: 0,
//   },

//   label: {
//     marginBottom: 1,
//     fontSize: 10,
//     color: Theme.subInk,
//     fontFamily: Fonts.PoppinsMedium,
//     letterSpacing: 0.3,
//   },

//   value: {
//     fontFamily: Fonts.PoppinsSemiBold,
//     fontSize: 12,
//     color: Theme.ink,
//   },

//   primaryBtn: {
//     borderRadius: 12,
//     paddingVertical: 12,
//     alignItems: 'center',
//     justifyContent: 'center',
//     marginTop: 4,
//     ...shadow('md'),
//   },

//   content: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     justifyContent: 'center',
//   },

//   primaryText: {
//     color: '#fff',
//     marginLeft: 8,
//     fontSize: 14,
//     fontFamily: Fonts.PoppinsSemiBold,
//     letterSpacing: 0.2,
//   },

//   secondaryBtn: {
//     flexDirection: 'row',
//     backgroundColor: Theme.emeraldSoft,
//     marginTop: 8,
//     paddingVertical: 11,
//     borderRadius: 12,
//     alignItems: 'center',
//     justifyContent: 'center',
//   },

//   secondaryText: {
//     color: Theme.emerald,
//     marginLeft: 8,
//     fontSize: 13,
//     fontFamily: Fonts.PoppinsSemiBold,
//   },

//   infoRow: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     justifyContent: 'space-between',
//     paddingVertical: 8,
//   },

//   infoLabelWrap: {
//     flexDirection: 'row',
//     alignItems: 'center',
//   },

//   infoIconCircle: {
//     width: 24,
//     height: 24,
//     borderRadius: 7,
//     backgroundColor: Theme.emeraldSoft,
//     justifyContent: 'center',
//     alignItems: 'center',
//     marginRight: 8,
//   },

//   infoDivider: {
//     height: 1,
//     backgroundColor: Theme.divider,
//   },

//   infoLabel: {
//     fontSize: 12,
//     color: Theme.subInk,
//     fontFamily: Fonts.PoppinsMedium,
//   },

//   infoValue: {
//     flexShrink: 1,
//     marginLeft: 10,
//     textAlign: 'right',
//     fontSize: 13,
//     color: Theme.ink,
//     fontFamily: Fonts.PoppinsSemiBold,
//   },

//   reason: {
//     fontSize: 13,
//     color: '#4B5563',
//     lineHeight: 19,
//     fontFamily: Fonts.PoppinsMedium,
//     fontStyle: 'italic',
//   },

//   ratingRow: {
//     flexDirection: 'row',
//     marginBottom: 10,
//   },

//   editReviewBtn: {
//     marginTop: 14,
//     alignSelf: 'flex-start',
//     flexDirection: 'row',
//     alignItems: 'center',
//     justifyContent: 'center',
//     paddingHorizontal: 14,
//     paddingVertical: 10,
//     backgroundColor: '#ECFDF5',
//     borderWidth: 1,
//     borderColor: '#A7F3D0',
//     borderRadius: 10,
//   },

//   editReviewText: {
//     marginLeft: 6,
//     fontSize: 14,
//     color: Colors.primaryColor,
//     fontFamily: Fonts.PoppinsSemiBold,
//   },
//   reviewText: {
//     fontSize: 14,
//     color: Theme.ink,
//     lineHeight: 20,
//     fontFamily: Fonts.PoppinsMedium,
//   },
//   reviewSubmittedHint: {
//     marginTop: 10,
//     fontSize: 12,
//     color: Theme.subInk,
//     fontFamily: Fonts.PoppinsMedium,
//   },

//   emptyReviewWrap: {
//     alignItems: 'center',
//     paddingVertical: 8,
//   },

//   emptyReview: {
//     marginTop: 6,
//     fontSize: 13,
//     color: Theme.subInk,
//     fontFamily: Fonts.PoppinsMedium,
//     fontStyle: 'italic',
//   },

//   outlineBtn: {
//     flexDirection: 'row',
//     marginTop: 10,
//     borderWidth: 1.2,
//     borderColor: Theme.emerald,
//     paddingVertical: 12,
//     borderRadius: 12,
//     alignItems: 'center',
//     justifyContent: 'center',
//     backgroundColor: '#fff',
//   },

//   outlineBtnText: {
//     marginLeft: 8,
//     fontSize: 14,
//     fontFamily: Fonts.PoppinsSemiBold,
//     color: Theme.emerald,
//   },

//   calendarBtn: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     gap: 10,
//     backgroundColor: '#FFFFFF',
//     borderRadius: 14,
//     borderWidth: 1,
//     borderColor: '#D8EBE4',
//     paddingHorizontal: 12,
//     paddingVertical: 12,
//   },
//   calendarIconWrap: {
//     width: 36,
//     height: 36,
//     borderRadius: 10,
//     backgroundColor: '#F0F8F5',
//     alignItems: 'center',
//     justifyContent: 'center',
//   },
//   calendarTitle: {
//     fontSize: 14,
//     color: '#0F172A',
//     fontFamily: Fonts.PoppinsSemiBold,
//   },
//   calendarSub: {
//     marginTop: 1,
//     fontSize: 12,
//     color: '#64748B',
//     fontFamily: Fonts.PoppinsRegular,
//   },

//   actionRow: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     gap: 10,
//     paddingHorizontal: 16,
//     marginTop: 12,
//     marginBottom: 24,
//   },

//   rescheduleBtn: {
//     flex: 1,
//     flexDirection: 'row',
//     alignItems: 'center',
//     justifyContent: 'center',
//     gap: 6,
//     paddingVertical: 13,
//     borderRadius: 12,
//     borderWidth: 1.2,
//     borderColor: Theme.emerald,
//     backgroundColor: '#FFFFFF',
//   },
//   rescheduleBtnText: {
//     fontSize: 13,
//     fontFamily: Fonts.PoppinsSemiBold,
//     color: Theme.emerald,
//   },

//   prescriptionBtn: {
//     minHeight: 50,
//     borderRadius: 14,
//     backgroundColor: Theme.emerald,
//     flexDirection: 'row',
//     alignItems: 'center',
//     justifyContent: 'center',
//     gap: 8,
//     paddingHorizontal: 16,
//   },

//   prescriptionBtnDisabled: {
//     backgroundColor: '#E2E8F0',
//   },

//   prescriptionBtnText: {
//     flex: 1,
//     fontSize: 14,
//     color: '#FFFFFF',
//     fontFamily: Fonts.PoppinsSemiBold,
//   },

//   prescriptionBtnTextDisabled: {
//     color: '#64748B',
//   },
//   cancelBtn: {
//     flex: 1,
//     marginTop: 0,
//     marginBottom: 0,
//     paddingVertical: 13,
//     borderRadius: 12,

//     paddingHorizontal: 10,
//     borderWidth: 1,
//     borderColor: '#FECACA',
//     alignItems: 'center',
//     justifyContent: 'center', 
//     backgroundColor: Theme.dangerSoft,
//   },

//   cancelBtnText: {
//     fontSize: 13,
//     fontFamily: Fonts.PoppinsSemiBold,
//     color: Theme.danger,
//   },
// });


import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  BackHandler,
  Platform,
  Pressable,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import AppHeader from '../../components/AppHeader';
import { Fonts } from '../../common/Fonts';
import { Foundation, Ionicons } from '../../common/Vector';
import { Colors } from '../../common/Colors';
import * as _CONSULT_SERVICE from '../../services/ConsultServce';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppointmentDetailSkeleton } from '../../simmerScreen/ShimmerHook';
import RescheduleModal from '../../components/RescheduleModal';
import CancelAppointmentModal, {
  formatCancellationReasonLabel,
} from '../../components/CancelAppointModal';
import { handleAppointmentAction } from '../../hooks/AppointmentData';
import { showSuccessToast } from '../../config/Key';
import { CallEvents, CALL_ENDED } from '../../common/Utils';
import { apiGetCallStatus } from '../../services/videoCallApi';
import { getValidAccessToken } from '../../services/APIconfig';
import FeedbackModal from '../../components/FeedbackModal';
import TablerIcon from '../../components/TablerIcon';
import { getAppointmentShareMessage } from '../../utils/shareMessage';
import { handleShareAction } from '../../hooks/DownloadFuction';
import { getFollowUpInfo } from '../../utils/prescriptionDetailUtils';
import {
  buildVideoCallNavParams,
  canOfferCancel,
  canOfferReschedule,
  isCancelRefundEligible,
  formatAppointmentDateFull,
  formatAppointmentStatusLabel,
  formatAppointmentTimeLabel,
  getAppointmentActorLabel,
  getAppointmentIds,
  getAppointmentPatientId,
  normalizeAppointmentListItem,
  resolveAppointmentLookupId,
  resolveAppointmentDateTime,
  resolveAppointmentStatus,
  isActiveAppointmentStatus,
  isAppointmentInPast,
} from '../../utils/appointmentUtils';
import { useJoinWindow } from '../../hooks/useJoinWindow';
import { isDoctorChatButtonVisible } from '../../chatSystem/utils/chatAccessUtils';
import { getStatusStyle, shadow, Theme } from '../../common/DataInterface';
import DoctorConsultationSection from '../../components/consult/DoctorConsultationSection';
import { consultationHasPrescription } from '../../utils/prescriptionDetailUtils';
import { hasPrescribedData } from '../../utils/doctorSlipUtils';
import { formatRupee, RupeeAmount } from '../../utils/currencyUtils';
import { SCREEN_THEME } from '../../constants/screenTheme';
import CommonModal from '../../components/LogoutModal';
import { usePatientData } from '../../hooks/usePatientData';
import DoctorAvatar from '../../components/DoctorAvatar';
import DietitianBadge from '../../components/DietitianBadge';
import LinearGradient from 'react-native-linear-gradient';
import PaymentHistoryTimeline from '../../components/PaymentHistoryTimeline';
import {
  getCompletedRefund,
  getPaymentBreakdown,
  getPaymentHistory,
  getRefundHistory,
} from '../../utils/paymentHistoryUtils';
import PaymentBreakdownCard from '../../components/PaymentBreakdownCard';
import { resolveDocumentAccess } from '../../payment/documentAccess';
import DoctorReferralSection from '../../components/consult/DoctorReferralSection';
import DietReferralSection from '../../components/consult/DietReferralSection';
import { useDoctorReferrals } from '../../hooks/useDoctorReferrals';
import { openReferralTarget } from '../../utils/doctorReferralUtils';

const PrimaryButton = ({
  title,
  onPress,
  page,
}: {
  title: string;
  page: string;
  onPress?: () => void;
}) => {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={[
        styles.primaryBtn,
        { backgroundColor: page === 'appoint' ? Theme.emerald : Theme.danger },
      ]}
      onPress={onPress}
    >
      <View style={styles.content}>
        <Ionicons name="videocam" size={18} color="#fff" />
        <Text style={styles.primaryText}>{title}</Text>
      </View>
    </TouchableOpacity>
  );
};

type Props = {
  data: any;
  refreshData: () => void;
  navigation: any;
  token: any;
  onOpenChat?: () => void;
};

const DoctorDetail = ({ data, refreshData, navigation, token, onOpenChat }: Props) => {
  const { width: screenW } = useWindowDimensions();
  const stackDateTime = screenW < 360;
  const appointmentData = {
    doctorName: data?.doctor?.doctor_name || '',
    doctor_image: data?.doctor?.doctor_image || '',
    consultationId: resolveAppointmentLookupId({
      rawData: data,
      appointment: data?.appointment,
    }),
    patientName: data?.appointment?.patient?.patient_name || '',
    patientAvatar: data?.appointment?.patient?.patient_image || '',
  };

  const appointmentStatusKey = String(
    resolveAppointmentStatus(data) ||
      data?.appointment?.appointment_status ||
      '',
  )
    .trim()
    .toLowerCase();
  const isLive =
    isActiveAppointmentStatus(appointmentStatusKey) &&
    String(data?.appointment?.call_status || '').toLowerCase() ===
      'in_progress';
  const liveAppointmentId = String(
    data?.appointment?.appointment_id ||
      data?.appointment?.consultation_id ||
      data?.appointment_id ||
      data?.consultation_id ||
      appointmentData.consultationId ||
      '',
  ).trim();
  const [liveCallEnded, setLiveCallEnded] = useState(false);
  const [liveCallStatus, setLiveCallStatus] = useState('');
  const [doctorInCall, setDoctorInCall] = useState<boolean | null>(null);

  const applyLiveCallStatus = useCallback((status: any) => {
    const callStatus = String(status?.call_status || '')
      .trim()
      .toLowerCase();
    if (callStatus) setLiveCallStatus(callStatus);
    if (status && 'doctor_join' in status) {
      const value = status.doctor_join;
      setDoctorInCall(value != null && value !== '' && value !== false);
    }
    if (
      callStatus === 'ended' ||
      callStatus === 'completed' ||
      callStatus === 'cancelled' ||
      callStatus === 'canceled' ||
      callStatus === 'no_show' ||
      callStatus === 'missed'
    ) {
      setLiveCallEnded(true);
    } else if (callStatus === 'in_progress') {
      setLiveCallEnded(false);
    }
  }, []);

  const refreshLiveCallStatus = useCallback(async () => {
    if (!liveAppointmentId) return;
    try {
      const status = await apiGetCallStatus(liveAppointmentId);
      applyLiveCallStatus(status);
    } catch {
      // Keep the last known live state if the status check fails.
    }
  }, [applyLiveCallStatus, liveAppointmentId]);

  useEffect(() => {
    setLiveCallEnded(false);
    setLiveCallStatus('');
    setDoctorInCall(null);
  }, [liveAppointmentId]);

  useEffect(() => {
    if (!liveAppointmentId || !isActiveAppointmentStatus(appointmentStatusKey)) {
      return;
    }
    void refreshLiveCallStatus();
    const timer = setInterval(() => {
      void refreshLiveCallStatus();
    }, 3000);
    return () => clearInterval(timer);
  }, [appointmentStatusKey, liveAppointmentId, refreshLiveCallStatus]);

  useFocusEffect(
    useCallback(() => {
      void refreshLiveCallStatus();
    }, [refreshLiveCallStatus]),
  );

  useEffect(() => {
    const sub = CallEvents.addListener(CALL_ENDED, (...args: unknown[]) => {
      const payload = args[0] as
        | { appointmentId?: string; consultationId?: string }
        | undefined;
      const endedIds = [payload?.appointmentId, payload?.consultationId]
        .map(value => String(value || '').trim())
        .filter(Boolean);
      if (!endedIds.length || endedIds.includes(liveAppointmentId)) {
        setLiveCallEnded(true);
        setLiveCallStatus('ended');
        setDoctorInCall(false);
      }
    });
    return () => sub.remove();
  }, [liveAppointmentId]);

  const joinAppointment = {
    ...data,
    appointment: data?.appointment,
    status: appointmentStatusKey || data?.appointment?.appointment_status,
    call_status: data?.appointment?.call_status,
    date: data?.appointment?.appointment_date,
    time: data?.appointment?.start_time,
    endTime: data?.appointment?.end_time,
    end_time: data?.appointment?.end_time,
  };
  // Same 5‑min → end_time window as Home banner / appointment list
  const canJoin = useJoinWindow(joinAppointment, 5);
  const liveCallStatusKey = String(
    liveCallStatus || data?.appointment?.call_status || '',
  )
    .trim()
    .toLowerCase();
  const showLiveBadge =
    canJoin &&
    isLive &&
    !liveCallEnded &&
    liveCallStatusKey === 'in_progress' &&
    doctorInCall !== false;
  // Chat: appointment day through 3 days later, or until a later follow-up date.
  const followUpDate =
    getFollowUpInfo(data?.prescription, data?.appointment).date ||
    data?.appointment?.follow_up?.date ||
    data?.appointment?.follow_up?.follow_up_date ||
    data?.appointment?.follow_up_date ||
    data?.follow_up?.date ||
    data?.follow_up?.follow_up_date ||
    null;
  const canOpenChat =
    !!appointmentData.consultationId &&
    isDoctorChatButtonVisible({
      appointmentDate: data?.appointment?.appointment_date,
      followUpDate,
      status: appointmentStatusKey,
    });

  const showJoin = canJoin && appointmentStatusKey === 'confirmed';
  const showActions = showJoin || canOpenChat;
  const dateTimeBlock = (
    <View style={styles.heroBody}>
      <View style={[styles.dateTimeBox, stackDateTime && styles.dateTimeBoxStack]}>
        <View style={[styles.dtItem, stackDateTime && styles.dtItemStack]}>
          <View style={styles.iconCircle}>
            <TablerIcon name="calendar" size={16} color={Colors.primaryColor} />
          </View>
          <View style={styles.textContainer}>
            <Text style={styles.label}>DATE</Text>
            <Text style={styles.value} numberOfLines={2}>
              {formatAppointmentDateFull(data?.appointment?.appointment_date) ||
                data?.appointment?.appointment_date}
            </Text>
          </View>
        </View>

        <View
          style={stackDateTime ? styles.dtDividerHorizontal : styles.dtDividerVertical}
        />

        <View style={[styles.dtItem, stackDateTime && styles.dtItemStack]}>
          <View style={styles.iconCircle}>
            <TablerIcon name="clock" size={16} color={Colors.primaryColor} />
          </View>
          <View style={styles.textContainer}>
            <Text style={styles.label}>TIME</Text>
            <Text style={styles.value} numberOfLines={2}>
              {formatAppointmentTimeLabel(data?.appointment?.start_time)}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.heroCard}>
      <LinearGradient
        colors={['#E8F8F2', '#FFFFFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[
          styles.heroCardGradient,
          Platform.OS === 'ios' && styles.heroCardGradientIos,
        ]}
      >
        <View style={styles.heroTopRow}>
          <DoctorAvatar
            uri={data?.doctor?.doctor_image}
            name={data?.doctor?.doctor_name}
            doctor={data?.doctor}
            size={56}
            shape="circle"
            emptyMode="icon"
          />
          <View style={styles.heroInfo}>
            <View style={styles.heroNameRow}>
              <Text numberOfLines={2} style={styles.doctorName}>
                {data?.doctor?.doctor_name}
              </Text>
              {showLiveBadge ? (
                <View style={styles.liveBadge}>
                  <View style={styles.liveBadgeDot} />
                  <Text style={styles.liveBadgeText}>LIVE</Text>
                </View>
              ) : null}
            </View>
            <DietitianBadge doctor={data} />
            {!!data?.doctor?.doctor_specialization && (
              <Text numberOfLines={1} style={styles.specialtyText}>
                {Array.isArray(data?.doctor?.doctor_specialization)
                  ? data.doctor.doctor_specialization.join(', ')
                  : data?.doctor?.doctor_specialization}
              </Text>
            )}
          </View>
        </View>

        {Platform.OS !== 'ios' ? dateTimeBlock : null}
      </LinearGradient>

      {/* iOS LinearGradient clips the date/time row at the bottom of the doctor card. */}
      {Platform.OS === 'ios' ? (
        <View style={styles.heroDateWrapIos}>{dateTimeBlock}</View>
      ) : null}

      {/* Actions outside gradient so Chat / Join are never clipped by overflow+radius */}
      {showActions ? (
        <View style={styles.heroActions}>
          {showJoin && (
            <PrimaryButton
              title={isLive ? 'Join Video Call · Live' : 'Join Video Call'}
              page="appoint"
              onPress={() => {
                navigation.navigate(
                  'PatientVideoCallScreen',
                  buildVideoCallNavParams(
                    { rawData: data, appointment: data?.appointment },
                    {
                      role: 'patient',
                      otherPartyName: appointmentData.doctorName,
                      otherPartyImage: appointmentData.doctor_image,
                    },
                  ),
                );
              }}
            />
          )}

          {canOpenChat && (
            <TouchableOpacity
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Chat with Doctor"
              style={styles.secondaryBtn}
              onPress={() => onOpenChat?.()}
            >
              <View style={styles.secondaryBtnInner}>
                <TablerIcon name="message" size={18} color={Theme.emerald} />
                <Text style={styles.secondaryText} numberOfLines={1}>
                  Chat with Doctor
                </Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
      ) : null}
    </View>
  );
};

const AppointmentDetailScreen = ({ route, navigation }: any) => {
  const routeLookupId = resolveAppointmentLookupId({
    consultation_id: route.params?.consultation_id,
    appointment_id:
      route.params?.appointment_id ??
      route.params?.appointmentId ??
      route.params?.id,
    id: route.params?.id ?? route.params?.appointmentId,
  });

  const [loading1, setLoading] = React.useState(true);
  const [detail, setDetail] = React.useState<any>(null);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [token, setToken] = useState('');
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showActivatePatientModal, setShowActivatePatientModal] =
    useState(false);
  const [activatingPatient, setActivatingPatient] = useState(false);
  const [pendingPatientAction, setPendingPatientAction] = useState<
    'cancel' | 'chat' | null
  >(null);
  const [refreshing, setRefreshing] = useState(false);
  const { fetchPatients, switchPatient } = usePatientData();

  const [showModal, setShowModal] = useState(false);
  const referralLookupIds = [
    routeLookupId,
    route.params?.appointment_id,
    route.params?.consultation_id,
    route.params?.appointmentId,
    route.params?.id,
  ];
  const {
    referrals,
    busyId: referralBusyId,
    fetchReferrals,
    confirmReferral,
    declineReferral,
    openPayment,
  } = useDoctorReferrals(referralLookupIds);
  const {
    referrals: dietReferrals,
    busyId: dietReferralBusyId,
    fetchReferrals: fetchDietReferrals,
    confirmReferral: confirmDietReferral,
    declineReferral: declineDietReferral,
    openPayment: openDietPayment,
  } = useDoctorReferrals(referralLookupIds, 'diet');
  const {
    referrals: allopathyReferrals,
    busyId: allopathyBusyId,
    fetchReferrals: fetchAllopathyReferrals,
    confirmReferral: confirmAllopathyReferral,
    declineReferral: declineAllopathyReferral,
    openPayment: openAllopathyPayment,
  } = useDoctorReferrals(referralLookupIds, 'allopathy');

  const alreadyReviewed = detail?.appointment?.review?.is_rated === true;

  const shouldShowReviewModal =
    detail?.appointment?.appointment_status?.toLowerCase() === 'completed' &&
    !alreadyReviewed;

  useEffect(() => {
    if (!shouldShowReviewModal) return;
    const timer = setTimeout(() => {
      setShowModal(true);
    }, 2000);
    return () => clearTimeout(timer);
  }, [shouldShowReviewModal]);

  useEffect(() => {
    if (!showModal) return;
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => backHandler.remove();
  }, [showModal]);

  useLayoutEffect(() => {
    navigation.setOptions({ gestureEnabled: !showModal });
  }, [navigation, showModal]);

  const openShareExperience = (rating: number) => {
    if (alreadyReviewed) {
      showSuccessToast('You have already reviewed this consultation', 'error');
      return;
    }

    const reviewAppointmentId =
      getAppointmentIds({
        rawData: detail,
        appointment: detail?.appointment,
      }).appointmentId ||
      detail?.appointment?.appointment_id ||
      routeLookupId;

    navigation.navigate('ShareExperienceScreen', {
      entityType: 'doctor',
      entityName: detail?.doctor?.doctor_name ?? 'Doctor',
      entitySubtitle: detail?.doctor?.doctor_specialization ?? '',
      appointmentId: reviewAppointmentId,
      initialRating: rating,
      initialReview: '',
      initialImages: [],
      isEdit: false,
    });
  };

  const handleRatingContinue = (rating: number) => {
    setShowModal(false);
    openShareExperience(rating);
  };

  const fetchGenRef = useRef(0);

  const fetchDetail = useCallback(async (opts?: { silent?: boolean }) => {
    if (!routeLookupId) {
      showSuccessToast('Appointment ID is missing', 'error');
      setLoading(false);
      setDetail(null);
      await fetchReferrals();
      await fetchDietReferrals();
      await fetchAllopathyReferrals();
      return;
    }

    const gen = ++fetchGenRef.current;

    try {
      if (!opts?.silent) {
        setLoading(true);
      }
      const res = await _CONSULT_SERVICE.getAppointmentDetail(routeLookupId);
      if (gen !== fetchGenRef.current) return;
      console.log('APPOINTMENT_DETAIL_RESPONSE', res);
      if (!res?.success) {
        showSuccessToast(res?.message || 'Appointment not found', 'error');
        setDetail(null);
        return;
      }
      setDetail(res?.data ?? null);
    } catch (error) {
      if (gen !== fetchGenRef.current) return;
      showSuccessToast('Something went wrong', 'error');
    } finally {
      if (gen === fetchGenRef.current) {
        setLoading(false);
        await fetchReferrals();
        await fetchDietReferrals();
        await fetchAllopathyReferrals();
      }
    }
  }, [routeLookupId, fetchReferrals, fetchDietReferrals, fetchAllopathyReferrals]);

  useEffect(() => {
    const init = async () => {
      const userToken = await getValidAccessToken();
      setToken(userToken);
    };
    init();
    fetchDetail();
  }, [fetchDetail]);

  const skipFocusFetchRef = useRef(true);

  useFocusEffect(
    useCallback(() => {
      // Skip the first focus (mount already fetches) to avoid double API call.
      if (skipFocusFetchRef.current) {
        skipFocusFetchRef.current = false;
        return;
      }
      if (routeLookupId) {
        fetchDetail({ silent: true });
      }
    }, [routeLookupId, fetchDetail]),
  );

  const normalizedAppointment = useMemo(() => {
    if (!detail?.appointment) return null;
    const item = detail;
    const ids = getAppointmentIds({
      rawData: detail,
      appointment: detail?.appointment,
    });

    return {
      consultation_id: ids.consultationId || ids.appointmentId,
      appointment_id: ids.appointmentId || ids.consultationId,
      doctorName: item.doctor?.doctor_name || '',
      specialty: item.doctor?.doctor_specialization || 'General Physician',
      date: item.appointment?.appointment_date,
      time: item?.appointment?.start_time,
      status: resolveAppointmentStatus(item) || item?.appointment?.appointment_status,
      call_status: item?.appointment?.call_status,
      image: item.doctor?.doctor_image,
      availability: item.availability || [],
      rawData: item,
    };
  }, [detail]);

  const hasPrescription = consultationHasPrescription(detail);
  const appointmentStatus = normalizedAppointment?.status?.toLowerCase();
  const showPrescriptionCta =
    hasPrescription &&
    [
      'completed',
      'cancelled',
      'missed',
      'expired',
      'no_show',
      'noshow',
    ].includes(String(appointmentStatus || ''));

  const scheduleFields = resolveAppointmentDateTime({
    ...normalizedAppointment,
    appointment: detail?.appointment,
    rawData: detail,
  });
  const modifyItem = {
    ...normalizedAppointment,
    appointment: detail?.appointment,
    rawData: detail,
    status: appointmentStatus,
  };
  const showRescheduleBtn = canOfferReschedule(
    appointmentStatus,
    scheduleFields.date || normalizedAppointment?.date,
    scheduleFields.time || normalizedAppointment?.time,
    modifyItem,
  );
  const showCancelBtn = canOfferCancel(
    appointmentStatus,
    scheduleFields.date || normalizedAppointment?.date,
    scheduleFields.time || normalizedAppointment?.time,
  );
  const existingRefund = getCompletedRefund(
    appointmentStatus,
    detail,
    detail?.appointment,
  );
  const showRequestRefundBtn =
    !showCancelBtn &&
    !existingRefund &&
    ['missed', 'no_show', 'noshow', 'expired'].includes(
      String(appointmentStatus || ''),
    );
  const showButtons = showRescheduleBtn || showCancelBtn || showRequestRefundBtn;
  const isRescheduleRequest = appointmentStatus === 'reschedule';

  // Hide calendar for cancelled / terminal visits and once the slot is past.
  const showAddToCalendar = useMemo(() => {
    if (!detail?.appointment) return false;
    const status = String(appointmentStatus || '').toLowerCase();
    if (
      [
        'cancelled',
        'canceled',
        'missed',
        'expired',
        'no_show',
        'noshow',
        'rejected',
        'cancellation_requested',
        'completed',
      ].includes(status)
    ) {
      return false;
    }
    return !isAppointmentInPast({
      ...detail.appointment,
      appointment: detail.appointment,
      date: scheduleFields.date || detail.appointment.appointment_date,
      time: scheduleFields.time || detail.appointment.start_time,
      end_time: detail.appointment.end_time,
      endTime: detail.appointment.end_time,
    });
  }, [detail, scheduleFields.date, scheduleFields.time, appointmentStatus]);

  // status pill color mapping — luxury muted tones instead of loud flat colors
  const statusStyleMap: Record<string, { bg: string; text: string }> = {
    completed: { bg: Theme.emeraldSoft, text: Theme.emerald },
    cancelled: { bg: Theme.dangerSoft, text: Theme.danger },
    rescheduled: { bg: Theme.goldSoft, text: Theme.gold },
    reschedule: { bg: Theme.goldSoft, text: Theme.gold },
    confirmed: { bg: Theme.emeraldSoft, text: Theme.emerald },
    pending: { bg: '#F1EEE7', text: Theme.subInk },
  };

  const statusStyle = useMemo(
    () => getStatusStyle(appointmentStatus),
    [appointmentStatus]

  );

  const handleReschedule = async (
    appointmentId: string,
    payload: {
      action: string;
      availability: string | number;
      reschedule_reason?: string;
      cancellation_reason?: string;
      cancellation_reason_detail?: string;
    }
  ) => {
    let payloadSend: any = { action: payload.action };

    switch (payload.action) {
      case 'reschedule':
        payloadSend.availability = String(payload.availability);
        payloadSend.reschedule_reason = payload.reschedule_reason;
        break;
      case 'confirm_reschedule':
        payloadSend.availability = String(payload.availability);
        break;
      case 'cancel':
        payloadSend.cancellation_reason = payload.cancellation_reason;
        if (payload.cancellation_reason_detail) {
          payloadSend.cancellation_reason_detail =
            payload.cancellation_reason_detail;
        }
        break;
    }

    const res = await handleAppointmentAction({ appointmentId, payload: payloadSend });

    if (res?.success) {
      fetchDetail?.();
      setShowRescheduleModal(false);
      showSuccessToast(res.message, 'success');
      return;
    }

    showSuccessToast(res?.message || 'You cannot reschedule multiple times', 'error');
  };

  const navigateToAppointmentChat = useCallback(() => {
    const appt = detail?.appointment;
    navigation.navigate('ChatScreen', {
      doctorName: detail?.doctor?.doctor_name,
      doctorAvatar: detail?.doctor?.doctor_image,
      patientName: appt?.patient?.patient_name,
      patientAvatar: appt?.patient?.patient_image,
      appointmentId: resolveAppointmentLookupId({
        rawData: detail,
        appointment: appt,
      }),
      role: 'patient',
      appointmentDate: appt?.appointment_date,
      chatContext: {
        call_status: appt?.call_status,
        appointment_status: appt?.appointment_status,
        appointment_date: appt?.appointment_date,
        follow_up:
          appt?.follow_up ||
          detail?.prescription?.follow_up ||
          detail?.follow_up,
      },
    });
  }, [detail, navigation]);

  const ensureAppointmentPatientActive = useCallback(
    async (action: 'cancel' | 'chat') => {
      const patientId = getAppointmentPatientId(
        detail?.appointment
          ? {
            appointment: detail.appointment,
            patient: detail.appointment?.patient,
          }
          : detail,
      );

      if (!patientId) {
        if (action === 'cancel') setShowCancelModal(true);
        else navigateToAppointmentChat();
        return;
      }

      const list = (await fetchPatients()) || [];
      const active = list.find((p: any) => p?.is_active_profile);
      const appointmentPatient = list.find(
        (p: any) => String(p?.id) === String(patientId),
      );
      const isActiveProfile =
        String(active?.id || '') === String(patientId) ||
        appointmentPatient?.is_active_profile === true;

      if (!isActiveProfile) {
        setPendingPatientAction(action);
        setShowActivatePatientModal(true);
        return;
      }

      if (action === 'cancel') setShowCancelModal(true);
      else navigateToAppointmentChat();
    },
    [detail, fetchPatients, navigateToAppointmentChat],
  );

  const openCancelFlow = useCallback(async () => {
    await ensureAppointmentPatientActive('cancel');
  }, [ensureAppointmentPatientActive]);

  const openChatFlow = useCallback(async () => {
    await ensureAppointmentPatientActive('chat');
  }, [ensureAppointmentPatientActive]);

  const confirmActivatePatientThenContinue = useCallback(async () => {
    const action = pendingPatientAction || 'cancel';
    const patientId = getAppointmentPatientId(
      detail?.appointment
        ? { appointment: detail.appointment, patient: detail.appointment?.patient }
        : detail,
    );
    if (!patientId) {
      setShowActivatePatientModal(false);
      setPendingPatientAction(null);
      if (action === 'cancel') setShowCancelModal(true);
      else navigateToAppointmentChat();
      return;
    }

    setActivatingPatient(true);
    try {
      const ok = await switchPatient(patientId);
      if (!ok) {
        showSuccessToast(
          'Unable to activate this patient. Please try again.',
          'error',
        );
        return;
      }
      setShowActivatePatientModal(false);
      setPendingPatientAction(null);
      if (action === 'cancel') setShowCancelModal(true);
      else navigateToAppointmentChat();
    } finally {
      setActivatingPatient(false);
    }
  }, [detail, navigateToAppointmentChat, pendingPatientAction, switchPatient]);

  const handleCancel = async (
    appointmentId: string,
    payload: {
      action: string;
      cancellation_reason: string;
      cancellation_reason_detail?: string;
    }
  ) => {
    try {
      let payloadSend: any = {
        action: 'cancel',
        cancellation_reason: payload.cancellation_reason,
      };
      if (payload.cancellation_reason_detail) {
        payloadSend.cancellation_reason_detail =
          payload.cancellation_reason_detail;
      }

      const res = await handleAppointmentAction({
        appointmentId,
        payload: payloadSend,
      });

      if (res?.success) {
        setShowCancelModal(false);
        showSuccessToast(res?.message, 'success');
        navigation.navigate('Appointments');
        return;
      }

      showSuccessToast(res?.message || 'Something went wrong', 'error');
    } catch (error: any) {
      showSuccessToast(
        error?.message || 'Something went wrong while cancelling',
        'error',
      );
    }
  };

  const copyAppointmentDetails = useCallback(async () => {
    const appt = detail?.appointment ?? {};
    const doctor = detail?.doctor ?? {};
    const message = getAppointmentShareMessage({
      doctorName: doctor?.doctor_name,
      patientPhone:
        appt?.patient?.phone ||
        appt?.patient?.phone_number ||
        null,
      date: formatAppointmentDateFull(appt?.appointment_date || appt?.date),
      time: formatAppointmentTimeLabel(appt?.start_time || appt?.time),
      status: formatAppointmentStatusLabel(
        appt?.appointment_status || appt?.status,
      ),
      hospitalName: doctor?.hospital_name || appt?.hospital_name,
      consultationMode: appt?.consultation_type || appt?.mode,
      appointmentId:
        appt?.appointment_id ||
        appt?.consultation_id ||
        appt?.id ||
        routeLookupId,
    });
    await handleShareAction({
      type: 'copy',
      message,
      onComplete: () => showSuccessToast('Copied to clipboard', 'success'),
    });
  }, [detail, routeLookupId]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const { bumpGlobalRefresh } = await import('../../utils/forceRefresh');
      bumpGlobalRefresh();
      await fetchDetail?.({ silent: true });
    } catch (error) {
      console.log('REFRESH_ERROR', error);
    } finally {
      setRefreshing(false);
    }
  }, [fetchDetail]);

  const patient = detail?.appointment?.patient;
  const appointment = detail?.appointment;
  const consultationIdForInvoice = String(
    appointment?.consultation_id ||
    normalizedAppointment?.consultation_id ||
    routeLookupId ||
    '',
  ).trim();
  const documentAccess = useMemo(
    () =>
      resolveDocumentAccess(
        {
          ...(appointment || {}),
          ...(detail || {}),
          consultation_id: consultationIdForInvoice,
          consultationId: consultationIdForInvoice,
        },
        {
          kind: 'consultation',
          amount: Number(
            detail?.payment?.amount ??
            detail?.payment?.total_amount ??
            appointment?.amount ??
            appointment?.consultation_fees ??
            0,
          ),
        },
      ),
    [appointment, detail, consultationIdForInvoice],
  );

  const formatLabel = (value?: string | null, field?: string) => {
    if (!value) return '';
    if (field === 'status' || String(value).toLowerCase() === 'cancellation_requested') {
      return formatAppointmentStatusLabel(value);
    }
    return String(value)
      .replace(/_/g, ' ')
      .replace(/\b\w/g, char => char.toUpperCase());
  };

  const patientFields = [
    { icon: 'person-outline', label: 'Name', value: patient?.patient_name },
    { icon: 'people-outline', label: 'Relation', value: patient?.relation ?? patient?.patient_relation },
    { icon: 'calendar-outline', label: 'Age', value: patient?.age },
    { icon: 'body-outline', label: 'Gender', value: formatLabel(patient?.gender) },
    { icon: 'call-outline', label: 'Phone', value: patient?.phone ?? patient?.phone_number },
    { icon: 'mail-outline', label: 'Email', value: patient?.email },
  ].filter(field => field.value !== undefined && field.value !== null && field.value !== '');

  const paymentBreakdown = getPaymentBreakdown(
    detail,
    detail?.payment,
    appointment,
    appointment?.payment,
  );
  const paymentAmount =
    paymentBreakdown?.total ??
    detail?.payment?.amount ??
    appointment?.payment?.amount ??
    null;
  const paymentStatusValue =
    detail?.payment?.status ||
    appointment?.payment_status ||
    appointment?.payment?.status ||
    null;

  const paymentHistory = getPaymentHistory(detail, appointment);
  const refundHistory = getRefundHistory(
    detail,
    detail?.payment,
    appointment,
  );

  const appointmentFields = [
    { icon: 'document-text-outline', label: 'Appointment ID', value: appointment?.appointment_id ?? appointment?.id },
    { icon: 'calendar-outline', label: 'Date', value: appointment?.appointment_date },
    {
      icon: 'time-outline',
      label: 'Start Time',
      value: formatAppointmentTimeLabel(appointment?.start_time),
    },
    {
      icon: 'time-outline',
      label: 'End Time',
      value: formatAppointmentTimeLabel(appointment?.end_time),
    },
    {
      icon: 'flag-outline',
      label: 'Status',
      value: formatLabel(
        resolveAppointmentStatus({
          appointment,
          appointment_status: appointment?.appointment_status,
          status: appointment?.status,
          call_status: appointment?.call_status,
          rawData: detail,
        }) || appointment?.appointment_status,
        'status',
      ),
    },
    { icon: 'videocam-outline', label: 'Call Status', value: formatLabel(appointment?.call_status) },
    {
      icon: 'medkit-outline',
      label: 'Consultation Type',
      value: formatLabel(appointment?.consultation_type ?? appointment?.mode),
    },
    // Fee / GST / platform breakdown renders in dedicated Payment section
    !paymentBreakdown && paymentAmount != null
      ? {
        icon: 'cash-outline',
        label: 'Amount Paid',
        value: paymentAmount,
        amountValue: paymentAmount,
      }
      : null,
    !paymentBreakdown && paymentStatusValue
      ? {
        icon: 'cash-outline',
        label: 'Payment',
        value: formatLabel(paymentStatusValue),
      }
      : null,
    {
      icon: 'repeat-outline',
      label: 'Follow-up date',
      value: (() => {
        const fu = getFollowUpInfo(
          detail?.prescription || appointment?.prescription,
          appointment,
        );
        if (!fu.hasContent || !fu.date) return null;
        return fu.dateLabel || formatAppointmentDateFull(String(fu.date)) || String(fu.date);
      })(),
    },
    {
      icon: 'person-outline',
      label: 'Cancelled / missed by',
      value:
        getAppointmentActorLabel({
          ...normalizeAppointmentListItem({
            rawData: detail,
            ...appointment,
            appointment,
          }),
          cancelledBy: (() => {
            const raw =
              appointment?.cancelled_by ||
              appointment?.canceled_by ||
              appointment?.cancelled_by_role ||
              '';
            const key = String(raw).toLowerCase();
            if (key.includes('doctor')) return 'Doctor';
            if (key.includes('patient') || key.includes('user')) return 'You';
            if (key.includes('system') || key.includes('admin')) return 'System';
            return raw
              ? String(raw).replace(/[_-]+/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
              : '';
          })(),
          missedBy: (() => {
            const raw =
              appointment?.missed_by || appointment?.missed_by_role || '';
            const key = String(raw).toLowerCase();
            if (key.includes('doctor')) return 'Doctor';
            if (key.includes('patient') || key.includes('user')) return 'You';
            if (key.includes('system') || key.includes('admin')) return 'System';
            return raw
              ? String(raw).replace(/[_-]+/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
              : '';
          })(),
        }) || undefined,
    },
    {
      icon: 'close-circle-outline',
      label: 'Cancellation Reason',
      value: formatCancellationReasonLabel(
        appointment?.cancellation_reason_detail ||
        appointment?.patient_cancellation_reason ||
        appointment?.cancellation_reason,
      ) || undefined,
    },
    { icon: 'refresh-outline', label: 'Reschedule Reason', value: appointment?.reschedule_reason },
  ]
    .filter(Boolean)
    .filter(
      (field: any) =>
        field.value !== undefined && field.value !== null && field.value !== '',
    );

  const renderInfoFields = (fields: typeof patientFields | typeof appointmentFields) =>
    fields.map((field: any, index: number) => (
      <React.Fragment key={field.label}>
        {index > 0 ? <View style={styles.infoDivider} /> : null}
        <View style={styles.infoRow}>
          <View style={styles.infoLabelWrap}>
            <View style={styles.infoIconCircle}>
              <Ionicons name={field.icon as any} size={14} color={Theme.emerald} />
            </View>
            <Text style={styles.infoLabel}>{field.label}</Text>
          </View>
          {field.isAmount && field.amountValue != null ? (
            <RupeeAmount
              value={field.amountValue}
              style={styles.infoValue}
              iconSize={14}
              iconColor={Theme.emerald}
            />
          ) : (
            <Text style={styles.infoValue} numberOfLines={2}>
              {String(field.value)}
            </Text>
          )}
        </View>
      </React.Fragment>
    ));

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar
        barStyle={SCREEN_THEME.statusBarStyle}
        backgroundColor={SCREEN_THEME.statusBarBackground}
      />

      <AppHeader
        title="Appointment Details"
        onLeftPress={() => navigation.goBack()}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: SCREEN_THEME.screenBackground }}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#0D614E']}
            tintColor="#0D614E"
          />
        }>
        {loading1 ? (
          <AppointmentDetailSkeleton />
        ) : (
          <>
            {!!normalizedAppointment?.status ? (
              <View style={styles.statusRow}>
                <View style={[styles.statusPill, { backgroundColor: statusStyle.backgroundColor }]}>
                  <View style={[styles.statusDot, { backgroundColor: statusStyle.color }]} />
                  <Text style={[styles.statusPillText, { color: statusStyle.color }]}>
                    {formatAppointmentStatusLabel(normalizedAppointment.status)}
                  </Text>
                </View>
              </View>
            ) : null}

            <DoctorDetail
              onOpenChat={openChatFlow}
              refreshData={() => fetchDetail?.()}
              data={detail}
              token={token}
              navigation={navigation}
            />

            {referrals.length > 0 ? (
              <View style={{ marginHorizontal: 16, marginTop: 8 }}>
                <DoctorReferralSection
                  referrals={referrals}
                  currentAppointmentId={routeLookupId}
                  compact
                  busyId={referralBusyId}
                  onOpenAppointment={appointmentId =>
                    navigation.push('AppointmentDetails', {
                      appointment_id: appointmentId,
                    })
                  }
                  onConfirm={referral => confirmReferral(navigation, referral)}
                  onDecline={declineReferral}
                  onPay={referral => openPayment(navigation, referral)}
                />
              </View>
            ) : null}

            {allopathyReferrals.length > 0 ? (
              <View style={{ marginHorizontal: 16, marginTop: 8 }}>
                <DoctorReferralSection
                  referrals={allopathyReferrals}
                  currentAppointmentId={routeLookupId}
                  compact
                  title="Allopathy referral"
                  busyId={allopathyBusyId}
                  onOpenAppointment={appointmentId =>
                    navigation.push('AppointmentDetails', {
                      appointment_id: appointmentId,
                    })
                  }
                  onConfirm={referral =>
                    confirmAllopathyReferral(navigation, referral)
                  }
                  onDecline={declineAllopathyReferral}
                  onPay={referral => openAllopathyPayment(navigation, referral)}
                />
              </View>
            ) : null}

            {dietReferrals.length > 0 ? (
              <View style={{ marginHorizontal: 16, marginTop: 8 }}>
                <DietReferralSection
                  referrals={dietReferrals}
                  currentAppointmentId={routeLookupId}
                  compact
                  busyId={dietReferralBusyId}
                  onOpenDiet={referral => {
                    if (!openReferralTarget(navigation, referral)) {
                      showSuccessToast('Referral details unavailable', 'error');
                    }
                  }}
                  onConfirm={referral =>
                    confirmDietReferral(navigation, referral)
                  }
                  onDecline={declineDietReferral}
                  onPay={referral => openDietPayment(navigation, referral)}
                />
              </View>
            ) : null}

            <View style={styles.sectionHeaderRow}>
              <Ionicons name="person-outline" size={15} color={Theme.gold} />
              <Text style={styles.sectionTitle}>Patient Information</Text>
            </View>
            <View style={styles.card}>
              {renderInfoFields(patientFields)}
            </View>

            {appointmentFields.length > 0 && (
              <>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="clipboard-outline" size={15} color={Theme.gold} />
                  <Text style={styles.sectionTitle}>Appointment Details</Text>
                </View>
                <View style={styles.card}>
                  {renderInfoFields(appointmentFields)}
                </View>
              </>
            )}

            {paymentBreakdown ? (
              <>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="receipt-outline" size={15} color={Theme.gold} />
                  <Text style={styles.sectionTitle}>Payment Breakdown</Text>
                </View>
                <View style={styles.card}>
                  <PaymentBreakdownCard breakdown={paymentBreakdown} />
                </View>
              </>
            ) : null}

            {paymentHistory.length > 0 ? (
              <>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="wallet-outline" size={15} color={Theme.gold} />
                  <Text style={styles.sectionTitle}>Payment History</Text>
                </View>
                <View style={styles.card}>
                  <PaymentHistoryTimeline history={paymentHistory} />
                </View>
              </>
            ) : null}

            {refundHistory.length > 0 ? (
              <>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="refresh-outline" size={15} color={Theme.gold} />
                  <Text style={styles.sectionTitle}>Refund</Text>
                </View>
                <View style={styles.card}>
                  <PaymentHistoryTimeline history={refundHistory} />
                </View>
              </>
            ) : null}

            {!!detail?.appointment?.concern ? (
              <>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="document-text-outline" size={15} color={Theme.gold} />
                  <Text style={styles.sectionTitle}>Reason for Visit</Text>
                </View>

                <View style={styles.card}>
                  <Text style={styles.reason}>{detail?.appointment?.concern}</Text>
                </View>
              </>
            ) : null}

            {/* {(consultationHasPrescription(detail) ||
              hasPrescribedData({
                prescription:
                  detail?.prescription || detail?.appointment?.prescription,
              }) || */}
            {(showPrescriptionCta ||
              !!(
                appointment?.consultation_id ||
                normalizedAppointment?.consultation_id ||
                routeLookupId
              )) ? (
              <View style={{ paddingHorizontal: 16, marginTop: 12, gap: 10 }}>
                {showPrescriptionCta ? (
                  <TouchableOpacity
                    activeOpacity={0.88}
                    style={styles.prescriptionBtn}
                    onPress={() => {
                      navigation.navigate('PrescriptionDetail', {
                        appointment_id:
                          appointment?.appointment_id ||
                          appointment?.consultation_id ||
                          routeLookupId,
                        consultation_id:
                          appointment?.consultation_id || routeLookupId,
                      });
                    }}
                  >
                    <TablerIcon name="prescription" size={18} color="#FFFFFF" />
                    <Text style={styles.prescriptionBtnText}>
                      View Prescription
                    </Text>
                    <TablerIcon name="chevron-right" size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                ) : null}

                {documentAccess.showInvoice && consultationIdForInvoice ? (
                  <TouchableOpacity
                    activeOpacity={0.88}
                    style={styles.invoiceBtn}
                    onPress={() => {
                      navigation.navigate('MedicalReceipt', {
                        consultationId: consultationIdForInvoice,
                      });
                    }}
                  >
                    <TablerIcon name="receipt" size={18} color={Theme.emerald} />
                    <Text style={styles.invoiceBtnText}>Download Invoice</Text>
                    <TablerIcon
                      name="download"
                      size={16}
                      color={Theme.emerald}
                    />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {appointmentStatus === 'completed' ? (
              <>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="star-outline" size={15} color={Theme.gold} />
                  <Text style={styles.sectionTitle}>Your Review</Text>
                </View>

                <View style={styles.card}>
                  {detail?.appointment?.review?.is_rated ? (
                    <View>
                      <View style={styles.ratingRow}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Ionicons
                            key={i}
                            name={
                              i < (detail?.appointment?.review?.rating || 0)
                                ? 'star'
                                : 'star-outline'
                            }
                            size={18}
                            color={Theme.gold}
                            style={{ marginRight: 3 }}
                          />
                        ))}
                      </View>

                      <Text style={styles.reviewText}>
                        {detail?.appointment?.review?.review}
                      </Text>

                    </View>
                  ) : (
                    <Pressable
                      style={styles.emptyReviewWrap}
                      onPress={() => setShowModal(true)}
                    >
                      <Ionicons name="star-outline" size={26} color={Theme.divider} />
                      <Text style={styles.emptyReview}>Tap to rate your consultation</Text>
                    </Pressable>
                  )}
                </View>
              </>
            ) : null}

            <View style={{ paddingHorizontal: 16, marginTop: showButtons ? 4 : 10, gap: 10 }}>
              {showAddToCalendar ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.calendarBtn}
                  onPress={() => {
                    const appt = detail?.appointment ?? {};
                    const doctor = detail?.doctor ?? {};
                    const specialization = Array.isArray(
                      doctor?.doctor_specialization,
                    )
                      ? doctor.doctor_specialization.join(', ')
                      : doctor?.doctor_specialization ||
                      doctor?.specialization ||
                      doctor?.speciality ||
                      '';
                    navigation.navigate('AddCalendar', {
                      appointment: {
                        doctorName: doctor?.doctor_name,
                        doctorImage: doctor?.doctor_image,
                        specialization,
                        date: appt?.appointment_date || appt?.date,
                        startTime: appt?.start_time || appt?.time,
                        endTime: appt?.end_time,
                        concern: appt?.concern,
                        hospitalName:
                          doctor?.hospital_name || appt?.hospital_name,
                        bookingId:
                          appt?.consultation_id ||
                          appt?.appointment_id ||
                          appt?.id,
                        status: appt?.appointment_status || appt?.status,
                      },
                    });
                  }}
                >
                  <View style={styles.calendarIconWrap}>
                    <Ionicons name="calendar-outline" size={18} color={Theme.emerald} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.calendarTitle}>Add to Calendar</Text>
                    <Text style={styles.calendarSub}>Save this visit on your device</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.calendarBtn}
                onPress={copyAppointmentDetails}
              >
                <View style={styles.calendarIconWrap}>
                  <TablerIcon name="copy" size={18} color={Theme.emerald} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.calendarTitle}>Copy</Text>
                  <Text style={styles.calendarSub}>
                    Copy appointment details to clipboard
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            {showButtons ? (
              <View style={styles.actionRow}>
                {showRescheduleBtn ? (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={styles.rescheduleBtn}
                    onPress={() => setShowRescheduleModal(true)}
                  >
                    <Ionicons name="time-outline" size={16} color={Theme.emerald} />
                    <Text style={styles.rescheduleBtnText} numberOfLines={1}>
                      {isRescheduleRequest ? 'Request Change' : 'Reschedule'}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {showCancelBtn ? (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={styles.cancelBtn}
                    onPress={openCancelFlow}
                  >
                    <Text style={styles.cancelBtnText} numberOfLines={1}>
                      Cancel
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {showRequestRefundBtn ? (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={[styles.rescheduleBtn, !showRescheduleBtn && { flex: 1 }]}
                    onPress={openCancelFlow}
                  >
                    <Text style={styles.rescheduleBtnText} numberOfLines={1}>
                      Request Refund
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

          </>
        )}

        <RescheduleModal
          visible={showRescheduleModal && !!normalizedAppointment}
          appointment={normalizedAppointment}
          isRescheduleRequest={isRescheduleRequest}
          onClose={() => setShowRescheduleModal(false)}
          onSubmit={(payload) => {
            const appointmentId =
              normalizedAppointment?.appointment_id ||
              normalizedAppointment?.consultation_id ||
              routeLookupId;
            if (!appointmentId) return;
            handleReschedule(appointmentId, payload);
            setShowRescheduleModal(false);
          }}
        />

        <FeedbackModal
          visible={showModal && !alreadyReviewed}
          loading={false}
          isEdit={false}
          mode="continue"
          initialRating={0}
          onClose={() => {
            setShowModal(false);
          }}
          onContinue={handleRatingContinue}
        />

        <CancelAppointmentModal
          visible={showCancelModal}
          onClose={() => setShowCancelModal(false)}
          appointmentDate={
            scheduleFields.date || normalizedAppointment?.date
          }
          appointmentTime={
            scheduleFields.time || normalizedAppointment?.time
          }
          refundEligible={isCancelRefundEligible(
            scheduleFields.date || normalizedAppointment?.date,
            scheduleFields.time || normalizedAppointment?.time,
          )}
          onSubmit={(payload: any) => {
            const appointmentId =
              normalizedAppointment?.appointment_id ||
              getAppointmentIds({
                rawData: detail,
                appointment: detail?.appointment,
              }).appointmentId ||
              normalizedAppointment?.consultation_id ||
              routeLookupId;
            if (!appointmentId) {
              showSuccessToast('Appointment ID is missing', 'error');
              return;
            }
            void handleCancel(String(appointmentId), payload);
          }}
        />

        <CommonModal
          visible={showActivatePatientModal}
          title="Activate Patient"
          subtitle={
            detail?.appointment?.patient?.patient_name
              ? `${detail.appointment.patient.patient_name} is not the active profile. Activate this patient to continue.`
              : 'This appointment belongs to an inactive patient profile. Activate that patient to continue.'
          }
          icon="👤"
          cancelText="Not now"
          confirmText="Activate & continue"
          loading={activatingPatient}
          stackButtons
          onClose={() => {
            if (activatingPatient) return;
            setShowActivatePatientModal(false);
            setPendingPatientAction(null);
          }}
          onConfirm={confirmActivatePatientThenContinue}
        />
      </ScrollView>
    </SafeAreaView>
  );
};

export default AppointmentDetailScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SCREEN_THEME.screenBackground,
  },
  scrollContent: {
    paddingBottom: 24,
    ...Platform.select({
      ios: {
        paddingBottom: 40,
      },
    }),
  },

  // ---------- Status pill (top) ----------
  statusRow: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  statusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 16,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  statusPillText: {
    fontSize: 11,
    fontFamily: Fonts.PoppinsSemiBold,
    textTransform: 'capitalize',
    letterSpacing: 0.2,
  },

  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    marginHorizontal: 16,
    marginBottom: 6,
  },

  consultSectionWrap: {
    marginHorizontal: 6,
    marginTop: 8,
  },

  sectionTitle: {
    marginLeft: 6,
    fontSize: 12,
    fontFamily: Fonts.PoppinsSemiBold,
    color: Theme.ink,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },

  card: {
    backgroundColor: Theme.cardBg,
    marginHorizontal: 16,
    marginTop: 0,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Theme.cardBorder,
  },

  // ---------- Hero (Doctor) card ----------
  heroCard: {
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D8EBE4',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    alignSelf: 'stretch',
  },

  heroCardGradient: {
    paddingTop: 12,
    paddingHorizontal: 12,
    paddingBottom: 14,
  },

  heroCardGradientIos: {
    paddingBottom: 2,
  },

  heroDateWrapIos: {
    paddingHorizontal: 12,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
  },

  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  heroAvatar: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#EFE9DC',
  },

  heroInfo: {
    flex: 1,
    marginLeft: 12,
    minWidth: 0,
  },

  heroNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },

  heroBody: {
    marginTop: 12,
  },

  heroActions: {
    paddingHorizontal: 12,
    paddingTop: 2,
    paddingBottom: 12,
    gap: 8,
    backgroundColor: '#FFFFFF',
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  doctorName: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    lineHeight: 21,
    fontFamily: Fonts.PoppinsSemiBold,
    color: Theme.ink,
    marginBottom: 2,
  },

  specialtyText: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: Fonts.PoppinsMedium,
    color: Theme.subInk,
  },

  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239,68,68,0.92)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    flexShrink: 0,
  },

  liveBadgeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#fff',
    marginRight: 4,
  },

  liveBadgeText: {
    fontSize: 9,
    fontFamily: Fonts.PoppinsSemiBold,
    color: '#fff',
    letterSpacing: 0.4,
  },

  divider: {
    height: 1,
    backgroundColor: Theme.divider,
    marginVertical: 10,
  },

  dateTimeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FBF9F4',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Theme.divider,
    overflow: 'visible',
    ...Platform.select({
      ios: {
        minHeight: 58,
        paddingBottom: 2,
      },
    }),
  },
  dateTimeBoxStack: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },

  dtItem: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    ...Platform.select({
      ios: {
        paddingBottom: 12,
      },
    }),
  },
  dtItemStack: {
    flex: 0,
    width: '100%',
  },

  dtDividerVertical: {
    width: 1,
    height: 28,
    backgroundColor: Theme.divider,
  },
  dtDividerHorizontal: {
    height: 1,
    width: '100%',
    backgroundColor: Theme.divider,
  },

  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: Theme.goldSoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },

  textContainer: {
    flexDirection: 'column',
    flex: 1,
    minWidth: 0,
  },

  label: {
    marginBottom: 1,
    fontSize: 10,
    lineHeight: 14,
    color: Theme.subInk,
    fontFamily: Fonts.PoppinsMedium,
    letterSpacing: 0.3,
    ...Platform.select({
      ios: {
        lineHeight: 16,
      },
    }),
  },

  value: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 12,
    lineHeight: 17,
    color: Theme.ink,
    flexShrink: 1,
    ...Platform.select({
      ios: {
        lineHeight: 20,
        paddingBottom: 1,
      },
    }),
  },

  primaryBtn: {
    borderRadius: 12,
    minHeight: 44,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    // Soft shadow — heavy shadow gets clipped by heroCard overflow on iOS
    ...Platform.select({
      ios: {
        shadowColor: '#0D614E',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 4,
      },
      android: { elevation: 2 },
    }),
  },

  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  primaryText: {
    color: '#fff',
    marginLeft: 8,
    fontSize: 14,
    fontFamily: Fonts.PoppinsSemiBold,
    letterSpacing: 0.2,
  },

  secondaryBtn: {
    backgroundColor: Theme.emeraldSoft,
    borderWidth: 1,
    borderColor: 'rgba(13, 97, 78, 0.22)',
    minHeight: 44,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
  },

  secondaryBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  secondaryText: {
    color: Theme.emerald,
    marginLeft: 8,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts.PoppinsSemiBold,
    letterSpacing: 0.2,
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },

  infoLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  infoIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: Theme.emeraldSoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },

  infoDivider: {
    height: 1,
    backgroundColor: Theme.divider,
  },

  infoLabel: {
    fontSize: 12,
    color: Theme.subInk,
    fontFamily: Fonts.PoppinsMedium,
  },

  infoValue: {
    flexShrink: 1,
    marginLeft: 10,
    textAlign: 'right',
    fontSize: 13,
    color: Theme.ink,
    fontFamily: Fonts.PoppinsSemiBold,
  },

  reason: {
    fontSize: 13,
    color: '#4B5563',
    lineHeight: 19,
    fontFamily: Fonts.PoppinsMedium,
    fontStyle: 'italic',
  },

  ratingRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },

  editReviewBtn: {
    marginTop: 14,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
  },

  editReviewText: {
    marginLeft: 6,
    fontSize: 14,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  reviewText: {
    fontSize: 14,
    color: Theme.ink,
    lineHeight: 20,
    fontFamily: Fonts.PoppinsMedium,
  },
  reviewSubmittedHint: {
    marginTop: 10,
    fontSize: 12,
    color: Theme.subInk,
    fontFamily: Fonts.PoppinsMedium,
  },

  emptyReviewWrap: {
    alignItems: 'center',
    paddingVertical: 8,
  },

  emptyReview: {
    marginTop: 6,
    fontSize: 13,
    color: Theme.subInk,
    fontFamily: Fonts.PoppinsMedium,
    fontStyle: 'italic',
  },

  outlineBtn: {
    flexDirection: 'row',
    marginTop: 10,
    borderWidth: 1.2,
    borderColor: Theme.emerald,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },

  outlineBtnText: {
    marginLeft: 8,
    fontSize: 14,
    fontFamily: Fonts.PoppinsSemiBold,
    color: Theme.emerald,
  },

  calendarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D8EBE4',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  calendarIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F0F8F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarTitle: {
    fontSize: 14,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  calendarSub: {
    marginTop: 1,
    fontSize: 12,
    color: '#64748B',
    fontFamily: Fonts.PoppinsRegular,
  },

  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    marginTop: 12,
    marginBottom: 24,
  },

  rescheduleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1.2,
    borderColor: Theme.emerald,
    backgroundColor: '#FFFFFF',
  },
  rescheduleBtnText: {
    fontSize: 13,
    fontFamily: Fonts.PoppinsSemiBold,
    color: Theme.emerald,
  },

  prescriptionBtn: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: Theme.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },

  prescriptionBtnDisabled: {
    backgroundColor: '#E2E8F0',
  },

  prescriptionBtnText: {
    flex: 1,
    fontSize: 14,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
  },

  prescriptionBtnTextDisabled: {
    color: '#64748B',
  },
  invoiceBtn: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: Theme.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  invoiceBtnText: {
    flex: 1,
    fontSize: 14,
    color: Theme.emerald,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  cancelBtn: {
    flex: 1,
    marginTop: 0,
    marginBottom: 0,
    paddingVertical: 13,
    borderRadius: 12,

    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Theme.dangerSoft,
  },

  cancelBtnText: {
    fontSize: 13,
    fontFamily: Fonts.PoppinsSemiBold,
    color: Theme.danger,
  },
});