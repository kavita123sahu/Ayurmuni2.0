
//   // Re-evaluate Join banner when the 5‑min window / end time crosses
//   const [endedCallIds, setEndedCallIds] = useState<Set<string>>(new Set());

//     const hasDiseases =
//       customerData?.has_health_diseases === true ||
//       (Array.isArray(customerData?.health_diseases) &&
//         customerData.health_diseases.length > 0) ||
//       (Array.isArray(customerData?.health_disease_ids) &&
//         customerData.health_disease_ids.length > 0);

//     // 3rd modal: prakriti assessment
//     const prakritiIncomplete =
//       customerData?.prakriti_progress != null &&
//       Number(customerData.prakriti_progress) < 100;

//   const hasCatalogModules =
//     (storeProducts?.length ?? 0) > 0 ||
//     (medicineProducts?.length ?? 0) > 0 ||
//     (YogaSession?.length ?? 0) > 0 ||
//     (dietProducts?.length ?? 0) > 0;

//             {/* {showConsultBrandShade ? ( */}

//       <Modal
//         transparent
//         visible={
//           !!customerData &&
//           !loadingCustomer &&
//           showPrakritiModal &&
//           activeHomeModal === 'prakriti' &&
//           !isLocationPromptVisible &&
//           !showDiseaseModal
//         }
//         animationType="fade"
//         onRequestClose={closePrakritiModal}
//       >
//         <View style={styles.overlay}>
//           <View style={styles.modalContainer}>

//             <Text style={styles.description}>
//               Your Prakriti profile is pending.
//               Complete it now to get personalized
//               health insights and recommendations.
//             </Text>

//   noText: {

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  FlatList,
  RefreshControl,
  Modal,
  Image,
  Platform,
} from 'react-native';
import * as _PROFILE_SERVICES from '../../services/ProfileServices';
import { Colors } from '../../common/Colors';
import { SCREEN_THEME } from '../../constants/screenTheme';
import HomeHeader from '../../components/HomeHeader';
import SearchBar from '../../components/SearchBar';
import SectionHeader from '../../components/SectionHeader';
import Detailimages from '../../components/Detailimages';
import TopSellingList from '../../components/TopSellingList';
import TopDoctorsCard from './TopDoctorsCard';
import *as _ASSESSMENT_SERVICE from '../../services/AssesmentService'
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useLocation } from '../../context/LocationContext';
import HomeCategory from './HomeCategory';
import SuggestedCard from '../../components/SuggestedCard';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { useScrollHide } from '../../context/ScrollHideContext';
import {
  getHomeHeaderCollapsedHeight,
  getHomeHeaderTotalHeight,
  getScreenBottomPadding,
  HOME_CATEGORY_GAP,
  HOME_CATEGORY_ROW_HEIGHT,
  HOME_HEADER_SEARCH_GAP,
  HOME_SECTION_GAP,
  SCREEN,
  SCREEN_PADDING_H,
  HORIZONTAL_SCROLL_CONTENT,
} from '../../constants/layout';
import { useHomeData } from '../../hooks/UseHomeData';
import { sortDoctorsByAvailability } from '../../utils/doctorUtils';
import { HealthConcernSkeleton, HomeBannerSkeleton, HomeCategorySkeleton, HorizontalAppointmentSkeleton, TopDoctorsCardSkeleton, TopSellingListSkeleton, TrustedBrandSkeleton } from '../../simmerScreen/ShimmerHook';
import HomeJoinAppointmentsSection from '../../components/HomeJoinAppointmentsSection';
import CategoryList from '../../components/CategoryList';
import { useUpcomingAppointmentsPreview } from '../../hooks/useConsultData';
import { useHealthConcernCategories } from '../../hooks/useHealthConcernCategories';
import { Fonts } from '../../common/Fonts';
import { Images } from '../../common/Images';
import TablerIcon from '../../components/TablerIcon';
import { navigateToSearchScreen, navigateToCategoryProducts } from '../../navigation/productNavigation';
import { useBanners } from '../../hooks/useBanners';
import { CallEvents, CALL_ENDED } from '../../common/Utils';
import AyurmuniBrandShade from '../../components/AyurmuniBrandShade';
import AyurmuniCloseCard from '../../components/AyurmuniCloseCard';
import ProductDiscoverySection from '../../components/ProductDiscoverySection';
import ActiveDietHomeCard from '../../components/ActiveDietHomeCard';
import { useActiveDietHome } from '../../hooks/useActiveDietHome';
import { getServiceCategoryId } from '../../utils/serviceCategoryUtils';
import VisitedDoctorHomeCard from '../../components/VisitedDoctorHomeCard';
import {
  mapRecentDoctorToNavPayload,
  useRecentVisitedDoctors,
} from '../../hooks/useRecentVisitedDoctors';
import * as Sentry from '@sentry/react-native';
import { requireAuth } from '../../services/guestAuth';
import { resetHealthProfilePrompt } from '../../hooks/useHealthProfilePrompt';
import BrandList from '../../components/BrandList';
import { useBrands } from '../../hooks/useBrands';
import { mapBrandItem } from '../../utils/orderUtils';
import PackagePlansSection from '../../components/packages/PackagePlansSection';
import PanchakarmaSection from '../../components/home/PanchakarmaSection';
import OrangeLabHomeSection from '../../components/home/OrangeLabHomeSection';
import {
  hasReachedHomeSection,
  isPrakritiAssessmentDone,
  isVikritiAssessmentDone,
  shouldPromptPrakritiAssessment,
} from '../../utils/assessmentPrompt';

