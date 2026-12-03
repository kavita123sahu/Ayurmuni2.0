/** Fee readers for product-order invoices (no RN service imports). */

const ORDER_ITEM_LIST_KEYS = [
  'items',
  'order_items',
  'line_items',
  'order_lines',
  'products',
];

export const resolveOrderItems = (order: any): any[] => {
  for (const key of ORDER_ITEM_LIST_KEYS) {
    if (Array.isArray(order?.[key]) && order[key].length) return order[key];
  }
  return [];
};

const resolveOrderItemsTotal = (order: any): number => {
  const candidates = [
    order?.items_total,
    order?.products_total,
    order?.subtotal,
    order?.cart_subtotal,
    order?.amount_items,
  ];
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const items = resolveOrderItems(order);
  const sum = items.reduce((acc, item) => {
    const qty = Number(item?.quantity ?? 1) || 1;
    const unit = Number(
      item?.selling_price ??
        item?.variant?.selling_price ??
        item?.price ??
        item?.unit_price ??
        0,
    );
    const line = Number(
      item?.item_total ??
        item?.line_total ??
        item?.total ??
        item?.subtotal ??
        unit * qty,
    );
    return acc + (Number.isFinite(line) ? line : 0);
  }, 0);
  if (sum > 0) return sum;
  const grand = Number(order?.total_amount ?? order?.grand_total ?? 0);
  if (!Number.isFinite(grand) || grand <= 0) return 0;
  const shipping = Number(order?.shipping_charges ?? 0) || 0;
  const cod = Number(order?.cod_charges ?? 0) || 0;
  const discount = Number(order?.total_discount ?? order?.discount ?? 0) || 0;
  const derived = grand - shipping - cod + discount;
  return derived > 0 ? derived : grand;
};

const feeBlocks = (order: any) =>
  [
    order,
    order?.summary,
    order?.fees,
    order?.charges,
    order?.fee_breakup,
    order?.fee_breakdown,
    order?.payment?.summary,
    order?.payment?.fees,
  ].filter(block => block && typeof block === 'object' && !Array.isArray(block));

const readFeeAmount = (order: any, keys: string[]) => {
  for (const block of feeBlocks(order)) {
    for (const key of keys) {
      if (!Object.prototype.hasOwnProperty.call(block, key)) continue;
      const raw = block[key];
      if (raw == null || raw === '') continue;
      const value =
        typeof raw === 'object'
          ? raw.amount ??
            raw.flat ??
            raw.value ??
            raw.charge ??
            raw.charges ??
            raw.fee
          : raw;
      const n = Number(value);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
};

const feeOrZero = (order: any, keys: string[]) => {
  const value = readFeeAmount(order, keys);
  return value != null && value !== 0 ? value : 0;
};

export const formatInvoiceDeliveryAddress = (address?: any) => {
  if (!address) return '';
  if (typeof address === 'string') return address.trim();
  const parts = [
    address.address_line_1,
    address.address_line_2,
    address.city,
    address.state,
    address.zipcode,
    address.pincode,
    address.country,
  ].filter(Boolean);
  return parts.join(', ');
};

/** Fee rows used by product-order invoices. */
export const buildPaymentRows = (order: any) => {
  const itemsTotal = resolveOrderItemsTotal(order);
  const discount = Math.abs(
    feeOrZero(order, [
      'total_discount',
      'discount',
      'coupon_discount',
      'promo_discount',
      'discount_amount',
    ]),
  );
  const giftWrap = feeOrZero(order, [
    'gift_wrap_charges',
    'gift_wrap_amount',
    'gift_wrap_fee',
    'gift_wrap',
  ]);
  const platformFee = feeOrZero(order, [
    'platform_fee',
    'platform_charges',
    'convenience_fee',
    'service_fee',
  ]);
  const gstDirect = readFeeAmount(order, [
    'product_gst',
    'gst_amount',
    'gst',
    'tax_amount',
    'tax',
    'igst',
  ]);
  const gstSplit =
    feeOrZero(order, ['cgst']) +
    feeOrZero(order, ['sgst']) +
    feeOrZero(order, ['ugst']);
  const gst = gstDirect != null ? gstDirect : gstSplit;
  const shipping = feeOrZero(order, [
    'delivery_amount',
    'delivery_charge',
    'delivery_charges',
    'shipping_charges',
    'shipping',
  ]);
  const cod = feeOrZero(order, [
    'cod_charges',
    'cod_charge',
    'cod_fee',
    'cod_amount',
    'cod',
  ]);
  return {
    itemsTotal,
    discount,
    giftWrap,
    platformFee,
    gst: gst > 0 ? gst : 0,
    gstExplicit: gstDirect != null,
    shipping,
    cod,
  };
};
