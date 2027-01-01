
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Modal,
  Pressable,
  BackHandler,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import SectionHeader from '../../components/SectionHeader';
import Header from '../../components/Header';
import { Colors } from '../../common/Colors';
import MealCard from '../../components/MealCard';
import Detailimages from '../../components/Detailimages';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDietPlans } from '../../hooks/useDietPlans';
import { useDebounce } from '../../hooks/useDebaunce';
import TablerIcon from '../../components/TablerIcon';
import {
  getDietListStatus,
  getDietPlanGallery,
  getDietPlanRatingLabel,
  getDietRepeatCount,
  getDietNextRepeatNumber,
  getDietRepeatSummary,
  canShowDietPlanRateButton,
  normalizeDietPlanList,
  readDietAssignmentId,
  resolveDietImage,
} from '../../utils/dietPlanUtils';
import * as _PATIENT from '../../services/PatientServices';
import {
  DietActiveSkeleton,
  DietDetailSkeleton,
  DietListSkeleton,
} from '../../simmerScreen/ShimmerHook';
import CommonModal from '../../components/LogoutModal';
import DietPlanActionPanel from '../../components/DietPlanActionPanel';
import DietPlanCard from '../../components/DietPlanCard';
import HydrationCard from '../../components/HydrationCard';
import WaterGoalStartModal from '../../components/WaterGoalStartModal';
import DietPaymentSheet from '../../components/DietPaymentSheet';
import { useDietPurchase } from '../../hooks/useDietPurchase';
import { RupeeAmount } from '../../utils/currencyUtils';
import { showSuccessToast } from '../../config/Key';
import { handleShareAction } from '../../hooks/DownloadFuction';
import { getDietShareMessage, getDietShareUrl } from '../../utils/shareMessage';
import { resolveDocumentAccess } from '../../payment/documentAccess';
import { buildDietInvoiceDocument } from '../../documents/dietInvoice';
import { createDocumentPdfBytes } from '../../documents/createInvoicePdf';
import { downloadPdfToDevice } from '../../utils/fileDownloadUtils';
import { getDietFeeQuote } from '../../services/DietPurchaseService';
import { user_profile } from '../../services/ProfileServices';
import { getPatientList } from '../../services/PatientServices';
import { DIET_UI, SCREEN } from '../../constants/responsive';
import { consumePendingDietPlanReview } from '../../utils/pendingDietPlanReview';
import {
  hydrateReviewedDietPlans,
  markDietPlanAssignmentReviewed,
} from '../../utils/reviewedDietPlans';
import { styles } from './DietPlanDetailScreen.styles';
import ReferredByDietCard from '../../components/consult/ReferredByDietCard';
import { useDietReferralForPlan } from '../../hooks/useDietReferralForPlan';

const formatPlanLabel = (value?: string | null) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const MACRO_COLORS = {
  Carbs: '#1FA77A',
  Protein: '#2F6BDE',
  Fat: '#F4B400',
};

/** Stable chips so filters stay available (not only values on the current page). */
const DEFAULT_PRAKRITI_OPTIONS = [
  'Vata',
  'Pitta',
  'Kapha',
  'Vata-Pitta',
  'Pitta-Kapha',
  'Vata-Kapha',
];

const DEFAULT_DURATION_OPTIONS = ['7', '14', '21', '30', '45', '60'];
const DEFAULT_CALORIE_OPTIONS = ['1200', '1500', '1800', '2000', '2200', '2500'];

const planRatingValue = (plan: any) => {
  const n = Number(plan?.avg_rating ?? plan?.my_rating ?? 0);
  return Number.isFinite(n) ? n : 0;
};

type DietFilterKey =
  | 'prakriti'
  | 'disease'
  | 'paid'
  | 'duration'
  | 'calories'
  | 'rating'
  | 'sort';

type FilterPickOption = {
  label: string;
  value: string;
};

const RATING_FILTER_OPTIONS: FilterPickOption[] = [
  { label: 'All ratings', value: 'all' },
  { label: '4.5 & above', value: '4.5' },
  { label: '4.0 & above', value: '4' },
  { label: '3.5 & above', value: '3.5' },
  { label: '3.0 & above', value: '3' },
];

type DiseaseOption = {
  id: string;
  name: string;
};

type FilterCatalog = {
  prakriti: string[];
  diseases: DiseaseOption[];
  durations: string[];
  calories: string[];
};

const ALL_VALUE = 'all';

type DietStatusTab = 'all' | 'active' | 'inactive';

const STATUS_TABS: { key: DietStatusTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'inactive', label: 'Inactive' },
];

const planDurationValue = (plan: any) =>
  String(
    plan?.duration ??
    plan?.duration_days ??
    plan?.days ??
    plan?.plan_duration ??
    '',
  ).trim();

const planCaloriesValue = (plan: any) =>
  String(
    plan?.calories ??
    plan?.calorie ??
    plan?.daily_calories ??
    plan?.total_calories ??
    plan?.calorie_target ??
    '',
  ).trim();

