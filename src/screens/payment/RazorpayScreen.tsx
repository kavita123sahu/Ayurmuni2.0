import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';

import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    ActivityIndicator,
    BackHandler,
    Modal,
    ScrollView,
    Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';

import * as _CONSULT_SERVICES from '../../services/ConsultServce';
import { Colors } from '../../common/Colors';
import { showSuccessToast } from '../../config/Key';
import {
    isRazorpayUserCancelled,
    openRazorpayPayment,
    pickRazorpayKey,
    toRazorpayPaise,
} from '../../services/RazorpayService';
import { Utils } from '../../common/Utils';
import { formatTo12Hour } from '../../common/DataInterface';
import { RupeeAmount } from '../../utils/currencyUtils';
import CouponApplyCard from '../../components/CouponApplyCard';
import { useCheckoutCoupons } from '../../hooks/useCheckoutCoupons';
import TablerIcon from '../../components/TablerIcon';
import AppHeader from '../../components/AppHeader';
import DoctorAvatar from '../../components/DoctorAvatar';
import {
    formatDoctorSpeciality,
    getDoctorDisplayName,
    resolveDoctorProfileImageUri,
} from '../../utils/doctorUtils';
import { usePatientData } from '../../hooks/usePatientData';
import { useMyPackages } from '../../hooks/usePackagePlans';
import ActivePlanPickerSheet from '../../components/packages/ActivePlanPickerSheet';
import {
    getConsultBenefit,
    getPlanConsultState,
    isActivePlan,
    type PlanEligibility,
} from '../../components/packages/packageUi';
import type { MyPlan } from '../../services/PackageServices';
import { useAppSelector } from '../../store/hooks';
import {
    getGatewayOrderId,
    hasGatewayOrder,
    resolveDefaultGateway,
    toApiPaymentGateway,
    type PaymentGateway,
} from '../../config/paymentGateways';
import {
    buildIciciVerifyPayload,
    isPayphiNativeLinked,
    isPayphiUserCancelled,
    openPayphiPayment,
    parsePayphiAppInfo,
    parsePayphiPaymentRequest,
    resolveIciciMerchantTxnNo,
} from '../../services/PayphiService';
import {
    buildCashfreeVerifyPayload,
    clearCashfreePending,
    enrichCashfreeVerifyPayload,
    harvestCashfreeGateway,
    isCashfreePaymentVerified,
    dismissIosPaymentSheet,
    openCashfreePayment,
    readCashfreePending,
    saveCashfreePending,
    verifyCashfreeUntilSettled,
    resolveCashfreeCheckout,
    resolveCashfreeCfPaymentId,
} from '../../services/CashfreeService';
import PaymentGatewaySelector from '../../components/payment/PaymentGatewaySelector';
import { usePaymentGateways } from '../../hooks/usePaymentGateways';
import {
    calculateFeeBreakdown,
    feeRateLabel,
    parseFeeQuoteConfig,
    roundMoney,
    type FeeQuoteConfig,
} from '../../utils/feeQuote';
import { styles } from './RazorpayScreen.styles';

const STORAGE_KEY = 'SELECTED_SLOT';
/** Persists first book-slot payment so a return visit can call retry. */
const PENDING_PAYMENT_KEY = 'CONSULT_PENDING_PAYMENT';

const getPatientDisplayName = (patient: any) =>
    `${patient?.first_name || ''} ${patient?.last_name || ''}`.trim() ||
    patient?.full_name ||
    'Patient';

type PendingConsultPayment = {
    slot_id: string;
    appointment_id: string;
    payment_id?: string;
    gateway?: PaymentGateway;
};

const getPendingConsultPayment = async (
    slotId: string | number | undefined,
): Promise<PendingConsultPayment | null> => {
    if (slotId == null || slotId === '') return null;
    try {
        const stored = await Utils.getData(PENDING_PAYMENT_KEY);
        if (
            !stored?.appointment_id ||
            String(stored.slot_id) !== String(slotId)
        ) {
            return null;
        }
        return {
            slot_id: String(stored.slot_id),
            appointment_id: String(stored.appointment_id),
            payment_id: stored.payment_id
                ? String(stored.payment_id)
                : undefined,
            gateway: stored.gateway || undefined,
        };
    } catch {
        return null;
    }
};

const savePendingConsultPayment = async (
    slotId: string | number | undefined,
    appointmentId: string | number | undefined,
    paymentId?: string | number | undefined,
    gateway?: PaymentGateway,
) => {
    if (slotId == null || appointmentId == null || appointmentId === '') return;
    await Utils.storeData(PENDING_PAYMENT_KEY, {
        slot_id: String(slotId),
        appointment_id: String(appointmentId),
        ...(paymentId != null && paymentId !== ''
            ? { payment_id: String(paymentId) }
            : {}),
        ...(gateway ? { gateway } : {}),
    });
};

const clearPendingConsultPayment = async (
    slotId?: string | number | null,
) => {
    try {
        if (slotId == null) {
            await Utils.removeData(PENDING_PAYMENT_KEY);
            return;
        }
        const stored = await Utils.getData(PENDING_PAYMENT_KEY);
        if (stored && String(stored.slot_id) === String(slotId)) {
            await Utils.removeData(PENDING_PAYMENT_KEY);
        }
    } catch {
        // ignore
    }
};

const resolveProfileImageUri = (doctor: any): string =>
    resolveDoctorProfileImageUri(doctor);

const isApiSuccess = (response: any) =>
    response?.success === true ||
    response?.success === 'true' ||
    response?.success === 1;

/** Gateway rejected the order because one already exists for this merchant reference. */
const isDuplicateGatewayOrder = (response: any) => {
    const errors = response?.data?.errors ?? response?.errors ?? {};
    const code = String(errors?.error_code ?? response?.data?.error_code ?? '').toUpperCase();
    const text = String(errors?.error_message ?? '').toLowerCase();
    return code === 'DUPLICATE_REQUEST' || text.includes('duplicate merchant reference');
};

const readAppointmentId = (data: any) =>
    String(
        data?.appointment_id ||
        data?.appointmentId ||
        data?.consultation_id ||
        data?.appointment?.id ||
        data?.booking?.appointment_id ||
        '',
    ).trim();

const PAID_STATUSES = ['success', 'paid', 'captured', 'completed', 'confirmed'];

/** book-slot finished the booking itself — nothing to pay at a gateway. */
const isBookingAlreadyPaid = (data: any) => {
    if (hasGatewayOrder(data)) return false;
    const status = String(data?.status ?? data?.payment_status ?? '').toLowerCase();
    const bookingStatus = String(data?.booking?.status ?? '').toLowerCase();
    return (
        PAID_STATUSES.includes(status) ||
        PAID_STATUSES.includes(bookingStatus) ||
        data?.funded_by_package === true ||
        !!data?.package_purchase_id
    );
};

/** book-slot / retry already confirmed the visit — do not open a gateway. */
const flagIsTrue = (value: unknown) =>
    value === true || value === 'true' || value === 1 || value === '1';
const flagIsFalse = (value: unknown) =>
    value === false || value === 'false' || value === 0 || value === '0';
const isBookingConfirmedWithoutPayment = (data: any) => {
    if (flagIsTrue(data?.payment_required) && !flagIsTrue(data?.confirmed)) return false;
    if (flagIsFalse(data?.payment_required) || flagIsTrue(data?.confirmed)) return true;
    return isBookingAlreadyPaid(data);
};

/** book-slot / retry may put fields on `data` or at the top level. */
const pickConsultPaymentData = (response: any) => {
    if (!response || typeof response !== 'object') return {};
    const data =
        response.data && typeof response.data === 'object' ? response.data : {};
    return {
        ...response,
        ...data,
        payment_id: data.payment_id ?? response.payment_id,
        appointment_id: data.appointment_id ?? response.appointment_id,
        gateway: data.payment_gateway ?? data.gateway ?? response.gateway,
        payment_gateway: data.payment_gateway ?? data.gateway ?? response.gateway,
        gateway_order_id: data.gateway_order_id ?? response.gateway_order_id,
        razorpay_order_id: data.razorpay_order_id ?? response.razorpay_order_id,
        razorpay_key: data.razorpay_key ?? response.razorpay_key,
        key_id: data.key_id ?? response.key_id,
        icici: data.icici ?? response.icici,
        summary: data.summary ?? response.summary,
        status: data.status ?? response.status,
        payment_status: data.payment_status ?? response.payment_status,
        payment_required: data.payment_required ?? response.payment_required,
        confirmed: data.confirmed ?? response.confirmed,
        funded_by_package: data.funded_by_package ?? response.funded_by_package,
        package_purchase_id:
            data.package_purchase_id ?? response.package_purchase_id,
    };
};

/** True when book-slot/retry still attached package funding (pay-normally must reject this). */
const responseUsesPackage = (response: any) => {
    const paid = pickConsultPaymentData(response);
    return (
        paid?.funded_by_package === true ||
        Boolean(paid?.package_purchase_id)
    );
};

/** One-line summary of an API response for the payment debug logs. */
const logPayStep = (step: string, response: any) => {
    const data = pickConsultPaymentData(response);
    console.log(`[PAY] ${step} =>`, {
        success: response?.success,
        status: response?.status,
        message: response?.message,
        payment_id: data.payment_id,
        appointment_id: readAppointmentId(data),
        gateway: data.payment_gateway ?? data.gateway,
        gateway_order_id: data.gateway_order_id ?? data.razorpay_order_id,
        payment_status: data.payment_status ?? data.status,
    });
};

