import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Linking,
  ActivityIndicator,
  Share,
  StatusBar,
  Platform,
  LayoutAnimation,
  RefreshControl,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import AppHeader from '../../components/AppHeader';
import { navigateToMyCart, navigateToProductDetails } from '../../navigation/productNavigation';
import { resolveImageUri, resolveProductImageUri } from '../../utils/imageUtils';
import { resolveDietImage } from '../../utils/dietPlanUtils';
import DoctorAvatar from '../../components/DoctorAvatar';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';
import TablerIcon, { TablerIconName } from '../../components/TablerIcon';
import * as _CONSULT_SERVICE from '../../services/ConsultServce';
import {
  consultationHasPrescription,
  formatIssuedLabel,
  getAllergiesList,
  getConcernText,
  getDiagnosisText,
  getDoList,
  getDontList,
  getFamilyHistoryText,
  getPersonalHistoryLines,
  getGynaecologicalLines,
  getFollowUpInfo,
  getMedicineItems,
  mergeMedicineItems,
  getMedicineMrp,
  getMedicineQuantity,
  getMedicineScheduleChips,
  getMedicineUnitPrice,
  getPastIllnessText,
  getPaymentAmount,
  getRecommendedDietPlans,
  getRecommendedCarePlans,
  normalizeRecommendedCarePlan,
  carePlanId,
  getSuggestionList,
  buildPrescriptionDownloadText,
  getSymptomDescription,
  getPrescriptionEditView,
  isPrescriptionUpdatedFlag,
  normalizePrescriptionPayload,
} from '../../utils/prescriptionDetailUtils';
import { formatPrescriptionId } from '../../utils/formatDisplayId';
import { getDoctorLocationLine } from '../../utils/doctorSlipUtils';
import { showSuccessToast } from '../../config/Key';
import { formatDiscountOff, RupeeAmount } from '../../utils/currencyUtils';
import {
  getMedicineDiscountPercent,
  getMedicineGstPercent,
  getPrescribedPackages,
} from '../../utils/prescriptionPricing';
import { getPaymentBreakdown } from '../../utils/paymentHistoryUtils';
import PaymentBreakdownCard from '../../components/PaymentBreakdownCard';
import { bumpGlobalRefresh } from '../../utils/forceRefresh';
import { formatAppointmentTimeLabel } from '../../utils/appointmentUtils';
import { downloadPdfToDevice } from '../../utils/fileDownloadUtils';
import { createPrescriptionPdfBytes } from '../../utils/buildConsultationDocumentPdf';
import { getPackagePlanById } from '../../services/PackageServices';
import { createPlainTextPdfBytes } from '../../utils/pdfPlainTextFallback';
import PackagePlanDetailSheet from '../../components/packages/PackagePlanDetailSheet';
import PlanTransferConfirmModal from '../../components/packages/PlanTransferConfirmModal';
import PackagePaymentGatewaySheet from '../../components/packages/PackagePaymentGatewaySheet';
import { usePackagePurchase } from '../../hooks/usePackagePurchase';
import { useActivePlans } from '../../hooks/useActivePlans';
import { getPackagePlans, type PackagePlan } from '../../services/PackageServices';
import DoctorReferralSection from '../../components/consult/DoctorReferralSection';
import DietReferralSection from '../../components/consult/DietReferralSection';
import { useDoctorReferrals } from '../../hooks/useDoctorReferrals';
import {
  collectPrescriptionReferrals,
  extractReferralList,
  openReferralTarget,
  referralMatchesAppointment,
} from '../../utils/doctorReferralUtils';
import { getDoctorReferrals } from '../../services/DoctorReferralService';

const C = {
  primary: Colors.primaryColor,
  text: '#0F172A',
  muted: '#64748B',
  soft: '#94A3B8',
  line: '#EEF2F6',
  paper: '#FFFFFF',
  page: Colors.background,
  mint: '#ECF8F3',
  warn: '#B45309',
  warnBg: '#FFFBEB',
  danger: '#B91C1C',
  dangerBg: '#FEF2F2',
  ok: '#047857',
  okBg: '#ECFDF5',
};

const GRADIENT = ['#0D614E', '#14937A'];

const firstId = (...values: any[]) => {
  for (const value of values) {
    const id = String(value ?? '').trim();
    if (id && id !== 'null' && id !== 'undefined') return id;
  }
  return '';
};

const medicineVariantId = (medicine: any) => {
  const product = medicine?.product;
  const variant = medicine?.variant || medicine?.product_variant;
  const firstVariant = Array.isArray(product?.variants) ? product.variants[0] : null;
  return firstId(
    medicine?.variant_id,
    medicine?.product_variant_id,
    medicine?.variantId,
    variant?.variant_id,
    variant?.id,
    product?.variant_id,
    product?.default_variant_id,
    firstVariant?.variant_id,
    firstVariant?.id,
    // Prescription lines identify the catalog item by medicine_id.
    medicine?.medicine_id,
    medicine?.medicine?.id,
    medicine?.product_id,
    product?.id,
  );
};

const extraImageUri = (item: any) =>
  resolveImageUri(item?.medicine_image) ||
  resolveImageUri(item?.medicine_image_url) ||
  resolveImageUri(item?.media_url) ||
  resolveImageUri(item?.photo) ||
  resolveImageUri(item?.thumbnail) ||
  resolveImageUri(item?.product?.media_url) ||
  resolveImageUri(item?.variant?.media_url) ||
  '';

const medicineImageUri = (medicine: any) =>
  resolveProductImageUri(medicine) ||
  resolveProductImageUri(medicine?.variant) ||
  resolveProductImageUri(medicine?.product_variant) ||
  resolveProductImageUri(medicine?.product) ||
  extraImageUri(medicine) ||
  extraImageUri(medicine?.product) ||
  '';

const dietImageSource = (diet: any) => {
  const nested = diet?.diet_plan || diet?.plan || {};
  return resolveDietImage({
    ...nested,
    ...diet,
    diet_plan_gallery:
      diet?.diet_plan_gallery || nested?.diet_plan_gallery || diet?.gallery,
    diet_gallery: diet?.diet_gallery || nested?.diet_gallery,
    image_url:
      diet?.image_url ||
      diet?.thumbnail_url ||
      nested?.image_url ||
      nested?.thumbnail_url,
    cover_image: diet?.cover_image || nested?.cover_image,
    thumbnail_url: diet?.thumbnail_url || nested?.thumbnail_url,
  });
};

const handleCall = (phoneNumber?: string) => {
  if (!phoneNumber) return;
  Linking.openURL(`tel:${phoneNumber}`).catch(() => undefined);
};

const SectionLabel = ({
  title,
  badge,
  icon,
  color = C.primary,
}: {
  title: string;
  badge?: string;
  icon?: TablerIconName;
  color?: string;
}) => (
  <View style={styles.sectionLabelRow}>
    <View style={styles.sectionLabelLeft}>
      {icon ? (
        <View style={[styles.sectionIcon, { backgroundColor: `${color}18` }]}>
          <TablerIcon name={icon} size={15} color={color} />
        </View>
      ) : null}
      <Text style={styles.sectionLabel}>{title}</Text>
    </View>
    {badge ? (
      <View style={[styles.sectionBadge, { backgroundColor: `${color}18` }]}>
        <Text style={[styles.sectionBadgeText, { color }]}>{badge}</Text>
      </View>
    ) : null}
  </View>
);

const capitalizeFirst = (text: string) => {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
};

const FindingRow = ({
  icon,
  label,
  value,
  alert,
}: {
  icon: TablerIconName;
  label: string;
  value: string;
  alert?: boolean;
}) => (
  <View style={[styles.findingRow, alert && styles.findingAlert]}>
    <View style={[styles.findingIcon, alert && styles.findingIconAlert]}>
      <TablerIcon
        name={icon}
        size={14}
        color={alert ? '#9A3412' : C.primary}
      />
    </View>
    <View style={styles.findingBody}>
      <Text style={[styles.findingLabel, alert && styles.findingLabelAlert]}>
        {label}
      </Text>
      <Text style={styles.findingValue}>{capitalizeFirst(value)}</Text>
    </View>
  </View>
);

