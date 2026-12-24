import { CommonActions } from '@react-navigation/native';
import { resolveImageUri } from '../utils/imageUtils';
import { resolveCartItemImage } from '../common/DataInterface';
import { navigateToStackScreen } from './navigationUtils';
import { navigationRef } from './navigationRef';
import { resolvePayOnDelivery } from '../utils/payOnDeliveryUtils';

export const navigateToSearchScreen = (
  navigation: any,
  params?: {
    categoryId?: string;
    categoryName?: string;
    serviceCategoryId?: string;
    categoryMode?: 'health' | 'product';
  },
) => {
  navigateToStackScreen(navigation, 'SearchScreen', params ?? {});
};

export const navigateToCategoryProducts = (
  navigation: any,
  params?: {
    categoryId?: string;
    categoryName?: string;
    categoryDesc?: string;
    categorySubscription?: string;
    /** medicine = product catalog scoped to medicine service_category_id
     *  both = merged Products + Medicine categories in the sidebar
     */
    categoryMode?: 'health' | 'product' | 'medicine' | 'both';
    productSubcategoryId?: string;
    healthCategoryId?: string;
    healthDiseaseId?: string;
    brand_name_id?: string;
    brandName?: string;
    brandId?: string;
    brandID?: string;
    /** Brand banner / Trusted Brands — filter by brand; no sidebar inject */
    brandOnly?: boolean;
    serviceCategoryId?: string;
  },
) => {
  navigateToStackScreen(navigation, 'CategoryProducts', params ?? {});
};

export const navigateToProductDetails = (
  navigation: any,
  variantId: string | number | undefined | null,
) => {
  if (variantId === undefined || variantId === null || variantId === '') {
    return;
  }

  navigateToStackScreen(navigation, 'ProductDetails', {
    varientID: variantId,
  });
};

export const navigateToCheckout = (
  navigation: any,
  selectedProducts: Array<{
    id?: string;
    cart_item_id?: string;
    variant_id?: string;
    quantity?: number;
    price?: number;
    name?: string;
    image?: unknown;
    discount?: number;
    gift_wrap?: boolean;
    source?: 'cart' | 'prescribed';
    pay_on_delivery?: boolean;
    _isOutOfStock?: boolean;
    available_quantity?: number | null;
  }>,
  totalSubtotal?: number,
) => {
  if (!selectedProducts.length) {
    return;
  }

  const normalizedProducts = selectedProducts.map(item => {
    // Prefer cart_item_id (line UUID); fall back to id — never use variant_id
    const cartItemId = String(item.cart_item_id ?? item.id ?? '').trim();
    const variantId = String(item.variant_id ?? '');

    return {
      id: cartItemId,
      cart_item_id: cartItemId,
      variant_id: variantId,
      quantity: Number(item.quantity ?? 1),
      price: Number(item.price ?? 0),
      name: item.name ?? '',
      image: resolveImageUri(item.image) || resolveCartItemImage(item),
      discount: item.discount ?? 0,
      gift_wrap: Boolean(item.gift_wrap),
      source: item.source,
      pay_on_delivery: resolvePayOnDelivery(item),
      _isOutOfStock: Boolean(item._isOutOfStock),
      available_quantity:
        item.available_quantity == null
          ? null
          : Number(item.available_quantity),
    };
  });

  const checkoutSubtotal =
    totalSubtotal ??
    normalizedProducts.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );

  navigateToStackScreen(navigation, 'Checkout', {
    selectedProducts: normalizedProducts,
    totalSubtotal: checkoutSubtotal,
  });
};

const canOpenMyCart = (nav: any) => {
  const names: string[] = nav?.getState?.()?.routeNames ?? [];
  return names.includes('MyCart') && typeof nav?.navigate === 'function';
};

export const navigateToMyCart = (
  navigation: any,
  params?: { initialTab?: 'cart' | 'prescribed' },
) => {
  const cartParams = params ?? {};
  let current = navigation;
  for (let depth = 0; depth < 8 && current; depth += 1) {
    if (canOpenMyCart(current)) {
      current.navigate('MyCart', cartParams);
      return;
    }
    current = current?.getParent?.();
  }

  if (navigationRef.isReady()) {
    navigationRef.dispatch(
      CommonActions.navigate({
        name: 'HomeStack',
        params: { screen: 'MyCart', params: cartParams },
      }),
    );
  }
};

export const navigateToCheckoutWithProduct = (
  navigation: any,
  item: {
    variantId?: string;
    id?: string;
    name: string;
    price: number;
    image?: any;
    pay_on_delivery?: boolean;
  },
) => {
  const variantId = String(item.variantId ?? item.id ?? '');
  if (!variantId) {
    return;
  }

  const imageUri =
    resolveImageUri(item.image) || resolveCartItemImage(item);

  const selectedProducts = [
    {
      id: variantId,
      variant_id: variantId,
      quantity: 1,
      price: Number(item.price ?? 0),
      name: item.name,
      image: imageUri,
      discount: 0,
      pay_on_delivery: resolvePayOnDelivery(item),
    },
  ];

  navigateToStackScreen(navigation, 'Checkout', {
    selectedProducts,
    totalSubtotal: Number(item.price ?? 0),
  });
};
