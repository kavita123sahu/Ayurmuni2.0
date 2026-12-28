import React, { useCallback, useMemo } from 'react';
import {
  FlatList,
  StatusBar,
  StyleSheet,
  View,
  Text,
  RefreshControl,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Header from '../../components/Header';
import RecentProductsList from '../../components/RecentProductsList';
import CategoryList from '../../components/CategoryList';
import SectionHeader from '../../components/SectionHeader';
import BrandList from '../../components/BrandList';
import ProductCard from '../../components/ProductCard';
import { useNavigation } from '@react-navigation/native';
import { Colors } from '../../common/Colors';
import { SCREEN_THEME } from '../../constants/screenTheme';
import { useHomeData } from '../../hooks/UseHomeData';
import { useOrders } from '../../hooks/useOrders';
import {
  SCREEN,
  SCREEN_PADDING_H,
  getScreenBottomPadding,
} from '../../constants/layout';
import { RootStackParamList } from '../../../type';
import { TablerIconName } from '../../components/TablerIcon';
import { Images } from '../../common/Images';
import { Fonts } from '../../common/Fonts';
import { safeGoBack } from '../../navigation/navigationUtils';
import {
  navigateToSearchScreen,
  navigateToCategoryProducts,
  navigateToProductDetails,
} from '../../navigation/productNavigation';
import { useBrands } from '../../hooks/useBrands';
import { useHealthConcernCategories } from '../../hooks/useHealthConcernCategories';
import { mapBrandItem } from '../../utils/orderUtils';
import { useCategoryProducts } from '../../hooks/useCategoryProducts';
import { getServiceCategoryId } from '../../utils/serviceCategoryUtils';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { syncCartQuantity } from '../../store/slices/cartSlice';
import {
  toggleWishlistItem,
  useWishlistSync,
} from '../../hooks/useWishlistSync';
import { showSuccessToast } from '../../config/Key';
import { requireAuth } from '../../services/guestAuth';
import Detailimages from '../../components/Detailimages';
import { useBanners } from '../../hooks/useBanners';
import {
  ProductGridSkeleton,
  MedicineScreenSkeleton,
  CategoryRowSkeleton,
  HorizontalChipSkeleton,
} from '../../simmerScreen/ShimmerHook';
import { getAddQtyBlockMessage } from '../../utils/productStockUtils';
import AyurmuniCloseCard from '../../components/AyurmuniCloseCard';
import { canAddProductWithoutPrescription } from '../../utils/prescriptionUtils';

const H_PAD = SCREEN_PADDING_H;
const GRID_GAP = 10;
const GRID_CARD_WIDTH =
  (SCREEN.width - H_PAD * 2 - GRID_GAP) / 2;

type ActionItem = {
  id: string;
  title: string;
  subtitle: string;
  iconName: TablerIconName;
  screen: keyof RootStackParamList;
};

const MedicineScreen = (props: any) => {
  const navigation = useNavigation<any>();
  const stackNav = navigation.getParent?.() || navigation;
  const insets = useSafeAreaInsets();
  const bottomPadding = getScreenBottomPadding(insets);
  const dispatch = useAppDispatch();
  const variantQuantities = useAppSelector(s => s.cart.variantQuantities);
  const addingVariantId = useAppSelector(s => s.cart.addingVariantId);
  const {
    categories: dashboardCategories,
    medicineProducts,
    loading: homeLoading,
    refreshHomeData,
  } = useHomeData();

  const medicineCategoryId = useMemo(
    () => getServiceCategoryId(dashboardCategories, 'medicine'),
    [dashboardCategories],
  );
  const { images: bannerImages } = useBanners('medicine', medicineCategoryId);

  const productFilter = useMemo(
    () =>
      medicineCategoryId
        ? { service_category_id: medicineCategoryId }
        : {},
    [medicineCategoryId],
  );

  const {
    products,
    setProducts,
    loading,
    loadingMore,
    hasMore,
    refreshing,
    refresh,
    loadMore,
  } = useCategoryProducts(productFilter, medicineProducts, {
    enabled: !homeLoading,
  });

  const {
    categories: healthConcerns,
    loading: healthConcernsLoading,
    refresh: refreshHealthConcerns,
  } = useHealthConcernCategories(medicineCategoryId);

  const { brands, refresh: refreshBrands } = useBrands();
  const { recentProducts, loading: ordersLoading, refresh: refreshOrders } =
    useOrders({ pageSize: 5, buyAgain: true });

  const brandListData = useMemo(
    () =>
      (Array.isArray(brands) ? brands : []).map((brand: any) => {
        const mapped = mapBrandItem(brand);
        return {
          ...mapped,
          onPress: () => {
            if (!mapped.id) return;
            navigateToCategoryProducts(navigation, {
              categoryMode: 'both',
              brandOnly: true,
              brand_name_id: mapped.id,
              brandId: mapped.id,
            });
          },
        };
      }),
    [brands, navigation],
  );

  const handleSearchPress = useCallback(() => {
    // Global search — all products + medicines, not medicine-scoped
    navigateToSearchScreen(navigation);
  }, [navigation]);

  const handleViewOrderHistory = useCallback(() => {
    navigation.navigate('OrderHistory');
  }, [navigation]);

  const onRefresh = useCallback(async () => {
    const { bumpGlobalRefresh } = await import('../../utils/forceRefresh');
    bumpGlobalRefresh();
    await Promise.all([
      refreshHomeData(),
      refresh(),
      refreshOrders(),
      refreshBrands(),
      refreshHealthConcerns(),
    ]);
  }, [
    refreshHomeData,
    refresh,
    refreshOrders,
    refreshBrands,
    refreshHealthConcerns,
  ]);

  const actionItems: ActionItem[] = useMemo(
    () => [
      {
        id: '1',
        title: 'Order with Prescription',
        subtitle: 'Upload & Get Verified',
        iconName: 'upload',
        screen: 'Prescription',
      },
      {
        id: '2',
        title: 'Search & Buy Online',
        subtitle: 'Browse 50k+ Products',
        iconName: 'search',
        screen: 'SearchScreen',
      },
    ],
    [],
  );



  const safeHealthConcerns = Array.isArray(healthConcerns) ? healthConcerns : [];

  const handleActionPress = useCallback(
    (item: { screen?: keyof RootStackParamList }) => {
      if (!item?.screen) return;
      stackNav.navigate(item.screen as any);
    },
    [stackNav],
  );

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
          clickSource: 'medicines',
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

  useWishlistSync(setProducts);

  const handleWishlist = useCallback(async (item: any) => {
    await toggleWishlistItem(item);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: any }) => {
      const variantId = String(item?.variant_id);
      const cartQty = variantQuantities[variantId] ?? 0;
      return (
        <View style={styles.cardWrap}>
          <ProductCard
            item={item}
            variant="grid"
            gridWidth={GRID_CARD_WIDTH}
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
      navigation,
      handleCartUpdate,
      handleWishlist,
    ],
  );

  const ListHeader = useCallback(
    () => (
      <View>
        {bannerImages.length > 0 ? (
          <View style={styles.bannerWrap}>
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

        <View style={styles.sectionPad}>
          {(ordersLoading || recentProducts.length > 0) && (
            <>
              <SectionHeader
                title="Recent Orders"
                actionText="View History"
                onPress={handleViewOrderHistory}
              />
              {ordersLoading && recentProducts.length === 0 ? (
                <HorizontalChipSkeleton count={4} width={100} height={72} />
              ) : (
                <RecentProductsList
                  data={recentProducts}
                  navigation={navigation}
                />
              )}
            </>
          )}

          {healthConcernsLoading && safeHealthConcerns.length === 0 ? (
            <>
              <SectionHeader title="Shop by Concern" />
              <CategoryRowSkeleton />
            </>
          ) : safeHealthConcerns.length > 0 ? (
            <>
              <SectionHeader
                title="Shop by Concern"
                actionText={safeHealthConcerns.length > 1 ? 'View All' : ''}
                onPress={() =>
                  navigateToCategoryProducts(navigation, {
                    categoryMode: 'health',
                    categoryName: 'Shop by Concern',
                    serviceCategoryId: medicineCategoryId || undefined,
                  })
                }
              />

              <CategoryList
                data={safeHealthConcerns}
                navigation={navigation}
                mode="health"
                variant="concern"
                serviceCategoryId={medicineCategoryId || undefined}
              />
            </>
          ) : null}

          {brandListData.length > 0 ? (
            <>
              <SectionHeader
                title="Trusted Brands"
                actionText="View All"
                onPress={() =>
                  navigateToCategoryProducts(navigation, {
                    categoryMode: 'both',
                    categoryName: 'Trusted Brands',
                  })
                }
              />
              <BrandList data={brandListData} />
            </>
          ) : null}


           <View style={styles.homeSection} >  
            <SectionHeader
              title="All Medicines"
              actionText="View All"
              onPress={() =>
                navigateToCategoryProducts(navigation, {
                  categoryMode: 'health',
                  categoryName: 'Shop by Concern',
                  serviceCategoryId: medicineCategoryId || undefined,
                })
              }
            />
          </View>
        </View>
      </View>
    ),
    [
      ordersLoading,
      recentProducts,
      handleViewOrderHistory,
      navigation,
      healthConcernsLoading,
      safeHealthConcerns,
      brandListData,
      bannerImages,
      medicineCategoryId,
    ],
  );

  const showInitialSkeleton = loading && products.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar
        barStyle={SCREEN_THEME.statusBarStyle}
        backgroundColor={SCREEN_THEME.statusBarBackground}
      />

      <View style={styles.headerPad}>
        <Header
          title="Medicine Store"
          backIcon={Images.backIcon}
          onBack={() => safeGoBack(navigation)}
          subtitle="Health & Wellness"
          onSearchPress={handleSearchPress}
          showCart
        />
      </View>

      {showInitialSkeleton ? (
        <View style={styles.sectionPad}>
          <MedicineScreenSkeleton />
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item, i) => String(item.variant_id || i)}
          numColumns={2}
          renderItem={renderItem}
          ListHeaderComponent={ListHeader}
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: bottomPadding },
          ]}
          columnWrapperStyle={styles.columnWrap}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Colors.primaryColor]}
              tintColor={Colors.primaryColor}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.35}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={7}
          ListFooterComponent={
            <View style={styles.footerBlock}>
              {loadingMore ? (
                <View style={styles.footerLoader}>
                  <ProductGridSkeleton
                    cardWidth={GRID_CARD_WIDTH}
                    gap={10}
                    count={2}
                  />
                </View>
              ) : null}
              {products.length > 0 && !hasMore && !loadingMore ? (
                <AyurmuniCloseCard />
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>No medicines available</Text>
          }
        />
      )}
    </SafeAreaView>
  );
};

export default React.memo(MedicineScreen);

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: SCREEN_THEME.screenBackground,
  },
  headerPad: {
    paddingHorizontal: H_PAD,
  },
  sectionPad: {
    paddingHorizontal: H_PAD,
  },
  listContent: {
    paddingTop: 0,
  },
    homeSection: {
    // width: '100%',
    marginTop: 15,
  },
  /** Edge-to-edge — parent FlatList has no horizontal pad, so no negative margin. */
  bannerWrap: {
    width: '100%',
    marginBottom: 10,
    overflow: 'hidden',
    borderRadius: 0,
    alignSelf: 'stretch',
  },
  columnWrap: {
    paddingHorizontal: H_PAD,
    justifyContent: 'space-between',
    gap: GRID_GAP,
  },
  cardWrap: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '48%',
    marginBottom: GRID_GAP,
  },
  footerBlock: {
    paddingHorizontal: H_PAD,
    paddingTop: 8,
  },
  footerLoader: {
    paddingHorizontal: H_PAD,
    paddingVertical: 8,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 24,
    paddingHorizontal: H_PAD,
    fontSize: 14,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
  },
});
