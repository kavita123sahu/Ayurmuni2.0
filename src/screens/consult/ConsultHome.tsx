import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  View,
  Text,
  StatusBar,
  FlatList,
  RefreshControl,
  StyleSheet,
  Dimensions,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';

import Header from '../../components/Header';
import { ExpandableSearch } from '../../components/SearchBar';
import SectionHeader from '../../components/SectionHeader';
import RecentDoctors from '../../components/RecentDoctors';
import CategoryList from '../../components/CategoryList';
import TopDoctorsCard from '../home/TopDoctorsCard';
import ProductCard from '../../components/ProductCard';
import {
  DoctorCardSkeleton,
  HomeCategorySkeleton,
  TopDoctorsCardSkeleton,
  ProductGridSkeleton,
} from '../../simmerScreen/ShimmerHook';
import { RootStackParamList } from '../../../type';
import { Colors } from '../../common/Colors';
import { SCREEN_THEME } from '../../constants/screenTheme';
import { Fonts } from '../../common/Fonts';
import { useAllDoctors, useConsultData } from '../../hooks/useConsultData';
import Detailimages from '../../components/Detailimages';
import { useBanners } from '../../hooks/useBanners';
import OrangeLabHomeSection from '../../components/home/OrangeLabHomeSection';
import PackagePlansSection from '../../components/packages/PackagePlansSection';
import { getScreenBottomPadding, HORIZONTAL_SCROLL_CONTENT } from '../../constants/layout';
import { RecentConsultHistory } from '../../services/ConsultServce';
import { useDebounce } from '../../hooks/useDebaunce';
import { matchesSearch } from '../../utils/searchUtils';
import { buildAppointmentDetailsParams, getConsultationScheduleLabels } from '../../utils/appointmentUtils';
import { getScreenPaddingH, SPACING } from '../../constants/responsive';
import {
  navigateToCategoryProducts,
  navigateToProductDetails,
  navigateToSearchScreen,
} from '../../navigation/productNavigation';
import { useCategoryProducts } from '../../hooks/useCategoryProducts';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { syncCartQuantity } from '../../store/slices/cartSlice';
import {
  toggleWishlistItem,
  useWishlistSync,
} from '../../hooks/useWishlistSync';
import { showSuccessToast } from '../../config/Key';
import { requireAuth } from '../../services/guestAuth';
import {
  getAddQtyBlockMessage,
} from '../../utils/productStockUtils';
import { canAddProductWithoutPrescription } from '../../utils/prescriptionUtils';
import { useHomeData } from '../../hooks/UseHomeData';
import { getServiceCategoryId } from '../../utils/serviceCategoryUtils';
import AyurmuniBrandShade from '../../components/AyurmuniBrandShade';
import { goBackToHomeTab } from '../../navigation/navigationUtils';
import { isDietitian, isGeneralConsultationDoctor } from '../../utils/doctorUtils';
import DiseaseSelectionModal from '../../components/DiseaseSelectionModal';
import { useHealthProfilePrompt } from '../../hooks/useHealthProfilePrompt';

const GRID_GAP = 10;
const PRODUCT_PAGE = 6;

type NavigationProp =
  NativeStackNavigationProp<
    RootStackParamList
  >;

