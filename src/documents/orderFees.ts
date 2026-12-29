/** Fee readers for product-order invoices (no RN service imports). */
import {
  isSummaryBlock,
  isSummaryTax,
  isSummaryTotal,
  readSummaryLines,
  summaryAmount,
  summaryLabel,
  summaryLineLabel,
} from './invoiceSummary';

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
    order?.amount_breakup,
    order?.amount_breakdown,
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

const ORDER_BASE_KEYS = /^(items?_subtotal|items?_total|subtotal|sub_total|products?_total|cart_subtotal|cart_total|items_after_discount)$/;

const ORDER_CHARGE_GROUPS: { keys: string[]; label: string; deduct?: boolean }[] = [
  {
    keys: ['discount', 'total_discount', 'coupon_discount', 'promo_discount', 'discount_amount'],
    label: 'Discount',
    deduct: true,
  },
  {
    keys: ['delivery_amount', 'delivery_charge', 'delivery_charges', 'shipping_charges', 'shipping', 'shipping_charge'],
    label: 'Delivery charges',
  },
  { keys: ['cod_charges', 'cod_charge', 'cod_fee', 'cod_amount'], label: 'COD charges' },
  { keys: ['platform_fee', 'platform_charges', 'platform_charge'], label: 'Platform fee' },
  { keys: ['convenience_fee', 'convenience', 'convenience_charge', 'convenience_charges'], label: 'Convenience fee' },
  { keys: ['service_fee', 'service_charge', 'service_charges'], label: 'Service fee' },
  { keys: ['gift_wrap_charges', 'gift_wrap_amount', 'gift_wrap_fee', 'gift_wrap'], label: 'Gift wrap' },
  { keys: ['other_charges', 'other_charge'], label: 'Other charges' },
  { keys: ['additional_charges', 'additional_charge'], label: 'Additional charges' },
  { keys: ['package_credit'], label: 'Package credit', deduct: true },
  { keys: ['wallet_amount', 'wallet_credit', 'wallet_used'], label: 'Wallet', deduct: true },
];

const ORDER_GST_KEYS = ['product_gst', 'gst_amount', 'gst', 'tax_amount', 'tax', 'igst', 'igst_amount'];

const orderSummaryBlock = (order: any) => {
  const candidates = [
    order?.amount_breakup,
    order?.amount_breakdown,
    order?.summary,
    order?.fee_breakup,
    order?.fee_breakdown,
    order?.payment?.amount_breakup,
    order?.payment?.summary,
  ].filter(isSummaryBlock);
  return (
    candidates.find(block => readSummaryLines(block).length > 0) ||
    candidates.find(
      block =>
        summaryAmount(block.items_total ?? block.subtotal ?? block.total_amount ?? block.total_payable_amount) != null,
    ) ||
    null
  );
};

const firstIn = (block: any, keys: string[]) => {
  for (const key of keys) {
    const value = summaryAmount(block?.[key]);
    if (value != null) return value;
  }
  return null;
};

/** Full order amount summary from amount_breakup (or an equivalent summary block). */
export const readOrderSummary = (order: any) => {
  const block = orderSummaryBlock(order);
  if (!block) return null;
  const lines = readSummaryLines(block);
  const code = String(
    block.coupon_code || order?.coupon_code || order?.coupon?.code || order?.promo_code || '',
  ).trim();

  const baseLine = lines.find(line => ORDER_BASE_KEYS.test(line.key));
  const itemsTotal =
    baseLine?.amount ??
    firstIn(block, ['items_subtotal', 'items_total', 'item_total', 'subtotal', 'products_total']);

  const taxLines = lines.filter(line => isSummaryTax(line.key, line.label));
  const splitGst = ['cgst', 'sgst', 'ugst', 'cgst_amount', 'sgst_amount'].reduce(
    (sum, key) => sum + (summaryAmount(block[key]) || 0),
    0,
  );
  const gstDirect = firstIn(block, ORDER_GST_KEYS);
  const gst = taxLines.length
    ? taxLines.reduce((sum, line) => sum + line.amount, 0)
    : gstDirect ?? (splitGst > 0 ? splitGst : null);

  const charges: { key: string; label: string; amount: number }[] = [];
  lines.forEach(line => {
    if (ORDER_BASE_KEYS.test(line.key) || isSummaryTotal(line.key)) return;
    if (isSummaryTax(line.key, line.label)) return;
    if (Math.abs(line.amount) < 0.005) return;
    charges.push({ key: line.key, label: summaryLineLabel(line, code), amount: line.amount });
  });

  const totalLine = lines.find(line => isSummaryTotal(line.key));
  const total =
    firstIn(block, ['total_amount', 'total_payable_amount', 'payable_amount', 'grand_total']) ??
    totalLine?.amount ??
    null;

  const gap = () =>
    itemsTotal != null && total != null
      ? total - (itemsTotal + (gst || 0) + charges.reduce((sum, charge) => sum + charge.amount, 0))
      : null;
  const fillsGap = (amount: number) => {
    const missing = gap();
    if (missing == null) return true;
    return Math.abs(missing - amount) < Math.abs(missing) - 0.005;
  };

  // Charges the API reports only as top-level summary fields.
  const seen = new Set(lines.map(line => line.key));
  const charged = new Set(charges.map(charge => charge.key));
  ORDER_CHARGE_GROUPS.forEach(group => {
    if (group.keys.some(key => charged.has(key))) return;
    const value = firstIn(block, group.keys);
    if (value == null || Math.abs(value) < 0.005) return;
    const amount = group.deduct ? -Math.abs(value) : value;
    if (!fillsGap(amount)) return;
    const key = group.keys[0];
    charges.push({
      key,
      label: summaryLineLabel({ key, label: group.label, amount, couponCode: '' }, code),
      amount,
    });
  });

  if (gap() != null) {
    const known = new Set([
      ...ORDER_CHARGE_GROUPS.flatMap(group => group.keys),
      ...ORDER_GST_KEYS,
      ...seen,
    ]);
    Object.keys(block).forEach(key => {
      if (known.has(key) || !/(fee|charge|charges)$/.test(key)) return;
      const value = summaryAmount(block[key]);
      if (value == null || value <= 0 || !fillsGap(value)) return;
      charges.push({ key, label: summaryLabel(key), amount: value });
    });
  }

  if (!lines.length && itemsTotal == null && !charges.length) return null;

  const gstPercent = firstIn(block, ['gst_percent', 'gst_percentage', 'tax_percent', 'gst_rate']);

  return {
    itemsTotal,
    gst: gst != null ? Math.max(0, gst) : null,
    gstPercent: gstPercent != null && gstPercent > 0 ? gstPercent : 0,
    charges,
    total,
    itemsLabel: baseLine?.label || 'Items total',
    gstLabel: taxLines.length === 1 ? taxLines[0].label : 'GST / Tax',
    deliveryLabel:
      lines.find(line => ORDER_CHARGE_GROUPS[1].keys.includes(line.key))?.label || 'Delivery',
  };
};

