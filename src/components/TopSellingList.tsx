import React, { useCallback, useState } from 'react';
import {
  FlatList,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { Fonts } from '../common/Fonts';
import PromoCard from './PromoCard';
import SectionHeader from './SectionHeader';
import { Colors } from '../common/Colors';
import ProductCard from './ProductCard';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { syncCartQuantity } from '../store/slices/cartSlice';
import { showSuccessToast } from '../config/Key';
import { useScrollHide } from '../context/ScrollHideContext';
import { requireAuth } from '../services/guestAuth';
import { navigateToProductDetails, navigateToSearchScreen } from '../navigation/productNavigation';
import {
  toggleWishlistItem,
  useWishlistSync,
} from '../hooks/useWishlistSync';
import {
  getAddQtyBlockMessage,
} from '../utils/productStockUtils';
import { canAddProductWithoutPrescription } from '../utils/prescriptionUtils';
import { resolveProductImageUri } from '../utils/imageUtils';
import { SCREEN_PADDING_H } from '../constants/layout';

interface Props {
  data: any[];
  isGrid?: boolean;
  fav?: boolean;
  isWishlistScreen?: boolean;
  setProductData: React.Dispatch<React.SetStateAction<any[]>>;
  header?: boolean;
  navigation: any;
  nested?: boolean;
  onExternalScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  home?: boolean;
  onViewAllPress?: () => void;
  edgeScroll?: boolean;
  clickSource?: string;
}

const SPACING = 12;

const TopSellingList: React.FC<Props> = ({
  data,
  fav = true,
  isWishlistScreen = false,
  setProductData,
  isGrid = false,
  header = false,
  navigation,
  nested = false,
  onExternalScroll,
  home = false,
  onViewAllPress,
  edgeScroll = false,
  clickSource,
}) => {
  const dispatch = useAppDispatch();
  const variantQuantities = useAppSelector(state => state.cart.variantQuantities);
  const addingVariantId = useAppSelector(state => state.cart.addingVariantId);
  const { onScroll: hideOnScroll } = useScrollHide();
  const stackNav = navigation?.getParent?.() || navigation;

  const safeData = Array.isArray(data) ? data : [];
  const [showAll, setShowAll] = useState(false);
  const displayData = showAll ? safeData : safeData.slice(0, isGrid ? safeData.length : 6);

  const formattedData =
    isGrid && displayData.length % 2 !== 0
      ? [...displayData, { id: 'empty', empty: true }]
      : displayData;

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      hideOnScroll(e);
      onExternalScroll?.(e);
    },
    [hideOnScroll, onExternalScroll],
  );

  const resolveVariantId = useCallback((item: any) => {
    return (
      item?.variant_id ??
      // item?.variant?.variant_id ??
      // item?.variant?.id ??
      // item?.id ??
      null
    );
  }, []);

  const handleCartUpdate = useCallback(
    async (item: any, newQty: number) => {
      if (!(await requireAuth('Please log in to add items to cart'))) return;
      const variantId = String(resolveVariantId(item) ?? '');
      if (!variantId || variantId === 'undefined' || variantId === 'null') return;

      const stockMsg = getAddQtyBlockMessage(item, newQty);
      if (stockMsg) {
        showSuccessToast(stockMsg, 'error');
        return;
      }

      const currentQty = Number(variantQuantities[variantId] ?? 0);
      if (newQty > currentQty && !canAddProductWithoutPrescription(item)) {
        return;
      }

      // Seed variant image cache so cart/checkout can show cover after add
      resolveProductImageUri(item);

      const result = await dispatch(
        syncCartQuantity({
          variantId,
          quantity: newQty,
          currentQuantity: currentQty,
          prescriptionRequired: item?.prescription_required,
          clickSource:
            clickSource ||
            (isWishlistScreen ? 'wishlist' : home ? 'home' : 'top_selling'),
        }),
      );

      if (syncCartQuantity.rejected.match(result)) {
        showSuccessToast(
          (result.payload as string) || 'Failed to update cart',
          'error',
        );
      }
    },
    [clickSource, dispatch, home, isWishlistScreen, resolveVariantId, variantQuantities],
  );

  useWishlistSync(setProductData, {
    removeWhenUnwishlisted: isWishlistScreen,
  });

  const handleWishlist = useCallback(async (item: any) => {
    await toggleWishlistItem(item);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: any }) => {
      if (item.empty) {
        return <View style={styles.emptyCard} />;
      }

      const variantId = String(resolveVariantId(item) ?? '');
      const cartQty = variantQuantities[variantId] ?? 0;

      return (
        <View
          style={
            isGrid
              ? styles.gridWrap
              : [styles.horizontalWrap, home && styles.horizontalWrapHome]
          }
        >
          <ProductCard
            item={item}
            variant={isGrid ? 'grid' : 'horizontal'}
            fitLowStockNote
            cartQty={cartQty}
            isAdding={addingVariantId === variantId}
            showWishlist={fav}
            onPress={() => {
              const id = resolveVariantId(item);
              if (id == null || id === '') {
                return;
              }
              navigateToProductDetails(navigation, id);
            }}
            onAdd={() => handleCartUpdate(item, cartQty + 1)}
            onIncrement={() => handleCartUpdate(item, cartQty + 1)}
            onDecrement={() => handleCartUpdate(item, Math.max(0, cartQty - 1))}
            onWishlist={() => handleWishlist(item)}
          />
        </View>
      );
    },
    [
      navigation,
      resolveVariantId,
      isGrid,
      fav,
      variantQuantities,
      addingVariantId,
      handleCartUpdate,
      handleWishlist,
      home,
    ],
  );

  const ListHeader = () => (
    <>
      <PromoCard
        title="The Wellness Essentials"
        desc="Discover organic selections, cold-pressed to preserve nature's power."
        tag="CURATED EXCELLENCE"
        showButton={false}
      />
      <SectionHeader
        title="Top Selling Products"
        actionText="View All"
        onPress={onViewAllPress ?? (() => navigateToSearchScreen(stackNav))}
      />
    </>
  );

  if (safeData.length === 0) {
    return null;
  }

  return (
    <FlatList
      key={isGrid ? 'grid' : 'list'}
      data={formattedData}
      keyExtractor={(item, index) => String(item.variant_id || item.id || index)}
      horizontal={!isGrid}
      numColumns={isGrid ? 2 : 1}
      nestedScrollEnabled
      contentInsetAdjustmentBehavior="never"
      onScroll={nested ? undefined : handleScroll}
      scrollEventThrottle={16}
      ListHeaderComponent={header ? <ListHeader /> : undefined}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[
        styles.listContent,
        home && styles.listContentHome,
        home && edgeScroll && styles.listContentEdge,
        isGrid && styles.gridContent,
      ]}
      columnWrapperStyle={
        isGrid
          ? {
            justifyContent: 'space-between',
            paddingHorizontal: SPACING,
            gap: SPACING,
          }
          : undefined
      }
      renderItem={renderItem}
      removeClippedSubviews={false}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={5}
      ListFooterComponent={
        isGrid && safeData.length > 6 && !showAll ? (
          <View style={styles.footerContainer}>
            <TouchableOpacity style={styles.discoverBtn} onPress={() => setShowAll(true)}>
              <Text style={styles.discoverText}>Discover More</Text>
            </TouchableOpacity>
            <Text style={styles.countText}>
              Showing 6 of {safeData.length} items
            </Text>
          </View>
        ) : null
      }
    />
  );
};


export default React.memo(TopSellingList);

const styles = StyleSheet.create({
  listContent: {
    paddingBottom: 20,
  },
  listContentHome: {
    paddingBottom: 0,
  },
  listContentEdge: {
    paddingLeft: 0,
    paddingRight: SCREEN_PADDING_H,
  },
  gridContent: {
    paddingHorizontal: 0,
  },
  horizontalWrap: {
    marginLeft: 8,
  },
  horizontalWrapHome: {
    marginLeft: 0,
  },
  gridWrap: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    marginBottom: SPACING,
  },
  emptyCard: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    marginBottom: SPACING,
  },
  footerContainer: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 16,
    paddingBottom: 32,
  },
  discoverBtn: {
    backgroundColor: Colors.primaryColor,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  discoverText: {
    color: '#FFF',
    fontSize: 14,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  countText: {
    marginTop: 10,
    fontSize: 12,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsRegular,
  },
});