const ConsultHome = () => {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const screenPad = getScreenPaddingH(windowWidth);
  const cardW = (windowWidth - screenPad * 2 - GRID_GAP) / 2;
  const listBottomPad = getScreenBottomPadding(insets);
  const { categories: dashboardCategories } = useHomeData();
  const consultCategoryId = useMemo(
    () => getServiceCategoryId(dashboardCategories, 'consult'),
    [dashboardCategories],
  );
  const { images: bannerImages } = useBanners('consult', consultCategoryId);

  const navigation =
    useNavigation<NavigationProp>();

  const {
    loading,
    refreshing,
    categories,
    topDoctors,
    onRefresh,
  } = useConsultData({ fetchDoctors: true, fetchCategories: true });
  const {
    loading: generalConsultLoading,
    doctorData: generalConsultDoctors,
    refresh: refreshGeneralConsultDoctors,
  } = useAllDoctors({
    is_general_consultation: true,
    page: 1,
    page_size: 6,
  });
  const healthProfile = useHealthProfilePrompt(onRefresh);

  const dispatch = useAppDispatch();
  const variantQuantities = useAppSelector(s => s.cart.variantQuantities);
  const addingVariantId = useAppSelector(s => s.cart.addingVariantId);

  const [history, setHistory] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [searchExpanded, setSearchExpanded] = useState(false);
  const debouncedSearch = useDebounce(search, 400);
  const [recentLoading, setRecentLoading] = useState(false);

  const productFilter = useMemo(() => {
    const q = debouncedSearch.trim();
    return q ? { search: q } : {};
  }, [debouncedSearch]);

  const {
    products: productList,
    setProducts: setProductList,
    loading: productsLoading,
    loadingMore: productsLoadingMore,
    refresh: refreshProducts,
    loadMore: loadMoreProducts,
  } = useCategoryProducts(productFilter, [], {
    enabled: true,
    pageSize: PRODUCT_PAGE,
  });

  const filteredHistory = useMemo(() => {
    const q = debouncedSearch.trim();
    if (!q) return history;
    return history.filter((item: any) =>
      matchesSearch(
        q,
        item?.doctor?.doctor_name,
        item?.concern,
        item?.status,
      ),
    );
  }, [history, debouncedSearch]);

  const filteredTopDoctors = useMemo(() => {
    const q = debouncedSearch.trim();
    if (!q) return topDoctors;
    return topDoctors.filter((doctor: any) =>
      matchesSearch(
        q,
        doctor?.full_name,
        doctor?.qualification,
        doctor?.specialization_name,
      ),
    );
  }, [topDoctors, debouncedSearch]);

  const filteredGeneralConsultDoctors = useMemo(() => {
    const list = generalConsultDoctors || [];
    const anyFlagged = list.some(
      (doctor: any) =>
        doctor?.is_general_consultation !== undefined ||
        doctor?.doctor?.is_general_consultation !== undefined,
    );
    const generalOnly = anyFlagged
      ? list.filter(isGeneralConsultationDoctor)
      : list;
    const q = debouncedSearch.trim();
    if (!q) return generalOnly;
    return generalOnly.filter((doctor: any) =>
      matchesSearch(
        q,
        doctor?.full_name,
        doctor?.qualification,
        doctor?.specialization_name,
      ),
    );
  }, [generalConsultDoctors, debouncedSearch]);

  const handleCartUpdate = useCallback(
    async (item: any, newQty: number) => {
      if (!(await requireAuth('Please log in to add items to cart'))) return;
      const variantId = String(item?.variant_id);
      if (!variantId) return;
      const stockMsg = getAddQtyBlockMessage(item, newQty);
      if (stockMsg) {
        showSuccessToast(stockMsg, 'error');
        return;
      }
      const currentQty = Number(variantQuantities[variantId] ?? 0);
      if (newQty > currentQty && !canAddProductWithoutPrescription(item)) {
        return;
      }
      const result = await dispatch(
        syncCartQuantity({
          variantId,
          quantity: newQty,
          currentQuantity: currentQty,
          prescriptionRequired: item?.prescription_required,
          clickSource: 'consult_home',
        }),
      );
      if (syncCartQuantity.rejected.match(result)) {
        showSuccessToast(
          (result.payload as string) || 'Failed to update cart',
          'error',
        );
      }
    },
    [dispatch, variantQuantities],
  );
  const handleSearchPress = useCallback(() => {
    navigateToSearchScreen(navigation);
  }, [navigation]);

  useWishlistSync(setProductList);

  const handleWishlist = useCallback(async (item: any) => {
    await toggleWishlistItem(item);
  }, []);

  const renderProduct = useCallback(
    ({ item }: { item: any }) => {
      const variantId = String(item?.variant_id);
      const cartQty = variantQuantities[variantId] ?? 0;
      return (
        <View style={styles.productCardWrap}>
          <ProductCard
            item={item}
            variant="grid"
            gridWidth={cardW}
            cartQty={cartQty}
            isAdding={addingVariantId === variantId}
            onPress={() =>
              navigateToProductDetails(navigation, item.variant_id)
            }
            onAdd={() => handleCartUpdate(item, cartQty + 1)}
            onIncrement={() => handleCartUpdate(item, cartQty + 1)}
            onDecrement={() => handleCartUpdate(item, Math.max(0, cartQty - 1))}
            onWishlist={() => handleWishlist(item)}
          />
        </View>
      );
    },
    [
      variantQuantities,
      addingVariantId,
      cardW,
      navigation,
      handleCartUpdate,
      handleWishlist,
    ],
  );

  const fetchConsultHistory =
    useCallback(
      async (
        payload: object,
      ) => {

        try {

          setRecentLoading(true);

          const response =
            await RecentConsultHistory();

          console.log(
            'CONSULTHISTORY => ',
            response?.data?.results,
          );
          setHistory((response?.data?.results || []).slice(0, 3));

        } catch (error) {

          console.log(
            'CONSULT HISTORY ERROR => ',
            error,
          );

        } finally {

          setRecentLoading(false);
        }
      },

      [],
    );

  useEffect(() => {
    fetchConsultHistory({});
  }, [fetchConsultHistory]);

  const openDoctorSlot = useCallback(
    (item: any) => {
      navigation.navigate('DoctorSlot', {
        doctorDetails: {
          ...item.doctor,
          id: item.doctor?.doctor_id,
          is_favorite: (item.doctor as any)?.is_favorite,
          total_patients: (item.doctor as any)?.total_patients,
          full_name: item.doctor?.doctor_name,
          profile_image: item.doctor?.doctor_image,
          designation: (item.doctor as any)?.qualification,
        },
      });
    },
    [navigation],
  );

  const renderRecentDoctor =
    useCallback(
      ({ item }: any) => {
        const consultationId =
          item?.consultation_id || item?.appointment_id || item?.id;
        const schedule = getConsultationScheduleLabels(item);
        const cardWidth = Math.min(
          210,
          Math.round(Dimensions.get('window').width * 0.58),
        );

        return (
          <RecentDoctors
            variant="compact"
            cardWidth={cardWidth}
            image={{
              uri: item?.doctor?.doctor_image,
            }}
            name={item?.doctor?.doctor_name}
            isDietitian={isDietitian(item)}
            speciality={
              item?.doctor?.doctor_designation ||
              item?.doctor?.qualification ||
              item?.doctor?.doctor_specialization ||
              ''
            }
            day={schedule.dayLabel || schedule.weekday}
            date={schedule.dateLabel}
            time={schedule.timeLabel}
            status={schedule.status}
            onPressReceipt={
              consultationId
                ? () =>
                  navigation.navigate('MedicalReceipt', {
                    consultationId,
                  })
                : undefined
            }
            onPress={() =>
              navigation.navigate(
                'AppointmentDetails',
                buildAppointmentDetailsParams(item),
              )
            }
            onPressReschedule={() => openDoctorSlot(item)}
            onPressBookAgain={() => openDoctorSlot(item)}
          />
        );
      },
      [navigation, openDoctorSlot],
    );

  return (
    <SafeAreaView
      style={[styles.container, { paddingHorizontal: screenPad }]}>

      <StatusBar
        barStyle={SCREEN_THEME.statusBarStyle}
        backgroundColor={SCREEN_THEME.statusBarBackground}
      />

      {/* HEADER */}

      <Header
        title="Doctor Consultation"
        subtitle="Find the best doctor"
        onBack={() => goBackToHomeTab(navigation)}
        onSearchPress={handleSearchPress}
      />

      <FlatList
        data={[]}
        keyExtractor={() => 'consult-home'}
        renderItem={() => null}
        showsVerticalScrollIndicator={false}
        onEndReached={loadMoreProducts}
        onEndReachedThreshold={0.35}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void import('../../utils/forceRefresh').then(({ bumpGlobalRefresh }) => {
                bumpGlobalRefresh();
              });
              onRefresh();
              refreshProducts();
              fetchConsultHistory({});
              refreshGeneralConsultDoctors();
            }}
            colors={[Colors.primaryColor]}
          />
        }

        ListHeaderComponent={
          <>

            <ExpandableSearch
              value={search}
              onChangeText={setSearch}
              placeholder="Search doctors, concerns..."
              showTrigger={false}
              expanded={searchExpanded}
              onExpandedChange={setSearchExpanded}
            />

            {bannerImages.length > 0 ? (
              <View
                style={{
                  marginBottom: 8,
                  marginHorizontal: Platform.OS === 'ios' ? 0 : -screenPad,
                  alignSelf: 'stretch',
                  overflow: 'hidden',
                }}
              >
                <Detailimages
                  images={bannerImages}
                  DynamicResize="cover"
                  autoSlide
                  embedded
                  mode="banner"
                  enablePreview={false}
                />
              </View>
            ) : null}

            {(filteredHistory?.length ?? 0) > 0 && (
              <>
                <SectionHeader
                  title="Recent Consultations"
                  actionText="View History"
                  onPress={() => navigation.navigate('ConsultHistory')}
                />
                <FlatList
                  data={filteredHistory}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  nestedScrollEnabled
                  keyExtractor={(item, index) =>
                    String(
                      item?.consultation_id ??
                      item?.appointment_id ??
                      item?.id ??
                      `consult-${index}`,
                    )
                  }
                  renderItem={renderRecentDoctor}
                  contentContainerStyle={HORIZONTAL_SCROLL_CONTENT}
                  ItemSeparatorComponent={() => <View style={{ width: 8 }} />}
                />
              </>
            )}

          </>
        }
        ListEmptyComponent={() => null}

        ListFooterComponent={
          loading ? (
            <>
              <HomeCategorySkeleton />
              <TopDoctorsCardSkeleton count={6} />
              <SectionHeader title="Suggested Products" />
              <ProductGridSkeleton
                cardWidth={cardW}
                gap={GRID_GAP}
                count={4}
              />
              <View style={{ height: 40 }} />
            </>
          ) : (
            <>
              {categories?.length > 0 && (
                <>
                  <SectionHeader title="Consult by Concern" />
                  <CategoryList
                    data={categories}
                    navigation={navigation}
                    doctor
                  />
                </>
              )}

              <SectionHeader
                title="General Consultation"
                actionText="View All"
                onPress={() => navigation.navigate('generalconsultationScreen')}
              />
              {generalConsultLoading && filteredGeneralConsultDoctors.length === 0 ? (
                <TopDoctorsCardSkeleton count={4} />
              ) : filteredGeneralConsultDoctors.length > 0 ? (
                <TopDoctorsCard
                  data={filteredGeneralConsultDoctors}
                  navigation={navigation}
                  layout="grid"
                  limit={4}
                />
              ) : null}

              {/* <SectionHeader
                title="Health Lab"
                actionText="View All"
                onPress={() => navigation.navigate('OrangeLabScreen')}
              />
              <OrangeLabHomeSection
                onPressBanner={() => navigation.navigate('OrangeLabScreen')}
                onPressTest={() => navigation.navigate('OrangeLabScreen')}
              /> */}

              {filteredTopDoctors?.length > 0 && (
                <>
                  <SectionHeader
                    title="Top Doctors"
                    actionText="View All"
                    onPress={() => navigation.navigate('AllDoctors')}
                  />

                  <TopDoctorsCard
                    data={filteredTopDoctors}
                    navigation={navigation}
                    layout="grid"
                    limit={6}
                  />
                </>
              )}

              <PackagePlansSection navigation={navigation} />

              {(productList.length > 0 || productsLoading) && (
                <>
                  <SectionHeader
                    title="Suggested Products"
                    actionText={productList.length > 0 ? 'View All' : undefined}
                    onPress={
                      productList.length > 0
                        ? () =>
                          navigateToCategoryProducts(navigation, {
                            categoryMode: 'product',
                            categoryName: 'All Products',
                          })
                        : undefined
                    }
                  />
                  {productsLoading && productList.length === 0 ? (
                    <ProductGridSkeleton
                      cardWidth={cardW}
                      gap={GRID_GAP}
                      count={4}
                    />
                  ) : (
                    <FlatList
                      data={productList}
                      keyExtractor={(item, i) =>
                        String(item.variant_id || i)
                      }
                      numColumns={2}
                      scrollEnabled={false}
                      renderItem={renderProduct}
                      columnWrapperStyle={styles.productColumn}
                      ListFooterComponent={
                        productsLoadingMore ? (
                          <ProductGridSkeleton
                            cardWidth={cardW}
                            gap={GRID_GAP}
                            count={2}
                          />
                        ) : null
                      }
                    />
                  )}
                </>
              )}

              {!productList.length && !productsLoading ? (
                <AyurmuniBrandShade compact />
              ) : null}
            </>
          )
        }

        contentContainerStyle={[styles.content, { paddingBottom: listBottomPad }]}
      />

      <DiseaseSelectionModal
        visible={healthProfile.visible}
        serviceCategoryId={healthProfile.serviceCategoryId}
        onClose={() => healthProfile.onDone(false)}
        onDone={healthProfile.onDone}
      />

    </SafeAreaView>
  );
};

export default memo(
  ConsultHome,
);

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: SCREEN_THEME.screenBackground,
    paddingHorizontal: 0,
  },

  content: {
    paddingBottom: SPACING.lg,
  },

  productColumn: {
    justifyContent: 'space-between',
    gap: GRID_GAP,
  },
  productCardWrap: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '48%',
    marginBottom: GRID_GAP,
  },
  emptyProducts: {
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 8,
    fontSize: 13,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
  },

  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor:
      '#FDFDFB',
  },

});