export const isDeliveryKey = (key: string) => ORDER_CHARGE_GROUPS[1].keys.includes(key);

/** Order Details payment summary rows from amount_breakup. Null when the order has none. */
export const buildOrderSummaryRows = (
  order: any,
  format: (value: number) => string,
  fallbackItemsTotal = 0,
): { label: string; value: string }[] | null => {
  const summary = readOrderSummary(order);
  if (!summary) return null;
  const rows = [
    { label: summary.itemsLabel, value: format(summary.itemsTotal ?? fallbackItemsTotal) },
  ];
  summary.charges.forEach(charge => {
    rows.push({
      label: charge.label,
      value: charge.amount < 0 ? `- ${format(Math.abs(charge.amount))}` : format(charge.amount),
    });
  });
  if (summary.gst != null && summary.gst > 0) {
    rows.push({ label: summary.gstLabel, value: format(summary.gst) });
  }
  if (!summary.charges.some(charge => isDeliveryKey(charge.key))) {
    rows.push({ label: summary.deliveryLabel, value: 'Free' });
  }
  return rows;
};

const addressField = (value: any) => {
  const text = String(value ?? '').trim();
  if (!text || /^(-|—|n\/a|na|null|undefined)$/i.test(text)) return '';
  return text;
};

const unwrapAddress = (value: any) => {
  if (!value) return null;
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text || /^\d+$/.test(text)) return null;
    return { full_address: text };
  }
  if (typeof value !== 'object') return null;
  const nested =
    value.address && typeof value.address === 'object'
      ? value.address
      : value.delivery_address && typeof value.delivery_address === 'object'
        ? value.delivery_address
        : value.shipping_address && typeof value.shipping_address === 'object'
          ? value.shipping_address
          : null;
  return nested ? { ...value, ...nested } : value;
};

const looksLikeAddress = (value: any) => {
  const address = unwrapAddress(value);
  if (!address) return false;
  return Boolean(
    addressField(address.full_address) ||
      addressField(address.formatted_address) ||
      addressField(address.address_line_1) ||
      addressField(address.address_line1) ||
      addressField(address.line1) ||
      addressField(address.street) ||
      addressField(address.landmark) ||
      addressField(address.city) ||
      addressField(address.zipcode) ||
      addressField(address.pincode),
  );
};

export const orderDeliveryAddressId = (order: any) => {
  const candidates = [
    order?.delivery_address_id,
    order?.shipping_address_id,
    order?.address_id,
    typeof order?.delivery_address === 'number' ||
    (typeof order?.delivery_address === 'string' &&
      /^\d+$/.test(order.delivery_address.trim()))
      ? order.delivery_address
      : null,
    order?.delivery_address?.id,
    order?.shipping_address?.id,
  ];
  for (const candidate of candidates) {
    const id = String(candidate ?? '').trim();
    if (id) return id;
  }
  return '';
};

/** Checkout delivery address saved on the order, including nested API shapes. */
export const resolveOrderDeliveryAddress = (order: any) => {
  const candidates = [
    order?.delivery_address,
    order?.shipping_address,
    order?.ship_to,
    order?.delivery,
    order?.customer_address,
    order?.selected_address,
    order?.delivery_address_details,
  ];
  for (const candidate of candidates) {
    if (looksLikeAddress(candidate)) return unwrapAddress(candidate);
  }
  if (
    looksLikeAddress(order?.address) &&
    !order?.address?.gstin &&
    !order?.address?.wellness_name
  ) {
    return unwrapAddress(order.address);
  }
  return null;
};

export const formatInvoiceDeliveryAddress = (address?: any) => {
  const source = unwrapAddress(address);
  if (!source) return '';
  const full = addressField(source.full_address) || addressField(source.formatted_address);
  const parts = [
    source.address_line_1 || source.address_line1 || source.line1 || source.street,
    source.address_line_2 || source.address_line2 || source.line2,
    source.landmark,
    source.city,
    source.state,
    source.zipcode || source.pincode || source.postal_code,
    source.country,
  ]
    .map(addressField)
    .filter(Boolean);
  if (parts.length) return parts.join(', ');
  return full;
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
