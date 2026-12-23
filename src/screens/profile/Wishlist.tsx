import { View, StyleSheet, StatusBar } from 'react-native';
import React, { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AppHeader from '../../components/AppHeader';
import TopSellingList from '../../components/TopSellingList';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WishlistSkeleton } from '../../simmerScreen/ShimmerHook';
import EmptyState from '../../components/EmptyState';
import * as _PRODUCT_SERVICES from '../../services/ProductServices';
import {
  seedWishlistCacheFromList,
  useWishlistSync,
} from '../../hooks/useWishlistSync';
import { Colors } from '../../common/Colors';

const wishlistImageUrl = (item: any) => {
  if (typeof item?.image_url === 'string' && item.image_url.trim()) {
    return item.image_url.trim();
  }
  const media = Array.isArray(item?.media) ? item.media : [];
  const cover =
    media.find((entry: any) => entry?.is_cover && entry?.media_url) ||
    media.find((entry: any) => entry?.media_url);
  return String(cover?.media_url || '').trim();
};

/** Wishlist API uses `stock` + `media`. Product cards use `quantity` + `image_url`. */
const mapWishlistProduct = (item: any) => {
  const stockQty = Number(item?.stock ?? item?.quantity);
  const quantity = Number.isFinite(stockQty) ? stockQty : 0;
  return {
    ...item,
    variant_id: item?.variant_id ?? item?.variant?.id,
    product_name: item?.product_name || item?.name || item?.variant_title,
    image_url: wishlistImageUrl(item),
    quantity,
    selling_price: Number(item?.selling_price ?? item?.price ?? 0),
    mrp: Number(item?.mrp ?? 0),
    discount: Number(item?.discount ?? 0),
    is_wishlist_item: true,
  };
};

const Wishlist = (props: any) => {
  const [wishlistData, setWishlistData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const hasLoadedRef = useRef(false);

  useWishlistSync(setWishlistData, { removeWhenUnwishlisted: true });

  const fetchWishlist = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        setLoading(true);
      }

      const res = await _PRODUCT_SERVICES.getWishlistProduct();
      const rawItems = Array.isArray(res?.data) ? res.data : [];
      const wishlistItems = rawItems.map(mapWishlistProduct);
      seedWishlistCacheFromList(wishlistItems);
      setWishlistData(wishlistItems);
    } catch (error) {
      console.log(error);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      // Refresh on every focus (including back from product details)
      fetchWishlist(hasLoadedRef.current);
      hasLoadedRef.current = true;
    }, [fetchWishlist]),
  );

  const hasItems = wishlistData.length > 0;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <AppHeader
        title="My Wishlist"
        onLeftPress={() => props.navigation.goBack()}
      />

      <View style={styles.content}>
        {loading ? (
          <WishlistSkeleton />
        ) : hasItems ? (
          <TopSellingList
            data={wishlistData}
            fav
            isGrid
            isWishlistScreen
            navigation={props.navigation}
            setProductData={setWishlistData}
            clickSource="wishlist"
          />
        ) : (
          <EmptyState
            imageSize={15}
            iconName="heart"
            title="Your wishlist is empty"
            subtitle="No products added to wishlist yet."
          />
        )}
      </View>
    </SafeAreaView>
  );
};

export default Wishlist;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    flex: 1,
    paddingTop: 20,
    // paddingHorizontal: 15,
    backgroundColor: '#FDFDFB',
  },
});