const mergeFilterCatalog = (
  prev: FilterCatalog,
  plans: any[],
): FilterCatalog => {
  const prakriti = new Set(prev.prakriti);
  const durations = new Set(prev.durations);
  const calories = new Set(prev.calories);
  const diseaseMap = new Map(prev.diseases.map(d => [d.id, d]));

  plans.forEach(plan => {
    const p = String(plan?.prakriti || '').trim();
    if (p) prakriti.add(p);

    const dur = planDurationValue(plan);
    if (dur) durations.add(dur);

    const cal = planCaloriesValue(plan);
    if (cal) calories.add(cal);

    const diseases = Array.isArray(plan?.health_diseases)
      ? plan.health_diseases
      : [];
    diseases.forEach((d: any) => {
      const id = String(d?.id ?? '').trim();
      const name = String(d?.name ?? '').trim();
      if (id && name) diseaseMap.set(id, { id, name });
    });
  });

  const sortNumericLike = (a: string, b: string) => {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return a.localeCompare(b);
  };

  return {
    prakriti: Array.from(prakriti).sort((a, b) => a.localeCompare(b)),
    diseases: Array.from(diseaseMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
    durations: Array.from(durations).sort(sortNumericLike),
    calories: Array.from(calories).sort(sortNumericLike),
  };
};

const formatKcal = (n: number) =>
  Math.round(Number(n) || 0).toLocaleString('en-IN');

const litersLabel = (ml: number) => `${((Number(ml) || 0) / 1000).toFixed(1)}L`;

const DietPlanDetailScreen = (props: any) => {
  const routeItem = props?.route?.params?.item;
  const routeHealthCategoryId =
    props?.route?.params?.health_category_id != null
      ? String(props.route.params.health_category_id)
      : '';
  const routeHealthDiseaseId =
    props?.route?.params?.health_disease_id != null
      ? String(props.route.params.health_disease_id)
      : '';
  const routeCategoryName = String(props?.route?.params?.categoryName || '').trim();
  const routeWantsAll =
    props?.route?.params?.listType === 'all' ||
    props?.route?.params?.viewAll === true ||
    Boolean(routeHealthCategoryId) ||
    Boolean(routeHealthDiseaseId);
  // Prefer catalog diet_plan_id; never open detail with patient assignment id
  const initialPlanId = (() => {
    const fromParam = props?.route?.params?.planId;
    if (fromParam != null && String(fromParam).trim()) {
      return String(fromParam);
    }
    const catalog =
      routeItem?.diet_plan_id ||
      (routeItem?.id &&
        routeItem?.id !== routeItem?.patient_diet_plan_id
        ? routeItem.id
        : null) ||
      routeItem?.id;
    return catalog ? String(catalog) : null;
  })();
  const [searchQuery, setSearchQuery] = useState('');
  const [prakritiFilter, setPrakritiFilter] = useState(ALL_VALUE);
  const [diseaseFilter, setDiseaseFilter] = useState<DiseaseOption | null>(
    () =>
      routeHealthDiseaseId
        ? { id: routeHealthDiseaseId, name: routeCategoryName || 'Concern' }
        : null,
  );
  const [paidFilter, setPaidFilter] = useState(ALL_VALUE);
  const [durationFilter, setDurationFilter] = useState(ALL_VALUE);
  const [caloriesFilter, setCaloriesFilter] = useState(ALL_VALUE);
  const [sortFilter, setSortFilter] = useState(ALL_VALUE);
  const [ratingFilter, setRatingFilter] = useState(ALL_VALUE);
  const [openFilter, setOpenFilter] = useState<DietFilterKey | null>(null);
  const [filterCatalog, setFilterCatalog] = useState<FilterCatalog>({
    prakriti: DEFAULT_PRAKRITI_OPTIONS,
    diseases: [],
    durations: DEFAULT_DURATION_OPTIONS,
    calories: DEFAULT_CALORIE_OPTIONS,
  });
  const debouncedSearch = useDebounce(searchQuery, 400);

  /**
   * GET /patients/diet-plans/ — suggested (common + doctor-suggested)
   * GET ?type=all — View all catalog (also used when search/filters are active)
   */
  const listType = routeWantsAll ? ('all' as const) : null;

  const listFilters = useMemo(
    () => ({
      search: String(debouncedSearch || '').trim() || undefined,
      prakriti:
        prakritiFilter && prakritiFilter !== ALL_VALUE
          ? prakritiFilter
          : undefined,
      health_category_id:
        !diseaseFilter?.id && routeHealthCategoryId
          ? routeHealthCategoryId
          : undefined,
      health_disease_id: diseaseFilter?.id || routeHealthDiseaseId || undefined,
      is_paid:
        paidFilter === 'true' || paidFilter === 'false'
          ? paidFilter
          : undefined,
      duration:
        durationFilter && durationFilter !== ALL_VALUE
          ? durationFilter
          : undefined,
      calories:
        caloriesFilter && caloriesFilter !== ALL_VALUE
          ? caloriesFilter
          : undefined,
      min_rating:
        ratingFilter && ratingFilter !== ALL_VALUE ? ratingFilter : undefined,
      sort:
        sortFilter === 'popularity' ||
          sortFilter === 'latest' ||
          sortFilter === 'rating'
          ? sortFilter
          : undefined,
    }),
    [
      debouncedSearch,
      prakritiFilter,
      diseaseFilter,
      paidFilter,
      durationFilter,
      caloriesFilter,
      ratingFilter,
      sortFilter,
      routeHealthCategoryId,
      routeHealthDiseaseId,
    ],
  );

  const {
    plans,
    selectedPlanId,
    selectPlan,
    clearSelection,
    selectedSummary,
    planDetail,
    meals,
    mealsByDay,
    nutrition,
    waterMl,
    updatingWater,
    currentDayKey,
    todayDayKey,
    planDays,
    showAllDays,
    selectDay,
    selectAllDays,
    isStarted,
    loadingList,
    loadingDetail,
    starting,
    refreshing,
    refresh,
    applyDietPlanReview,
    startPlan,
    logMeal,
    updateWaterIntake,
    switchPlan,
    updateStatus,
    completePlan,
    resetPlan,
    repeatPlan,
    pausePlan,
    stopPlan,
    prepareResume,
    prepareStart,
    prepareRepeat,
    prepareSelectPlan,
    pauseActiveAndResume,
    pauseActiveAndStart,
    pauseActiveAndRepeat,
    pauseActiveAndSelect,
    updatingStatus,
    patientDietPlanId,
    activePlan,
    isPlanFullyComplete,
    listStatus,
    completionJson,
    loadingMore,
    hasMore,
    loadMore,
    resolveActiveAssignment,
  } = useDietPlans({
    initialPlanId,
    listType,
    listFilters,
    fallbackPlan: routeItem,
  });

  const [switchModalVisible, setSwitchModalVisible] = useState(false);
  const [congratsVisible, setCongratsVisible] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    subtitle: string;
    confirmText: string;
    action: 'pause' | 'stop' | 'reset' | 'repeat' | 'switch-pause';
  } | null>(null);
  const [switchConflict, setSwitchConflict] = useState<{
    mode: 'resume' | 'start' | 'repeat' | 'switch';
    activeName: string;
    activeId: string;
    targetId: string;
  } | null>(null);
  const [reviewCheckTick, setReviewCheckTick] = useState(0);
  /** Catalog detail by default; home active card can pass preferTracking. */
  const [browseDetailMode, setBrowseDetailMode] = useState(
    () => props?.route?.params?.preferTracking !== true,
  );
  const [statusTab, setStatusTab] = useState<DietStatusTab>('all');
  const [startWaterModalVisible, setStartWaterModalVisible] = useState(false);
  const pendingStartRef = useRef<{
    mode: 'direct' | 'switch';
    catalogId: string;
    activeId?: string;
  } | null>(null);
  const didResolveActiveRef = useRef(false);

  // Grow option lists from loaded plans (first fetch + pages); never shrink on filter
  useEffect(() => {
    if (!plans?.length) return;
    setFilterCatalog(prev => mergeFilterCatalog(prev, plans));
  }, [plans]);

  // Quiet seed: fill dropdown options from catalog without blocking list UI
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await _PATIENT.getDietPlans({
          type: 'all',
          page: 1,
          page_size: 50,
        });
        if (cancelled || res?.success === false) return;
        const mapped = normalizeDietPlanList(res);
        if (!mapped.length) return;
        setFilterCatalog(prev => mergeFilterCatalog(prev, mapped));
      } catch (e) {
        console.log('DIET_FILTER_SEED_ERROR', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const hasActiveListFilters = Boolean(
    String(searchQuery || '').trim() ||
    (prakritiFilter && prakritiFilter !== ALL_VALUE) ||
    diseaseFilter?.id ||
    (paidFilter && paidFilter !== ALL_VALUE) ||
    (durationFilter && durationFilter !== ALL_VALUE) ||
    (caloriesFilter && caloriesFilter !== ALL_VALUE) ||
    (ratingFilter && ratingFilter !== ALL_VALUE) ||
    (sortFilter && sortFilter !== ALL_VALUE),
  );

  const visiblePlans = useMemo(() => {
    const minRating =
      ratingFilter && ratingFilter !== ALL_VALUE ? Number(ratingFilter) : 0;
    const source =
      Number.isFinite(minRating) && minRating > 0
        ? plans.filter(p => planRatingValue(p) >= minRating)
        : plans;

    const ranked = [...source].sort((a, b) => {
      const rank = (p: any) => {
        const st = getDietListStatus(p);
        if (st === 'active') return 0;
        if (st === 'paused') return 1;
        if (st === 'completed' || st === 'stopped') return 2;
        return 3;
      };
      const byStatus = rank(a) - rank(b);
      if (byStatus !== 0) return byStatus;
      if (sortFilter === 'rating') {
        return planRatingValue(b) - planRatingValue(a);
      }
      return 0;
    });
    if (statusTab === 'active') {
      return ranked.filter(p => getDietListStatus(p) === 'active');
    }
    if (statusTab === 'inactive') {
      return ranked.filter(p => getDietListStatus(p) === 'paused');
    }
    return ranked;
  }, [plans, statusTab, ratingFilter, sortFilter]);

  useEffect(() => {
    if (selectedPlanId || loadingList) return;
    if (plans.some(p => getDietListStatus(p) === 'active')) {
      didResolveActiveRef.current = true;
      return;
    }
    if (didResolveActiveRef.current) return;
    didResolveActiveRef.current = true;
    resolveActiveAssignment();
  }, [selectedPlanId, loadingList, plans, resolveActiveAssignment]);

  const clearAllListFilters = useCallback(() => {
    setSearchQuery('');
    setPrakritiFilter(ALL_VALUE);
    setDiseaseFilter(null);
    setPaidFilter(ALL_VALUE);
    setDurationFilter(ALL_VALUE);
    setCaloriesFilter(ALL_VALUE);
    setRatingFilter(ALL_VALUE);
    setSortFilter(ALL_VALUE);
    setOpenFilter(null);
  }, []);

  /** Detail / tracking back → previous screen (usually DietScreen list). */
  const handleBackFromDetail = useCallback(() => {
    props.navigation.goBack();
  }, [props.navigation]);

  useEffect(() => {
    if (!selectedPlanId) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBackFromDetail();
      return true;
    });
    return () => sub.remove();
  }, [selectedPlanId, handleBackFromDetail]);

  const filterChipMeta: {
    key: DietFilterKey;
    title: string;
    active: boolean;
    valueLabel: string;
  }[] = [
      {
        key: 'prakriti',
        title: 'Prakriti',
        active: prakritiFilter !== ALL_VALUE,
        valueLabel:
          prakritiFilter !== ALL_VALUE ? prakritiFilter : 'Prakriti',
      },
      {
        key: 'disease',
        title: 'Disease',
        active: Boolean(diseaseFilter?.id),
        valueLabel: diseaseFilter?.name || 'Disease',
      },
      {
        key: 'duration',
        title: 'Duration',
        active: durationFilter !== ALL_VALUE,
        valueLabel:
          durationFilter !== ALL_VALUE
            ? `${durationFilter}d`
            : 'Duration',
      },
      {
        key: 'calories',
        title: 'Calories',
        active: caloriesFilter !== ALL_VALUE,
        valueLabel:
          caloriesFilter !== ALL_VALUE ? caloriesFilter : 'Calories',
      },
      {
        key: 'rating',
        title: 'Rating',
        active: ratingFilter !== ALL_VALUE,
        valueLabel:
          ratingFilter !== ALL_VALUE ? `${ratingFilter}+` : 'Rating',
      },
      {
        key: 'sort',
        title: 'Sort',
        active: sortFilter !== ALL_VALUE,
        valueLabel:
          sortFilter === 'popularity'
            ? 'Popular'
            : sortFilter === 'latest'
              ? 'Latest'
              : sortFilter === 'rating'
                ? 'Top rated'
                : 'Sort',
      },
    ];

  const dropdownTitle =
    openFilter === 'prakriti'
      ? 'Select Prakriti'
      : openFilter === 'disease'
        ? 'Select Health Disease'
        : openFilter === 'paid'
          ? 'Paid Status'
          : openFilter === 'duration'
            ? 'Select Duration'
            : openFilter === 'calories'
              ? 'Select Calories'
              : openFilter === 'rating'
                ? 'Filter by Rating'
                : openFilter === 'sort'
                  ? 'Sort By'
                  : '';

  const dropdownOptions: FilterPickOption[] = useMemo(() => {
    if (openFilter === 'prakriti') {
      return [
        { label: 'All Prakriti', value: ALL_VALUE },
        ...filterCatalog.prakriti.map(v => ({ label: v, value: v })),
      ];
    }

    if (openFilter === 'disease') {
      return [
        { label: 'All Diseases', value: ALL_VALUE },
        ...filterCatalog.diseases.map(d => ({
          label: d.name,
          value: d.id,
        })),
      ];
    }

    if (openFilter === 'paid') {
      return [
        { label: 'All', value: ALL_VALUE },
        { label: 'Free', value: 'false' },
        { label: 'Paid', value: 'true' },
      ];
    }
    if (openFilter === 'duration') {
      return [
        { label: 'All Durations', value: ALL_VALUE },
        ...filterCatalog.durations.map(v => ({
          label: `${v} days`,
          value: v,
        })),
      ];
    }
    if (openFilter === 'calories') {
      return [
        { label: 'All Calories', value: ALL_VALUE },
        ...filterCatalog.calories.map(v => ({
          label: `${v} kcal`,
          value: v,
        })),
      ];
    }
    if (openFilter === 'rating') {
      return RATING_FILTER_OPTIONS;
    }
    if (openFilter === 'sort') {
      return [
        { label: 'Default', value: ALL_VALUE },
        { label: 'Popularity', value: 'popularity' },
        { label: 'Latest', value: 'latest' },
        { label: 'Highest rating', value: 'rating' },
      ];
    }
    return [];
  }, [openFilter, filterCatalog]);

  const selectedDropdownValue =
    openFilter === 'prakriti'
      ? prakritiFilter
      : openFilter === 'disease'
        ? diseaseFilter?.id || ALL_VALUE
        : openFilter === 'paid'
          ? paidFilter
          : openFilter === 'duration'
            ? durationFilter
            : openFilter === 'calories'
              ? caloriesFilter
              : openFilter === 'rating'
                ? ratingFilter
                : openFilter === 'sort'
                  ? sortFilter
                  : ALL_VALUE;

  const onPickFilterOption = useCallback(
    (option: FilterPickOption) => {
      if (openFilter === 'prakriti') {
        setPrakritiFilter(option.value);
      } else if (openFilter === 'disease') {
        if (option.value === ALL_VALUE) {
          setDiseaseFilter(null);
        } else {
          const match = filterCatalog.diseases.find(d => d.id === option.value);
          setDiseaseFilter(
            match || { id: option.value, name: option.label },
          );
        }
      } else if (openFilter === 'paid') {
        setPaidFilter(option.value);
      } else if (openFilter === 'duration') {
        setDurationFilter(option.value);
      } else if (openFilter === 'calories') {
        setCaloriesFilter(option.value);
      } else if (openFilter === 'rating') {
        setRatingFilter(option.value);
      } else if (openFilter === 'sort') {
        setSortFilter(option.value);
      }
      setOpenFilter(null);
    },
    [openFilter, filterCatalog.diseases],
  );

  // Soft refresh on focus — avoid re-running when isStarted flips (e.g. after repeat)
  const refreshRef = useRef(refresh);
  const applyReviewRef = useRef(applyDietPlanReview);
  const selectedPlanIdRef = useRef(selectedPlanId);
  refreshRef.current = refresh;
  applyReviewRef.current = applyDietPlanReview;
  selectedPlanIdRef.current = selectedPlanId;
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        await hydrateReviewedDietPlans();
        if (!active) return;

        const pendingReview = consumePendingDietPlanReview();
        if (pendingReview) {
          applyReviewRef.current(pendingReview);
          await markDietPlanAssignmentReviewed(pendingReview.patientDietPlanId);
          refreshRef.current();
        } else if (selectedPlanIdRef.current) {
          refreshRef.current();
        }

        setReviewCheckTick(t => t + 1);
      })();

      return () => {
        active = false;
      };
    }, []),
  );

  const dietReferralPlanIds = useMemo(
    () => [
      selectedPlanId,
      planDetail?.diet_plan_id,
      planDetail?.id,
      selectedSummary?.diet_plan_id,
      selectedSummary?.id,
      patientDietPlanId,
      planDetail?.patient_diet_plan_id,
      selectedSummary?.patient_diet_plan_id,
    ],
    [
      selectedPlanId,
      planDetail?.diet_plan_id,
      planDetail?.id,
      planDetail?.patient_diet_plan_id,
      selectedSummary?.diet_plan_id,
      selectedSummary?.id,
      selectedSummary?.patient_diet_plan_id,
      patientDietPlanId,
    ],
  );
  const { referral: dietReferral, fetchDietReferrals } =
    useDietReferralForPlan(dietReferralPlanIds);

  useFocusEffect(
    useCallback(() => {
      fetchDietReferrals();
    }, [fetchDietReferrals]),
  );

  // Prefer list status so a stale detail payload can't hide Resume for paused plans
  const isPaused = listStatus === 'paused';
  const isCompletedPlan = listStatus === 'completed';
  const isReviewedPlan = useMemo(
    () => !canShowDietPlanRateButton(selectedSummary || planDetail),
    [selectedSummary, planDetail, reviewCheckTick],
  );

  const openActiveConflict = useCallback(
    (
      mode: 'resume' | 'start' | 'repeat' | 'switch',
      active: { name?: string; title?: string; patient_diet_plan_id?: string | number | null; id?: string | number } | null | undefined,
      targetId: string,
    ) => {
      const target = String(targetId || '').trim();
      if (!target) {
        showSuccessToast(
          'Open a diet plan from the list first, then try again.',
          'error',
        );
        return false;
      }
      setSwitchConflict({
        mode,
        activeName: active?.name || active?.title || 'your active plan',
        activeId: readDietAssignmentId(active),
        targetId: target,
      });
      setSwitchModalVisible(true);
      return true;
    },
    [],
  );

  const purchasePlanId = String(
    selectedPlanId ||
    planDetail?.diet_plan_id ||
    planDetail?.id ||
    '',
  ).trim();
  const purchasePlan = selectedSummary || planDetail;
  const dietPurchase = useDietPurchase({
    plan: purchasePlan,
    planId: purchasePlanId,
    status: listStatus || 'not_started',
    startPlan,
    onStarted: () => {
      setBrowseDetailMode(false);
      setSwitchConflict(null);
    },
    onConflict: payload => {
      openActiveConflict(
        'start',
        {
          name: payload.activeName,
          patient_diet_plan_id: payload.activeId,
          id: payload.activePlanId,
        },
        payload.catalogId,
      );
    },
  });

  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const dietDocumentAccess = useMemo(
    () =>
      resolveDocumentAccess(purchasePlan, {
        kind: 'diet',
        amount: Number(
          purchasePlan?.price ??
          purchasePlan?.paid_price ??
          purchasePlan?.amount ??
          0,
        ),
      }),
    [purchasePlan],
  );

  const downloadDietInvoice = useCallback(async () => {
    if (!purchasePlanId || invoiceLoading) return;
    setInvoiceLoading(true);
    try {
      const [quoteRes, profileRes, patientRes]: any[] = await Promise.all([
        getDietFeeQuote(purchasePlanId),
        user_profile().catch(() => null),
        getPatientList().catch(() => null),
      ]);
      if (quoteRes?.success === false) {
        throw new Error(quoteRes?.message || 'Could not load the invoice.');
      }
      const patientsRaw =
        patientRes?.data?.results ||
        patientRes?.data ||
        patientRes?.results ||
        patientRes ||
        [];
      const patients = Array.isArray(patientsRaw) ? patientsRaw : [];
      const pdfBytes = await createDocumentPdfBytes(
        buildDietInvoiceDocument({
          quote: quoteRes?.data ?? quoteRes,
          plan: purchasePlan,
          profile: profileRes?.data ?? profileRes,
          patients,
        }),
      );
      const stem = String(
        purchasePlan?.title || purchasePlan?.name || purchasePlanId,
      ).replace(/[^a-zA-Z0-9._-]/g, '_');
      await downloadPdfToDevice({
        fileName: `Diet_Invoice_${stem}.pdf`,
        pdfBytes,
      });
    } catch (error: any) {
      showSuccessToast(
        error?.message || 'Could not download the invoice.',
        'error',
      );
    } finally {
      setInvoiceLoading(false);
    }
  }, [purchasePlanId, invoiceLoading, purchasePlan]);

  const onPlanCardPress = useCallback(
    (item: any) => {
      const planId = String(item?.id || '').trim();
      if (!planId) return;
      setBrowseDetailMode(true);
      selectPlan(planId);
    },
    [selectPlan],
  );

  const renderPlanCard = useCallback(
    ({ item }: { item: any }) => (
      <DietPlanCard item={item} onPress={onPlanCardPress} />
    ),
    [onPlanCardPress],
  );

  const planKeyExtractor = useCallback(
    (item: any, index: number) => String(item?.id || index),
    [],
  );

  const handleLoadMore = useCallback(() => {
    if (hasMore && !loadingMore && !loadingList) {
      loadMore();
    }
  }, [hasMore, loadingMore, loadingList, loadMore]);

  const onResumePress = useCallback(async () => {
    const prep = prepareResume();
    if (!prep.canResume) {
      return;
    }
    if (prep.needsConfirm && prep.activePlan) {
      openActiveConflict('resume', prep.activePlan, prep.resumeId);
      return;
    }
    const ok = await updateStatus('resume');
    if (ok) setBrowseDetailMode(false);
  }, [prepareResume, updateStatus, openActiveConflict]);

  const onStartPress = useCallback(() => {
    const prep = prepareStart();
    if (!prep.canStart) {
      showSuccessToast(
        'Open a diet plan from the list first, then tap Start.',
        'error',
      );
      return;
    }
    if (prep.needsConfirm && prep.activePlan) {
      openActiveConflict('start', prep.activePlan, prep.startPlanId);
      return;
    }
    const catalogId = String(
      selectedPlanId ||
      planDetail?.diet_plan_id ||
      planDetail?.id ||
      '',
    );
    pendingStartRef.current = { mode: 'direct', catalogId };
    setStartWaterModalVisible(true);
  }, [
    prepareStart,
    selectedPlanId,
    planDetail,
    openActiveConflict,
  ]);

  const executeStartWithWaterGoal = useCallback(
    async (goalMl: number) => {
      const pending = pendingStartRef.current;
      pendingStartRef.current = null;
      setStartWaterModalVisible(false);
      const options = { daily_water_intake_goal: goalMl };

      if (pending?.mode === 'switch' && pending.activeId && pending.catalogId) {
        const activeId = pending.activeId;
        const catalogId = pending.catalogId;
        const result = await dietPurchase.begin(
          options,
          async (_id, opts) => {
            const ok = await pauseActiveAndStart(
              activeId,
              catalogId,
              opts?.daily_water_intake_goal ?? goalMl,
            );
            return ok;
          },
        );
        if (result === true || result === 'payment') {
          if (result === true) {
            setSwitchConflict(null);
            setBrowseDetailMode(false);
          }
        }
        return;
      }

      const result = await dietPurchase.begin(options);
      if (result === true) {
        setBrowseDetailMode(false);
      }
    },
    [pauseActiveAndStart, dietPurchase],
  );

  const onConfirmSwitchPlan = useCallback(async () => {
    if (!switchConflict) return;
    let activeId = String(switchConflict.activeId || '').trim();
    if (!activeId) {
      const resolved = await resolveActiveAssignment();
      activeId = readDietAssignmentId(resolved);
    }
    if (!activeId) {
      showSuccessToast(
        'Could not find the active plan to pause. Open it and tap Pause, then try again.',
        'error',
      );
      return;
    }
    if (switchConflict.mode === 'start') {
      setSwitchModalVisible(false);
      pendingStartRef.current = {
        mode: 'switch',
        activeId,
        catalogId: switchConflict.targetId,
      };
      setStartWaterModalVisible(true);
      return;
    }
    let ok = false;
    if (switchConflict.mode === 'resume') {
      ok = await pauseActiveAndResume(activeId, switchConflict.targetId);
    } else if (switchConflict.mode === 'repeat') {
      ok = await pauseActiveAndRepeat(activeId, switchConflict.targetId);
    } else if (switchConflict.mode === 'switch') {
      ok = await pauseActiveAndSelect(activeId, switchConflict.targetId);
    }
    if (ok) {
      setSwitchModalVisible(false);
      setSwitchConflict(null);
      if (switchConflict.mode === 'repeat') {
        setCongratsVisible(false);
      }
    }
  }, [
    switchConflict,
    resolveActiveAssignment,
    pauseActiveAndResume,
    pauseActiveAndRepeat,
    pauseActiveAndSelect,
  ]);

  const onSwitchPlan = () => {
    setConfirmModal({
      title: 'Switch diet plan?',
      subtitle:
        'Pause this active plan so you can start or resume another. Only one diet can be active at a time.',
      confirmText: 'Pause & switch',
      action: 'switch-pause',
    });
  };

  const onCompletePlan = useCallback(async () => {
    // Completion opens the dedicated completed screen (detail branch) with tracking summary
    const ok = await completePlan();
    if (!ok) return;

    const assignmentId =
      patientDietPlanId ||
      selectedSummary?.patient_diet_plan_id ||
      planDetail?.patient_diet_plan_id ||
      null;
    if (!assignmentId) return;

    const planCtx = selectedSummary || planDetail;
    if (!canShowDietPlanRateButton(planCtx)) return;

    props.navigation.navigate('ShareExperienceScreen', {
      entityType: 'diet_plan',
      entityName:
        selectedSummary?.name || planDetail?.name || 'Diet Plan',
      entitySubtitle: 'How was this diet plan?',
      patientDietPlanId: String(assignmentId),
      dietPlanId: selectedPlanId ? String(selectedPlanId) : undefined,
      initialRating: 0,
      initialReview: '',
      initialImages: [],
      isEdit: false,
    });
  }, [
    completePlan,
    patientDietPlanId,
    selectedSummary,
    planDetail,
    selectedPlanId,
    props.navigation,
  ]);

  const onRateDietPlan = useCallback(() => {
    const planCtx = selectedSummary || planDetail;
    if (!canShowDietPlanRateButton(planCtx)) {
      showSuccessToast('You have already reviewed this diet plan', 'error');
      return;
    }

    const assignmentId =
      patientDietPlanId ||
      selectedSummary?.patient_diet_plan_id ||
      planDetail?.patient_diet_plan_id ||
      null;
    if (!assignmentId) {
      showSuccessToast('No completed diet plan found to review', 'error');
      return;
    }
    props.navigation.navigate('ShareExperienceScreen', {
      entityType: 'diet_plan',
      entityName:
        selectedSummary?.name || planDetail?.name || 'Diet Plan',
      entitySubtitle: 'How was this diet plan?',
      patientDietPlanId: String(assignmentId),
      dietPlanId: selectedPlanId ? String(selectedPlanId) : undefined,
      initialRating: 0,
      initialReview: '',
      initialImages: [],
      isEdit: false,
    });
  }, [
    patientDietPlanId,
    selectedSummary,
    planDetail,
    selectedPlanId,
    props.navigation,
  ]);

  const onPausePress = useCallback(() => {
    setConfirmModal({
      title: 'Pause this active plan?',
      subtitle:
        'Tracking will pause and your progress is saved. You can resume this plan anytime, or start another plan after pausing.',
      confirmText: 'Pause plan',
      action: 'pause',
    });
  }, []);

  const onStopPress = useCallback(() => {
    setConfirmModal({
      title: 'Stop this run?',
      subtitle:
        'Stopping ends this run. To use Repeat later you must Complete the plan first — stopped plans use Start again instead.',
      confirmText: 'Stop plan',
      action: 'stop',
    });
  }, []);

  const onResetPress = useCallback(() => {
    setConfirmModal({
      title: 'Reset progress?',
      subtitle:
        'Ends this run and starts a fresh active assignment from Day 1. Repeat count stays the same (only Complete → Repeat increases it).',
      confirmText: 'Reset',
      action: 'reset',
    });
  }, []);

  const onRepeatPress = useCallback(() => {
    const prep = prepareRepeat();
    if (!prep.canRepeat) return;

    if (prep.needsConfirm && prep.activePlan) {
      openActiveConflict(
        'repeat',
        prep.activePlan,
        prep.completedAssignmentId,
      );
      return;
    }

    const next = getDietNextRepeatNumber(selectedSummary || planDetail);
    const repeatSummary = getDietRepeatSummary(selectedSummary || planDetail);
    setConfirmModal({
      title: 'Repeat this diet plan?',
      subtitle: `${repeatSummary}. Repeat starts a fresh tracked run from Day 1.`,
      confirmText: `Repeat plan (#${next})`,
      action: 'repeat',
    });
  }, [prepareRepeat, openActiveConflict, selectedSummary, planDetail]);

  const onConfirmDietAction = useCallback(async () => {
    if (!confirmModal || updatingStatus) return;
    const action = confirmModal.action;

    if (action === 'pause') {
      const ok = await pausePlan();
      if (ok) setConfirmModal(null);
      return;
    }

    setConfirmModal(null);
    if (action === 'stop') {
      await stopPlan('Stopped by user');
      return;
    }
    if (action === 'reset') {
      await resetPlan();
      return;
    }
    if (action === 'repeat') {
      const ok = await repeatPlan();
      if (ok) setCongratsVisible(false);
      return;
    }
    if (action === 'switch-pause') {
      const ok = await pausePlan();
      if (ok) {
        // Leave detail (avoids infinite Loading skeleton after clearSelection)
        props.navigation.replace('DietScreen', {
          listType: 'all',
          viewAll: true,
        });
      }
    }
  }, [
    confirmModal,
    updatingStatus,
    pausePlan,
    stopPlan,
    resetPlan,
    repeatPlan,
    props.navigation,
  ]);

  const selectedDayChip = planDays.find(
    d => d.dayKey.toLowerCase() === String(currentDayKey || '').toLowerCase(),
  );

  const hydrationDayLabel = useMemo(() => {
    const n = currentDayKey?.replace(/\D/g, '');
    return n ? `Day ${n}` : 'Today';
  }, [currentDayKey]);

  const trackingDayLabel = useMemo(() => {
    const fromChip = String(selectedDayChip?.label || '').trim();
    if (fromChip) return fromChip;
    const n = currentDayKey?.replace(/\D/g, '');
    return n ? `Day ${n}` : 'Today';
  }, [selectedDayChip?.label, currentDayKey]);

  const dayLabel = currentDayKey
    ? `Day ${currentDayKey.replace(/\D/g, '') || '1'}`
    : trackingDayLabel;

  const isViewingToday =
    String(currentDayKey || '').toLowerCase() ===
    String(todayDayKey || '').toLowerCase();

  const macrosData = [
    { id: 1, label: 'Carbs', value: nutrition.carbsPct, color: MACRO_COLORS.Carbs },
    { id: 2, label: 'Protein', value: nutrition.proteinPct, color: MACRO_COLORS.Protein },
    { id: 3, label: 'Fat', value: nutrition.fatPct, color: MACRO_COLORS.Fat },
  ];

  const diseaseText = useMemo(() => {
    const diseases = selectedSummary?.health_diseases || planDetail?.health_diseases;
    if (Array.isArray(diseases) && diseases.length) {
      return diseases.map((d: any) => d?.name).filter(Boolean).join(', ');
    }
    return selectedSummary?.short_description || '—';
  }, [selectedSummary, planDetail]);

  const detailPriceValue = Number(
    planDetail?.price ?? selectedSummary?.price ?? 0,
  );
  const isDetailFree =
    planDetail?.is_paid === false ||
    selectedSummary?.is_paid === false ||
    !Number.isFinite(detailPriceValue) ||
    detailPriceValue === 0;
  const prakritiLabel = formatPlanLabel(
    selectedSummary?.prakriti || planDetail?.prakriti,
  );
  const seasonLabel = formatPlanLabel(
    selectedSummary?.season || planDetail?.season,
  );
  const focusLabel = formatPlanLabel(
    diseaseText && diseaseText !== '—' ? diseaseText : '',
  );

  const detailRatingLabel = useMemo(
    () => getDietPlanRatingLabel(planDetail || selectedSummary),
    [planDetail, selectedSummary],
  );

  const Macro = ({
    label = '',
    value = 0,
    color = '#000',
  }: {
    label?: string;
    value?: number;
    color?: string;
  }) => {
    const safeValue = Math.min(Math.max(value, 0), 100);
    return (
      <View style={styles.macroItem}>
        <View style={styles.macroTop}>
          <Text style={styles.macroLabel}>{label}</Text>
          <Text style={[styles.macroPercent, { color }]}>{safeValue}%</Text>
        </View>
        <View style={styles.progressBg}>
          <View
            style={[
              styles.progressFill,
              { width: `${safeValue}%`, backgroundColor: color },
            ]}
          />
        </View>
      </View>
    );
  };

  const DailyVitalityCard = () => (
    <View style={styles.DailyCard}>
      <View style={styles.content}>
        <View style={styles.circle}>
          <Text style={styles.calories}>{formatKcal(nutrition.leftKcal)}</Text>
          <Text style={styles.kcalText}>KCAL LEFT</Text>
        </View>

        <View style={styles.info}>
          <View style={styles.row}>
            <Text style={styles.label}>Eaten</Text>
            <Text style={styles.value}>{formatKcal(nutrition.eatenKcal)} kcal</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Burned</Text>
            <Text style={[styles.value, styles.green]}>
              {formatKcal(nutrition.burnedKcal)} kcal
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.goalLabel}>Goal</Text>
            <Text style={styles.goalValue}>
              {formatKcal(nutrition.goalKcal)} kcal
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.macroRow}>
        {macrosData.map(item => (
          <Macro
            key={item.id}
            label={item.label}
            value={item.value}
            color={item.color}
          />
        ))}
      </View>
    </View>
  );

  // —— No plan selected: error or recover to list (never infinite skeleton) ——
  if (!selectedPlanId) {
    if (!initialPlanId) {
      return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
          <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />
          <Header
            title="Diet Plan"
            subtitle="Unavailable"
            onBack={() => props.navigation.navigate('DietScreen')}
          />
          <View style={styles.loader}>
            <Text style={styles.emptyTitle}>Diet plan not found</Text>
            <Text style={styles.emptySub}>
              Open Diet Plans to browse the catalog.
            </Text>
            <TouchableOpacity
              style={styles.startBtn}
              activeOpacity={0.85}
              onPress={() => props.navigation.navigate('DietScreen')}
            >
              <Text style={styles.startBtnText}>Back to Diet Plans</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />
        <Header
          title="Diet Plan"
          subtitle="Choose another plan"
          onBack={() =>
            props.navigation.replace('DietScreen', {
              listType: 'all',
              viewAll: true,
            })
          }
        />
        <View style={styles.loader}>
          <Text style={styles.emptyTitle}>Plan paused</Text>
          <Text style={styles.emptySub}>
            Browse all diet plans to start or resume another.
          </Text>
          <TouchableOpacity
            style={styles.startBtn}
            activeOpacity={0.85}
            onPress={() =>
              props.navigation.replace('DietScreen', {
                listType: 'all',
                viewAll: true,
              })
            }
          >
            <Text style={styles.startBtnText}>Browse diet plans</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Unreachable list UI kept below for reference (gated by false) ——
  if (false && !selectedPlanId) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />
        <Header
          title="Diet Plans"
          subtitle={
            listType === 'all'
              ? 'All diet plans'
              : 'Suggested for you'
          }
          onBack={() => props.navigation.goBack()}
          rightIconName={listType !== 'all' ? 'list' : undefined}
          onRightPress={
            listType !== 'all'
              ? () =>
                props.navigation.setParams({
                  listType: 'all',
                  viewAll: true,
                })
              : undefined
          }
        />

        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <TablerIcon name="search" size={18} color="#94A3B8" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search diet plans..."
              placeholderTextColor="#94A3B8"
              style={styles.searchInput}
              returnKeyType="search"
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
                <TablerIcon name="x" size={16} color="#94A3B8" />
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.statusTabRow}>
            {STATUS_TABS.map(tab => {
              const selected = statusTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.statusTab, selected && styles.statusTabSelected]}
                  onPress={() => setStatusTab(tab.key)}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.statusTabText,
                      selected && styles.statusTabTextSelected,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.prakritiRow}
          >
            {filterChipMeta.map(chip => (
              <TouchableOpacity
                key={chip.key}
                style={[
                  styles.prakritiChip,
                  styles.filterChip,
                  chip.active && styles.prakritiChipActive,
                ]}
                onPress={() =>
                  setOpenFilter(prev => (prev === chip.key ? null : chip.key))
                }
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.prakritiChipText,
                    chip.active && styles.prakritiChipTextActive,
                    styles.filterChipText,
                  ]}
                  numberOfLines={1}
                >
                  {chip.valueLabel}
                </Text>
                <TablerIcon
                  name="chevron-down"
                  size={14}
                  color={chip.active ? Colors.primaryColor : '#94A3B8'}
                />
              </TouchableOpacity>
            ))}
            {hasActiveListFilters ? (
              <TouchableOpacity
                style={[styles.prakritiChip, styles.clearFilterChip]}
                onPress={clearAllListFilters}
                activeOpacity={0.85}
              >
                <TablerIcon name="x" size={14} color="#B45309" />
                <Text style={styles.clearFilterChipText}>Clear</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        </View>

        <Modal
          visible={openFilter != null}
          transparent
          animationType="fade"
          onRequestClose={() => setOpenFilter(null)}
        >
          <View style={styles.filterModalBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFillObject}
              onPress={() => setOpenFilter(null)}
            />
            <View style={styles.filterModalCard}>
              <View style={styles.filterModalHeader}>
                <Text style={styles.filterModalTitle}>{dropdownTitle}</Text>
                <TouchableOpacity
                  onPress={() => setOpenFilter(null)}
                  hitSlop={8}
                >
                  <TablerIcon name="x" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>
              <FlatList
                data={dropdownOptions}
                keyExtractor={item => `${openFilter}-${item.value}`}
                keyboardShouldPersistTaps="handled"
                style={styles.filterModalList}
                renderItem={({ item }) => {
                  const selected = item.value === selectedDropdownValue;
                  return (
                    <TouchableOpacity
                      style={[
                        styles.filterOptionRow,
                        selected && styles.filterOptionRowActive,
                      ]}
                      onPress={() => onPickFilterOption(item)}
                      activeOpacity={0.85}
                    >
                      <Text
                        style={[
                          styles.filterOptionText,
                          selected && styles.filterOptionTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                      {selected ? (
                        <TablerIcon
                          name="check"
                          size={16}
                          color={Colors.primaryColor}
                        />
                      ) : null}
                    </TouchableOpacity>
                  );
                }}
                ListEmptyComponent={
                  <Text style={styles.filterEmptyText}>
                    No options yet. Browse plans first, then filter.
                  </Text>
                }
              />
            </View>
          </View>
        </Modal>

        {loadingList && plans.length === 0 ? (
          <DietListSkeleton />
        ) : (
          <FlatList
            data={visiblePlans}
            keyExtractor={planKeyExtractor}
            renderItem={renderPlanCard}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            removeClippedSubviews
            initialNumToRender={8}
            maxToRenderPerBatch={6}
            windowSize={7}
            updateCellsBatchingPeriod={100}
            onEndReached={statusTab === 'all' ? handleLoadMore : undefined}
            onEndReachedThreshold={0.35}
            ListHeaderComponent={
              loadingList && plans.length > 0 ? (
                <View style={styles.listFooter}>
                  <ActivityIndicator color={Colors.primaryColor} />
                </View>
              ) : null
            }
            ListFooterComponent={
              loadingMore ? (
                <View style={styles.listFooter}>
                  <ActivityIndicator color={Colors.primaryColor} />
                  <Text style={styles.listFooterText}>Loading more…</Text>
                </View>
              ) : !hasMore && visiblePlans.length > 0 && statusTab === 'all' ? (
                <Text style={styles.listEndText}>
                  All diet plans loaded ({visiblePlans.length})
                </Text>
              ) : null
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  didResolveActiveRef.current = false;
                  refresh();
                }}
                tintColor={Colors.primaryColor}
              />
            }
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>
                  {statusTab === 'active'
                    ? 'No active diet'
                    : statusTab === 'inactive'
                      ? 'No paused diets'
                      : 'No diet plans'}
                </Text>
                <Text style={styles.emptySub}>
                  {statusTab === 'active'
                    ? 'You don’t have a diet in progress. Open All and start a plan.'
                    : statusTab === 'inactive'
                      ? 'No plans are currently paused.'
                      : hasActiveListFilters
                        ? 'Try another search or prakriti filter.'
                        : listType === 'all'
                          ? 'No diet plans in the catalog yet.'
                          : 'Plans suggested for you will appear here.'}
                </Text>
              </View>
            }
          />
        )}
      </SafeAreaView>
    );
  }

  const showDetailView = !isStarted || browseDetailMode;

  // —— DETAIL (catalog info — all plans from list) ——
  if (showDetailView) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />
        <Header
          title="Diet Plan"
          subtitle={selectedSummary?.name || 'Details'}
          onBack={handleBackFromDetail}
          rightIconName="share"
          onRightPress={() => {
            const planId = String(
              selectedSummary?.diet_plan_id ||
                selectedPlanId ||
                planDetail?.diet_plan_id ||
                planDetail?.id ||
                '',
            ).trim();
            const url = getDietShareUrl(planId);
            if (!url) {
              showSuccessToast('Diet plan link unavailable', 'error');
              return;
            }
            handleShareAction({
              type: 'native',
              message: getDietShareMessage({
                name: selectedSummary?.name || planDetail?.name || 'Diet Plan',
                duration: (() => {
                  const raw = planDurationValue(planDetail || selectedSummary);
                  if (!raw) return '';
                  return /day/i.test(raw) ? raw : `${raw} days`;
                })(),
                price: isDetailFree ? 0 : detailPriceValue,
                url,
              }),
            });
          }}
        />

        {loadingDetail ? (
          <DietDetailSkeleton />
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.detailScrollContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refresh}
                tintColor={Colors.primaryColor}
              />
            }
          >
            <View style={styles.detailHeroWrap}>
              {(() => {
                const gallery = getDietPlanGallery(
                  planDetail || selectedSummary,
                );
                if (gallery.length > 0) {
                  return (
                    <Detailimages
                      embedded
                      images={gallery}
                      itemHeight={DIET_UI.detailHeroHeight}
                      DynamicResize="contain"
                      mode="product"
                      enablePreview
                      autoSlide={gallery.length > 1}
                      showIndicator={gallery.length > 1}
                    />
                  );
                }
                return (
                  <Image
                    source={resolveDietImage(planDetail || selectedSummary)}
                    style={styles.detailImage}
                  />
                );
              })()}
            </View>

            <View style={styles.detailCard}>
              <Text style={styles.detailTitle}>
                {selectedSummary?.name || planDetail?.name}
              </Text>

              {!!detailRatingLabel ? (
                <View style={styles.detailRatingRow}>
                  <View style={styles.detailRatingBadge}>
                    <TablerIcon
                      name="star-filled"
                      size={14}
                      color="#E0A106"
                    />
                    <Text style={styles.detailRatingValue}>
                      {detailRatingLabel}
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={styles.detailPriceBlock}>
                <View style={styles.detailPriceCopy}>
                  <Text style={styles.detailPriceCaption}>
                    {isDetailFree ? 'Included' : 'Plan price'}
                  </Text>
                  {isDetailFree ? (
                    <Text style={styles.detailPriceAmount}>Free</Text>
                  ) : (
                    <RupeeAmount
                      value={detailPriceValue}
                      style={styles.detailPriceAmount}
                    />
                  )}
                </View>
                <Text style={styles.detailPriceNote}>
                  {isDetailFree ? 'No payment needed' : 'One-time payment'}
                </Text>
              </View>

              <View style={styles.detailFacts}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Prakriti</Text>
                  <Text style={styles.detailValue}>
                    {prakritiLabel || '—'}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Season</Text>
                  <Text style={styles.detailValue}>
                    {seasonLabel || '—'}
                  </Text>
                </View>
                <View style={[styles.detailRow, styles.detailRowLast]}>
                  <Text style={styles.detailLabel}>Health focus</Text>
                  <Text style={styles.detailValue}>
                    {focusLabel || '—'}
                  </Text>
                </View>
              </View>
            </View>

            <ReferredByDietCard referral={dietReferral} />

            {browseDetailMode && listStatus === 'active' ? (
              <TouchableOpacity
                style={styles.continueTrackingBtn}
                onPress={() => setBrowseDetailMode(false)}
                activeOpacity={0.9}
              >
                <TablerIcon name="bolt" size={18} color="#FFFFFF" />
                <Text style={styles.continueTrackingText}>
                  Continue meal tracking
                </Text>
              </TouchableOpacity>
            ) : null}

            {isCompletedPlan ? (
              <View style={styles.detailSection}>
                <View style={styles.congratsCard}>
                  <Text style={styles.congratsEmoji}>🎉</Text>
                  <Text style={styles.congratsTitle}>Plan completed</Text>
                  <Text style={styles.congratsSub}>
                    You finished "
                    {selectedSummary?.name || planDetail?.name}".{' '}
                    {getDietRepeatSummary(selectedSummary || planDetail)}. Tap
                    Repeat below to start a fresh cycle from Day 1.
                  </Text>

                  <View style={styles.completeRunMeta}>
                    <Text style={styles.completeRunMetaText}>
                      Repeat count: {getDietRepeatCount(selectedSummary || planDetail)}
                    </Text>
                    <Text style={styles.completeRunMetaText}>
                      Next run: Repeat #{getDietNextRepeatNumber(selectedSummary || planDetail)}
                    </Text>
                  </View>

                  {completionJson ? (
                    <View
                      style={[styles.completeTrackingBlock, { width: '100%' }]}
                    >
                      <Text style={styles.completeTrackingTitle}>
                        Your tracking summary
                      </Text>
                      {Object.entries(completionJson || {})
                        .slice(0, 12)
                        .map(([key, value]) => (
                          <View key={key} style={styles.completeTrackRow}>
                            <Text style={styles.completeTrackKey}>
                              {String(key)
                                .replace(/_/g, ' ')
                                .replace(/\b\w/g, c => c.toUpperCase())}
                            </Text>
                            <Text style={styles.completeTrackVal}>
                              {typeof value === 'object'
                                ? JSON.stringify(value)
                                : String(value ?? '—')}
                            </Text>
                          </View>
                        ))}
                    </View>
                  ) : (
                    <Text style={styles.completeEmptyText}>
                      Your completed run is saved. Use Repeat below when you’re
                      ready for another cycle.
                    </Text>
                  )}
                </View>

                <DietPlanActionPanel
                  status="completed"
                  plan={selectedSummary || planDetail}
                  loading={updatingStatus}
                  canComplete={false}
                  onRepeat={onRepeatPress}
                  onInvoice={
                    dietDocumentAccess.showInvoice
                      ? downloadDietInvoice
                      : undefined
                  }
                  invoiceLoading={invoiceLoading}
                />

                {activePlan &&
                  String(activePlan.patient_diet_plan_id || '') !==
                  String(patientDietPlanId || '') ? (
                  <Text style={styles.startHint}>
                    "{activePlan.name}" is currently active. Repeat will ask to
                    pause it first, then start this plan again.
                  </Text>
                ) : null}

                {!isReviewedPlan ? (
                  <TouchableOpacity
                    style={styles.startBtn}
                    onPress={onRateDietPlan}
                    activeOpacity={0.9}
                  >
                    <Text style={styles.startBtnText}>Rate this diet plan</Text>
                  </TouchableOpacity>
                ) : null}

                <TouchableOpacity
                  style={[styles.startBtn, { backgroundColor: '#64748B' }]}
                  onPress={() => props.navigation.goBack()}
                  activeOpacity={0.9}
                >
                  <Text style={styles.startBtnText}>Browse other plans</Text>
                </TouchableOpacity>
              </View>
            ) : listStatus === 'stopped' ? (
              <View style={styles.detailSection}>
                <DietPlanActionPanel
                  status="stopped"
                  plan={selectedSummary || planDetail}
                  loading={updatingStatus || starting}
                  canComplete={false}
                  onStartAgain={onStartPress}
                  onInvoice={
                    dietDocumentAccess.showInvoice
                      ? downloadDietInvoice
                      : undefined
                  }
                  invoiceLoading={invoiceLoading}
                />
                <Text style={styles.startHint}>
                  Stopped plans can’t use Repeat. Start again to begin a new
                  run, or complete a full plan first to unlock Repeat.
                </Text>
                <TouchableOpacity
                  style={[styles.startBtn, { backgroundColor: '#64748B' }]}
                  onPress={() => props.navigation.goBack()}
                  activeOpacity={0.9}
                >
                  <Text style={styles.startBtnText}>Browse other plans</Text>
                </TouchableOpacity>
              </View>
            ) : listStatus === 'not_started' || !patientDietPlanId ? (
              <>
                <TouchableOpacity
                  style={styles.startBtn}
                  onPress={onStartPress}
                  disabled={starting || updatingStatus || dietPurchase.busy}
                  activeOpacity={0.9}
                >
                  {starting || updatingStatus || dietPurchase.busy ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.startBtnText}>
                      {activePlan &&
                        String(activePlan.id) !== String(selectedPlanId)
                        ? 'Pause active & start'
                        : dietPurchase.requiresPayment
                          ? 'Buy & start'
                          : 'Start plan'}
                    </Text>
                  )}
                </TouchableOpacity>
                {dietDocumentAccess.showInvoice ? (
                  <TouchableOpacity
                    style={[
                      styles.startBtn,
                      {
                        backgroundColor: '#F8FBFA',
                        borderWidth: 1,
                        borderColor: '#D7E8E1',
                        marginTop: 10,
                      },
                    ]}
                    onPress={downloadDietInvoice}
                    disabled={invoiceLoading}
                    activeOpacity={0.9}
                  >
                    {invoiceLoading ? (
                      <ActivityIndicator color={Colors.primaryColor} />
                    ) : (
                      <Text
                        style={[
                          styles.startBtnText,
                          { color: Colors.primaryColor },
                        ]}
                      >
                        Download invoice
                      </Text>
                    )}
                  </TouchableOpacity>
                ) : null}
                <Text style={styles.startHint}>
                  {activePlan && String(activePlan.id) !== String(selectedPlanId)
                    ? `"${activePlan.name}" is active now. Tap above to pause it and start this plan — only one diet can be active.`
                    : dietPurchase.requiresPayment
                      ? 'Pay once with Cashfree, then this plan starts and you can track meals.'
                      : 'After starting, you’ll track today’s meals and nutrition from this plan.'}
                </Text>
              </>
            ) : (
              <View style={styles.detailSection}>
                <DietPlanActionPanel
                  status={listStatus}
                  plan={selectedSummary || planDetail}
                  loading={updatingStatus}
                  canComplete={false}
                  progressHint={
                    listStatus === 'paused'
                      ? activePlan &&
                        String(activePlan.patient_diet_plan_id || '') !==
                        String(patientDietPlanId || '')
                        ? `"${activePlan.name}" is active. Resume will ask to pause it first.`
                        : 'Status: Paused — tap Resume to continue tracking'
                      : listStatus === 'active' && !browseDetailMode
                        ? 'This plan is active. Pause it anytime to start another plan.'
                        : undefined
                  }
                  onPause={listStatus === 'active' ? onPausePress : undefined}
                  onResume={listStatus === 'paused' ? onResumePress : undefined}
                  onStop={listStatus === 'active' ? onStopPress : undefined}
                  onReset={listStatus === 'active' ? onResetPress : undefined}
                  onInvoice={
                    dietDocumentAccess.showInvoice
                      ? downloadDietInvoice
                      : undefined
                  }
                  invoiceLoading={invoiceLoading}
                />
              </View>
            )}
          </ScrollView>
        )}

        <CommonModal
          visible={switchModalVisible}
          icon="ℹ️"
          title="Pause this active plan?"
          subtitle="Tracking will pause and your progress is saved. You can resume this plan anytime, or start another plan after pausing."
          cancelText="Cancel"
          confirmText="Pause plan"
          loading={updatingStatus || starting}
          onClose={() => {
            if (updatingStatus || starting) return;
            setSwitchModalVisible(false);
            setSwitchConflict(null);
          }}
          onConfirm={onConfirmSwitchPlan}
        />

        <CommonModal
          visible={!!confirmModal}
          icon="ℹ️"
          title={confirmModal?.title || ''}
          subtitle={confirmModal?.subtitle || ''}
          cancelText="Cancel"
          confirmText={confirmModal?.confirmText || 'Confirm'}
          loading={updatingStatus}
          onClose={() => {
            if (updatingStatus) return;
            setConfirmModal(null);
          }}
          onConfirm={async () => {
            await onConfirmDietAction();
          }}
        />

        <WaterGoalStartModal
          visible={startWaterModalVisible}
          planName={selectedSummary?.name || planDetail?.name}
          loading={starting || updatingStatus || dietPurchase.busy}
          onClose={() => {
            if (starting || updatingStatus || dietPurchase.busy) return;
            pendingStartRef.current = null;
            setStartWaterModalVisible(false);
          }}
          onConfirm={executeStartWithWaterGoal}
        />
        <DietPaymentSheet
          review={dietPurchase.review}
          onPay={dietPurchase.pay}
          onClose={dietPurchase.closeReview}
        />
      </SafeAreaView>
    );
  }

  // —— TRACKING (active / started) ——

  // —— ACTIVE TRACKING (original Daily Vitality UI) ——
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />

      <Header
        title="Diet"
        subtitle={selectedSummary?.name || 'Track your nutrition'}
        onBack={handleBackFromDetail}
        rightIconName="share"
        onRightPress={() => {
          const planId = String(
            selectedSummary?.diet_plan_id ||
              selectedPlanId ||
              planDetail?.diet_plan_id ||
              planDetail?.id ||
              '',
          ).trim();
          const url = getDietShareUrl(planId);
          if (!url) {
            showSuccessToast('Diet plan link unavailable', 'error');
            return;
          }
          handleShareAction({
            type: 'native',
            message: getDietShareMessage({
              name: selectedSummary?.name || planDetail?.name || 'Diet Plan',
              duration: (() => {
                const raw = planDurationValue(planDetail || selectedSummary);
                if (!raw) return '';
                return /day/i.test(raw) ? raw : `${raw} days`;
              })(),
              price: isDetailFree ? 0 : detailPriceValue,
              url,
            }),
          });
        }}
      />

      {loadingDetail && meals.length === 0 && mealsByDay.length === 0 ? (
        <DietActiveSkeleton />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 100 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={Colors.primaryColor}
            />
          }
        >
          <ReferredByDietCard referral={dietReferral} />
          <View style={styles.activeTopRow}>
            <View style={styles.activeBadge}>
              <View style={styles.activeDot} />
              <Text style={styles.activeBadgeText}>
                Active · {planDays.length || mealsByDay.length} days
              </Text>
            </View>
            <TouchableOpacity
              onPress={onSwitchPlan}
              disabled={updatingStatus}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              {updatingStatus ? (
                <ActivityIndicator size="small" color={Colors.primaryColor} />
              ) : (
                <Text style={styles.switchLink}>Switch plan</Text>
              )}
            </TouchableOpacity>
          </View>

          {(planDays.length > 0 || mealsByDay.length > 0) && (
            <>
              <SectionHeader
                title="All plan days"
                actionText={
                  showAllDays
                    ? 'All days'
                    : isViewingToday
                      ? 'Today'
                      : dayLabel
                }
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dayChipRow}
                style={{ marginBottom: 12 }}
              >
                <TouchableOpacity
                  style={[
                    styles.dayChip,
                    showAllDays && styles.dayChipSelected,
                  ]}
                  activeOpacity={0.85}
                  onPress={selectAllDays}
                >
                  <View style={styles.dayChipTop}>
                    <Text
                      style={[
                        styles.dayChipLabel,
                        showAllDays && styles.dayChipLabelSelected,
                      ]}
                    >
                      All
                    </Text>
                    {showAllDays ? <View style={styles.dayChipDot} /> : null}
                  </View>
                  <Text
                    style={[
                      styles.dayChipMeta,
                      showAllDays && styles.dayChipMetaSelected,
                    ]}
                  >
                    {planDays.length || mealsByDay.length}d
                  </Text>
                  <View style={styles.dayChipTrack}>
                    <View
                      style={[
                        styles.dayChipFill,
                        {
                          width: '100%',
                          backgroundColor: showAllDays
                            ? '#FFFFFF'
                            : Colors.primaryColor,
                        },
                      ]}
                    />
                  </View>
                </TouchableOpacity>

                {planDays.map(item => {
                  const selected =
                    !showAllDays &&
                    item.dayKey.toLowerCase() ===
                    String(currentDayKey || '').toLowerCase();
                  const shortLabel = String(item.label || '')
                    .replace(/day\s*/i, 'D')
                    .trim();
                  return (
                    <TouchableOpacity
                      key={item.dayKey}
                      style={[
                        styles.dayChip,
                        selected && styles.dayChipSelected,
                        item.isToday && !selected && styles.dayChipToday,
                        item.isLocked && styles.dayChipLocked,
                      ]}
                      activeOpacity={item.isLocked ? 1 : 0.85}
                      disabled={item.isLocked}
                      onPress={() => !item.isLocked && selectDay(item.dayKey)}
                    >
                      <View style={styles.dayChipTop}>
                        <Text
                          style={[
                            styles.dayChipLabel,
                            selected && styles.dayChipLabelSelected,
                            item.isLocked && styles.dayChipLabelLocked,
                          ]}
                          numberOfLines={1}
                        >
                          {shortLabel}
                        </Text>
                        {item.isToday ? (
                          <View
                            style={[
                              styles.dayChipTodayPill,
                              selected && styles.dayChipTodayPillOn,
                            ]}
                          >
                            <Text
                              style={[
                                styles.dayChipTodayText,
                                selected && styles.dayChipTodayTextOn,
                              ]}
                            >
                              Now
                            </Text>
                          </View>
                        ) : item.isLocked ? (
                          <TablerIcon name="lock" size={10} color="#CBD5E1" />
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.dayChipMeta,
                          selected && styles.dayChipMetaSelected,
                          item.isLocked && styles.dayChipMetaLocked,
                        ]}
                      >
                        {item.isLocked
                          ? 'Locked'
                          : item.isToday
                            ? 'Today'
                            : item.isCompleted
                              ? 'Done ✓'
                              : `${item.mealsDone}/${item.mealsTotal || 0}`}
                      </Text>
                      <View style={styles.dayChipTrack}>
                        <View
                          style={[
                            styles.dayChipFill,
                            {
                              width: item.isLocked ? '0%' : `${item.progressPct}%`,
                              backgroundColor: selected
                                ? '#FFFFFF'
                                : item.isCompleted
                                  ? '#10B981'
                                  : Colors.primaryColor,
                            },
                          ]}
                        />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </>
          )}

          {!showAllDays && (
            <>
              <SectionHeader
                title="Daily Vitality"
                actionText={isViewingToday ? undefined : dayLabel}
              />
              <DailyVitalityCard />
              <HydrationCard
                waterMl={waterMl}
                waterGoalMl={nutrition.waterGoalMl}
                dayLabel={hydrationDayLabel}
                updating={updatingWater}
                onSetIntake={updateWaterIntake}
              />
            </>
          )}

          <SectionHeader
            title={
              showAllDays
                ? 'All days meals'
                : isViewingToday
                  ? "Today's Meals"
                  : `${dayLabel} Meals`
            }
            actionText={
              showAllDays
                ? `${mealsByDay.reduce(
                  (n, d) => n + d.meals.filter(m => m.status === 'done').length,
                  0,
                )}/${mealsByDay.reduce((n, d) => n + d.meals.length, 0)}`
                : `${selectedDayChip?.mealsDone ?? nutrition.mealsDone}/${selectedDayChip?.mealsTotal ?? nutrition.mealsTotal ?? 0
                }`
            }
          />

          {showAllDays ? (
            mealsByDay.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No meals in this plan</Text>
                <Text style={styles.emptySub}>
                  Pull to refresh or check back once the plan is updated.
                </Text>
              </View>
            ) : (
              mealsByDay.map(dayBlock => (
                <View key={dayBlock.dayKey} style={styles.daySection}>
                  <View style={styles.daySectionHeader}>
                    <Text style={styles.daySectionTitle}>{dayBlock.label}</Text>
                    <Text style={styles.daySectionMeta}>
                      {dayBlock.meals.filter(m => m.status === 'done').length}/
                      {dayBlock.meals.length} logged
                    </Text>
                  </View>
                  {dayBlock.meals.map(item => (
                    <MealCard
                      key={item.id}
                      data={item}
                      plan={planDetail || selectedSummary}
                      navigation={props.navigation}
                      onLog={() => logMeal(item)}
                    />
                  ))}
                </View>
              ))
            )
          ) : meals.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No meals for {dayLabel}</Text>
              <Text style={styles.emptySub}>
                Pull to refresh or check back once the plan is updated.
              </Text>
            </View>
          ) : (
            meals.map(item => (
              <MealCard
                key={item.id}
                data={item}
                plan={planDetail || selectedSummary}
                navigation={props.navigation}
                onLog={() => logMeal(item)}
              />
            ))
          )}

          {isPlanFullyComplete ? (
            <View style={styles.completeBanner}>
              <Text style={styles.completeBannerEmoji}>🏆</Text>
              <Text style={styles.completeBannerTitle}>
                All meals tracked — amazing!
              </Text>
              <Text style={styles.completeBannerSub}>
                You’ve finished every meal in this plan. Complete it to save your
                achievement.
              </Text>
              <TouchableOpacity
                style={styles.startBtn}
                onPress={onCompletePlan}
                disabled={updatingStatus}
                activeOpacity={0.9}
              >
                {updatingStatus ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.startBtnText}>Complete diet plan</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}

          {(listStatus === 'active' || listStatus === 'paused') &&
            patientDietPlanId ? (
            <View style={{ marginTop: 12, marginBottom: 8 }}>
              <DietPlanActionPanel
                status={listStatus}
                plan={selectedSummary || planDetail}
                loading={updatingStatus}
                canComplete={!!isPlanFullyComplete}
                progressHint={
                  listStatus === 'paused'
                    ? 'Status: Paused — Resume only'
                    : trackingDayLabel
                      ? `Tracking ${trackingDayLabel}`
                      : undefined
                }
                onPause={onPausePress}
                onResume={onResumePress}
                onStop={listStatus === 'active' ? onStopPress : undefined}
                onReset={listStatus === 'active' ? onResetPress : undefined}
                onComplete={
                  listStatus === 'active' ? onCompletePlan : undefined
                }
                onInvoice={
                  dietDocumentAccess.showInvoice
                    ? downloadDietInvoice
                    : undefined
                }
                invoiceLoading={invoiceLoading}
              />
            </View>
          ) : null}
        </ScrollView>
      )}

      <Modal
        visible={congratsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCongratsVisible(false)}
      >
        <Pressable
          style={styles.completeModalBackdrop}
          onPress={() => setCongratsVisible(false)}
        >
          <Pressable
            style={styles.completeModalCard}
            onPress={e => e.stopPropagation?.()}
          >
            <View style={styles.completeModalHeader}>
              <Text style={styles.completeModalEmoji}>🎉</Text>
              <Text style={styles.completeModalTitle}>Congratulations!</Text>
              <Text style={styles.completeModalSubtitle}>
                {`You completed "${selectedSummary?.name || planDetail?.name || 'this diet plan'
                  }".`}
              </Text>
            </View>

            <ScrollView style={styles.completeModalBody}>
              {completionJson ? (
                <View style={styles.completeTrackingBlock}>
                  <Text style={styles.completeTrackingTitle}>
                    Completion tracking
                  </Text>

                  {(() => {
                    const entries = Object.entries(completionJson || {}).slice(
                      0,
                      18,
                    );
                    if (entries.length === 0) {
                      return (
                        <Text style={styles.completeEmptyText}>
                          Tracking details are not available.
                        </Text>
                      );
                    }
                    return entries.map(([k, v]) => {
                      const label = k
                        .replace(/_/g, ' ')
                        .replace(/\b\w/g, c => c.toUpperCase());
                      const raw =
                        typeof v === 'string'
                          ? v
                          : typeof v === 'number'
                            ? String(v)
                            : Array.isArray(v)
                              ? `${v.length} items`
                              : v && typeof v === 'object'
                                ? JSON.stringify(v).slice(0, 180)
                                : v == null
                                  ? ''
                                  : String(v);
                      if (!raw) return null;
                      return (
                        <View key={k} style={styles.completeKvRow}>
                          <Text style={styles.completeKvLabel}>{label}</Text>
                          <Text
                            style={styles.completeKvValue}
                            numberOfLines={2}
                          >
                            {raw}
                          </Text>
                        </View>
                      );
                    });
                  })()}
                </View>
              ) : (
                <Text style={styles.completeEmptyText}>
                  Tracking details are not available. You can still browse other plans.
                </Text>
              )}
            </ScrollView>

            <View style={styles.completeModalActions}>
              <TouchableOpacity
                style={[styles.completeModalBtn, styles.completeModalBtnGhost]}
                activeOpacity={0.85}
                onPress={() => {
                  setCongratsVisible(false);
                  props.navigation.goBack();
                }}
              >
                <Text style={styles.completeModalBtnGhostText}>
                  Browse plans
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.completeModalBtn, styles.completeModalBtnPrimary]}
                activeOpacity={0.9}
                disabled={updatingStatus}
                onPress={() => {
                  setCongratsVisible(false);
                  onRepeatPress();
                }}
              >
                {updatingStatus ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.completeModalBtnPrimaryText}>
                    {`Repeat plan (#${getDietNextRepeatNumber(selectedSummary || planDetail)})`}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <CommonModal
        visible={switchModalVisible}
        icon="ℹ️"
        title="Pause this active plan?"
        subtitle="Tracking will pause and your progress is saved. You can resume this plan anytime, or start another plan after pausing."
        cancelText="Cancel"
        confirmText="Pause plan"
        loading={updatingStatus || starting}
        onClose={() => {
          if (updatingStatus || starting) return;
          setSwitchModalVisible(false);
          setSwitchConflict(null);
        }}
        onConfirm={onConfirmSwitchPlan}
      />

      <CommonModal
        visible={!!confirmModal}
        icon="ℹ️"
        title={confirmModal?.title || ''}
        subtitle={confirmModal?.subtitle || ''}
        cancelText="Cancel"
        confirmText={confirmModal?.confirmText || 'Confirm'}
        loading={updatingStatus}
        onClose={() => {
          if (updatingStatus) return;
          setConfirmModal(null);
        }}
        onConfirm={async () => {
          await onConfirmDietAction();
        }}
      />
    </SafeAreaView>
  );
};

export default DietPlanDetailScreen;