const ExpandableList = ({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: 'do' | 'dont';
}) => {
  const [expanded, setExpanded] = useState(false);
  const preview = 2;
  const shown = expanded ? items : items.slice(0, preview);
  const canToggle = items.length > preview;
  const accent = tone === 'do' ? C.primary : '#57534E';

  return (
    <View
      style={[
        styles.adviceBlock,
        tone === 'do' ? styles.adviceDo : styles.adviceDont,
      ]}
    >
      <View style={styles.adviceHead}>
        <View
          style={[
            styles.adviceIcon,
            tone === 'do' ? styles.adviceIconDo : styles.adviceIconDont,
          ]}
        >
          <TablerIcon
            name={tone === 'do' ? 'check' : 'x'}
            size={14}
            color={accent}
          />
        </View>
        <Text style={[styles.adviceTitle, { color: accent }]}>{title}</Text>
      </View>

      {shown.map((item, index) => (
        <View key={`${title}-${index}`} style={styles.adviceItem}>
          <View style={[styles.adviceBullet, { backgroundColor: accent }]} />
          <Text style={styles.adviceText}>{item}</Text>
        </View>
      ))}

      {canToggle ? (
        <TouchableOpacity
          onPress={() => {
            LayoutAnimation.configureNext(
              LayoutAnimation.Presets.easeInEaseOut,
            );
            setExpanded(v => !v);
          }}
          style={styles.adviceToggle}
          activeOpacity={0.8}
        >
          <Text style={[styles.adviceToggleText, { color: accent }]}>
            {expanded ? 'Read less' : `Read more (+${items.length - preview})`}
          </Text>
          <TablerIcon
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={14}
            color={accent}
          />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const PrescriptionDetail = (props: any) => {
  const insets = useSafeAreaInsets();
  const params = props?.route?.params || {};

  const lookupId = String(
    params.appointment_id ||
    params.consultation_id ||
    params.PrisData?.appointment_id ||
    params.PrisData?.consultation_id ||
    '',
  ).trim();
  const lookupIds = [
    params.appointment_id,
    params.consultation_id,
    params.PrisData?.appointment_id,
    params.PrisData?.consultation_id,
    lookupId,
  ];

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const editNoticeKey = useRef('');
  const [payload, setPayload] = useState<any>(
    params.PrisData
      ? {
        ...params.PrisData,
        doctor: params.doctorData || params.PrisData?.doctor,
      }
      : null,
  );
  const hasSeedData = useMemo(
    () => consultationHasPrescription(params.PrisData),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed from first navigation only
    [],
  );

  const {
    referrals,
    busyId: referralBusyId,
    fetchReferrals,
    confirmReferral,
    declineReferral,
    openPayment,
  } = useDoctorReferrals(lookupIds);
  const {
    referrals: dietReferrals,
    busyId: dietReferralBusyId,
    fetchReferrals: fetchDietReferrals,
    confirmReferral: confirmDietReferral,
    declineReferral: declineDietReferral,
    openPayment: openDietPayment,
  } = useDoctorReferrals(lookupIds, 'diet');
  const {
    referrals: allopathyReferrals,
    busyId: allopathyBusyId,
    fetchReferrals: fetchAllopathyReferrals,
    confirmReferral: confirmAllopathyReferral,
    declineReferral: declineAllopathyReferral,
    openPayment: openAllopathyPayment,
  } = useDoctorReferrals(lookupIds, 'allopathy');

  const fetchPrescription = useCallback(async (opts?: { silent?: boolean }) => {
    if (!lookupId) {
      if (!params.PrisData) {
        showSuccessToast('Appointment ID is missing', 'error');
      }
      setLoading(false);
      await fetchReferrals();
      await fetchDietReferrals();
      await fetchAllopathyReferrals();
      return;
    }

    try {
      if (!hasSeedData && !opts?.silent) setLoading(true);
      const res = await _CONSULT_SERVICE.getAppointmentDetail(lookupId);
      if (!res?.success) {
        if (!hasSeedData) {
          showSuccessToast(res?.message || 'Prescription not found', 'error');
          if (!params.PrisData) setPayload(null);
        }
        return;
      }
      const detail =
        res?.data && typeof res.data === 'object' ? res.data : null;
      if (!detail) {
        if (!hasSeedData) {
          showSuccessToast(res?.message || 'Prescription not found', 'error');
          if (!params.PrisData) setPayload(null);
        }
        return;
      }
      setPayload({
        ...detail,
        is_prescription_updated:
          detail.is_prescription_updated ??
          res?.is_prescription_updated ??
          detail?.prescription?.is_prescription_updated ??
          detail?.appointment?.is_prescription_updated,
      });
    } catch {
      if (!hasSeedData) {
        showSuccessToast('Unable to load prescription', 'error');
      }
    } finally {
      setLoading(false);
      await fetchReferrals();
      await fetchDietReferrals();
      await fetchAllopathyReferrals();
    }
  }, [lookupId, hasSeedData, fetchReferrals, fetchDietReferrals, fetchAllopathyReferrals]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      bumpGlobalRefresh();
      await fetchPrescription({ silent: true });
    } finally {
      setRefreshing(false);
    }
  }, [fetchPrescription]);

  useEffect(() => {
    fetchPrescription();
  }, [fetchPrescription]);

  const normalized = useMemo(
    () => normalizePrescriptionPayload(payload),
    [payload],
  );

  const doctor = normalized.doctor || params.doctorData || null;
  const patient =
    normalized.patient ||
    payload?.appointment?.patient ||
    payload?.patient ||
    null;
  const prescription = normalized.prescription;
  const appointment = normalized.appointment || payload?.appointment || null;

  const medicines = getMedicineItems(prescription);
  const medicineTotal = medicines.reduce((sum, medicine) => {
    const unit = getMedicineUnitPrice(medicine);
    return unit != null ? sum + unit * getMedicineQuantity(medicine) : sum;
  }, 0);
  const dietPlans = getRecommendedDietPlans(payload);
  const recommendedCarePlans = getRecommendedCarePlans(payload);
  const {
    startPlan,
    processingId,
    transferPrompt,
    confirmTransfer,
    cancelTransfer,
    payPlan,
    confirmGatewayPay,
    cancelGatewayPay,
  } = usePackagePurchase(props.navigation);
  const { ownsPackage } = useActivePlans();
  const [selectedCarePlan, setSelectedCarePlan] = useState<PackagePlan | null>(null);
  const doItems = getDoList(prescription);
  const dontItems = getDontList(prescription);
  const suggestions = getSuggestionList(prescription);
  const doctorLocation = getDoctorLocationLine(doctor);
  const doctorId = doctor?.doctor_id || doctor?.id || null;
  const hasContent = consultationHasPrescription(payload);
  const paymentAmount = getPaymentAmount(payload);
  const paymentBreakdown = useMemo(
    () => getPaymentBreakdown(payload, payload?.payment, appointment),
    [payload, appointment],
  );
  const concernText = getConcernText(payload);
  const diagnosisText = getDiagnosisText(prescription);
  const prescriptionCode = formatPrescriptionId(
    prescription?.prescription_code ||
    prescription?.id ||
    normalized.prescriptionId,
  );
  const allergies = getAllergiesList(prescription);
  const pastIllnessText = getPastIllnessText(prescription);
  const familyHistoryText = getFamilyHistoryText(prescription);
  const personalHistory = getPersonalHistoryLines(prescription);
  const gynaecological = getGynaecologicalLines(prescription);
  const followUp = getFollowUpInfo(prescription, appointment);

  const paymentStatus = String(
    payload?.payment?.status ||
    payload?.payment?.payment_status ||
    appointment?.payment?.status ||
    appointment?.payment?.payment_status ||
    '',
  ).trim();

  const doctorPhone =
    doctor?.phone || doctor?.mobile || doctor?.contact_number || '';

  const diseaseTags = useMemo(() => {
    const list = Array.isArray(doctor?.health_diseases)
      ? doctor.health_diseases.map((d: any) => d?.name).filter(Boolean)
      : [];
    return list.slice(0, 4);
  }, [doctor]);

  const specialization = Array.isArray(doctor?.doctor_specialization)
    ? doctor.doctor_specialization.filter(Boolean).join(', ')
    : doctor?.doctor_specialization ||
    doctor?.specialization ||
    doctor?.speciality ||
    diseaseTags.slice(0, 2).join(' · ') ||
    '';

  const patientLine = [
    patient?.age != null ? `${patient.age} yrs` : '',
    patient?.gender ? String(patient.gender) : '',
    patient?.relation ? String(patient.relation) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const visitLine = [
    appointment?.consultation_type
      ? String(appointment.consultation_type).replace(/_/g, ' ')
      : '',
    (() => {
      const start = formatAppointmentTimeLabel(appointment?.start_time);
      const end = formatAppointmentTimeLabel(appointment?.end_time);
      if (start && end) return `${start}–${end}`;
      return start || end || '';
    })(),
  ]
    .filter(Boolean)
    .join(' · ');

  const statusLabel = String(
    prescription?.status || normalized.status || 'issued',
  )
    .replace(/_/g, ' ')
    .trim();
  const editView = useMemo(
    () => getPrescriptionEditView(payload, prescription),
    [payload, prescription],
  );
  const prescriptionUpdated = isPrescriptionUpdatedFlag(payload, prescription);
  const shownStatus =
    prescriptionUpdated || editView.mark === 'updated'
      ? 'Updated'
      : editView.mark === 'replaced'
        ? 'Replaced'
        : statusLabel;

  useEffect(() => {
    if (!editView.notify) return;
    const key = `${normalized.prescriptionId || ''}:${editView.mark}`;
    if (editNoticeKey.current === key) return;
    editNoticeKey.current = key;
    showSuccessToast(
      editView.notice,
      editView.mark === 'replaced' ? 'error' : 'success',
    );
  }, [editView, normalized.prescriptionId]);

  const openMedicine = useCallback(
    (medicine: any) => {
      const variantId = medicineVariantId(medicine);
      if (!variantId) {
        showSuccessToast('Product details unavailable', 'error');
        return;
      }
      navigateToProductDetails(props.navigation, variantId);
    },
    [props.navigation],
  );

  const openCarePlan = useCallback(
    async (plan: any) => {
      const mapped = normalizeRecommendedCarePlan(plan) as PackagePlan | null;
      const planId = carePlanId(plan) || mapped?.id || '';
      if (!mapped && !planId) {
        showSuccessToast('Care plan unavailable', 'error');
        return;
      }
      let next = mapped;
      if (planId) {
        try {
          const res: any = await getPackagePlans(1);
          const list =
            res?.data?.results ||
            res?.data ||
            res?.results ||
            [];
          const match = (Array.isArray(list) ? list : []).find(
            (item: any) => String(item?.id) === String(planId),
          );
          if (match) next = match;
        } catch {
          // Keep the recommended snapshot when the catalog cannot be loaded.
        }
      }
      if (!next) {
        showSuccessToast('Care plan unavailable', 'error');
        return;
      }
      setSelectedCarePlan(next);
    },
    [],
  );

  const buyCarePlan = useCallback(
    (plan: PackagePlan) => {
      setSelectedCarePlan(null);
      startPlan(plan);
    },
    [startPlan],
  );

  const openDietPlan = useCallback(
    (diet: any) => {
      const planId =
        diet?.diet_plan_id ||
        diet?.diet_plan?.id ||
        diet?.plan?.id ||
        diet?.plan_id ||
        diet?.id ||
        null;
      if (!planId) {
        showSuccessToast('Diet plan unavailable', 'error');
        return;
      }
      props.navigation.navigate('DietPlanDetail', {
        planId: String(planId),
        item: {
          ...diet,
          id: planId,
          diet_plan_id: planId,
          name: diet?.name || diet?.title || 'Diet Plan',
        },
      });
    },
    [props.navigation],
  );

  const openRxHelp = () => {
    const appointmentId = String(
      lookupId ||
      appointment?.appointment_id ||
      appointment?.consultation_id ||
      payload?.appointment_id ||
      payload?.consultation_id ||
      '',
    ).trim();
    if (appointmentId) {
      props.navigation.navigate('ChatScreen', {
        doctorName: doctor?.doctor_name || doctor?.full_name || doctor?.name,
        doctorAvatar: doctor?.doctor_image || doctor?.profile_image,
        patientName: patient?.patient_name || patient?.name,
        patientAvatar: patient?.patient_image || patient?.profile_image,
        appointmentId,
        role: 'patient',
        appointmentDate: appointment?.appointment_date,
        chatContext: {
          call_status: appointment?.call_status,
          appointment_status: appointment?.appointment_status || appointment?.status,
          appointment_date: appointment?.appointment_date,
        },
      });
      return;
    }
    props.navigation.navigate('HelpCenterScreen');
  };

  const openViewAll = () => {
    if (!doctorId) {
      showSuccessToast('Doctor details unavailable', 'error');
      return;
    }
    props.navigation.navigate('DoctorConsultationHistory', {
      doctorID: doctorId,
      doctorName: doctor?.doctor_name,
    });
  };

  const onShare = async () => {
    try {
      const medicineSummary = medicines
        .map((m: any) => m?.medicine_name)
        .filter(Boolean)
        .join(', ');
      await Share.share({
        message: [
          `Prescription ${prescriptionCode || ''}`.trim(),
          `Patient: ${patient?.patient_name || 'patient'}`,
          doctor?.doctor_name ? `Doctor: ${doctor.doctor_name}` : '',
          diagnosisText ? `Diagnosis: ${diagnosisText}` : '',
          medicineSummary ? `Medicines: ${medicineSummary}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      });
    } catch {
      // ignore
    }
  };

  const onDownloadPdf = useCallback(async () => {
    if (downloadingPdf) return;

    const prescriptionId =
      normalized.prescriptionId ||
      String(prescription?.id || prescription?.prescription_id || '').trim();

    if (!prescriptionId) {
      showSuccessToast('Prescription ID is missing', 'error');
      return;
    }

    try {
      setDownloadingPdf(true);
      const response =
        await _CONSULT_SERVICE.downloadPrescriptionFile(prescriptionId);

      if (!response?.success) {
        throw new Error('Prescription PDF data not found');
      }

      const code = formatPrescriptionId(
        response.prescriptionData?.prescription_code ||
        prescription?.prescription_code ||
        prescriptionId,
      ).replace(/[^a-zA-Z0-9._-]/g, '_');

      if (response.prescriptionData) {
        const fileName = `Ayurmuni_Prescription_${code}.pdf`;
        const downloadRx =
          response.prescriptionData.prescription ?? response.prescriptionData;
        const screenRx = prescription ?? {};
        console.log('PRESCRIPTION_PDF_DOWNLOAD_ITEMS =>', JSON.stringify(getMedicineItems(downloadRx)));
        console.log('PRESCRIPTION_PDF_SCREEN_ITEMS =>', JSON.stringify(getMedicineItems(screenRx)));
        const mergedPayload = {
          ...(payload ?? {}),
          ...response.prescriptionData,
          payment:
            response.prescriptionData.payment ??
            payload?.payment ??
            payload?.appointment?.payment,
          doctor:
            response.prescriptionData.doctor ??
            payload?.doctor ??
            params.doctorData,
          patient:
            response.prescriptionData.patient ??
            payload?.patient ??
            payload?.appointment?.patient,
          appointment: {
            ...(payload?.appointment || {}),
            ...(response.prescriptionData.appointment || {}),
            consultation_id:
              response.prescriptionData.appointment?.consultation_id ||
              payload?.appointment?.consultation_id ||
              payload?.consultation_id ||
              response.prescriptionData.consultation_id ||
              response.prescriptionData.appointment?.appointment_id ||
              payload?.appointment?.appointment_id ||
              payload?.appointment_id,
          },
          prescription: {
            ...screenRx,
            ...downloadRx,
            // Keep on-screen clinical values when download payload omits them
            symptom_description:
              downloadRx?.symptom_description ||
              downloadRx?.chief_complaint ||
              screenRx?.symptom_description ||
              screenRx?.chief_complaint,
            chief_complaint:
              downloadRx?.chief_complaint ||
              downloadRx?.symptom_description ||
              screenRx?.chief_complaint ||
              screenRx?.symptom_description,
            history_of_past_illness:
              downloadRx?.history_of_past_illness ||
              downloadRx?.past_illness ||
              screenRx?.history_of_past_illness ||
              screenRx?.past_illness,
            past_illness:
              downloadRx?.past_illness ||
              downloadRx?.history_of_past_illness ||
              screenRx?.past_illness ||
              screenRx?.history_of_past_illness,
            family_history:
              downloadRx?.family_history || screenRx?.family_history,
            personal_history:
              downloadRx?.personal_history || screenRx?.personal_history,
            gynaecological:
              downloadRx?.gynaecological ||
              downloadRx?.gynaecological_history ||
              screenRx?.gynaecological ||
              screenRx?.gynaecological_history,
            allergies: downloadRx?.allergies || screenRx?.allergies,
            items: mergeMedicineItems(
              getMedicineItems(downloadRx),
              getMedicineItems(screenRx),
            ),
          },
          diets:
            response.prescriptionData.diets ??
            payload?.diets ??
            payload?.appointment?.diets,
          referrals:
            collectPrescriptionReferrals({
              ...payload,
              ...response.prescriptionData,
              referrals: [
                ...(Array.isArray(response.prescriptionData.referrals)
                  ? response.prescriptionData.referrals
                  : []),
                ...(Array.isArray(payload?.referrals) ? payload.referrals : []),
                payload?.referral,
                ...referrals,
                ...allopathyReferrals,
              ].filter(Boolean),
              allopathy_referrals: [
                ...(Array.isArray(response.prescriptionData.allopathy_referrals)
                  ? response.prescriptionData.allopathy_referrals
                  : []),
                ...(Array.isArray(payload?.allopathy_referrals)
                  ? payload.allopathy_referrals
                  : []),
                ...allopathyReferrals,
              ],
            }),
          allopathy_referrals: [
            ...(Array.isArray(response.prescriptionData.allopathy_referrals)
              ? response.prescriptionData.allopathy_referrals
              : []),
            ...allopathyReferrals,
          ],
        };
        {
          const invoiceLookupIds = [
            ...lookupIds,
            normalized.appointmentId,
            appointment?.appointment_id,
            appointment?.consultation_id,
            response.prescriptionData?.appointment?.appointment_id,
            response.prescriptionData?.appointment?.consultation_id,
            payload?.appointment?.appointment_id,
            payload?.appointment?.consultation_id,
            payload?.consultation_id,
          ];
          const referralLookup = firstId(...invoiceLookupIds);
          if (referralLookup) {
            try {
              const loadType = async (referralType: 'doctor' | 'allopathy') => {
                const referralResponse = await getDoctorReferrals({
                  referral_type: referralType,
                  appointment_id: referralLookup,
                  page: 1,
                  page_size: 50,
                });
                let referralRows = extractReferralList(referralResponse).filter(item =>
                  referralMatchesAppointment(item, invoiceLookupIds),
                );
                if (!referralRows.length) {
                  const fallbackReferrals = await getDoctorReferrals({
                    referral_type: referralType,
                    page: 1,
                    page_size: 100,
                  });
                  referralRows = extractReferralList(fallbackReferrals).filter(item =>
                    referralMatchesAppointment(item, invoiceLookupIds),
                  );
                }
                return referralRows.filter(item => {
                  const type = String(item?.referral_type || '').trim().toLowerCase();
                  return !type || type === referralType;
                });
              };
              const [doctorRows, allopathyRows] = await Promise.all([
                loadType('doctor'),
                loadType('allopathy'),
              ]);
              mergedPayload.referrals = collectPrescriptionReferrals({
                referrals: [
                  ...(mergedPayload.referrals || []),
                  ...doctorRows,
                  ...allopathyRows,
                ],
              });
            } catch {
              mergedPayload.referrals = collectPrescriptionReferrals({
                referrals: mergedPayload.referrals || [],
              });
            }
          }
        }
        const prescribedPackages = getPrescribedPackages(mergedPayload, mergedPayload.prescription);
        const screenPackages = getPrescribedPackages(payload, screenRx);
        const packages = prescribedPackages.length
          ? prescribedPackages.map(pkg => {
              const match = screenPackages.find(item => carePlanId(item) && carePlanId(item) === carePlanId(pkg));
              return match ? { ...match, ...pkg } : pkg;
            })
          : screenPackages;
        if (packages.length) {
          mergedPayload.prescription.prescribe_package = await Promise.all(
            packages.map(async pkg => {
              if (pkg.fees) return pkg;
              const catalog = await getPackagePlanById(carePlanId(pkg)).catch(() => null);
              if (!catalog) return pkg;
              return {
                ...pkg,
                name: pkg.name || catalog.name,
                category_name: pkg.category_name || catalog.category_name,
                original_price: pkg.original_price ?? catalog.original_price,
                selling_price: pkg.selling_price ?? catalog.selling_price,
                validity_days: pkg.validity_days ?? catalog.validity_days,
                catalog_fees: catalog.fees ?? pkg.catalog_fees,
              };
            }),
          );
        }
        try {
          const pdfBytes = await createPrescriptionPdfBytes(mergedPayload);
          await downloadPdfToDevice({ fileName, pdfBytes });
        } catch {
          const fallbackText = buildPrescriptionDownloadText(mergedPayload);
          const plainBytes = await createPlainTextPdfBytes(fallbackText);
          await downloadPdfToDevice({ fileName, pdfBytes: plainBytes });
        }
        return;
      }

      if (response.data && !response.base64) {
        await downloadPdfToDevice({
          fileName: `Ayurmuni_Prescription_${code}.pdf`,
          arrayBuffer: response.data as ArrayBuffer,
        });
        return;
      }

      if (!response.base64) {
        throw new Error('Prescription PDF data is empty');
      }

      await downloadPdfToDevice({
        fileName: `Ayurmuni_Prescription_${code}.pdf`,
        base64: response.base64,
      });
    } catch (e: any) {
      showSuccessToast(
        e?.message || 'Unable to download prescription PDF',
        'error',
      );
    } finally {
      setDownloadingPdf(false);
    }
  }, [
    downloadingPdf,
    normalized.prescriptionId,
    prescription?.id,
    prescription?.prescription_id,
    prescription?.prescription_code,
    payload,
    params.doctorData,
  ]);

  const stickyPad = Math.max(insets.bottom, 12);

  const presentingComplaint = getSymptomDescription(prescription);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <AppHeader
        title="Prescription"
        leftIconName="arrow-left"
        onLeftPress={() => props.navigation.goBack()}
        rightContent={
          <View style={styles.headerActions}>
            {hasContent ? (
              <TouchableOpacity
                onPress={onDownloadPdf}
                disabled={downloadingPdf}
                style={styles.headerIconBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {downloadingPdf ? (
                  <ActivityIndicator size="small" color={C.primary} />
                ) : (
                  <TablerIcon name="download" size={20} color={C.primary} />
                )}
              </TouchableOpacity>
            ) : null}
            {!!doctorId && (
              <TouchableOpacity onPress={openViewAll} style={styles.headerLabelBtn}>
                <Text style={styles.headerLabelText}>History</Text>
              </TouchableOpacity>
            )}
          </View>
        }
      />

      {loading && !payload ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={C.primary} />
          <Text style={styles.loaderText}>Loading prescription…</Text>
        </View>
      ) : !hasContent ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingBottom: stickyPad + 24,
            paddingHorizontal: 14,
            paddingTop: 10,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={C.primary}
              colors={[C.primary]}
            />
          }
        >
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIcon}>
              <TablerIcon name="prescription" size={28} color={C.primary} />
            </View>
            <Text style={styles.emptyTitle}>No prescription yet</Text>
            <Text style={styles.emptySub}>
              Medicines and advice will appear here once the doctor issues them.
            </Text>
          </View>
          <DoctorReferralSection
            referrals={referrals}
            currentAppointmentId={lookupId}
            compact
            busyId={referralBusyId}
            onOpenAppointment={appointmentId =>
              props.navigation.navigate('AppointmentDetails', {
                appointment_id: appointmentId,
              })
            }
            onConfirm={referral => confirmReferral(props.navigation, referral)}
            onDecline={declineReferral}
            onPay={referral => openPayment(props.navigation, referral)}
          />
          <DoctorReferralSection
            referrals={allopathyReferrals}
            currentAppointmentId={lookupId}
            compact
            title="Allopathy referral"
            busyId={allopathyBusyId}
            onOpenAppointment={appointmentId =>
              props.navigation.navigate('AppointmentDetails', {
                appointment_id: appointmentId,
              })
            }
            onConfirm={referral =>
              confirmAllopathyReferral(props.navigation, referral)
            }
            onDecline={declineAllopathyReferral}
            onPay={referral => openAllopathyPayment(props.navigation, referral)}
          />
          <DietReferralSection
            referrals={dietReferrals}
            currentAppointmentId={lookupId}
            compact
            busyId={dietReferralBusyId}
            onOpenDiet={referral => {
              if (!openReferralTarget(props.navigation, referral)) {
                showSuccessToast('Referral details unavailable', 'error');
              }
            }}
            onConfirm={referral =>
              confirmDietReferral(props.navigation, referral)
            }
            onDecline={declineDietReferral}
            onPay={referral => openDietPayment(props.navigation, referral)}
          />
        </ScrollView>
      ) : (
        <>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingBottom: stickyPad + 92,
              paddingHorizontal: 14,
              paddingTop: 10,
            }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={C.primary}
                colors={[C.primary]}
              />
            }
          >
            {/* ===== RX PAPER ===== */}
            <View
              style={[
                styles.paper,
                (prescriptionUpdated || editView.mark === 'updated') &&
                styles.paperUpdated,
              ]}
            >
              {/* Doctor letterhead */}
              <View style={styles.letterhead}>
                <DoctorAvatar
                  uri={doctor?.doctor_image}
                  doctor={doctor}
                  name={doctor?.doctor_name || 'Doctor'}
                  size={52}
                  shape="circle"
                  style={styles.doctorAvatar}
                  emptyMode="icon"
                />
                <View style={styles.letterheadMain}>
                  <Text style={styles.doctorName} numberOfLines={2}>
                    {doctor?.doctor_name || 'Doctor'}
                  </Text>
                  {!!specialization && (
                    <Text style={styles.doctorSpec} numberOfLines={2}>
                      {specialization}
                    </Text>
                  )}
                  <Text style={styles.doctorMeta} numberOfLines={1}>
                    {[
                      doctor?.experience_display
                        ? `${doctor.experience_display} yrs exp`
                        : doctor?.experience_years
                          ? `${doctor.experience_years} yrs exp`
                          : '',
                      doctorLocation,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <View style={styles.rxMark}>
                  <Text style={styles.rxMarkText}>℞</Text>
                </View>
              </View>

              {diseaseTags.length > 0 ? (
                <View style={styles.tagRow}>
                  {diseaseTags.map((tag: string) => (
                    <View key={tag} style={styles.tag}>
                      <Text style={styles.tagText}>{tag}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              <View style={styles.divider} />

              {/* Patient + Rx meta */}
              <View style={styles.patientBlock}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.eyebrow}>Patient</Text>
                  <Text style={styles.patientName} numberOfLines={1}>
                    {patient?.patient_name || 'Patient'}
                  </Text>
                  {!!patientLine && (
                    <Text style={styles.patientSub}>{patientLine}</Text>
                  )}
                  {!!visitLine && (
                    <Text style={styles.patientSub}>{visitLine}</Text>
                  )}
                </View>
                <View style={styles.rxMeta}>
                  {!!prescriptionCode && (
                    <Text style={styles.rxCode}>{prescriptionCode}</Text>
                  )}
                  <Text style={styles.rxDate}>
                    {formatIssuedLabel(normalized.issuedOn)}
                  </Text>
                  <View
                    style={[
                      styles.statusPill,
                      (prescriptionUpdated || editView.mark === 'updated') &&
                      styles.statusPillUpdated,
                      editView.mark === 'replaced' && styles.statusPillReplaced,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        (prescriptionUpdated || editView.mark === 'updated') &&
                        styles.statusTextUpdated,
                        editView.mark === 'replaced' && styles.statusTextReplaced,
                      ]}
                    >
                      {shownStatus}
                    </Text>
                  </View>
                  {!paymentBreakdown && paymentAmount != null ? (
                    <RupeeAmount
                      value={paymentAmount}
                      style={styles.feeText}
                      iconColor={C.primary}
                      iconSize={12}
                    />
                  ) : null}
                  {!paymentBreakdown && !!paymentStatus && (
                    <Text style={styles.payStatus}>{paymentStatus}</Text>
                  )}
                </View>
              </View>
            </View>

            {editView.notify || prescriptionUpdated ? (
              <View
                style={[
                  styles.editNotice,
                  editView.mark === 'replaced' && styles.editNoticeReplaced,
                ]}
              >
                {prescriptionUpdated || editView.mark === 'updated' ? (
                  <Text style={styles.editNoticeTitle}>Updated prescription</Text>
                ) : null}
                <Text style={styles.editNoticeText}>
                  {prescriptionUpdated
                    ? 'This prescription has been updated. You are viewing the updated prescription.'
                    : editView.notice}
                </Text>
                {editView.versions.length > 0 ? (
                  <View style={styles.versionList}>
                    {editView.versions.map(version => (
                      <View key={version.id} style={styles.versionRow}>
                        <Text style={styles.versionLabel} numberOfLines={1}>
                          {version.label}
                          {version.isCurrent ? ' · This version' : ''}
                        </Text>
                        <View
                          style={[
                            styles.versionMark,
                            version.mark === 'replaced' && styles.versionMarkReplaced,
                          ]}
                        >
                          <Text
                            style={[
                              styles.versionMarkText,
                              version.mark === 'replaced' &&
                              styles.versionMarkTextReplaced,
                            ]}
                          >
                            {version.mark === 'updated' ? 'Updated' : 'Replaced'}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}

            {paymentBreakdown ? (
              <View style={styles.card}>
                <SectionLabel title="Payment Breakdown" icon="receipt" />
                <PaymentBreakdownCard breakdown={paymentBreakdown} />
              </View>
            ) : null}

            <DoctorReferralSection
              referrals={referrals}
              currentAppointmentId={lookupId}
              compact
              busyId={referralBusyId}
              onOpenAppointment={appointmentId =>
                props.navigation.navigate('AppointmentDetails', {
                  appointment_id: appointmentId,
                })
              }
              onConfirm={referral => confirmReferral(props.navigation, referral)}
              onDecline={declineReferral}
              onPay={referral => openPayment(props.navigation, referral)}
            />

            <DoctorReferralSection
              referrals={allopathyReferrals}
              currentAppointmentId={lookupId}
              compact
              title="Allopathy referral"
              busyId={allopathyBusyId}
              onOpenAppointment={appointmentId =>
                props.navigation.navigate('AppointmentDetails', {
                  appointment_id: appointmentId,
                })
              }
              onConfirm={referral =>
                confirmAllopathyReferral(props.navigation, referral)
              }
              onDecline={declineAllopathyReferral}
              onPay={referral => openAllopathyPayment(props.navigation, referral)}
            />

            <DietReferralSection
              referrals={dietReferrals}
              currentAppointmentId={lookupId}
              compact
              busyId={dietReferralBusyId}
              onOpenDiet={referral => {
                if (!openReferralTarget(props.navigation, referral)) {
                  showSuccessToast('Referral details unavailable', 'error');
                }
              }}
              onConfirm={referral =>
                confirmDietReferral(props.navigation, referral)
              }
              onDecline={declineDietReferral}
              onPay={referral => openDietPayment(props.navigation, referral)}
            />

            {/* Clinical findings */}
            {(!!presentingComplaint ||
              allergies.length > 0 ||
              !!pastIllnessText ||
              !!familyHistoryText ||
              personalHistory.length > 0 ||
              gynaecological.length > 0) && (
                <View style={styles.card}>
                  <SectionLabel
                    title="Clinical Findings"
                    icon="stethoscope"
                  />
                  {!!presentingComplaint && (
                    <FindingRow
                      icon="clipboard-list"
                      label="Chief Complaint"
                      value={presentingComplaint}
                    />
                  )}

                  {allergies.length > 0 && (
                    <FindingRow
                      icon="alert-circle"
                      label="Allergies"
                      value={allergies.join(', ')}
                      alert
                    />
                  )}
                  {!!pastIllnessText && (
                    <FindingRow
                      icon="history"
                      label="Past Illness"
                      value={pastIllnessText}
                    />
                  )}
                  {!!familyHistoryText && (
                    <FindingRow
                      icon="users"
                      label="Family History"
                      value={familyHistoryText}
                    />
                  )}
                  {personalHistory.length > 0 && (
                    <FindingRow
                      icon="user"
                      label="Personal History"
                      value={personalHistory.join('\n')}
                    />
                  )}
                  {gynaecological.length > 0 && (
                    <FindingRow
                      icon="heart"
                      label="Gynaecological History"
                      value={gynaecological.join('\n')}
                    />
                  )}
                </View>
              )}

            {/* Diagnosis */}
            {!!diagnosisText && (
              <View style={styles.diagnosisCard}>
                <View style={styles.diagnosisHead}>
                  <View style={styles.diagnosisIcon}>
                    <TablerIcon name="notes" size={16} color={C.primary} />
                  </View>
                  <Text style={styles.diagnosisTitle}>Diagnosis & Advice</Text>
                </View>
                <Text style={styles.diagnosisText}>{diagnosisText}</Text>
              </View>
            )}

            {/* Medicines */}
            <View style={styles.card}>
              <SectionLabel
                title="Prescribed Medicines"
                icon="pill"
              />
              {medicines.length === 0 ? (
                <Text style={styles.emptySection}>No medicines prescribed</Text>
              ) : (
                medicines.map((medicine: any, index: number) => {
                  const chips = getMedicineScheduleChips(medicine).filter(
                    chip => chip.key !== 'qty',
                  );
                  const quantity = getMedicineQuantity(medicine);
                  const unitPrice = getMedicineUnitPrice(medicine);
                  const unitMrp = getMedicineMrp(medicine);
                  const lineTotal =
                    unitPrice != null ? unitPrice * quantity : null;
                  const lineMrp =
                    unitMrp != null ? unitMrp * quantity : null;
                  const discountPercent = getMedicineDiscountPercent(
                    medicine,
                    unitMrp,
                    unitPrice,
                  );
                  const gstPercent = getMedicineGstPercent(medicine);
                  const discountLabel = formatDiscountOff(discountPercent, 'off');
                  const subtitle =
                    medicine?.product_name ||
                    medicine?.brand_name ||
                    medicine?.composition ||
                    '';
                  const showSub =
                    !!subtitle &&
                    String(subtitle).toLowerCase() !==
                    String(medicine?.medicine_name || '').toLowerCase();
                  const imageUri = medicineImageUri(medicine);

                  return (
                    <TouchableOpacity
                      key={medicine?.id || `${medicine?.medicine_name}-${index}`}
                      activeOpacity={0.85}
                      onPress={() => openMedicine(medicine)}
                      style={[
                        styles.medItem,
                        index === medicines.length - 1 && styles.medItemLast,
                      ]}
                    >
                      <View style={styles.medIconWrap}>
                        <View style={styles.medIcon}>
                          {imageUri ? (
                            <Image
                              source={{ uri: imageUri }}
                              style={styles.medImage}
                              resizeMode="cover"
                            />
                          ) : (
                            <TablerIcon name="pill" size={18} color={C.primary} />
                          )}
                        </View>
                        <View style={styles.qtyBadge}>
                          <Text style={styles.qtyBadgeText}>×{quantity}</Text>
                        </View>
                      </View>
                      <View style={styles.medBody}>
                        <Text style={styles.medName}>
                          {medicine?.medicine_name ||
                            medicine?.product_name ||
                            'Medicine'}
                        </Text>
                        {showSub ? (
                          <Text style={styles.medSub}>{subtitle}</Text>
                        ) : null}

                        {chips.length > 0 ? (
                          <View style={styles.scheduleGrid}>
                            {chips.map(chip => (
                              <View key={chip.key} style={styles.scheduleCell}>
                                <Text style={styles.scheduleCap}>
                                  {chip.caption}
                                </Text>
                                <Text style={styles.scheduleVal}>
                                  {chip.label}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ) : null}

                        {!!medicine?.instruction && (
                          <View style={styles.instructionBox}>
                            <TablerIcon name="notes" size={13} color={C.muted} />
                            <Text style={styles.instructionText}>
                              {String(medicine.instruction)}
                            </Text>
                          </View>
                        )}

                        {lineTotal != null ? (
                          <View style={styles.medPriceRow}>
                            <RupeeAmount
                              value={lineTotal}
                              decimals={2}
                              style={styles.medPrice}
                              iconColor={C.primary}
                            />
                            {lineMrp != null && lineMrp > lineTotal ? (
                              <RupeeAmount
                                value={lineMrp}
                                decimals={2}
                                prefix="MRP "
                                style={styles.medMrp}
                              />
                            ) : null}
                            {!!discountLabel ? (
                              <Text style={styles.medDiscount}>{discountLabel}</Text>
                            ) : null}
                            {gstPercent > 0 ? (
                              <Text style={styles.medGst}>
                                GST {gstPercent}%
                              </Text>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                      <TablerIcon
                        name="chevron-right"
                        size={16}
                        color={C.soft}
                        style={styles.medChevron}
                      />
                    </TouchableOpacity>
                  );
                })
              )}
              {medicineTotal > 0 ? (
                <View style={styles.medTotalRow}>
                  <Text style={styles.medTotalLabel}>Medicine total</Text>
                  <RupeeAmount
                    value={medicineTotal}
                    decimals={2}
                    style={styles.medTotalValue}
                    iconColor={C.primary}
                  />
                </View>
              ) : null}
            </View>

            {/* Diet plans */}
            {dietPlans.length > 0 && (
              <View style={styles.card}>
                <SectionLabel title="Recommended Diet" icon="leaf" />
                {dietPlans.map((diet: any, index: number) => {
                  const planId = diet?.diet_plan_id || diet?.id || index;
                  const calories = diet?.avg_daily_calories;
                  const meals = diet?.meals_per_day;
                  return (
                    <TouchableOpacity
                      key={String(planId)}
                      style={styles.dietRow}
                      activeOpacity={0.85}
                      onPress={() => openDietPlan(diet)}
                    >
                      <View style={styles.dietIcon}>
                        <Image
                          source={dietImageSource(diet)}
                          style={styles.dietImage}
                          resizeMode="cover"
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.dietName} numberOfLines={2}>
                          {diet?.name || diet?.title || 'Diet Plan'}
                        </Text>
                        <Text style={styles.dietMeta}>
                          {[
                            calories != null
                              ? `~${Math.round(Number(calories))} kcal/day`
                              : '',
                            meals != null ? `${meals} meals/day` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Tap to view'}
                        </Text>
                      </View>
                      <View style={styles.dietCta}>
                        <Text style={styles.dietCtaText}>Open</Text>
                        <TablerIcon
                          name="chevron-right"
                          size={16}
                          color={C.primary}
                        />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Doctor-recommended care plans — viewing is enough; purchase is optional. */}
            {recommendedCarePlans.length > 0 && (
              <View style={styles.card}>
                <SectionLabel title="Recommended Care Plan" icon="package" />
                <Text style={styles.carePlanNote}>
                  Optional. You can book future consultations without buying this plan.
                </Text>
                {recommendedCarePlans.map((plan: any, index: number) => {
                  const mapped = normalizeRecommendedCarePlan(plan);
                  const planKey = carePlanId(plan) || mapped?.id || index;
                  const price = mapped?.selling_price;
                  const validity = mapped?.validity_days;
                  return (
                    <TouchableOpacity
                      key={String(planKey)}
                      style={styles.dietRow}
                      activeOpacity={0.85}
                      onPress={() => openCarePlan(plan)}
                    >
                      <View style={styles.dietIcon}>
                        {mapped?.image_url ? (
                          <Image
                            source={{ uri: mapped.image_url }}
                            style={styles.dietImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <TablerIcon name="package" size={20} color={C.primary} />
                        )}
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.dietName} numberOfLines={2}>
                          {mapped?.name || 'Care Plan'}
                        </Text>
                        {price ? (
                          <View style={styles.carePlanPriceRow}>
                            <RupeeAmount
                              value={price}
                              decimals={2}
                              style={styles.dietMeta}
                              iconColor={C.primary}
                            />
                            {validity ? (
                              <Text style={styles.dietMeta}>
                                {` · ${validity} days validity`}
                              </Text>
                            ) : null}
                          </View>
                        ) : (
                          <Text style={styles.dietMeta}>
                            {validity ? `${validity} days validity` : 'Tap to view'}
                          </Text>
                        )}
                      </View>
                      <View style={styles.dietCta}>
                        <Text style={styles.dietCtaText}>Open</Text>
                        <TablerIcon
                          name="chevron-right"
                          size={16}
                          color={C.primary}
                        />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Lifestyle */}
            {(doItems.length > 0 || dontItems.length > 0) && (
              <View style={styles.card}>
                <SectionLabel title="Lifestyle Guidelines" icon="heart" />
                <View style={styles.lifestyleStack}>
                  {doItems.length > 0 ? (
                    <ExpandableList title="Do's" items={doItems} tone="do" />
                  ) : null}
                  {dontItems.length > 0 ? (
                    <ExpandableList
                      title="Don'ts"
                      items={dontItems}
                      tone="dont"
                    />
                  ) : null}
                </View>
              </View>
            )}

            {/* Extra instructions */}
            {suggestions.length > 0 && (
              <View style={styles.card}>
                <SectionLabel
                  title="Additional Instructions"
                  icon="clipboard-list"
                />
                {suggestions.map((item, index) => (
                  <View key={`sug-${index}`} style={styles.bulletRow}>
                    <View style={styles.bulletDot} />
                    <Text style={styles.bulletText}>{item}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Follow-up */}
            <View style={styles.followCard}>
              <View style={styles.followIcon}>
                <TablerIcon name="calendar" size={18} color={C.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.followEyebrow}>
                  {followUp.dateLabel
                    ? followUp.schedule
                      ? 'Follow-up scheduled'
                      : 'Follow-up advised'
                    : 'Follow-up'}
                </Text>
                <Text style={styles.followDate}>
                  {followUp.dateLabel || 'No follow-up given'}
                </Text>
                {!!followUp.reason && (
                  <Text style={styles.followReason}>{followUp.reason}</Text>
                )}
              </View>
            </View>

            {/* Help / contact */}
            <TouchableOpacity
              style={styles.helpCard}
              activeOpacity={0.85}
              onPress={openRxHelp}
            >
              <View style={styles.helpIcon}>
                <TablerIcon name="phone" size={16} color={C.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.helpTitle}>Need help with this Rx?</Text>
                <Text style={styles.helpDesc}>
                  For severe reactions or worsening symptoms, contact your
                  doctor right away.
                </Text>
                {!!doctorPhone && (
                  <TouchableOpacity
                    style={styles.contactBtn}
                    activeOpacity={0.85}
                    onPress={() => handleCall(doctorPhone)}
                  >
                    <Text style={styles.contactText}>Call doctor</Text>
                    <TablerIcon name="arrow-right" size={14} color={C.primary} />
                  </TouchableOpacity>
                )}
              </View>
            </TouchableOpacity>
          </ScrollView>

          <View style={[styles.stickyBar, { paddingBottom: stickyPad }]}>
            <TouchableOpacity
              style={styles.shareBtn}
              activeOpacity={0.85}
              onPress={onShare}
            >
              <TablerIcon name="share" size={16} color={C.primary} />
              <Text style={styles.shareText}>Share</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.orderWrap}
              activeOpacity={0.9}
              onPress={() =>
                navigateToMyCart(props.navigation, { initialTab: 'prescribed' })
              }
            >
              <LinearGradient
                colors={GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.orderBtn}
              >
                <Text style={styles.orderText}>Order Medicines</Text>
                <TablerIcon name="arrow-right" size={16} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </>
      )}

      <PackagePlanDetailSheet
        plan={selectedCarePlan}
        processing={!!selectedCarePlan && processingId === selectedCarePlan.id}
        owned={!!selectedCarePlan && ownsPackage(selectedCarePlan.id)}
        onClose={() => setSelectedCarePlan(null)}
        onCta={buyCarePlan}
      />
      <PlanTransferConfirmModal
        prompt={transferPrompt}
        onYes={confirmTransfer}
        onNo={cancelTransfer}
      />
      <PackagePaymentGatewaySheet
        visible={!!payPlan}
        plan={payPlan}
        processing={!!payPlan && processingId === payPlan.id}
        onClose={cancelGatewayPay}
        onConfirm={confirmGatewayPay}
      />
    </SafeAreaView>
  );
};

export default PrescriptionDetail;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.page,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.mint,
  },
  headerLabelBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: C.mint,
  },
  headerLabelText: {
    fontSize: 12,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loaderText: {
    fontSize: 13,
    color: C.muted,
    fontFamily: Fonts.PoppinsMedium,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.mint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 17,
    color: C.text,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  emptySub: {
    marginTop: 6,
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 20,
    color: C.muted,
    fontFamily: Fonts.PoppinsRegular,
  },

  paper: {
    backgroundColor: C.paper,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.line,
    padding: 14,
    marginBottom: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#0D614E',
        shadowOpacity: 0.05,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 2 },
    }),
  },
  paperUpdated: {
    // borderColor: '#0D614E',
    // borderWidth: 2,
    // backgroundColor: '#F4FBF8',
  },
  letterhead: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  doctorAvatar: {
    marginRight: 12,
  },
  letterheadMain: {
    flex: 1,
    minWidth: 0,
  },
  doctorName: {
    fontSize: 16,
    color: C.text,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  doctorSpec: {
    marginTop: 2,
    fontSize: 12,
    color: C.primary,
    fontFamily: Fonts.PoppinsMedium,
  },
  doctorMeta: {
    marginTop: 2,
    fontSize: 11,
    color: C.muted,
    fontFamily: Fonts.PoppinsRegular,
  },
  rxMark: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.mint,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  rxMarkText: {
    fontSize: 22,
    color: C.primary,
    fontFamily: Fonts.PoppinsBold,
    includeFontPadding: false,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  tag: {
    backgroundColor: C.mint,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tagText: {
    fontSize: 10,
    color: C.primary,
    fontFamily: Fonts.PoppinsMedium,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.line,
    marginVertical: 12,
  },
  patientBlock: {
    flexDirection: 'row',
    gap: 12,
  },
  eyebrow: {
    fontSize: 10,
    color: C.soft,
    fontFamily: Fonts.PoppinsSemiBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  patientName: {
    marginTop: 2,
    fontSize: 15,
    color: C.text,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  patientSub: {
    marginTop: 2,
    fontSize: 12,
    color: C.muted,
    fontFamily: Fonts.PoppinsMedium,
    textTransform: 'capitalize',
  },
  rxMeta: {
    alignItems: 'flex-end',
    maxWidth: '42%',
  },
  rxCode: {
    fontSize: 12,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  rxDate: {
    marginTop: 2,
    fontSize: 11,
    color: C.muted,
    fontFamily: Fonts.PoppinsMedium,
  },
  statusPill: {
    marginTop: 6,
    backgroundColor: C.okBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusText: {
    fontSize: 10,
    color: C.ok,
    fontFamily: Fonts.PoppinsSemiBold,
    textTransform: 'capitalize',
  },
  statusPillUpdated: {
    backgroundColor: '#E8F6F2',
  },
  statusPillReplaced: {
    backgroundColor: '#FEF3C7',
  },
  statusTextUpdated: {
    color: '#0D614E',
  },
  statusTextReplaced: {
    color: '#92400E',
  },
  editNotice: {
    marginTop: 12,
    backgroundColor: '#E8F6F2',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#0D614E',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  editNoticeTitle: {
    fontSize: 13,
    lineHeight: 18,
    color: '#0D614E',
    fontFamily: Fonts.PoppinsSemiBold,
    marginBottom: 2,
  },
  editNoticeReplaced: {
    backgroundColor: '#FEF3C7',
  },
  editNoticeText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsMedium,
  },
  versionList: {
    marginTop: 8,
    gap: 6,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  versionLabel: {
    flex: 1,
    fontSize: 12,
    color: '#334155',
    fontFamily: Fonts.PoppinsMedium,
  },
  versionMark: {
    backgroundColor: '#0D614E',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  versionMarkReplaced: {
    backgroundColor: '#92400E',
  },
  versionMarkText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  versionMarkTextReplaced: {
    color: '#FFFFFF',
  },
  feeText: {
    marginTop: 6,
    fontSize: 13,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  payStatus: {
    marginTop: 2,
    fontSize: 10,
    color: C.soft,
    fontFamily: Fonts.PoppinsMedium,
    textTransform: 'capitalize',
  },

  card: {
    backgroundColor: C.paper,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.line,
    padding: 14,
    marginBottom: 12,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionLabelLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  sectionIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.mint,
  },
  sectionLabel: {
    fontSize: 14,
    color: C.text,
    fontFamily: Fonts.PoppinsSemiBold,
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
  sectionBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.mint,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  sectionBadgeText: {
    fontSize: 11,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
  },

  findingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    marginBottom: 8,
    gap: 10,
    borderWidth: 1,
    backgroundColor: '#F8FAF9',
    borderColor: C.line,
  },
  findingAlert: {
    backgroundColor: '#FFF8F1',
    borderColor: '#F0E4D4',
  },
  findingIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    backgroundColor: C.mint,
  },
  findingIconAlert: {
    backgroundColor: '#F5EBE0',
  },
  findingBody: {
    flex: 1,
    minWidth: 0,
  },
  findingLabel: {
    fontSize: 10,
    fontFamily: Fonts.PoppinsSemiBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 3,
    color: C.primary,
  },
  findingLabelAlert: {
    color: '#9A3412',
  },
  findingValue: {
    fontSize: 13,
    lineHeight: 19,
    color: C.text,
    fontFamily: Fonts.PoppinsMedium,
  },

  diagnosisCard: {
    backgroundColor: C.paper,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.line,
    borderLeftWidth: 3,
    borderLeftColor: C.primary,
    padding: 14,
    marginBottom: 12,
  },
  diagnosisHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  diagnosisIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: C.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diagnosisTitle: {
    fontSize: 13,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  diagnosisText: {
    fontSize: 14,
    lineHeight: 22,
    color: C.text,
    fontFamily: Fonts.PoppinsMedium,
  },

  emptySection: {
    fontSize: 13,
    color: C.soft,
    fontFamily: Fonts.PoppinsRegular,
  },
  medItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F8FAF9',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.line,
  },
  medItemLast: {
    marginBottom: 0,
  },
  medIndex: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    borderWidth: 1,
    borderColor: C.line,
  },
  medIndexText: {
    fontSize: 12,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  medIconWrap: {
    width: 44,
    height: 44,
    marginRight: 10,
  },
  medIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  medImage: {
    width: 44,
    height: 44,
  },
  medChevron: {
    marginTop: 4,
    marginLeft: 4,
  },
  qtyBadge: {
    position: 'absolute',
    top: -6,
    left: -6,
    minWidth: 22,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: C.primary,
    borderWidth: 1.5,
    borderColor: '#F8FAF9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBadgeText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
    lineHeight: 12,
  },
  medBody: {
    flex: 1,
    minWidth: 0,
  },
  medName: {
    fontSize: 15,
    color: C.text,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  medSub: {
    marginTop: 2,
    fontSize: 12,
    color: C.muted,
    fontFamily: Fonts.PoppinsRegular,
  },
  scheduleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  scheduleCell: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 90,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: C.line,
  },
  scheduleCap: {
    fontSize: 10,
    color: C.soft,
    fontFamily: Fonts.PoppinsMedium,
    textTransform: 'uppercase',
  },
  scheduleVal: {
    marginTop: 2,
    fontSize: 13,
    color: C.text,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  instructionBox: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: C.line,
  },
  instructionText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: C.muted,
    fontFamily: Fonts.PoppinsMedium,
  },
  medPriceRow: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  medPrice: {
    fontSize: 14,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  medMrp: {
    fontSize: 12,
    color: C.soft,
    fontFamily: Fonts.PoppinsRegular,
    textDecorationLine: 'line-through',
  },
  medDiscount: {
    fontSize: 11,
    color: C.ok,
    fontFamily: Fonts.PoppinsMedium,
  },
  medGst: {
    fontSize: 11,
    color: C.muted,
    fontFamily: Fonts.PoppinsMedium,
  },
  medTotalRow: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  medTotalLabel: {
    fontSize: 13,
    color: C.text,
    fontFamily: Fonts.PoppinsMedium,
  },
  medTotalValue: {
    fontSize: 15,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
  },

  dietRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAF9',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: C.line,
  },
  dietIcon: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: C.mint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dietImage: {
    width: 52,
    height: 52,
  },
  dietName: {
    fontSize: 14,
    color: C.text,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  dietMeta: {
    marginTop: 2,
    fontSize: 12,
    color: C.muted,
    fontFamily: Fonts.PoppinsRegular,
  },
  dietCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  dietCtaText: {
    fontSize: 12,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  carePlanNote: {
    marginBottom: 10,
    fontSize: 12,
    lineHeight: 16,
    color: C.muted,
    fontFamily: Fonts.PoppinsRegular,
  },
  carePlanPriceRow: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },

  lifestyleStack: {
    gap: 0,
  },
  adviceBlock: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
  },
  adviceDo: {
    backgroundColor: '#F4F9F7',
    borderColor: '#D8EBE4',
  },
  adviceDont: {
    backgroundColor: '#FAFAFA',
    borderColor: '#E8E8E8',
    marginBottom: 0,
  },
  adviceHead: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  adviceIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adviceIconDo: {
    backgroundColor: C.mint,
  },
  adviceIconDont: {
    backgroundColor: '#F1F1F1',
  },
  adviceTitle: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  adviceCount: {
    fontSize: 12,
    color: C.soft,
    fontFamily: Fonts.PoppinsMedium,
  },
  adviceItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
    gap: 6,
  },
  adviceBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 7,
  },
  adviceText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: '#334155',
    fontFamily: Fonts.PoppinsRegular,
  },
  adviceToggle: {
    marginTop: 6,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  adviceToggleText: {
    fontSize: 12,
    fontFamily: Fonts.PoppinsSemiBold,
  },

  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: C.primary,
    marginTop: 7,
  },
  bulletText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: '#334155',
    fontFamily: Fonts.PoppinsRegular,
  },

  followCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.paper,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.line,
    padding: 14,
    marginBottom: 12,
  },
  followIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followEyebrow: {
    fontSize: 11,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
    textTransform: 'uppercase',
  },
  followDate: {
    marginTop: 2,
    fontSize: 16,
    color: C.text,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  followReason: {
    marginTop: 3,
    fontSize: 12,
    color: C.muted,
    fontFamily: Fonts.PoppinsRegular,
  },

  helpCard: {
    backgroundColor: C.paper,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.line,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    gap: 12,
  },
  helpIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpTitle: {
    fontSize: 14,
    color: C.text,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  helpDesc: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: C.muted,
    fontFamily: Fonts.PoppinsRegular,
  },
  contactBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.mint,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  contactText: {
    fontSize: 13,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 10,
    backgroundColor: 'rgba(253,253,251,0.97)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.line,
  },
  shareBtn: {
    width: 96,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.2,
    borderColor: C.primary,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  shareText: {
    fontSize: 13,
    color: C.primary,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  orderWrap: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  orderBtn: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  orderText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
  },
});