let prakritiModalShownThisSession = false;
let lastAssessmentProfileKey: string | null = null;

const HomePage: React.FC = (props: any) => {

  const [refreshing, setRefreshing] = useState(false);
  const {
    images: bannerImages,
    loading: bannersLoading,
    refresh: refreshBanners,
  } = useBanners('home');

  const homeBannerImages = useMemo(() => {
    if (bannerImages.length > 0) return bannerImages;
    return [];
  }, [bannerImages]);

  const {
    categories,
    SuggestDoctor,
    medicineProducts,
    storeProducts,
    customerData,
    setMedicineProducts,
    setStoreProducts,
    YogaSession,
    dietProducts,
    loadingDiet,
    fetchCustomerData,

    loadingCategories,
    loadingProducts,
    loadingCustomer,
    loadingDoctors,
    refreshHomeData
  } = useHomeData();

  const hasSelectedDiseases = useMemo(() => {
    const ids = Array.isArray(customerData?.health_disease_ids)
      ? customerData.health_disease_ids
      : [];
    const objects = Array.isArray(customerData?.health_diseases)
      ? customerData.health_diseases
      : [];
    return (
      customerData?.has_health_diseases === true ||
      ids.length > 0 ||
      objects.length > 0
    );
  }, [customerData]);

  const doctorSectionTitle = hasSelectedDiseases
    ? 'Suggested Doctors'
    : 'Meet Our Doctors';
  const medicineSectionTitle = hasSelectedDiseases
    ? 'Suggested Medicines'
    : 'Shop by Medicine  ';
  const productSectionTitle = hasSelectedDiseases
    ? 'Suggested Products'
    : 'Shop by product ';
  const yogaSectionTitle = hasSelectedDiseases ? "Suggested Yoga" : "Yoga for You";
  const dietSectionTitle = hasSelectedDiseases ? "Suggested Diet" : "Diet for You";

  const { promptLocationOnHome, isLocationPromptVisible, locationPromptSettled } =
    useLocation();
  const { appointments: upcomingAppointments, refreshPreview, loading: loadingAppointments } =
    useUpcomingAppointmentsPreview();

  const medicineCategoryId = useMemo(
    () => getServiceCategoryId(categories, 'medicine'),
    [categories],
  );

  const {
    categories: healthConcerns,
    loading: healthConcernsLoading,
    refresh: refreshHealthConcerns,
  } = useHealthConcernCategories(medicineCategoryId);
  const safeHealthConcerns = Array.isArray(healthConcerns) ? healthConcerns : [];

  const { brands, loading: brandsLoading, refresh: refreshBrands } = useBrands();
  const brandListData = useMemo(
    () =>
      (Array.isArray(brands) ? brands : []).map((brand: any) => {
        const mapped = mapBrandItem(brand);
        return {
          ...mapped,
          onPress: () => {
            if (!mapped.id) return;
            const stackNav =
              props.navigation.getParent?.() || props.navigation;
            navigateToCategoryProducts(stackNav, {
              categoryMode: 'both',
              brandOnly: true,
              brand_name_id: mapped.id,
              brandId: mapped.id,
            });
          },
        };
      }),
    [brands, props.navigation],
  );

  const [showPrakritiModal, setShowPrakritiModal] = useState(false);
  const [activeHomeModal, setActiveHomeModal] = useState<'none' | 'prakriti'>(
    'none',
  );
  const [shopMedicineReached, setShopMedicineReached] = useState(false);
  const shopMedicineY = useRef<number | null>(null);
  const shopReachedRef = useRef(false);
  const homeScrollY = useRef(0);
  const homeListHeight = useRef(0);

  const {
    preview: activeDietPreview,
    loading: loadingActiveDiet,
    refresh: refreshActiveDiet,
  } = useActiveDietHome();
  const {
    doctors: visitedDoctors,
    loading: loadingVisitedDoctors,
    refresh: refreshVisitedDoctors,
  } = useRecentVisitedDoctors();
  const insets = useSafeAreaInsets();

  const {
    onScroll,
    headerContentAnimatedStyle,
    searchBarAnimatedStyle,
    categoryAnimatedStyle,
    headerShellAnimatedStyle,
    setHasHomeCategories,
  } = useScrollHide();
  const hasHomeCategories =
    loadingCategories || (Array.isArray(categories) && categories.length > 0);
  const headerTotalHeight = getHomeHeaderTotalHeight(insets, hasHomeCategories);
  const collapsedHeaderHeight = getHomeHeaderCollapsedHeight(insets);
  const [iosHeaderHeight, setIosHeaderHeight] = useState(0);
  // Never use a short header measure, or the banner rides up and clips
  // HomeCategory labels while scrolling. Collapsed chrome is the floor.
  const listTopInset = Math.max(
    iosHeaderHeight > 0 ? iosHeaderHeight : headerTotalHeight,
    hasHomeCategories ? collapsedHeaderHeight : 0,
  );
  const suggestedDoctors = useMemo(
    () => sortDoctorsByAvailability(Array.isArray(SuggestDoctor) ? SuggestDoctor : []),
    [SuggestDoctor],
  );
  // Extra room so the last home section can scroll fully above the tab bar.
  const bottomPadding = getScreenBottomPadding(insets) + 16;

  useEffect(() => {
    setHasHomeCategories?.(hasHomeCategories);
  }, [hasHomeCategories, setHasHomeCategories]);

  const handleSearchPress = useCallback(() => {
    const stackNav = props.navigation.getParent?.() || props.navigation;
    navigateToSearchScreen(stackNav);
  }, [props.navigation]);

  const handleViewAllProducts = useCallback(() => {
    const stackNav = props.navigation.getParent?.() || props.navigation;
    stackNav.navigate('ProductsScreen');
  }, [props.navigation]);

  const handleViewAllMedicines = useCallback(() => {
    const stackNav = props.navigation.getParent?.() || props.navigation;
    stackNav.navigate('MedicineScreen');
  }, [props.navigation]);

  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => {
        promptLocationOnHome();
      }, 600);
      return () => clearTimeout(timer);
    }, [promptLocationOnHome]),
  );

  // Re-evaluate Join banner when the 5‑min window / end time crosses
  const [endedCallIds, setEndedCallIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const sub = CallEvents.addListener(CALL_ENDED, (...args: unknown[]) => {
      const payload = args[0] as {
        appointmentId?: string;
        consultationId?: string;
      } | undefined;
      const ids = [payload?.appointmentId, payload?.consultationId]
        .map(v => String(v || '').trim())
        .filter(Boolean);
      if (ids.length) {
        setEndedCallIds(prev => {
          const next = new Set(prev);
          ids.forEach(id => next.add(id));
          return next;
        });
      }
      refreshPreview();
    });
    return () => sub.remove();
  }, [refreshPreview]);

  const onRefresh = useCallback(async () => {
    try {
      setRefreshing(true);
      const { bumpGlobalRefresh } = await import('../../utils/forceRefresh');
      bumpGlobalRefresh();
      // Customer first so header prakriti fields update before other rails
      await fetchCustomerData?.(true);
      await Promise.all([
        refreshHomeData(),
        refreshPreview(),
        refreshBanners(),
        refreshHealthConcerns(),
        refreshActiveDiet(),
        refreshVisitedDoctors(),
        refreshBrands(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [
    refreshHomeData,
    fetchCustomerData,
    refreshPreview,
    refreshBanners,
    refreshHealthConcerns,
    refreshActiveDiet,
    refreshVisitedDoctors,
    refreshBrands,
  ]);

  useEffect(() => {
    // Wait for location prompt (1st modal) so we never stack overlays
    if (!locationPromptSettled || isLocationPromptVisible) {
      return;
    }
    if (loadingCustomer || !customerData) {
      return;
    }

    const profileKey = String(
      customerData?.active_patient_id ||
      customerData?.patient_id ||
      customerData?.id ||
      customerData?.user_id ||
      '',
    ).trim();
    if (
      profileKey &&
      lastAssessmentProfileKey &&
      profileKey !== lastAssessmentProfileKey
    ) {
      prakritiModalShownThisSession = false;
      resetHealthProfilePrompt();
      setShowPrakritiModal(false);
      setActiveHomeModal('none');
      shopReachedRef.current = false;
      setShopMedicineReached(false);
    }
    if (profileKey) {
      lastAssessmentProfileKey = profileKey;
    }

    if (activeHomeModal !== 'none' || !shopMedicineReached) {
      return;
    }

    // Prakriti prompt only after Shop by Medicine has scrolled into view.
    const assessmentsComplete =
      isPrakritiAssessmentDone(customerData) &&
      isVikritiAssessmentDone(customerData);

    if (assessmentsComplete || isPrakritiAssessmentDone(customerData)) {
      return;
    }

    if (
      !shouldPromptPrakritiAssessment(customerData) ||
      prakritiModalShownThisSession
    ) {
      return;
    }

    const timer = setTimeout(() => {
      if (prakritiModalShownThisSession) return;
      prakritiModalShownThisSession = true;
      setActiveHomeModal('prakriti');
      setShowPrakritiModal(true);
    }, 450);
    return () => clearTimeout(timer);
  }, [
    locationPromptSettled,
    isLocationPromptVisible,
    loadingCustomer,
    customerData,
    activeHomeModal,
    shopMedicineReached,
  ]);

  const markShopMedicineReached = useCallback(
    (sectionY: number, scrollY: number, viewHeight: number) => {
      if (shopReachedRef.current) return;
      const sectionTop = listTopInset + sectionY;
      if (!hasReachedHomeSection(scrollY, viewHeight, sectionTop)) return;
      shopReachedRef.current = true;
      setShopMedicineReached(true);
    },
    [listTopInset],
  );

  const onShopMedicineLayout = useCallback(
    (event: { nativeEvent: { layout: { y: number } } }) => {
      const y = event.nativeEvent.layout.y;
      shopMedicineY.current = y;
      markShopMedicineReached(y, homeScrollY.current, homeListHeight.current);
    },
    [markShopMedicineReached],
  );

  const handleHomeScroll = useCallback(
    (event: any) => {
      onScroll(event);
      const scrollY = event?.nativeEvent?.contentOffset?.y ?? 0;
      const viewHeight = event?.nativeEvent?.layoutMeasurement?.height ?? 0;
      homeScrollY.current = scrollY;
      homeListHeight.current = viewHeight;
      if (shopMedicineY.current == null) return;
      markShopMedicineReached(shopMedicineY.current, scrollY, viewHeight);
    },
    [onScroll, markShopMedicineReached],
  );

  const closePrakritiModal = useCallback(() => {
    setShowPrakritiModal(false);
    setActiveHomeModal('none');
  }, []);

  const ComingSoonStrip = ({
    items,
  }: {
    items: { title: string; icon: string }[];
  }) => {
    if (!items.length) return null;
    return (
      <View style={styles.comingSoonStrip}>
        <Text style={styles.comingSoonStripTitle}>More wellness soon</Text>
        <View style={styles.comingSoonChips}>
          {items.map(item => (
            <View key={item.title} style={styles.comingSoonChip}>
              <Text style={styles.comingSoonChipIcon}>{item.icon}</Text>
              <Text style={styles.comingSoonChipText} numberOfLines={1}>
                {item.title}
              </Text>
              <View style={styles.comingSoonChipBadge}>
                <Text style={styles.comingSoonChipBadgeText}>Soon</Text>
              </View>

            </View>
          ))}
        </View>
      </View>
    );
  };

  const hasCatalogModules =
    (storeProducts?.length ?? 0) > 0 ||
    (medicineProducts?.length ?? 0) > 0 ||
    (YogaSession?.length ?? 0) > 0 ||
    (dietProducts?.length ?? 0) > 0;

  const showConsultBrandShade =
    !loadingProducts && !loadingDiet && !hasCatalogModules;

  const comingSoonItems = useMemo(() => {
    const items: { title: string; icon: string }[] = [];
    if (!YogaSession?.length && !dietProducts?.length) {
      items.push({ title: 'Diet & Yoga', icon: '🥗' });
    } else {
      if (!dietProducts?.length) {
        items.push({ title: 'Diet Plans', icon: '🥗' });
      }
      if (!YogaSession?.length) {
        items.push({ title: 'Yoga', icon: '🧘' });
      }
    }
    items.push({ title: 'Panchakarma', icon: '🌿' });
    return items;
  }, [YogaSession?.length, dietProducts?.length]);

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']}>
      <StatusBar
        backgroundColor={SCREEN_THEME.statusBarBackground}
        barStyle={SCREEN_THEME.statusBarStyle}
      />

      <Animated.View
        style={[
          styles.headerShell,
          {
            paddingTop: insets.top || 0,
            paddingHorizontal: SCREEN_PADDING_H,
          },
          headerShellAnimatedStyle,
        ]}
        collapsable={false}
        onLayout={event => {
          const next = Math.round(event.nativeEvent.layout.height);
          if (next > 0 && next !== iosHeaderHeight) setIosHeaderHeight(next);
        }}
      >

        <Animated.View style={headerContentAnimatedStyle}>
          <HomeHeader
            progress1={
              customerData != null
                ? Math.round(Number(customerData?.prakriti_progress) || 0)
                : undefined
            }
            progress2={
              customerData != null
                ? Math.round(Number(customerData?.medical_history_progress) || 0)
                : undefined
            }
          />
        </Animated.View>

        <Animated.View style={[styles.searchDock, searchBarAnimatedStyle]}>
          <SearchBar
            placeholder="Search doctors, medicines and products..."
            onPress={handleSearchPress}
            // showMicIcon
            // onMicPress={handleSearchPress}
            compact
            containerStyle={styles.homeSearchBar}
          />
        </Animated.View>

        <Animated.View
          collapsable={false}
          style={[
            styles.categoryDock,
            categoryAnimatedStyle,
            hasHomeCategories ? styles.categoryDockReady : null,
          ]}
        >
          {loadingCategories ? (
            <HomeCategorySkeleton compact />
          ) : categories?.length > 0 ? (
            <HomeCategory
              data={categories}
              navigation={props.navigation}
              sticky
            />
          ) : null}
        </Animated.View>
      </Animated.View>

      <FlatList
        data={[1]}
        keyExtractor={() => 'home'}
        onScroll={handleHomeScroll}
        onLayout={event => {
          homeListHeight.current = event.nativeEvent.layout.height;
          if (shopMedicineY.current == null) return;
          markShopMedicineReached(
            shopMedicineY.current,
            homeScrollY.current,
            homeListHeight.current,
          );
        }}
        scrollEventThrottle={16}
        style={styles.list}
        contentInsetAdjustmentBehavior="never"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primaryColor}
            colors={[Colors.primaryColor]}
            progressViewOffset={listTopInset}
          />
        }
        contentContainerStyle={{
          paddingTop: listTopInset,
          paddingBottom: bottomPadding,
        }}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        // Single tall item: clipping gains nothing and hides views near the bottom (brand art).
        removeClippedSubviews={false}
        renderItem={() => (
          <View style={styles.sections}>
            {homeBannerImages.length > 0 ? (
              <View style={styles.bannerSection}>
                <Detailimages
                  images={homeBannerImages}
                  DynamicResize="contain"
                  aspectRatio={2.05}
                  autoSlide
                  embedded
                  mode="banner"
                  enablePreview={false}
                />
              </View>
            ) : bannersLoading ? (
              <View style={styles.bannerSection}>
                <HomeBannerSkeleton />
              </View>
            ) : null}

            {healthConcernsLoading && safeHealthConcerns.length === 0 ? (
              <View style={styles.homeSection}>
                <HealthConcernSkeleton />
              </View>
            ) : null}

            {safeHealthConcerns.length > 0 && (
              <View style={styles.homeSection}>
                <SectionHeader
                  home
                  title="Health Concerns"
                  actionText={
                    safeHealthConcerns.length > 1 ? 'View All' : ''
                  }
                  onPress={() => {
                    const stackNav =
                      props.navigation.getParent?.() || props.navigation;
                    stackNav.navigate('ConsultScreen');
                  }}
                />
                <CategoryList
                  data={safeHealthConcerns}
                  navigation={
                    props.navigation.getParent?.() || props.navigation
                  }
                  doctor
                  variant="concern"
                />
              </View> 
            )}

            {brandsLoading && brandListData.length === 0 ? (
              <View style={styles.homeSection}>
                <TrustedBrandSkeleton />
              </View>
            ) : null}

            {brandListData.length > 0 ? (
              <View style={styles.homeSection}>
                <SectionHeader
                  home
                  title="Trusted Brands"
                  actionText="View All"
                  onPress={() => {
                    const stackNav =
                      props.navigation.getParent?.() || props.navigation;
                    navigateToCategoryProducts(stackNav, {
                      categoryMode: 'both',
                      categoryName: 'Trusted Brands',
                    });
                  }}
                />
                <BrandList data={brandListData} />
              </View>
            ) : null}

            {(activeDietPreview ? (
              <View style={styles.homeSection}>
                <ActiveDietHomeCard
                  data={activeDietPreview}
                  onPress={() => {
                    const stackNav =
                      props.navigation.getParent?.() || props.navigation;
                    stackNav.navigate('DietPlanDetail', {
                      planId: activeDietPreview.planId,
                      item: { id: activeDietPreview.planId },
                      preferTracking: true,
                    });
                  }}
                />
              </View>
            ) : null)}

            <HomeJoinAppointmentsSection
              appointments={upcomingAppointments}
              endedCallIds={endedCallIds}
              loading={loadingAppointments}
              navigation={props.navigation}
              onResume={refreshPreview}
            />

            {(loadingVisitedDoctors && visitedDoctors.length === 0) ||
              visitedDoctors.length > 0 ? (
              <View style={styles.homeSection}>
                <SectionHeader
                  home
                  title="Visited Doctors"
                  actionText={visitedDoctors.length > 1 ? 'View All' : ''}
                  onPress={() => {
                    const stackNav =
                      props.navigation.getParent?.() || props.navigation;
                    stackNav.navigate('ConsultScreen');
                  }}
                />
                {loadingVisitedDoctors && visitedDoctors.length === 0 ? (
                  <HorizontalAppointmentSkeleton />
                ) : (
                  <FlatList
                    horizontal
                    data={visitedDoctors}
                    keyExtractor={(item, index) =>
                      String(item.doctor_id || item.id || index)
                    }
                    showsHorizontalScrollIndicator={false}
                    contentInsetAdjustmentBehavior="never"
                    contentContainerStyle={styles.horizontalList}
                    renderItem={({ item }) => (
                      <VisitedDoctorHomeCard
                        item={item}
                        onPress={() => {
                          const stackNav =
                            props.navigation.getParent?.() ||
                            props.navigation;
                          stackNav.navigate('DoctorProfile', {
                            doctorData: mapRecentDoctorToNavPayload(item),
                          });
                        }}
                      />
                    )}
                  />
                )}
              </View>
            ) : null}

            {loadingDoctors && !(SuggestDoctor?.length > 0) ? (
              <View style={styles.homeSection}>
                <SectionHeader home title={doctorSectionTitle} />
                <TopDoctorsCardSkeleton count={4} />
              </View>
            ) : null}

            {(SuggestDoctor?.length ?? 0) > 0 && (
              <View style={styles.homeSection}>
                <SectionHeader
                  home
                  title={doctorSectionTitle}
                  actionText={(SuggestDoctor?.length ?? 0) > 1 ? 'View All' : ''}
                  onPress={() =>
                    props.navigation.navigate('AllDoctors', {
                      all: true,
                    })
                  }
                />
                <TopDoctorsCard
                  data={suggestedDoctors}
                  navigation={props.navigation}
                  layout="grid"
                  limit={4}
                />

              </View>
            )}

            <View style={styles.homeSection}>
              <PackagePlansSection
                home
                navigation={props.navigation.getParent?.() || props.navigation}
              />
            </View>

            {loadingProducts && !(medicineProducts?.length > 0) ? (
              <View style={styles.homeSection} onLayout={onShopMedicineLayout}>
                <SectionHeader home title={medicineSectionTitle} />
                <TopSellingListSkeleton />
              </View>
            ) : null}

            {medicineProducts?.length > 0 && (
              <View style={styles.homeSection} onLayout={onShopMedicineLayout}>
                <SectionHeader
                  home
                  title={medicineSectionTitle}
                  actionText={medicineProducts.length > 1 ? 'View All' : ''}
                  onPress={handleViewAllMedicines}
                />
                <TopSellingList
                  data={medicineProducts}
                  navigation={props.navigation}
                  setProductData={setMedicineProducts}
                  nested
                  home
                  clickSource="home_medicines"
                />
              </View>
            )}

            {loadingProducts && !(storeProducts?.length > 0) ? (
              <View style={styles.homeSection}>
                <SectionHeader home title={productSectionTitle} />
                <TopSellingListSkeleton />
              </View>
            ) : null}

            {storeProducts?.length > 0 && (
              <View style={styles.homeSection}>
                <SectionHeader
                  home
                  title={productSectionTitle}
                  actionText={storeProducts.length > 1 ? 'View All' : ''}
                  onPress={handleViewAllProducts}
                />
                <TopSellingList
                  data={storeProducts}
                  navigation={props.navigation}
                  setProductData={setStoreProducts}
                  nested
                  home
                  clickSource="home_products"
                />
              </View>
            )}

            <ProductDiscoverySection
              section="featured"
              navigation={props.navigation}
              home
              onViewAllPress={() =>
                props.navigation.navigate('ProductSection', {
                  section: 'featured',
                  title: 'Featured Products',
                })
              }
            />
            <ProductDiscoverySection
              section="trending"
              navigation={props.navigation}
              home
              onViewAllPress={() =>
                props.navigation.navigate('ProductSection', {
                  section: 'trending',
                  title: 'Trending Now',
                })
              }
            />
            <ProductDiscoverySection
              section="recently_viewed"
              navigation={props.navigation}
              home
              onViewAllPress={() =>
                props.navigation.navigate('ProductSection', {
                  section: 'recently_viewed',
                  title: 'Recently Viewed',
                })
              }
            />

            {dietProducts?.length > 0 ? (
              <View style={styles.homeSection}>
                <SectionHeader
                  home
                  title={dietSectionTitle}
                  actionText={'View All'}
                  onPress={() =>
                    props.navigation.navigate('DietScreen', {
                      listType: 'all',
                      viewAll: true,
                    })
                  }
                />
                <SuggestedCard
                  data={dietProducts}
                  navigation={props.navigation}
                  home
                />
              </View>
            ) : null}

            {(YogaSession?.length ?? 0) > 0 && (
              <View style={styles.homeSection}>
                <SectionHeader
                  home
                  title={yogaSectionTitle}
                  actionText={(YogaSession?.length ?? 0) > 1 ? 'View All' : ''}
                  onPress={() =>
                    props.navigation.navigate('YogaScreen', { viewAll: true })
                  }
                />
                <SuggestedCard
                  data={Array.isArray(YogaSession) ? YogaSession : []}
                  navigation={props.navigation}
                  home
                />
              </View>
            )}



            {/* <View style={styles.homeSection}>
              <SectionHeader
                home
                title="Lab"
                actionText="View All"
                onPress={() => {
                  const stackNav =
                    props.navigation.getParent?.() || props.navigation;
                  stackNav.navigate('OrangeLabScreen');
                }}
              />
              <OrangeLabHomeSection
                onPressBanner={() => {
                  const stackNav =
                    props.navigation.getParent?.() || props.navigation;
                  stackNav.navigate('OrangeLabScreen');
                }}
                onPressTest={() => {
                  const stackNav =
                    props.navigation.getParent?.() || props.navigation;
                  stackNav.navigate('OrangeLabScreen');
                }}
              />
            </View> */}

            <View style={styles.homeSection}>
              {/* <SectionHeader home title="Panchakarma" actionText="View All" />
              <PanchakarmaSection /> */}
              <AyurmuniCloseCard variant="tiles" />
              <AyurmuniBrandShade showcase />
            </View>
          </View>
        )}
      />

      <Modal
        transparent
        visible={
          !!customerData &&
          !loadingCustomer &&
          showPrakritiModal &&
          activeHomeModal === 'prakriti' &&
          shopMedicineReached &&
          !isLocationPromptVisible
        }
        animationType="fade"
        onRequestClose={closePrakritiModal}
      >
        <View style={styles.overlay}>
          <View style={styles.modalContainer}>

            <View style={styles.iconBox}>
              <Image
                source={Images.FinalLogo}
                style={{ width: 32, height: 32 }}
              />
            </View>

            <Text style={styles.title}>
              Complete Your Prakriti Assessment
            </Text>

            <Text style={styles.description}>
              Your Prakriti profile is pending.
              Complete it now to get personalized
              health insights and recommendations.
            </Text>

            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={styles.noButton}
                onPress={closePrakritiModal}
              >
                <Text style={styles.noText}>
                  Later
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.yesButton}
                onPress={async () => {
                  closePrakritiModal();
                  if (
                    !(await requireAuth(
                      'Complete your profile to start prakriti assessment',
                    ))
                  ) {
                    return;
                  }
                  props.navigation.navigate('PatientFAQ', { allowBack: false });
                }}
              >
                <Text style={styles.yesText}>
                  Complete Now
                </Text>
              </TouchableOpacity>
            </View>

          </View>
        </View>
      </Modal>
    </SafeAreaView>

  );
};

