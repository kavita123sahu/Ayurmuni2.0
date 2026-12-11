import { apiClient } from './APIconfig';
import {
  calcCouponDiscount,
  couponMatchesScope,
  normalizeCoupon,
  parseCouponList,
  type Coupon,
  type CouponListParams,
  type CouponScope,
} from '../utils/couponUtils';

const buildQuery = (params: CouponListParams = {}) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value == null || value === '') return;
    qs.set(key, String(value));
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
};

const friendlyCouponError = (response: any): string => {
  const data = response?.data ?? response ?? {};
  const code = String(response?.code || data?.code || '').toLowerCase();
  const blob = `${String(response?.message || '')} ${JSON.stringify(data)}`.toLowerCase();

  if (
    blob.includes('cart_item_ids') ||
    blob.includes('brand or category') ||
    blob.includes('send cart_item')
  ) {
    return 'This offer works only on selected products. Add a matching item to your cart and try again.';
  }
  if (blob.includes('expired')) {
    return 'This coupon has expired.';
  }
  if (
    blob.includes('minimum') ||
    blob.includes('min_order') ||
    blob.includes('min amount') ||
    blob.includes('min_amount')
  ) {
    return 'Your order total is a little low for this coupon.';
  }
  if (
    blob.includes('already used') ||
    blob.includes('usage limit') ||
    blob.includes('max_uses') ||
    blob.includes('limit reached')
  ) {
    return 'This coupon has already been used.';
  }
  if (
    blob.includes('not found') ||
    blob.includes('does not exist') ||
    blob.includes('invalid coupon code')
  ) {
    return 'We couldn’t find this coupon. Please check the code and try again.';
  }
  if (
    blob.includes('not applicable') ||
    blob.includes('does not apply') ||
    blob.includes('not valid')
  ) {
    return 'This coupon doesn’t apply to the items in your cart.';
  }
  if (code === 'coupon_invalid') {
    return 'This coupon can’t be used on this order.';
  }
  return 'This coupon can’t be applied right now. Please try another one.';
};

/** GET /promotions/coupons/ */
export const getCoupons = async (params: CouponListParams = {}) => {
  return apiClient(`promotions/coupons/${buildQuery(params)}`, {
    method: 'GET',
  });
};

export const fetchCoupons = async (
  scope?: CouponScope,
  extra: CouponListParams = {},
): Promise<Coupon[]> => {
  try {
    // Prefer admin-only from API when listing for checkout scopes
    const response = await getCoupons({
      page: 1,
      page_size: 50,
      ...(scope && scope !== 'all' ? { source: 'admin' } : {}),
      ...extra,
    });
    if (response?.success === false) return [];
    const list = parseCouponList(response);
    // Client guard: admin + applies_to for checkout scopes
    if (!scope || scope === 'all') return list;
    return list.filter(
      item =>
        String(item.source || '').toLowerCase() === 'admin' &&
        couponMatchesScope(item, scope),
    );
  } catch {
    return [];
  }
};

export const searchCoupon = async (query: string): Promise<Coupon | null> => {
  const key = String(query || '').trim();
  if (!key) return null;

  const looksLikeId =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      key,
    );

  try {
    const response = await getCoupons(
      looksLikeId ? { id: key } : { search: key, page_size: 10 },
    );
    if (response?.success === false) return null;
    const list = parseCouponList(response);
    const upper = key.toUpperCase();
    return (
      list.find(item => item.code === upper || item.id === key) || null
    );
  } catch {
    return null;
  }
};

export type ValidateCouponResult = {
  ok: boolean;
  coupon: Coupon | null;
  discount: number;
  error?: string;
  response?: any;
};

/**
 * POST /promotions/coupons/validate/
 * Shop coupons that are limited to a brand or category need cart_item_ids.
 */
