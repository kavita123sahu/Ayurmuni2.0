// Care-plan receipt. Amounts come from the purchase the server stored.
// GST is printed only when that purchase includes a GST amount.
import { readInvoiceCode } from './invoiceCode';
import {
  isSummaryBlock,
  isSummaryTax,
  isSummaryTotal,
  readSummaryLines,
  summaryAmount,
  summaryLineLabel,
} from './invoiceSummary';
import {
  buildBillToBlock,
  formatInvoiceDate,
  INVOICE_FOOTER,
  invoiceSellerBlock,
  RECEIPT_BRAND,
  taxRateLabel,
} from './documentData';

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

const moneyText = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(2) : '0.00';
};

const explicit = (value) => {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const feeBlock = (plan) => {
  const candidates = [
    plan?.fees,
    plan?.fee,
    plan?.purchase?.fees,
    plan?.checkout?.fees,
    plan?.package?.fees,
    plan?.payment?.fees,
    plan?.package_snapshot?.fees,
  ];
  return candidates.find(isSummaryBlock) || {};
};

const summaryBlock = (plan: any) => {
  const candidates = [
    plan?.amount_breakup,
    plan?.summary,
    plan?.payment?.summary,
    plan?.purchase?.summary,
    plan?.checkout?.summary,
    plan?.fees?.summary,
  ];
  return candidates.find(isSummaryBlock) || {};
};

const closeMoney = (a: number, b: number) => Math.abs(round2(a) - round2(b)) < 0.05;

const PLAN_PRICE_KEYS = /^(selling_price|price|plan_price|package_price|listed_price|original_price|base_price|subtotal|package_fee|plan_fee)$/;

const planRow = (sno: number, description: string, amount: number) => ({
  sno,
  description,
  qty: amount < 0 ? '' : '1',
  rate: amount < 0 ? '' : moneyText(amount),
  taxableValue: moneyText(amount),
  total: moneyText(amount),
});

/** Catalog fees describe this purchase only when they add up to what was paid. */
const matchingCatalogFees = (plan: any, catalog: any) => {
  const fees = feeBlock(catalog);
  if (!Object.keys(fees).length) return {};
  const paid = explicit(plan?.paid_price);
  if (paid == null) return fees;
  const total =
    explicit(fees.total_payable_amount ?? fees.totalPayable) ??
    (explicit(fees.selling_price ?? fees.selling) || 0) +
      (explicit(fees.gst_amount ?? fees.gstAmount ?? fees.gst) || 0) +
      (explicit(fees.platform_fee ?? fees.platformFee) || 0);
  return closeMoney(total, paid) ? fees : {};
};

/** Payment status only when the purchase API sent one. Plan status is not a payment. */
const paymentStatusLabel = (plan) => {
  const raw = String(plan.payment_status || plan.payment?.status || '').trim();
  if (!raw) return '';
  const source = raw.toLowerCase();
  if (['success', 'captured', 'paid', 'completed'].includes(source)) return 'Paid';
  if (source === 'pending') return 'Pending';
  if (source === 'refunded') return 'Refunded';
  if (source === 'failed') return 'Failed';
  if (source === 'cancelled' || source === 'canceled') return 'Cancelled';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
};

const buyer = (profile) => {
  const data = profile?.data && typeof profile.data === 'object' ? profile.data : profile || {};
  const name = [data.first_name, data.last_name].filter(Boolean).join(' ').trim() || data.name || data.full_name || '';
  return buildBillToBlock({
    patient_name: name,
    patient_phone: data.phone_number || data.phone || '',
    patient_email: data.email || '',
  });
};

/** Same sheet as the consultation receipt: sender, bill to, charges, no delivery block. */
export const buildPlanReceiptDocument = ({ plan = {}, profile, catalog } = {}) => {
  const ownFees = feeBlock(plan);
  const summary = summaryBlock(plan);
  const summaryLines = readSummaryLines(summary);
  const hasOwn = Object.keys(ownFees).length > 0 || Object.keys(summary).length > 0;
  const fees = { ...(hasOwn ? {} : matchingCatalogFees(plan, catalog)), ...ownFees, ...summary };
  const priceLine = summaryLines.find((line) => PLAN_PRICE_KEYS.test(line.key));
  const taxLines = summaryLines.filter((line) => isSummaryTax(line.key, line.label));
  const selling = priceLine?.amount ?? summaryAmount(fees.selling_price ?? fees.selling ?? fees.plan_price ?? fees.package_price);
  const gst = taxLines.length
    ? taxLines.reduce((sum, line) => sum + line.amount, 0)
    : summaryAmount(fees.gst_amount ?? fees.gstAmount ?? fees.gst ?? fees.tax_amount);
  const gstPercent = explicit(fees.gst_percent ?? fees.gstPercent ?? ownFees.gst_percent) || 0;
  const platform = summaryAmount(fees.platform_fee ?? fees.platformFee);
  const paid = explicit(plan.paid_price ?? fees.total_payable_amount ?? fees.total_amount ?? fees.totalPayable) ?? 0;
  const name = String(plan.name || catalog?.name || plan.package_name || plan.plan_name || 'Care plan').trim() || 'Care plan';
  const code = String(fees.coupon_code || plan.coupon_code || '').trim();

  const charges: { key: string; label: string; amount: number }[] = [];
  summaryLines.forEach((line) => {
    if (line === priceLine || isSummaryTax(line.key, line.label) || isSummaryTotal(line.key)) return;
    if (Math.abs(line.amount) < 0.005) return;
    charges.push({ key: line.key, label: summaryLineLabel(line, code), amount: round2(line.amount) });
  });
  const seen = new Set(summaryLines.map((line) => line.key));
  const addCharge = (key: string, label: string, value: number | null) => {
    if (seen.has(key) || value == null || Math.abs(value) < 0.005) return;
    const amount = round2(value);
    charges.push({ key, label: summaryLineLabel({ key, label, amount, couponCode: '' }, code), amount });
  };
  addCharge('platform_fee', 'Platform fee', platform);
  addCharge('convenience', 'Convenience fee', summaryAmount(fees.convenience ?? fees.convenience_fee));
  const coupon = summaryAmount(fees.coupon_discount ?? fees.discount_amount);
  if (coupon != null && coupon > 0 && !charges.some((c) => c.amount < 0) && !seen.has('coupon_discount')) {
    const before = (selling || 0) + (gst || 0) + charges.reduce((sum, c) => sum + c.amount, 0);
    if (selling == null || paid <= 0 || closeMoney(before - coupon, paid)) {
      charges.unshift({
        key: 'coupon_discount',
        label: summaryLineLabel(
          { key: 'coupon_discount', label: fees.coupon_discount != null ? 'Coupon discount' : 'Discount', amount: -coupon, couponCode: '' },
          code,
        ),
        amount: -round2(coupon),
      });
    }
  }

  const chargeSum = round2(charges.reduce((sum, charge) => sum + charge.amount, 0));
  const gstInsidePrice = gst != null && gst > 0 && selling != null && selling > gst && Math.abs(selling - paid) < 0.05;
  const taxable = gstInsidePrice
    ? round2(selling - gst)
    : selling != null
      ? round2(selling)
      : round2(paid - (gst || 0) - chargeSum);
  const tax = gst != null ? round2(gst) : 0;
  const grand = paid > 0 ? round2(paid) : round2(taxable + tax + chargeSum);

  const original = explicit(plan.original_price ?? fees.original_price);
  const hasDeduction = charges.some((charge) => charge.amount < 0);
  const planDiscount =
    !hasDeduction && !gstInsidePrice && original != null && original - taxable >= 0.01
      ? round2(original - taxable)
      : 0;

  const lineItems = [planRow(1, name, round2(taxable + planDiscount))];
  if (planDiscount > 0) lineItems.push(planRow(lineItems.length + 1, 'Discount', -planDiscount));
  charges.forEach((charge) => lineItems.push(planRow(lineItems.length + 1, charge.label, charge.amount)));
  const taxableTotal = round2(taxable + chargeSum);

  const statusLabel = paymentStatusLabel(plan);

  return {
    variant: 'invoice',
    brand: RECEIPT_BRAND,
    documentHeading: 'INVOICE',
    from: invoiceSellerBlock({}),
    billTo: buyer(profile),
    shipTo: null,
    leftMetaTitle: 'Invoice Details-',
    leftMeta: [
      { label: 'Invoice Date', value: formatInvoiceDate(plan.paid_at || plan.starts_at || plan.created_at) || '-' },
      ...(readInvoiceCode(plan, catalog)
        ? [{ label: 'Invoice Code', value: readInvoiceCode(plan, catalog) }]
        : []),
      { label: 'Plan', value: name },
    ],
    rightMeta: [
      ...(statusLabel ? [{ label: 'Payment Status', value: statusLabel }] : []),
      ...(plan.payment_gateway ? [{ label: 'Payment Method', value: String(plan.payment_gateway) }] : []),
      ...(plan.gateway_payment_id || plan.payment_id
        ? [{ label: 'Payment ID', value: String(plan.gateway_payment_id || plan.payment_id) }]
        : []),
      ...(plan.gateway_order_id ? [{ label: 'Order ID', value: String(plan.gateway_order_id) }] : []),
      ...(plan.currency ? [{ label: 'Currency', value: String(plan.currency) }] : []),
    ],
    lineItems,
    totals: [
      { label: 'Qty', value: '1' },
      { label: 'Rate', value: '-' },
      {
        label: 'Taxable',
        value: moneyText(taxableTotal),
      },
      {
        label: 'Amount',
        value: moneyText(taxableTotal),
      },
    ],
    taxBreakdown:
      tax > 0
        ? [{ type: 'IGST', rate: taxRateLabel(gstPercent), amount: moneyText(tax) }]
        : [],
    grandTotal: moneyText(grand),
    showSignature: false,
    hideDeclaration: true,
    footerNote: INVOICE_FOOTER,
  };
};