/** Book-slot no longer sends data.amount. Use summary / configurations, then the screen total. */
const resolveConsultPayableRupees = (data: any, fallback: number) => {
    const summary = data?.summary ?? {};
    const direct = [
        data?.amount,
        data?.total_payable_amount,
        summary?.total_payable_amount,
        summary?.payable_amount,
        summary?.amount,
    ];
    for (const value of direct) {
        const n = Number(value);
        if (Number.isFinite(n) && n > 0) return n;
    }

    const parsed = parseFeeQuoteConfig(data, fallback);
    if (parsed) {
        const breakdown = calculateFeeBreakdown({
            baseAmount: parsed.baseAmount,
            discount: parsed.couponDiscount ?? 0,
            gst: parsed.gst,
            platformFee: parsed.platformFee,
            includeShipping: false,
            includeCod: false,
        });
        if (breakdown.total > 0) return breakdown.total;
    }

    return fallback > 0 ? fallback : 0;
};

/** Payable after the plan is applied (fee-quote with package_purchase_id). Missing → covered (0). */
const resolvePlanPayableRupees = (data: any): number => {
    const summary = data?.summary ?? {};
    const candidates = [
        summary?.total_payable_amount,
        data?.total_payable_amount,
        summary?.payable_amount,
        data?.payable_amount,
        data?.amount,
    ];
    for (const value of candidates) {
        if (value == null || value === '') continue;
        const n = Number(value);
        if (Number.isFinite(n) && n >= 0) return roundMoney(n);
    }
    return 0;
};

const PLAN_NOT_ELIGIBLE = 'This package cannot be used for this doctor.';

const formatEligibleOn = (value: string) => {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
};

const emptyPlanEligibility = (): PlanEligibility => ({
    loading: true,
    canFund: false,
    isFollowup: false,
    reason: '',
    payable: null,
    quantityRemaining: null,
});

/** fee-quote `data.package_funding` → selectable only when `can_fund` is true. */
const readPlanFunding = (res: any): PlanEligibility => {
    const data = res?.data ?? {};
    const funding = data?.package_funding ?? {};
    const canFund = isApiSuccess(res) && funding?.can_fund === true;
    const payableRaw =
        funding?.total_payable_amount ?? data?.summary?.total_payable_amount;
    const payable =
        payableRaw != null && payableRaw !== '' && Number.isFinite(Number(payableRaw))
            ? roundMoney(Number(payableRaw))
            : canFund
                ? resolvePlanPayableRupees(data)
                : null;
    const remaining = funding?.quantity_remaining;
    const ineligibleMessage = String(funding?.ineligible_message || '').trim();
    const ineligibleReason = String(funding?.ineligible_reason || '').trim();
    const eligibleOn = String(funding?.eligible_on || '').trim();
    const waitingCopy = eligibleOn
        ? `Follow-up available on ${formatEligibleOn(eligibleOn)}`
        : '';
    return {
        loading: false,
        canFund,
        isFollowup: funding?.is_followup === true,
        reason: canFund
            ? ''
            : ineligibleMessage || ineligibleReason || waitingCopy || String(res?.message || PLAN_NOT_ELIGIBLE),
        payable,
        quantityRemaining:
            remaining != null && Number.isFinite(Number(remaining)) ? Number(remaining) : null,
    };
};

const formatDisplayDate = (value?: string) => {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        weekday: 'short',
    });
};