const styles = StyleSheet.create({
  shellContent: {
    flex: 1,
    paddingTop: 0,
  },

  container: {
    flex: 1,

    // backgroundColor: '#F4F1EA',
    backgroundColor: Colors.background,
  },
  list: {
    flex: 1,
    paddingHorizontal: SCREEN_PADDING_H,
  },
  sections: {
    alignSelf: 'stretch',
    gap: HOME_SECTION_GAP,
    paddingTop: 0,
    paddingBottom: 8,
  },
  bannerSection: {
    width: SCREEN.width,
    marginLeft: -SCREEN_PADDING_H,
    alignSelf: 'flex-start',
    overflow: 'hidden',
    borderRadius: 0,
    marginTop: 0,
    // Sit Health Concerns directly under the banner. Banner size stays the same.
    marginBottom: -HOME_SECTION_GAP,
  },
  homeSection: {
    width: '100%',
    // marginTop: 2,
  },
  horizontalList: HORIZONTAL_SCROLL_CONTENT,
  comingSoonGroup: {
    gap: 8,
  },
  comingSoonStrip: {
    backgroundColor: '#F3F7F5',
    borderRadius: 12,
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D7E8E1',
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },

  comingSoonStripTitle: {
    fontSize: 12,
    color: '#0F766E',
    fontFamily: Fonts.PoppinsSemiBold,
    marginBottom: 8,
    textAlign: 'center',
    width: '100%',
    includeFontPadding: false,
  },
  comingSoonChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  comingSoonChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E8F0',
    borderRadius: 999,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 6,
    maxWidth: '100%',
  },
  comingSoonChipIcon: {
    fontSize: 13,
  },
  comingSoonChipText: {
    fontSize: 12,
    color: '#334155',
    fontFamily: Fonts.PoppinsMedium,
    maxWidth: 110,
    includeFontPadding: false,
  },
  comingSoonChipBadge: {
    backgroundColor: '#ECFDF5',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  comingSoonChipBadgeText: {
    fontSize: 10,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  appointmentLoadMore: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    minWidth: 48,
  },
  headerShell: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: Colors.headerBackground,
    // No bottom hairline — it showed as a dark strip above the banner
    borderBottomWidth: 0,
    overflow: 'visible',
    justifyContent: 'flex-start',
  },
  categoryDock: {
    width: '100%',
    alignSelf: 'stretch',
    marginTop: Platform.OS === 'ios' ? 0 : HOME_HEADER_SEARCH_GAP,
    paddingBottom: 0,
    marginBottom: 0,
    overflow: 'visible',
  },
  categoryDockReady: {
    minHeight: HOME_CATEGORY_ROW_HEIGHT,
    overflow: 'visible',
  },
  searchDock: {
    width: '100%',
    // Animated search style owns vertical gaps — avoid double margin strip
    marginTop: 0,
    marginBottom: 0,
  },
  homeSearchBar: {
    height: 44,
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8E6',
    borderWidth: 1,
    borderRadius: 12,
  },
  containerprakriti: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  cardWrapper: {
    width: '48%',
    marginBottom: 12,
  },
  header: {

    // paddingHorizontal: 20,
    paddingBottom: 10,
    paddingVertical: 5,

  },
  headerprofile: {
    // paddingHorizontal: 10,

  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
    marginBottom: 15,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  locationText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '500',
  },
  profileheader: {
    backgroundColor: '#fff',
    borderRadius: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    width: 40
  },
  sublocationText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '400',
  },
  askMuniButton: {

    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  askMuniText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginRight: 5,
  },
  askMuniIcon: {
    fontSize: 20,
  },

  advisorCard: {
    padding: 15,
    paddingHorizontal: 16,
    alignSelf: 'stretch',
    flexDirection: 'row',
  },

  advisorIcon: {
    width: '34%',
    maxWidth: '40%',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
  },
  advisorContent: {
    flex: 1,
    minWidth: 0,
    marginLeft: 12,
  },

  advisorTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    marginBottom: 5,
  },
  advisorSubtitle: {
    marginTop: 5,
    color: '#FFFFFF',
    fontSize: 12,
    opacity: 0.9,
    marginBottom: 10,
    lineHeight: 16,
  },

  askNowContainer: {
    position: 'absolute',
    bottom: -20,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 10,
  },
  askNowButton: {
    paddingHorizontal: 25,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
  },

  content: {
    flex: 1,
    // paddingHorizontal: 14,
    paddingBottom: 50,
    backgroundColor: '#F5F5F5',
  },

  takeChargeSection: {
    paddingHorizontal: 20,
    paddingVertical: 10,
  },

  //modal 
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  modalContainer: {
    width: "100%",
    backgroundColor: Colors.white,
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
  },

  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#ECFDF3",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },

  title: {
    fontSize: 18,
    color: "#111827",
    textAlign: "center",
    fontFamily: Fonts.PoppinsSemiBold,
  },

  description: {
    marginTop: 8,
    fontSize: 13,
    color: "#667085",
    textAlign: "center",
    fontFamily: Fonts.PoppinsRegular,
    lineHeight: 22,
  },

  buttonRow: {
    flexDirection: "row",
    marginTop: 22,
    width: "100%",
  },

  noButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderColor,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },

  yesButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.primaryColor,
    justifyContent: "center",
    alignItems: "center",
  },

  noText: {
    color: "#344054",
    fontFamily: Fonts.PoppinsMedium,
  },

  yesText: {
    color: Colors.white,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  guestApptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  guestApptIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#E8F3F1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  guestApptText: {
    flex: 1,
  },
  guestApptTitle: {
    fontSize: 14,
    fontFamily: Fonts.PoppinsSemiBold,
    color: '#0F172A',
  },
  guestApptSub: {
    fontSize: 12,
    fontFamily: Fonts.PoppinsRegular,
    color: '#64748B',
    marginTop: 2,
  },
  comingSoonCard: {
    backgroundColor: '#F8FCF6',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D8E8D4',
  },
  iconContainer: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#E8F5E9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  icon: {
    fontSize: 20,
  },
  comingSoonTextWrap: {
    flex: 1,
  },
  comingSoonTitle: {
    fontSize: 14,
    fontFamily: Fonts.PoppinsSemiBold,
    color: Colors.primaryColor,
    marginBottom: 2,
  },
  comingSoonSubtitle: {
    fontSize: 11.5,
    color: '#6B7280',
    lineHeight: 15,
    fontFamily: Fonts.PoppinsRegular,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.primaryColor,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
    marginTop: 6,
  },
  badgeText: {
    color: '#fff',
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 10,
  },

});

export default HomePage;