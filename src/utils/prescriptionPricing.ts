import { getPaymentBreakdown } from './paymentHistoryUtils';
import {
  isSummaryBlock,
  isSummaryTax,
  isSummaryTotal,
  readSummaryLines,
  summaryAmount,
  summaryLineLabel,
} from '../documents/invoiceSummary';

const round2 = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

const toAmount = (value: any): number | null => {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const GST_CLASS_KEYS = [
  'gst_tax_class',
  'unicommerce_gst_class',
  'gst_class',
  'gst',
];

const NESTED_KEYS = ['variant', 'product_variant', 'product', 'medicine'];

const readGstPercent = (source: any): number => {
  if (source == null || source === '') return 0;
  if (typeof source === 'number') {
    return source > 0 && source <= 100 ? source : 0;
  }
  if (typeof source === 'string') {
    const match = source.match(/(\d+(?:\.\d+)?)/);
    const n = match ? Number(match[1]) : 0;
    return n > 0 && n <= 100 ? n : 0;
  }
  if (typeof source !== 'object') return 0;
  const direct = toAmount(
    source.percent ??
      source.tax_percentage ??
      source.gst_percent ??
      source.gst_percentage ??
      source.percentage,
  );
  if (direct != null && direct > 0 && direct <= 100) return direct;
  return readGstPercent(source.code || source.name);
};

/** GST % from the product subcategory tax class on a prescription item. */
export const getMedicineGstPercent = (medicine: any): number => {
  if (!medicine || typeof medicine !== 'object') return 0;
  const sources = [
    medicine,
    ...NESTED_KEYS.map(key => medicine[key]).filter(
      value => value && typeof value === 'object',
    ),
  ];
  for (const source of sources) {
    for (const key of GST_CLASS_KEYS) {
      const percent = readGstPercent(source[key]);
      if (percent > 0) return percent;
    }
    const direct = readGstPercent(
      source.gst_percent ?? source.tax_percent ?? source.gst_percentage,
    );
    if (direct > 0) return direct;
  }
  return 0;
};

/** API discount % when present; otherwise the MRP vs selling gap. */
export const getMedicineDiscountPercent = (
  medicine: any,
  mrp?: number | null,
  selling?: number | null,
): number => {
  const api = toAmount(medicine?.discount ?? medicine?.discount_percent);
  if (api != null && api > 0) return api;
  if (mrp != null && selling != null && mrp > selling && mrp > 0) {
    return round2(((mrp - selling) / mrp) * 100);
  }
  return 0;
};

/** Selling prices are GST-inclusive, matching product invoices. */
export const splitInclusiveGst = (amount: number, percent: number) => {
  const total = round2(amount);
  if (!(percent > 0) || !(total > 0)) {
    return { taxable: total, tax: 0 };
  }
  const taxable = round2(total / (1 + percent / 100));
  return { taxable, tax: round2(total - taxable) };
};

export type PrescriptionPaymentLine = {
  label: string;
  value: string;
  emphasize?: boolean;
};

/** Consultation fee, GST, and total paid from the consultation payment summary. */
export const getPrescriptionPaymentLines = (
  data: any,
): PrescriptionPaymentLine[] => {
  const breakdown = getPaymentBreakdown(
    data,
    data?.payment,
    data?.appointment,
    data?.consultation,
  );
  if (!breakdown?.lines?.length) return [];
  const rows = breakdown.lines.map(line => ({
    key: line.key,
    label: line.label,
    amount: line.amount,
    emphasize: Boolean(line.emphasize),
  }));

  const payment = paymentRoot(data);
  const summary = isSummaryBlock(payment?.summary) ? payment.summary : payment || {};
  const code = breakdown.couponCode || '';
  const known = new Set([
    'consultation_fee',
    'coupon_discount',
    'platform_fee',
    'gst',
    'gst_amount',
    'taxable_consultation_fee',
  ]);
  const extras: typeof rows = [];
  const apiLines = readSummaryLines(summary);
  if (!rows.some(row => row.key.startsWith('api-'))) {
    apiLines.forEach(line => {
      if (known.has(line.key) || isSummaryTotal(line.key) || isSummaryTax(line.key, line.label)) return;
      if (Math.abs(line.amount) < 0.005) return;
      known.add(line.key);
      extras.push({
        key: line.key,
        label: summaryLineLabel(line, code),
        amount: line.amount,
        emphasize: false,
      });
    });
    const addField = (keys: string[], label: string, deduct = false) => {
      if (keys.some(key => known.has(key) || apiLines.some(line => line.key === key))) return;
      const value = keys
        .map(key => summaryAmount(summary[key] ?? payment?.[key]))
        .find(amount => amount != null);
      if (value == null || Math.abs(value) < 0.005) return;
      extras.push({
        key: keys[0],
        label,
        amount: deduct ? -Math.abs(value) : value,
        emphasize: false,
      });
    };
    addField(['package_credit'], 'Package credit', true);
    addField(['convenience', 'convenience_fee'], 'Convenience fee');
    if (breakdown.gst == null) {
      addField(['gst_amount'], breakdown.gstPercent ? `GST (${breakdown.gstPercent}%)` : 'GST');
    }
  }

  let covered = rows
    .filter(row => !row.emphasize)
    .reduce((sum, row) => sum + row.amount, 0);
  const accepted = extras.filter(extra => {
    if (breakdown.total == null) return true;
    const missing = breakdown.total - covered;
    if (Math.abs(missing - extra.amount) >= Math.abs(missing) - 0.005) return false;
    covered += extra.amount;
    return true;
  });

  const totalIndex = rows.findIndex(row => row.emphasize);
  const gstIndex = rows.findIndex(row => row.key === 'gst');
  const insertAt = gstIndex >= 0 ? gstIndex : totalIndex >= 0 ? totalIndex : rows.length;
  rows.splice(insertAt, 0, ...accepted);

  return rows.map(line => ({
    label: line.label,
    value: round2(line.amount).toFixed(2),
    emphasize: line.emphasize,
  }));
};

const paymentRoot = (data: any) => {
  for (const source of [data, data?.payment, data?.appointment, data?.consultation]) {
    if (!source) continue;
    if (source.payment && typeof source.payment === 'object') return source.payment;
    if (source.summary && typeof source.summary === 'object' && source.amount != null) return source;
  }
  return null;
};

/** Package plans the doctor prescribed. */
export const getPrescribedPackages = (data: any, prescription?: any): any[] => {
  const keys = [
    'prescribe_package',
    'prescribe_packages',
    'prescribed_packages',
    'packages',
    'care_plans',
    'recommended_packages',
    'recommended_care_plans',
  ];
  const sources = [
    prescription,
    data?.prescription,
    data,
    data?.appointment,
    data?.appointment?.prescription,
  ].filter(isSummaryBlock);
  for (const source of sources) {
    for (const key of keys) {
      const value = source[key];
      const list = Array.isArray(value) ? value : isSummaryBlock(value) ? [value] : [];
      const packages = list.filter(isSummaryBlock).map(pkg => {
        const nested = isSummaryBlock(pkg.package)
          ? pkg.package
          : isSummaryBlock(pkg.plan)
            ? pkg.plan
            : null;
        return nested ? { ...pkg, ...nested, catalog_fees: pkg.catalog_fees ?? nested.catalog_fees } : pkg;
      });
      if (packages.length) return packages;
    }
  }
  return [];
};

export type PrescribedPackagePricing = {
  name: string;
  category: string;
  validityDays: number | null;
  original: number | null;
  selling: number | null;
  discount: number;
  platformFee: number;
  platformFeePercent: number;
  gst: number;
  gstPercent: number;
  total: number | null;
};

/** Package plan price summary. Catalog fees apply only when they match the prescribed price. */
export const getPrescribedPackagePricing = (pkg: any): PrescribedPackagePricing => {
  const selling = summaryAmount(pkg?.selling_price ?? pkg?.fees?.selling_price ?? pkg?.price);
  const original = summaryAmount(pkg?.original_price ?? pkg?.mrp);
  const ownFees = isSummaryBlock(pkg?.fees) ? pkg.fees : null;
  const catalogFees = isSummaryBlock(pkg?.catalog_fees) ? pkg.catalog_fees : null;
  const catalogSelling = summaryAmount(catalogFees?.selling_price);
  const fees =
    ownFees ||
    (catalogFees && (selling == null || catalogSelling == null || Math.abs(catalogSelling - selling) < 0.05)
      ? catalogFees
      : {});
  const price = selling ?? summaryAmount(fees.selling_price);
  const platformFee = round2(summaryAmount(fees.platform_fee ?? pkg?.platform_fee) || 0);
  const gst = round2(summaryAmount(fees.gst_amount ?? fees.gst ?? pkg?.gst_amount) || 0);
  const payable = summaryAmount(fees.total_payable_amount ?? pkg?.total_payable_amount);
  const total = payable ?? (price != null ? round2(price + platformFee + gst) : null);
  const validity = summaryAmount(pkg?.validity_days);
  return {
    name: String(pkg?.name || pkg?.package_name || pkg?.title || 'Package plan').trim(),
    category: String(pkg?.category_name || '').trim(),
    validityDays: validity != null && validity > 0 ? validity : null,
    original,
    selling: price,
    discount: original != null && price != null && original > price ? round2(original - price) : 0,
    platformFee,
    platformFeePercent: summaryAmount(fees.platform_fee_percent ?? pkg?.platform_fee_percent) || 0,
    gst,
    gstPercent: summaryAmount(fees.gst_percent ?? pkg?.gst_percent) || 0,
    total,
  };
};

export const getPrescriptionConsultationFee = (data: any): number | null => {
  const breakdown = getPaymentBreakdown(
    data,
    data?.payment,
    data?.appointment,
    data?.consultation,
  );
  return breakdown?.consultationFee ?? null;
};

export const getPrescriptionPaidTotal = (data: any): number | null => {
  const breakdown = getPaymentBreakdown(
    data,
    data?.payment,
    data?.appointment,
    data?.consultation,
  );
  return breakdown?.total ?? null;
};