const RazorpayScreen = ({ route, navigation }: any) => {
    const {
        doctorInfo,
        doctorId,
        slotId,
        date,
        concern,
        patientsList,
        selectedTime,
        medical_record_ids,
        medical_records = [],
    } = route?.params || {};

    const insets = useSafeAreaInsets();
    const footerBottomPad = Math.max(insets.bottom, 8);

    const [loading, setLoading] = useState(false);
    const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
    const paymentStartedRef = useRef(false);
    const [feeQuote, setFeeQuote] = useState<FeeQuoteConfig | null>(null);
    const [quotedCouponCode, setQuotedCouponCode] = useState('');
    const [feeQuoteLoading, setFeeQuoteLoading] = useState(true);
    const [activePatient, setActivePatient] = useState<any>(patientsList || null);
    const [patientPickerVisible, setPatientPickerVisible] = useState(false);
    const [switchingPatient, setSwitchingPatient] = useState(false);
    const [planSheetVisible, setPlanSheetVisible] = useState(false);
    const [selectedPlan, setSelectedPlan] = useState<MyPlan | null>(null);
    const [planPayable, setPlanPayable] = useState<number | null>(null);
    const [planQuoteLoading, setPlanQuoteLoading] = useState(false);
    const planPromptShownRef = useRef(false);

    const customerData = useAppSelector(s => s.home.customerData);
    const {
        gateways: gatewayOptions,
        activeGateways: enabledGateways,
        defaultGateway,
    } = usePaymentGateways();
    const [gateway, setGateway] = useState<PaymentGateway>(defaultGateway);
    useEffect(() => {
        if (!enabledGateways.includes(gateway)) {
            setGateway(resolveDefaultGateway(customerData, enabledGateways));
        }
    }, [enabledGateways, gateway, customerData]);

    const planDoctorId = String(
        doctorId || doctorInfo?.doctor_id || doctorInfo?.id || '',
    ).trim();

    const { purchases: activePurchases } = useMyPackages(
        { status: 'active', doctor_id: planDoctorId },
        !!planDoctorId,
    );
    const activePlans = useMemo(
        () => activePurchases.filter(isActivePlan),
        [activePurchases],
    );
    // fee-quote per plan → package_funding.can_fund decides if the plan is selectable
    const [planEligibility, setPlanEligibility] = useState<Record<string, PlanEligibility>>({});
    const activePlanKey = activePlans.map(p => p.id).join(',');

    useEffect(() => {
        const id = slotId?.id;
        if (!id || activePlans.length === 0) return;
        let cancelled = false;
        setPlanEligibility(
            Object.fromEntries(activePlans.map(p => [p.id, emptyPlanEligibility()])),
        );
        Promise.all(
            activePlans.map(async plan => {
                try {
                    const res = await _CONSULT_SERVICES.getConsultationFeeQuote(id, undefined, plan.id);
                    return [plan.id, readPlanFunding(res)] as const;
                } catch (e: any) {
                    return [
                        plan.id,
                        {
                            loading: false,
                            canFund: false,
                            isFollowup: false,
                            reason: e?.message || 'Unable to check this plan',
                            payable: null,
                            quantityRemaining: null,
                        },
                    ] as const;
                }
            }),
        ).then(entries => {
            if (cancelled) return;
            const next = Object.fromEntries(entries);
            console.log('CONSULT_PLAN_ELIGIBILITY =>', next);
            setPlanEligibility(next);
        });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activePlanKey, slotId?.id]);

    const usablePlans = useMemo(
        () => activePlans.filter(p => planEligibility[p.id]?.canFund),
        [activePlans, planEligibility],
    );
    const planEligibilityLoading = activePlans.some(
        plan => !planEligibility[plan.id] || planEligibility[plan.id]?.loading,
    );

    useEffect(() => {
        console.log(
            'CONSULT_ACTIVE_PLANS =>',
            activePlans.map(p => ({ id: p.id, name: p.name, state: getPlanConsultState(p) })),
        );
        if (activePlans.length > 0 && !planPromptShownRef.current) {
            planPromptShownRef.current = true;
            setPlanSheetVisible(true);
        }
    }, [activePlans]);

    const {
        patients,
        selectedPatient,
        fetchPatients,
        switchPatient,
    } = usePatientData();

    useFocusEffect(
        useCallback(() => {
            fetchPatients();
        }, [fetchPatients]),
    );

    useEffect(() => {
        if (selectedPatient?.id) {
            setActivePatient(selectedPatient);
        }
    }, [selectedPatient]);

    const doctorName = useMemo(
        () => getDoctorDisplayName(doctorInfo),
        [doctorInfo],
    );
    const profileImageUri = useMemo(
        () => resolveProfileImageUri(doctorInfo),
        [doctorInfo],
    );
    const qualification = useMemo(
        () =>
            String(
                doctorInfo?.qualification ||
                doctorInfo?.designation ||
                '',
            ).trim(),
        [doctorInfo],
    );
    const specialization = useMemo(
        () => formatDoctorSpeciality(doctorInfo),
        [doctorInfo],
    );
    const attachedDocs = useMemo(() => {
        if (Array.isArray(medical_records) && medical_records.length > 0) {
            return medical_records;
        }
        // Fallback: IDs only — still show a placeholder row per attachment
        if (Array.isArray(medical_record_ids) && medical_record_ids.length > 0) {
            return medical_record_ids.map((id: any, index: number) => ({
                id,
                description: `Document ${index + 1}`,
                file_type: 'file',
            }));
        }
        return [];
    }, [medical_records, medical_record_ids]);
    const patientName = useMemo(
        () => getPatientDisplayName(activePatient),
        [activePatient],
    );
    const timeLabel = useMemo(
        () => formatTo12Hour(selectedTime) || selectedTime || '—',
        [selectedTime],
    );
    const dateLabel = useMemo(() => formatDisplayDate(date) || date || '—', [date]);
    const shortDateLabel = useMemo(() => {
        if (!date) return '';
        const parsed = new Date(date);
        if (Number.isNaN(parsed.getTime())) return String(date);
        return parsed.toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
        });
    }, [date]);
    const visitModeLabel = useMemo(() => {
        const raw = String(
            slotId?.consultation_mode ||
            slotId?.mode ||
            doctorInfo?.consultation_mode ||
            (Array.isArray(doctorInfo?.consultation_modes)
                ? doctorInfo.consultation_modes[0]
                : '') ||
            'video',
        ).toLowerCase();
        if (raw.includes('clinic') || raw.includes('hospital') || raw.includes('person')) {
            return 'Clinic';
        }
        if (raw.includes('chat')) return 'Chat';
        if (raw.includes('audio') || raw.includes('phone')) return 'Audio';
        return 'Video';
    }, [doctorInfo, slotId]);
    const credentialLine = [qualification, specialization].filter(Boolean).join(' · ');
    const scheduleLine = [shortDateLabel || dateLabel, timeLabel, visitModeLabel]
        .filter(part => part && part !== '—')
        .join(' · ');
    const notePaymentCancelled = useCallback(() => {
        showSuccessToast('Payment not completed', 'error');
    }, []);
    const isCancelNotice = (error: any) => {
        const text = [
            error?.message,
            error?.description,
            error?.status,
            error?.code,
        ]
            .map(part => String(part || '').toLowerCase())
            .join(' ');
        return text.includes('cancel');
    };

    const handleSelectPatient = useCallback(
        async (patient: any) => {
            if (!patient?.id || String(patient.id) === String(activePatient?.id)) {
                setPatientPickerVisible(false);
                return;
            }
            try {
                setSwitchingPatient(true);
                setPatientPickerVisible(false);
                await switchPatient(String(patient.id));
                setActivePatient(patient);
                showSuccessToast('Patient switched successfully', 'success');
            } catch (error) {
                console.log('SWITCH PATIENT ERROR =>', error);
                showSuccessToast('Failed to switch patient', 'error');
            } finally {
                setSwitchingPatient(false);
            }
        },
        [activePatient?.id, switchPatient],
    );

    const loadFeeQuote = useCallback(async (couponCode?: string) => {
        const id = slotId?.id;
        if (!id) {
            setFeeQuoteLoading(false);
            return;
        }
        setFeeQuoteLoading(true);
        try {
            const response = await _CONSULT_SERVICES.getConsultationFeeQuote(
                id,
                couponCode,
            );
            console.log('Consultationfeequoteresponse =>', response);
            const parsed = parseFeeQuoteConfig(
                response?.data,
                Number(slotId?.amount || 0),
            );
            setQuotedCouponCode(String(couponCode || '').trim());
            setFeeQuote(response?.success && parsed ? parsed : null);
        } catch {
            setFeeQuote(null);
        } finally {
            setFeeQuoteLoading(false);
        }
    }, [slotId?.id, slotId?.amount]);

    const consultationFee = useMemo(() => {
        if (feeQuote?.baseAmount) return feeQuote.baseAmount;
        return roundMoney(Number(slotId?.amount || 0));
    }, [feeQuote, slotId?.amount]);

    const {
        coupons,
        eligibleCoupons,
        loading: couponsLoading,
        applied: appliedCoupon,
        error: couponError,
        discount: couponDiscount,
        applyCode,
        remove: removeCoupon,
    } = useCheckoutCoupons('consultation', consultationFee);

    useEffect(() => {
        loadFeeQuote(appliedCoupon?.code);
    }, [appliedCoupon?.code, loadFeeQuote]);

    const feeBreakdown = useMemo(() => {
        const requestedCoupon = String(appliedCoupon?.code || '').trim();
        const quoteMatches = requestedCoupon === quotedCouponCode;
        const shownDiscount =
            appliedCoupon && couponDiscount > 0
                ? couponDiscount
                : quoteMatches && feeQuote?.couponDiscount != null
                    ? feeQuote.couponDiscount
                    : couponDiscount;
        const quote = calculateFeeBreakdown({
            baseAmount: consultationFee,
            discount: shownDiscount,
            gst: feeQuote?.gst ?? { flat: 0, percent: 0 },
            platformFee: feeQuote?.platformFee ?? { flat: 0, percent: 0 },
            includeShipping: false,
            includeCod: false,
        });
        const payableFromQuote =
            quoteMatches && feeQuote?.summaryTotalPayable != null
                ? feeQuote.summaryTotalPayable
                : null;
        const covered = payableFromQuote != null && payableFromQuote <= 0;
        return {
            consultationFee: quote.baseAmount,
            discount: shownDiscount,
            feeAfterDiscount: quote.taxable,
            gst: covered ? 0 : quote.gst,
            gstLabel: feeRateLabel('GST', quote.gstRate),
            platformFee: covered ? 0 : quote.platformFee,
            platformLabel: feeRateLabel('Platform fee', quote.platformRate),
            total: payableFromQuote != null ? payableFromQuote : quote.total,
        };
    }, [feeQuote, consultationFee, couponDiscount, appliedCoupon, quotedCouponCode]);

    const handleSelectPlan = useCallback(
        async (plan: MyPlan) => {
            setPlanSheetVisible(false);
            const id = slotId?.id;
            if (!id) return;
            setSelectedPlan(plan);
            const cached = planEligibility[plan.id];
            if (cached && !cached.loading && cached.canFund) {
                setPlanPayable(cached.payable ?? 0);
                console.log('CONSULT_PLAN_PAYABLE (cached) =>', plan.id, cached.payable);
                return;
            }
            setPlanQuoteLoading(true);
            try {
                const response = await _CONSULT_SERVICES.getConsultationFeeQuote(
                    id,
                    undefined,
                    plan.id,
                );
                const funding = readPlanFunding(response);
                if (!funding.canFund) {
                    showSuccessToast(funding.reason, 'error');
                    setSelectedPlan(null);
                    setPlanPayable(null);
                    return;
                }
                console.log('CONSULT_PLAN_PAYABLE =>', plan.id, funding.payable);
                setPlanPayable(funding.payable ?? 0);
            } catch (error: any) {
                console.log('CONSULT_PLAN_QUOTE_ERROR =>', error);
                showSuccessToast(error?.message || 'Unable to apply plan', 'error');
                setSelectedPlan(null);
                setPlanPayable(null);
            } finally {
                setPlanQuoteLoading(false);
            }
        },
        [slotId?.id, planEligibility],
    );

    const clearSelectedPlan = useCallback(() => {
        setSelectedPlan(null);
        setPlanPayable(null);
    }, []);

    const usingPlan = !!selectedPlan && planPayable != null;
    const totalAmount = usingPlan ? planPayable : feeBreakdown.total;
    const planCoveredAmount = usingPlan
        ? Math.max(0, roundMoney(feeBreakdown.total - planPayable))
        : 0;

    useFocusEffect(
        React.useCallback(() => {
            if (!isVerifyingPayment) return;
            const onBackPress = () => true;
            const subscription = BackHandler.addEventListener(
                'hardwareBackPress',
                onBackPress,
            );
            return () => subscription.remove();
        }, [isVerifyingPayment]),
    );

    const onBookingSuccess = async (
        SlotsDetail: any,
        currentSlotId: string | number | undefined,
        message: string,
    ) => {
        // Toast only — do NOT show CustomNotification modal; OneSignal push covers that
        showSuccessToast(message, 'success');
        try {
            const { OneSignal } = require('react-native-onesignal');
            OneSignal.User.pushSubscription.optIn();
        } catch {
            // ignore
        }
        try {
            const {
                refreshUnreadBadge,
            } = require('../../screens/notifications/notificationRouter');
            refreshUnreadBadge();
        } catch {
            // ignore
        }
        try {
            await Utils.storeData(STORAGE_KEY, null);
            await clearPendingConsultPayment(currentSlotId);
        } catch (e) {
            console.log('clear storage on success error', e);
        }
        // Plan bookings return no concern / patient — fill from this screen so both flows match
        navigation.navigate('BookingConfrimScreen', {
            SlotsDetail: {
                concern,
                patient_name: patientName,
                patient_phone: activePatient?.phone_number || activePatient?.phone,
                doctor: doctorInfo,
                qualification:
                    doctorInfo?.qualification || doctorInfo?.designation || '',
                doctor_specialization:
                    doctorInfo?.doctor_specialization ||
                    doctorInfo?.specializations ||
                    doctorInfo?.specialization,
                ...(SlotsDetail ?? {}),
                appointment_id:
                    readAppointmentId(SlotsDetail) ||
                    SlotsDetail?.appointment_id,
            },
        });
    };

    // Resume Cashfree verify if the app was killed after a successful SDK return.
    useFocusEffect(
        React.useCallback(() => {
            let cancelled = false;
            (async () => {
                if (loading || paymentStartedRef.current || isVerifyingPayment) {
                    return;
                }
                const pending = await readCashfreePending();
                if (
                    !pending ||
                    pending.kind !== 'consultation' ||
                    !pending.paymentId ||
                    !pending.orderId
                ) {
                    return;
                }
                const slotMatch =
                    !pending.meta?.slot_id ||
                    String(pending.meta.slot_id) === String(slotId?.id || '');
                if (!slotMatch) return;

                setIsVerifyingPayment(true);
                try {
                    let verifyPayload: Record<string, any> =
                        buildCashfreeVerifyPayload({
                            paymentId: pending.paymentId,
                            orderId: pending.orderId,
                            gatewayPaymentId: '',
                        });
                    verifyPayload = await enrichCashfreeVerifyPayload(
                        verifyPayload,
                        [
                            () =>
                                _CONSULT_SERVICES.getConsultationPayment(
                                    pending.paymentId,
                                ),
                        ],
                    );
                    if (cancelled) return;
                    const verifyResponse = await verifyCashfreeUntilSettled(
                        body =>
                            _CONSULT_SERVICES.verifyConsultationPayment(
                                body as any,
                            ),
                        verifyPayload,
                    );
                    if (cancelled) return;
                    if (verifyResponse?.success) {
                        await clearCashfreePending();
                        await onBookingSuccess(
                            verifyResponse?.data,
                            slotId?.id,
                            'Payment Successful',
                        );
                    }
                } catch (error) {
                    console.warn('[PAY] cashfree pending resume failed', error);
                } finally {
                    if (!cancelled) setIsVerifyingPayment(false);
                }
            })();
            return () => {
                cancelled = true;
            };
        }, [loading, isVerifyingPayment, slotId?.id]),
    );

    const handlePayment = async () => {
        if (loading || paymentStartedRef.current) return;

        try {
            setLoading(true);
            paymentStartedRef.current = true;

            const currentSlotId = slotId?.id;
            const planPurchaseId = usingPlan ? selectedPlan?.id : undefined;
            const pendingPayment = planPurchaseId
                ? null
                : await getPendingConsultPayment(currentSlotId);
            const apiGateway = toApiPaymentGateway(gateway);

            let paymentResponse: any;
            if (planPurchaseId) {
                paymentResponse =
                    await _CONSULT_SERVICES.createConsultationPayment({
                        slot_id: currentSlotId,
                        package_purchase_id: planPurchaseId,
                        concern: concern,
                        medical_record_ids: medical_record_ids,
                        ...(planPayable && planPayable > 0
                            ? { payment_gateway: apiGateway }
                            : {}),
                    });
                console.log('ConsultationPlanBookingResponse =>', paymentResponse);
                if (!isApiSuccess(paymentResponse)) {
                    showSuccessToast(
                        paymentResponse?.message || 'Unable to book with this plan',
                        'error',
                    );
                    return;
                }
                const planData = pickConsultPaymentData(paymentResponse);
                const nothingDue = !(planPayable && planPayable > 0);
                // Follow-up credit covers the visit — confirm without Razorpay or Cashfree.
                if (nothingDue || !hasGatewayOrder(planData)) {
                    await onBookingSuccess(
                        planData,
                        currentSlotId,
                        paymentResponse?.message || 'Appointment confirmed with your plan',
                    );
                    return;
                }
            } else {
                console.log('[PAY] 1. start =>', {
                    slot_id: currentSlotId,
                    gateway: apiGateway,
                    saved_pending: pendingPayment,
                });

                const quoteCoversVisit =
                    String(appliedCoupon?.code || '').trim() === quotedCouponCode &&
                    feeQuote?.summaryTotalPayable != null &&
                    feeQuote.summaryTotalPayable <= 0;

                // A full coupon confirms on book-slot. Do not resume an older unpaid order.
                if (quoteCoversVisit && pendingPayment?.appointment_id) {
                    await clearPendingConsultPayment(currentSlotId);
                }

                // Retry ONLY if pending was created for the SAME gateway.
                // Old ICICI pending + Razorpay select was returning gateway:icici (no razorpay_key).
                const canRetry =
                    !quoteCoversVisit &&
                    Boolean(pendingPayment?.appointment_id) &&
                    (!pendingPayment?.gateway ||
                        pendingPayment.gateway === apiGateway);

                if (canRetry && pendingPayment?.appointment_id) {
                    try {
                        paymentResponse =
                            await _CONSULT_SERVICES.retryConsultationPayment(
                                pendingPayment.appointment_id,
                                apiGateway,
                            );
                    } catch (retryError) {
                        console.log('[PAY] 2. retry error =>', retryError);
                        paymentResponse = null;
                    }
                    logPayStep('2. retry (same gateway pending)', paymentResponse);
                    const retryData = pickConsultPaymentData(paymentResponse);
                    const retryGateway = String(
                        retryData?.payment_gateway ?? retryData?.gateway ?? '',
                    ).toLowerCase();
                    if (isBookingConfirmedWithoutPayment(retryData)) {
                        // Free retry — keep this reply and skip the gateway.
                    } else if (
                        !isApiSuccess(paymentResponse) ||
                        responseUsesPackage(paymentResponse) ||
                        (retryGateway && retryGateway !== apiGateway)
                    ) {
                        console.warn('[PAY] 2. retry rejected — clear & book-slot', {
                            selected: apiGateway,
                            returned: retryGateway,
                            usesPackage: responseUsesPackage(paymentResponse),
                        });
                        await clearPendingConsultPayment(currentSlotId);
                        paymentResponse = null;
                    }
                } else if (pendingPayment?.appointment_id) {
                    console.warn('[PAY] skip retry — pending gateway differs', {
                        pending: pendingPayment.gateway,
                        selected: apiGateway,
                    });
                    await clearPendingConsultPayment(currentSlotId);
                }

                if (!paymentResponse) {
                    paymentResponse =
                        await _CONSULT_SERVICES.createConsultationPayment({
                            slot_id: currentSlotId,
                            concern: concern,
                            medical_record_ids: medical_record_ids,
                            coupon_code: appliedCoupon?.code,
                            ...(quoteCoversVisit
                                ? {}
                                : { payment_gateway: apiGateway }),
                            // Explicit pay-normally — strip any server-side plan funding.
                            skip_package_funding: true,
                        });
                    logPayStep('2. book-slot', paymentResponse);

                    const duplicateAppointmentId = isDuplicateGatewayOrder(paymentResponse)
                        ? readAppointmentId(pickConsultPaymentData(paymentResponse)) ||
                        readAppointmentId(paymentResponse?.data?.errors)
                        : '';
                    if (duplicateAppointmentId) {
                        try {
                            const retryResponse =
                                await _CONSULT_SERVICES.retryConsultationPayment(
                                    duplicateAppointmentId,
                                    apiGateway,
                                );
                            logPayStep('2b. retry (duplicate order)', retryResponse);
                            if (isApiSuccess(retryResponse)) {
                                paymentResponse = retryResponse;
                            }
                        } catch (retryError) {
                            console.log('[PAY] 2b. retry error =>', retryError);
                        }
                    }
                }
            }

            if (!planPurchaseId && responseUsesPackage(paymentResponse)) {
                await clearPendingConsultPayment(currentSlotId);
                showSuccessToast(
                    'Normal payment was not started. Please try again.',
                    'error',
                );
                return;
            }

            if (!isApiSuccess(paymentResponse)) {
                console.log('[PAY] stop: order not created =>', paymentResponse);
                showSuccessToast(
                    isDuplicateGatewayOrder(paymentResponse)
                        ? 'A payment for this slot is already in progress. Please try again in a minute or choose another payment method.'
                        : paymentResponse?.message || 'Unable to start payment',
                    'error',
                );
                return;
            }

            const paymentData = pickConsultPaymentData(paymentResponse);
            const appointmentId =
                readAppointmentId(paymentData) || pendingPayment?.appointment_id || '';

            // Backend already confirmed the booking (e.g. auto-applied package / zero payable) — no gateway.
            if (isBookingConfirmedWithoutPayment(paymentData)) {
                console.log('[PAY] 3. already paid / no gateway order → booking success');
                await onBookingSuccess(
                    paymentData,
                    currentSlotId,
                    paymentResponse?.message || 'Appointment confirmed',
                );
                return;
            }

            if (appointmentId) {
                await savePendingConsultPayment(
                    currentSlotId,
                    appointmentId,
                    paymentData?.payment_id,
                    apiGateway,
                );
            }

            // Always use the gateway the user selected (not stale response.gateway)
            console.log('[PAY] 3. order gateway =>', {
                selected: apiGateway,
                api_returned: paymentData?.gateway ?? paymentData?.payment_gateway,
            });

            const payableRupees = resolveConsultPayableRupees(
                paymentData,
                totalAmount,
            );

            const contactNumber = String(
                activePatient?.phone_number ||
                activePatient?.phone ||
                doctorInfo?.phone_number ||
                '',
            ).replace(/\D/g, '');
            const customerName = String(
                activePatient?.first_name ||
                activePatient?.full_name ||
                doctorInfo?.full_name ||
                doctorName ||
                'AyurMuni Customer',
            );
            const customerEmail = String(
                activePatient?.email || doctorInfo?.email || 'customer@ayurmuni.com',
            );

            // ── ICICI PayPhi only when user selected ICICI (never on Razorpay) ──
            if (apiGateway === 'icici') {
                const appInfo = parsePayphiAppInfo(paymentData);
                const payRequest = parsePayphiPaymentRequest(paymentData, {
                    amount: payableRupees,
                    customerName,
                    customerEmail,
                    customerMobile: contactNumber
                        ? contactNumber.slice(-10)
                        : undefined,
                });
                console.warn('[PAY] icici start', {
                    payment_id: paymentData?.payment_id,
                    merchantId: appInfo?.merchantId,
                    appId: appInfo?.appId,
                    native: Boolean(isPayphiNativeLinked() && appInfo && payRequest),
                });

                const finishIciciVerify = async (args: {
                    merchantTxnNo: string;
                    gatewayPaymentId?: string;
                    gatewaySignature?: string;
                    pendingMessage?: string;
                }) => {
                    if (!paymentData?.payment_id || !args.merchantTxnNo) {
                        showSuccessToast(
                            'ICICI verify failed: missing payment_id or gateway_order_id.',
                            'error',
                        );
                        return;
                    }
                    setIsVerifyingPayment(true);
                    const verifyResponse =
                        await _CONSULT_SERVICES.verifyConsultationPayment(
                            buildIciciVerifyPayload({
                                paymentId: String(paymentData.payment_id),
                                merchantTxnNo: args.merchantTxnNo,
                                gatewayPaymentId: args.gatewayPaymentId,
                                gatewaySignature: args.gatewaySignature,
                            }),
                        );
                    logPayStep('5. icici verify', verifyResponse);
                    setIsVerifyingPayment(false);

                    if (verifyResponse?.success) {
                        await onBookingSuccess(
                            verifyResponse?.data,
                            currentSlotId,
                            args.pendingMessage || 'Payment Successful',
                        );
                        return;
                    }
                    if (args.pendingMessage) {
                        showSuccessToast(args.pendingMessage, 'success');
                        return;
                    }
                    showSuccessToast(
                        verifyResponse?.message || 'Payment verification failed',
                        'error',
                    );
                };

                let nativeOpenFailed: any = null;
                if (isPayphiNativeLinked() && appInfo && payRequest) {
                    try {
                        const payphiResult = await openPayphiPayment(
                            appInfo,
                            payRequest,
                        );
                        console.warn('[PAY] icici native', payphiResult);

                        if (
                            isPayphiUserCancelled(payphiResult) ||
                            payphiResult.status === 'cancelled'
                        ) {
                            console.warn('[PAY] icici cancelled', payphiResult);
                            notePaymentCancelled(payphiResult);
                            return;
                        }

                        if (payphiResult.status === 'failed') {
                            console.warn('[PAY] icici failed', payphiResult);
                            if (isCancelNotice(payphiResult)) {
                                notePaymentCancelled(payphiResult);
                                return;
                            }
                            showSuccessToast(
                                payphiResult.message || String(payphiResult.raw ?? ''),
                                'error',
                            );
                            return;
                        }

                        const verifyTxnNo = resolveIciciMerchantTxnNo(
                            paymentData,
                            payphiResult.gatewayOrderId,
                        );
                        console.warn('[PAY] icici verify prep', {
                            payment_id: paymentData?.payment_id,
                            book_slot_gateway_order_id:
                                paymentData?.gateway_order_id ||
                                paymentData?.icici?.merchantTxnNo,
                            sdk_merchantTxnNo: payphiResult.gatewayOrderId,
                            verify_gateway_order_id: verifyTxnNo,
                            gateway_payment_id: payphiResult.gatewayPaymentId,
                            has_signature: Boolean(payphiResult.gatewaySignature),
                        });
                        await finishIciciVerify({
                            merchantTxnNo: verifyTxnNo,
                            // Same as Cashfree: signature = txn id (not PayPhi secureHash)
                            gatewayPaymentId: payphiResult.gatewayPaymentId,
                            gatewaySignature:
                                payphiResult.gatewayPaymentId || verifyTxnNo,
                            pendingMessage:
                                payphiResult.status === 'pending'
                                    ? payphiResult.message || undefined
                                    : undefined,
                        });
                        return;
                    } catch (error: any) {
                        nativeOpenFailed = error;
                        console.warn('[PAY] icici native error', {
                            code: error?.code,
                            message: error?.message,
                            error,
                        });
                    }
                }

                console.warn('[PAY] icici stop', {
                    code: nativeOpenFailed?.code,
                    message: nativeOpenFailed?.message,
                    native: isPayphiNativeLinked(),
                    hasAppInfo: Boolean(appInfo),
                    hasPayRequest: Boolean(payRequest),
                });
                if (!isPayphiNativeLinked()) {
                    showSuccessToast(
                        "ICICI PayPhi SDK is not linked in this build. Rebuild the app (npx react-native run-android) after installing react-native-payphi-sdk.",
                        'error',
                    );
                } else if (!appInfo || !payRequest) {
                    showSuccessToast(
                        'ICICI payment data incomplete (merchantId / txn / email). Try again or contact support.',
                        'error',
                    );
                } else if (nativeOpenFailed?.message || nativeOpenFailed?.code) {
                    // Exact SDK / bridge message only
                    showSuccessToast(
                        String(nativeOpenFailed?.message || nativeOpenFailed?.code),
                        'error',
                    );
                }
                return;
            }

            // ── Cashfree SDK ───────────────────────────────────────
            // book-slot → payment_session_id → doWebPayment → verify
            if (apiGateway === 'cashfree') {
                let cfSession;
                try {
                    cfSession = await resolveCashfreeCheckout(paymentData);
                } catch (sessionError: any) {
                    console.warn('[PAY] cashfree session error', sessionError);
                    showSuccessToast(
                        sessionError?.message ||
                        'Cashfree session was not created. Backend must return payment_session_id.',
                        'error',
                    );
                    return;
                }

                const djangoPaymentId = String(
                    paymentData?.payment_id || cfSession.paymentId || '',
                );
                const cfOrderIdPreview =
                    String(paymentData?.gateway_order_id || '').trim() ||
                    cfSession.orderId;

                console.warn('[PAY] cashfree start', {
                    orderId: cfOrderIdPreview,
                    paymentId: djangoPaymentId,
                    env: cfSession.environment,
                });

                if (djangoPaymentId && cfOrderIdPreview) {
                    await saveCashfreePending({
                        kind: 'consultation',
                        paymentId: djangoPaymentId,
                        orderId: cfOrderIdPreview,
                        sessionId: cfSession.paymentSessionId,
                        meta: {
                            appointment_id: appointmentId,
                            slot_id: currentSlotId,
                        },
                    });
                }

                const cfResult = await openCashfreePayment(cfSession, {
                    onReturned: status => {
                        if (status === 'success') {
                            setIsVerifyingPayment(true);
                        }
                    },
                });
                console.warn('[PAY] cashfree result', cfResult);
                if (Platform.OS === 'ios') {
                    await dismissIosPaymentSheet();
                }

                if (cfResult.status === 'cancelled') {
                    await clearCashfreePending();
                    notePaymentCancelled(cfResult);
                    return;
                }
                if (cfResult.status === 'failed') {
                    await clearCashfreePending();
                    if (isCancelNotice(cfResult)) {
                        notePaymentCancelled(cfResult);
                        return;
                    }
                    showSuccessToast(
                        cfResult.message || 'Cashfree payment failed',
                        'error',
                    );
                    return;
                }

                if (!djangoPaymentId) {
                    showSuccessToast(
                        'Cashfree paid, but payment_id missing for verify. Check My Appointments.',
                        'success',
                    );
                    return;
                }

                const harvested = harvestCashfreeGateway(
                    cfResult.raw || cfResult,
                    djangoPaymentId,
                );
                const cfOrderId =
                    String(paymentData?.gateway_order_id || '').trim() ||
                    harvested.gateway_order_id ||
                    cfResult.orderId ||
                    cfSession.orderId;

                let cfGatewayPaymentId =
                    harvested.gateway_payment_id ||
                    String(cfResult.gatewayPaymentId || '').trim();
                if (!/^\d{8,}$/.test(cfGatewayPaymentId)) {
                    cfGatewayPaymentId = await resolveCashfreeCfPaymentId({
                        orderId: cfOrderId,
                        appId: cfSession.appId,
                        appSecret: cfSession.appSecret,
                        hintPaymentId: cfResult.gatewayPaymentId,
                        environment: cfSession.environment,
                    });
                }

                setIsVerifyingPayment(true);
                let verifyResponse;
                try {
                    let verifyPayload: Record<string, any> =
                        buildCashfreeVerifyPayload({
                            paymentId: djangoPaymentId,
                            orderId: cfOrderId,
                            gatewayPaymentId: cfGatewayPaymentId,
                            gatewaySignature: cfGatewayPaymentId,
                        });
                    // Webhook may land cf_payment_id on the payment row after checkout.
                    verifyPayload = await enrichCashfreeVerifyPayload(
                        verifyPayload,
                        [
                            () =>
                                _CONSULT_SERVICES.getConsultationPayment(
                                    djangoPaymentId,
                                ),
                        ],
                    );
                    verifyResponse = await verifyCashfreeUntilSettled(
                        body =>
                            _CONSULT_SERVICES.verifyConsultationPayment(
                                body as any,
                            ),
                        verifyPayload,
                    );
                } catch (verifyError: any) {
                    setIsVerifyingPayment(false);
                    showSuccessToast(
                        verifyError?.message ||
                        'Cashfree verify payload failed.',
                        'error',
                    );
                    return;
                }
                logPayStep('5. cashfree verify', verifyResponse);
                setIsVerifyingPayment(false);

                if (
                    verifyResponse?.success ||
                    isCashfreePaymentVerified(verifyResponse)
                ) {
                    await clearCashfreePending();
                    setIsVerifyingPayment(false);
                    await onBookingSuccess(
                        verifyResponse?.data,
                        currentSlotId,
                        'Payment Successful',
                    );
                } else {
                    showSuccessToast(
                        verifyResponse?.message ||
                        'Payment received. Booking will confirm shortly — check My Appointments.',
                        verifyResponse?.success === false ? 'error' : 'success',
                    );
                }
                return;
            }

            // ── Razorpay native SDK ────────────────────────────────
            // book-slot → openRazorpayPayment → verify-payment
            if (apiGateway !== 'razorpay') {
                console.warn('[PAY] stop: unsupported gateway', {
                    selected: apiGateway,
                });
                return;
            }

            const razorpayKey = pickRazorpayKey(paymentData);
            const razorpayOrderId = getGatewayOrderId(paymentData, 'razorpay');
            console.warn('[PAY] razorpay fields', {
                hasKey: Boolean(razorpayKey),
                orderId: razorpayOrderId,
                payment_id: paymentData?.payment_id,
            });
            if (!razorpayKey || !razorpayOrderId) {
                showSuccessToast(
                    !razorpayKey
                        ? 'Payment key missing from order response'
                        : 'Razorpay order was not created',
                    'error',
                );
                return;
            }

            const amountPaise = toRazorpayPaise(
                paymentData?.amount ??
                paymentData?.summary?.total_payable_amount,
                payableRupees,
            );

            let razorpayResult: any;

            try {
                razorpayResult = await openRazorpayPayment({
                    key: razorpayKey,
                    amount: amountPaise,
                    order_id: razorpayOrderId,
                    name: doctorInfo?.full_name || doctorName,
                    email:
                        activePatient?.email ||
                        doctorInfo?.email ||
                        'customer@ayurmuni.com',
                    contact: contactNumber,
                    description: 'Consultation payment',
                    themeColor: Colors.primaryColor,
                });
                console.log('[PAY] 4. razorpay SDK result =>', {
                    order_id: razorpayResult?.razorpay_order_id,
                    payment_id: razorpayResult?.razorpay_payment_id,
                });
                if (Platform.OS === 'ios') {
                    await dismissIosPaymentSheet();
                }
            } catch (error: any) {
                setIsVerifyingPayment(false);
                console.log('[PAY] razorpay SDK error =>', error);

                if (isRazorpayUserCancelled(error) || isCancelNotice(error)) {
                    notePaymentCancelled(error);
                    return;
                }

                showSuccessToast(
                    error?.description ||
                    error?.message ||
                    'Payment failed. Please try again.',
                    'error',
                );
                return;
            }

            setIsVerifyingPayment(true);

            // verify-payment: payment_id, gateway_order_id, gateway_payment_id, gateway_signature
            const verifyResponse =
                await _CONSULT_SERVICES.verifyConsultationPayment({
                    payment_id: String(paymentData?.payment_id ?? ''),
                    gateway_order_id: String(
                        razorpayResult?.razorpay_order_id ||
                        getGatewayOrderId(paymentData, 'razorpay') ||
                        '',
                    ),
                    gateway_payment_id: String(
                        razorpayResult?.razorpay_payment_id ?? '',
                    ),
                    gateway_signature: String(
                        razorpayResult?.razorpay_signature ?? '',
                    ),
                });
            logPayStep('5. razorpay verify', verifyResponse);

            setIsVerifyingPayment(false);

            if (verifyResponse?.success) {
                await onBookingSuccess(
                    verifyResponse?.data,
                    currentSlotId,
                    'Payment Successful',
                );
            } else {
                showSuccessToast(
                    verifyResponse?.message || 'Payment verification failed',
                    'error',
                );
            }
        } catch (error: any) {
            setIsVerifyingPayment(false);
            console.log('CONSULT_HANDLE_PAYMENT_CATCH =>', error);
            if (isRazorpayUserCancelled(error) || isCancelNotice(error)) {
                notePaymentCancelled(error);
                return;
            }
            // showSuccessToast(
            //     error?.description ||
            //     error?.message ||
            //     'Something went wrong. Please try again.',
            //     'error',
            // );
            showSuccessToast('Payment not completed', 'error');
        } finally {
            setLoading(false);
            paymentStartedRef.current = false;
        }
    };

    const payDisabled =
        loading ||
        planQuoteLoading ||
        (usingPlan ? false : feeQuoteLoading || !feeQuote);
    const priceLoading = usingPlan ? planQuoteLoading : feeQuoteLoading || planQuoteLoading;
    const planIsFree = usingPlan && planPayable === 0;
    const couponCoversVisit =
        !usingPlan &&
        !feeQuoteLoading &&
        String(appliedCoupon?.code || '').trim() === quotedCouponCode &&
        feeQuote?.summaryTotalPayable != null &&
        feeQuote.summaryTotalPayable <= 0;
    const confirmWithoutPay = planIsFree || couponCoversVisit;
    const selectedPlanQuote = selectedPlan ? planEligibility[selectedPlan.id] : undefined;
    const selectedPlanRemaining = (() => {
        if (selectedPlanQuote && !selectedPlanQuote.loading && selectedPlanQuote.canFund) {
            if (selectedPlanQuote.quantityRemaining == null) {
                return selectedPlanQuote.isFollowup ? 'Follow-up included' : 'Unlimited consultations';
            }
            const count = selectedPlanQuote.quantityRemaining;
            const unit = selectedPlanQuote.isFollowup ? 'follow-up' : 'consultation';
            return `${count} ${unit}${count === 1 ? '' : 's'} left`;
        }
        const benefit = selectedPlan ? getConsultBenefit(selectedPlan) : null;
        if (!benefit) return '';
        const followup = /follow[\s-]?up/i.test(String(benefit.label || ''));
        if (benefit.quantity_remaining == null) {
            return followup ? 'Follow-up included' : 'Unlimited consultations';
        }
        const unit = followup ? 'follow-up' : 'consultation';
        return `${benefit.quantity_remaining} ${unit}${benefit.quantity_remaining === 1 ? '' : 's'} left`;
    })();
    const blockedPlanReason = activePlans
        .map(plan => planEligibility[plan.id])
        .find(quote => quote && !quote.loading && !quote.canFund && quote.reason)?.reason;

    return (
        <>
            {!isVerifyingPayment && (
                <SafeAreaView
                    style={styles.safeArea}
                    edges={['top', 'left', 'right']}
                >
                    <StatusBar
                        backgroundColor="#FFFFFF"
                        barStyle="dark-content"
                    />

                    <AppHeader
                        title="Confirm Booking"
                        onLeftPress={() => {
                            if (isVerifyingPayment) return;
                            navigation.goBack();
                        }}
                    />

                    <ScrollView
                        contentContainerStyle={[
                            styles.scrollContent,
                            { paddingBottom: 72 + footerBottomPad },
                        ]}
                        showsVerticalScrollIndicator={false}
                        contentInsetAdjustmentBehavior="never"
                        keyboardShouldPersistTaps="handled"
                    >
                        <View style={styles.heroCard}>
                            <View style={styles.heroRow}>
                                <View style={styles.avatarWrap}>
                                    <DoctorAvatar
                                        uri={profileImageUri}
                                        fill
                                        shape="rounded"
                                        borderRadius={12}
                                    />
                                </View>

                                <View style={styles.heroInfo}>
                                    <Text style={styles.doctorName} numberOfLines={2}>
                                        {doctorName}
                                    </Text>
                                    {!!credentialLine && (
                                        <Text style={styles.qualification}>
                                            {credentialLine}
                                        </Text>
                                    )}
                                    <Text style={styles.heroSchedule} numberOfLines={2}>
                                        {scheduleLine}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        {/* Patient details hidden on confirm booking */}
                        {false && (
                            <View style={styles.card}>
                                <View style={styles.sectionHeader}>
                                    <View
                                        style={[
                                            styles.sectionIcon,
                                            { backgroundColor: '#EEF2FF' },
                                        ]}
                                    >
                                        <TablerIcon
                                            name="user"
                                            size={14}
                                            color="#4F46E5"
                                        />
                                    </View>
                                    <Text style={styles.sectionTitle}>
                                        Patient details
                                    </Text>
                                </View>

                                <View style={styles.patientRow}>
                                    <View style={styles.patientAvatar}>
                                        <Text style={styles.patientInitial}>
                                            {patientName?.charAt(0)?.toUpperCase() ||
                                                'P'}
                                        </Text>
                                    </View>
                                    <View style={{ flex: 1, minWidth: 0 }}>
                                        <Text
                                            style={styles.patientName}
                                            numberOfLines={1}
                                        >
                                            {patientName}
                                        </Text>
                                        <Text
                                            style={styles.patientMeta}
                                            numberOfLines={1}
                                        >
                                            {[
                                                activePatient?.phone_number,
                                                activePatient?.relation,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ') || '—'}
                                        </Text>
                                    </View>
                                    {/* <TouchableOpacity
                                    activeOpacity={0.75}
                                    disabled={switchingPatient || loading}
                                    onPress={() => setPatientPickerVisible(true)}
                                    style={styles.changePatientBtn}
                                >
                                    {switchingPatient ? (
                                        <ActivityIndicator
                                            size="small"
                                            color={Colors.primaryColor}
                                        />
                                    ) : (
                                        <>
                                            <Text style={styles.changePatientText}>
                                                Change
                                            </Text>
                                            <TablerIcon
                                                name="chevron-down"
                                                size={14}
                                                color={Colors.primaryColor}
                                            />
                                        </>
                                    )}
                                </TouchableOpacity> */}
                                </View>

                                {!!concern ? (
                                    <View style={styles.concernBox}>
                                        <Text style={styles.concernLabel}>
                                            Concern
                                        </Text>
                                        <Text style={styles.concernValue}>
                                            {concern}
                                        </Text>
                                    </View>
                                ) : null}

                                <View style={styles.docsSection}>
                                    <Text style={styles.docsTitle}>
                                        Attached documents
                                    </Text>
                                    {attachedDocs.length > 0 ? (
                                        attachedDocs.map(
                                            (doc: any, index: number) => (
                                                <View
                                                    key={String(doc?.id ?? index)}
                                                    style={styles.docRow}
                                                >
                                                    <TablerIcon
                                                        name="file"
                                                        size={15}
                                                        color={Colors.primaryColor}
                                                    />
                                                    <Text
                                                        style={styles.docName}
                                                        numberOfLines={1}
                                                    >
                                                        {doc?.description ||
                                                            doc?.file_name ||
                                                            `Document ${index + 1}`}
                                                    </Text>
                                                    <Text style={styles.docType}>
                                                        {String(
                                                            doc?.file_type || 'file',
                                                        ).toUpperCase()}
                                                    </Text>
                                                </View>
                                            ),
                                        )
                                    ) : (
                                        <Text style={styles.concernValue}>
                                            No documents attached
                                        </Text>
                                    )}
                                </View>
                            </View>
                        )}

                        {/* Active plan */}
                        {activePlans.length > 0 ? (
                            selectedPlan ? (
                                <View style={[styles.planCard, { backgroundColor: '#0A4A3C' }]}>
                                    <LinearGradient
                                        colors={['#0A4A3C', '#0D614E', '#178A6E']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={StyleSheet.absoluteFillObject}
                                        pointerEvents="none"
                                    />
                                    <View style={styles.planIcon}>
                                        <TablerIcon name="star-filled" size={16} color="#E8C27A" />
                                    </View>
                                    <View style={{ flex: 1, minWidth: 0, zIndex: 1 }}>
                                        <Text style={styles.planEyebrow}>Booking with your plan</Text>
                                        <Text style={styles.planName} numberOfLines={2}>
                                            {selectedPlan.name}
                                        </Text>
                                        {planQuoteLoading ? (
                                            <Text style={styles.planMeta}>Checking plan benefit…</Text>
                                        ) : (
                                            <Text style={styles.planMeta} numberOfLines={2}>
                                                {[
                                                    planIsFree ? 'No payment needed' : null,
                                                    selectedPlanRemaining,
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </Text>
                                        )}
                                    </View>
                                    <View style={[styles.planActions, { zIndex: 1 }]}>
                                        <TouchableOpacity
                                            disabled={loading}
                                            onPress={() => setPlanSheetVisible(true)}
                                            style={styles.planChangeBtn}
                                        >
                                            <Text style={styles.planChangeText}>Change</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            disabled={loading}
                                            onPress={clearSelectedPlan}
                                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                        >
                                            <Text style={styles.planRemoveText}>Remove</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ) : (
                                <TouchableOpacity
                                    activeOpacity={0.85}
                                    onPress={() => setPlanSheetVisible(true)}
                                    style={styles.planPrompt}
                                >
                                    <View style={styles.planPromptIcon}>
                                        <TablerIcon name="star-filled" size={15} color="#B7791F" />
                                    </View>
                                    <View style={{ flex: 1, minWidth: 0 }}>
                                        <Text style={styles.planPromptTitle}>
                                            You have {activePlans.length} active plan
                                            {activePlans.length > 1 ? 's' : ''}
                                        </Text>
                                        <Text style={styles.planPromptSub} numberOfLines={2}>
                                            {usablePlans.length > 0
                                                ? 'Book this visit with your plan'
                                                : planEligibilityLoading
                                                    ? 'Checking your plan for this visit…'
                                                    : blockedPlanReason ||
                                                    'This plan cannot be used for this visit'}
                                        </Text>
                                    </View>
                                    <Text style={styles.planPromptCta}>
                                        {usablePlans.length > 0 ? 'Use plan' : 'View'}
                                    </Text>
                                </TouchableOpacity>
                            )
                        ) : null}

                        {/* Coupons */}
                        {usingPlan ? null : (
                            <View style={styles.couponWrap}>
                                <CouponApplyCard
                                    coupons={coupons}
                                    eligibleCoupons={eligibleCoupons}
                                    cartAmount={consultationFee}
                                    loading={couponsLoading}
                                    applied={appliedCoupon}
                                    discount={feeBreakdown.discount || couponDiscount}
                                    payable={totalAmount}
                                    error={couponError}
                                    checkoutScope="consultation"
                                    onApply={applyCode}
                                    onRemove={removeCoupon}
                                    hidePickerWhenApplied
                                />
                            </View>
                        )}

                        {/* Pay using hidden on confirm booking. Pay now still uses the default gateway. */}
                        {false && !confirmWithoutPay && gatewayOptions.length > 0 ? (
                            <View style={styles.card}>
                                <PaymentGatewaySelector
                                    options={gatewayOptions}
                                    selected={gateway}
                                    onSelect={setGateway}
                                    disabled={loading}
                                />
                            </View>
                        ) : null}

                        {/* Amount summary */}
                        <View style={styles.card}>
                            <View style={styles.sectionHeader}>
                                <View
                                    style={[
                                        styles.sectionIcon,
                                        { backgroundColor: '#ECFDF5' },
                                    ]}
                                >
                                    <TablerIcon
                                        name="receipt"
                                        size={14}
                                        color="#15803D"
                                    />
                                </View>
                                <Text style={styles.sectionTitle}>
                                    Amount summary
                                </Text>
                            </View>

                            {priceLoading ? (
                                <ActivityIndicator
                                    size="small"
                                    color={Colors.primaryColor}
                                    style={{ marginVertical: 14 }}
                                />
                            ) : usingPlan ? (
                                <>
                                    <View style={styles.summaryRow}>
                                        <Text style={styles.summaryLabel}>
                                            Consultation total
                                        </Text>
                                        <RupeeAmount
                                            value={feeBreakdown.total}
                                            style={styles.summaryValue}
                                            decimals={2}
                                        />
                                    </View>
                                    {planCoveredAmount > 0 ? (
                                        <View style={styles.summaryRow}>
                                            <Text style={styles.summaryDiscountLabel} numberOfLines={1}>
                                                Covered by plan
                                            </Text>
                                            <View style={styles.discountRow}>
                                                <Text style={styles.summaryDiscountValue}>−{' '}</Text>
                                                <RupeeAmount
                                                    value={planCoveredAmount}
                                                    style={styles.summaryDiscountValue}
                                                    decimals={2}
                                                />
                                            </View>
                                        </View>
                                    ) : null}
                                    <View style={[styles.totalStrip, { backgroundColor: '#ECFDF5' }]}>
                                        <LinearGradient
                                            colors={['#ECFDF5', '#D1FAE5']}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={StyleSheet.absoluteFillObject}
                                            pointerEvents="none"
                                        />
                                        <View style={{ zIndex: 1, flex: 1, minWidth: 0 }}>
                                            <Text style={styles.totalLabel}>
                                                Total payable
                                            </Text>
                                            <View style={styles.secureRow}>
                                                <TablerIcon
                                                    name="star-filled"
                                                    size={12}
                                                    color={Colors.primaryColor}
                                                />
                                                <Text style={styles.secureText} numberOfLines={1}>
                                                    Paid via {selectedPlan?.name || 'plan'}
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={{ zIndex: 1, flexShrink: 0 }}>
                                            <RupeeAmount
                                                value={totalAmount}
                                                style={styles.totalAmount}
                                                decimals={Number(totalAmount) === 0 ? 0 : 2}
                                                iconSize={16}
                                                iconColor={Colors.primaryColor}
                                            />
                                        </View>
                                    </View>
                                </>
                            ) : (
                                <>
                                    <View style={styles.summaryRow}>
                                        <Text style={styles.summaryLabel}>
                                            Consultation fee
                                        </Text>
                                        <RupeeAmount
                                            value={feeBreakdown.consultationFee}
                                            style={styles.summaryValue}
                                            decimals={2}
                                        />
                                    </View>

                                    {feeBreakdown.discount > 0 ? (
                                        <View style={styles.summaryRow}>
                                            <Text
                                                style={
                                                    styles.summaryDiscountLabel
                                                }
                                                numberOfLines={1}
                                            >
                                                {appliedCoupon?.code
                                                    ? `Coupon ${appliedCoupon.code}`
                                                    : 'Coupon'}
                                            </Text>
                                            <View style={styles.discountRow}>
                                                <Text
                                                    style={
                                                        styles.summaryDiscountValue
                                                    }
                                                >
                                                    −{' '}
                                                </Text>
                                                <RupeeAmount
                                                    value={
                                                        feeBreakdown.discount
                                                    }
                                                    style={
                                                        styles.summaryDiscountValue
                                                    }
                                                    decimals={2}
                                                />
                                            </View>
                                        </View>
                                    ) : null}

                                    {feeBreakdown.platformFee > 0 ? (
                                        <View style={styles.summaryRow}>
                                            <Text style={styles.summaryLabel}>
                                                {feeBreakdown.platformLabel}
                                            </Text>
                                            <RupeeAmount
                                                value={feeBreakdown.platformFee}
                                                style={styles.summaryValue}
                                                decimals={2}
                                            />
                                        </View>
                                    ) : null}

                                    {feeBreakdown.gst > 0 ? (
                                        <View style={styles.summaryRow}>
                                            <Text style={styles.summaryLabel}>
                                                {feeBreakdown.gstLabel}
                                            </Text>
                                            <RupeeAmount
                                                value={feeBreakdown.gst}
                                                style={styles.summaryValue}
                                                decimals={2}
                                            />
                                        </View>
                                    ) : null}

                                    <View style={[styles.totalStrip, { backgroundColor: '#ECFDF5' }]}>
                                        <LinearGradient
                                            colors={['#ECFDF5', '#D1FAE5']}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={StyleSheet.absoluteFillObject}
                                            pointerEvents="none"
                                        />
                                        <View style={{ zIndex: 1, flex: 1, minWidth: 0 }}>
                                            <Text style={styles.totalLabel}>
                                                You pay
                                            </Text>
                                        </View>
                                        <View style={{ zIndex: 1, flexShrink: 0 }}>
                                            <RupeeAmount
                                                value={totalAmount}
                                                style={styles.totalAmount}
                                                decimals={Number(totalAmount) === 0 ? 0 : 2}
                                                iconSize={16}
                                                iconColor={Colors.primaryColor}
                                            />
                                        </View>
                                    </View>
                                </>
                            )}
                        </View>

                    </ScrollView>

                    {/* Sticky pay bar */}
                    <View
                        style={[
                            styles.stickyBar,
                            { paddingBottom: footerBottomPad },
                        ]}
                    >
                        <View style={styles.stickyRow}>
                            <View style={styles.stickyPriceBox}>
                                {priceLoading ? (
                                    <ActivityIndicator
                                        size="small"
                                        color={Colors.primaryColor}
                                    />
                                ) : (
                                    <RupeeAmount
                                        value={totalAmount}
                                        style={styles.stickyPrice}
                                        decimals={Number(totalAmount) === 0 ? 0 : 2}
                                        iconSize={16}
                                        iconColor={Colors.primaryColor}
                                    />
                                )}
                                <Text style={styles.stickyHint}>
                                    Total payable
                                </Text>
                            </View>

                            <TouchableOpacity
                                activeOpacity={0.85}
                                disabled={payDisabled}
                                onPress={handlePayment}
                                style={[
                                    styles.primaryBtnWrap,
                                    {
                                        backgroundColor: payDisabled
                                            ? '#6c9180'
                                            : '#0D614E',
                                    },
                                ]}
                            >
                                <LinearGradient
                                    colors={
                                        payDisabled
                                            ? ['#6c9180', '#6c9180']
                                            : ['#0D614E', '#14937A']
                                    }
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={StyleSheet.absoluteFillObject}
                                    pointerEvents="none"
                                />
                                <View style={styles.primaryBtn}>
                                    {loading ? (
                                        <ActivityIndicator
                                            size="small"
                                            color="#FFFFFF"
                                        />
                                    ) : (
                                        <>
                                            <TablerIcon
                                                name={confirmWithoutPay ? 'circle-check' : 'credit-card'}
                                                size={16}
                                                color="#FFFFFF"
                                            />
                                            <Text
                                                style={styles.primaryBtnText}
                                                numberOfLines={1}
                                                adjustsFontSizeToFit
                                                minimumFontScale={0.8}
                                            >
                                                {confirmWithoutPay
                                                    ? 'Confirm booking'
                                                    : 'Pay now'}
                                            </Text>
                                        </>
                                    )}
                                </View>
                            </TouchableOpacity>
                        </View>
                    </View>
                </SafeAreaView>
            )}

            <ActivePlanPickerSheet
                visible={planSheetVisible && !isVerifyingPayment}
                plans={activePlans}
                eligibility={planEligibility}
                selectedId={selectedPlan?.id}
                onSelect={handleSelectPlan}
                onPayNormally={() => {
                    setPlanSheetVisible(false);
                    clearSelectedPlan();
                }}
                onClose={() => setPlanSheetVisible(false)}
            />

            <Modal
                visible={patientPickerVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setPatientPickerVisible(false)}
            >
                <View style={styles.pickerOverlay}>
                    <TouchableOpacity
                        activeOpacity={1}
                        style={StyleSheet.absoluteFillObject}
                        onPress={() => setPatientPickerVisible(false)}
                    />
                    <View style={styles.pickerSheet}>
                        <View style={styles.pickerHeader}>
                            <Text style={styles.pickerTitle}>Select patient</Text>
                            <TouchableOpacity
                                onPress={() => setPatientPickerVisible(false)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                                <TablerIcon
                                    name="x"
                                    size={18}
                                    color="#64748B"
                                />
                            </TouchableOpacity>
                        </View>
                        <ScrollView
                            style={styles.pickerList}
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                        >
                            {(patients?.length ? patients : activePatient ? [activePatient] : []).map(
                                (patient: any) => {
                                    const name = getPatientDisplayName(patient);
                                    const selected =
                                        String(patient?.id) ===
                                        String(activePatient?.id);
                                    return (
                                        <TouchableOpacity
                                            key={String(patient?.id)}
                                            activeOpacity={0.75}
                                            style={[
                                                styles.pickerRow,
                                                selected && styles.pickerRowSelected,
                                            ]}
                                            onPress={() => handleSelectPatient(patient)}
                                        >
                                            <View
                                                style={[
                                                    styles.pickerAvatar,
                                                    selected &&
                                                    styles.pickerAvatarSelected,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.pickerInitial,
                                                        selected &&
                                                        styles.pickerInitialSelected,
                                                    ]}
                                                >
                                                    {name
                                                        ?.charAt(0)
                                                        ?.toUpperCase() || 'P'}
                                                </Text>
                                            </View>
                                            <View style={{ flex: 1, minWidth: 0 }}>
                                                <Text
                                                    style={styles.pickerName}
                                                    numberOfLines={1}
                                                >
                                                    {name}
                                                </Text>
                                                <Text
                                                    style={styles.pickerMeta}
                                                    numberOfLines={1}
                                                >
                                                    {[
                                                        patient?.phone_number,
                                                        patient?.relation,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ') || '—'}
                                                </Text>
                                            </View>
                                            {selected ? (
                                                <TablerIcon
                                                    name="check"
                                                    size={16}
                                                    color={Colors.primaryColor}
                                                />
                                            ) : null}
                                        </TouchableOpacity>
                                    );
                                },
                            )}
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {Platform.OS === 'ios' ? (
                isVerifyingPayment ? (
                    <View style={StyleSheet.absoluteFillObject} pointerEvents="auto">
                        <SafeAreaView style={styles.verificationScreen}>
                            <View style={styles.verificationContent}>
                                <ActivityIndicator
                                    size="large"
                                    color={Colors.primaryColor}
                                />
                                <Text style={styles.verificationTitle}>
                                    Verifying Payment
                                </Text>
                                <Text style={styles.verificationSubtitle}>
                                    Payment is being verified.{'\n'}
                                    Please do not press Back or close the app.{'\n'}
                                    This may take a few seconds.
                                </Text>
                                <View style={styles.verificationInfo}>
                                    <TablerIcon
                                        name="shield"
                                        size={16}
                                        color={Colors.primaryColor}
                                    />
                                    <Text style={styles.verificationInfoText}>
                                        Do not press back or close the app
                                    </Text>
                                </View>
                            </View>
                        </SafeAreaView>
                    </View>
                ) : null
            ) : (
            <Modal
                visible={isVerifyingPayment}
                transparent={false}
                animationType="fade"
                onRequestClose={() => { }}
            >
                <SafeAreaView style={styles.verificationScreen}>
                    <View style={styles.verificationContent}>
                        <ActivityIndicator
                            size="large"
                            color={Colors.primaryColor}
                        />
                        <Text style={styles.verificationTitle}>
                            Verifying Payment
                        </Text>
                        <Text style={styles.verificationSubtitle}>
                            Payment is being verified.{'\n'}
                            Please do not press Back or close the app.{'\n'}
                            This may take a few seconds.
                        </Text>
                        <View style={styles.verificationInfo}>
                            <TablerIcon
                                name="shield"
                                size={16}
                                color={Colors.primaryColor}
                            />
                            <Text style={styles.verificationInfoText}>
                                Do not press back or close the app
                            </Text>
                        </View>
                    </View>
                </SafeAreaView>
            </Modal>
            )}
        </>
    );
};

export default RazorpayScreen;
