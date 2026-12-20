import { getPaymentBreakdown } from './paymentHistoryUtils';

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
  return breakdown.lines.map(line => ({
    label: line.label,
    value: round2(line.amount).toFixed(2),
    emphasize: Boolean(line.emphasize),
  }));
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