export const validateCoupon = async (data: {
  coupon_code: string;
  /** Sent for consultation so the server returns the full discount. */
  amount?: number;
  applies_to?: 'consultation' | 'order' | 'both';
  scope?: CouponScope;
  cart_item_ids?: string[];
}): Promise<ValidateCouponResult> => {
  const coupon_code = String(data.coupon_code || '')
    .trim()
    .toUpperCase();

  if (!coupon_code) {
    return {
      ok: false,
      coupon: null,
      discount: 0,
      error: 'Enter a coupon code',
    };
  }

  const trustApiDiscount = Boolean(data.applies_to);

  try {
    const body: Record<string, unknown> = { coupon_code };
    if (data.applies_to) body.applies_to = data.applies_to;
    if (data.amount != null && Number.isFinite(Number(data.amount))) {
      body.amount = Number(data.amount);
    }
    const cartItemIds = (data.cart_item_ids || [])
      .map(id => String(id || '').trim())
      .filter(Boolean);
    if (data.applies_to === 'order' && cartItemIds.length) {
      body.cart_item_ids = cartItemIds;
    }
    const response = await apiClient('promotions/coupons/validate/', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    console.log('validateCoupon response', response);

    if (!response || response.success === false) {
      return {
        ok: false,
        coupon: null,
        discount: 0,
        error: friendlyCouponError(response),
        response,
      };
    }

    const payload = response?.data ?? response ?? {};
    const couponRaw =
      payload.coupon ||
      payload.promotion ||
      (payload.code || payload.coupon_code || payload.discount_type
        ? payload
        : null);

    const coupon =
      normalizeCoupon(couponRaw) ||
      normalizeCoupon({
        ...(couponRaw && typeof couponRaw === 'object' ? couponRaw : {}),
        code: couponRaw?.code || couponRaw?.coupon_code || coupon_code,
      });

    const amount = Math.max(0, Number(data.amount) || 0);
    let discount = Number(
      payload.discount ??
        payload.discount_amount ??
        payload.coupon_discount ??
        payload.amount_saved ??
        payload.savings ??
        0,
    );
    if (!Number.isFinite(discount)) discount = 0;
    discount = Math.max(0, Math.round(discount * 100) / 100);

    if (!trustApiDiscount && discount <= 0 && coupon && amount > 0) {
      const local = calcCouponDiscount(coupon, amount);
      if (!local.ok) {
        return {
          ok: false,
          coupon: null,
          discount: 0,
          error: local.error || 'Coupon cannot be applied',
          response,
        };
      }
      discount = local.discount;
    } else if (!trustApiDiscount && coupon && amount > 0 && discount > 0) {
      const local = calcCouponDiscount(coupon, amount);
      if (!local.ok) {
        return {
          ok: false,
          coupon: null,
          discount: 0,
          error: local.error || 'Coupon cannot be applied',
          response,
        };
      }
      discount = Math.min(discount, local.discount);
    }

    if (!coupon && discount <= 0) {
      return {
        ok: false,
        coupon: null,
        discount: 0,
        error: friendlyCouponError(response),
        response,
      };
    }

    const resolved: Coupon =
      coupon ||
      ({
        id: coupon_code,
        code: coupon_code,
        title: coupon_code,
        description: '',
        image_url: null,
        discount_type: 'flat',
        discount_value: discount,
        min_amount: 0,
        min_order_amount: 0,
        max_discount: null,
        applicable_on: data.scope || 'all',
        applies_to:
          data.scope === 'consultation'
            ? 'consultation'
            : data.scope === 'product'
              ? 'order'
              : 'both',
        visibility: 'general',
        source: 'campaign',
        brand_id: null,
        service_category_id: null,
        starts_at: null,
        expires_at: null,
        remaining_uses: null,
        max_uses_per_customer: null,
      });

    return {
      ok: true,
      coupon: resolved,
      discount: Math.max(0, discount),
      response,
    };
  } catch (error: any) {
    return {
      ok: false,
      coupon: null,
      discount: 0,
      error: friendlyCouponError(error),
    };
  }
};
