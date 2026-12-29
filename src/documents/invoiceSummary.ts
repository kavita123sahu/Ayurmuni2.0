/** Shared readers for API amount summaries ({ lines: [{ key, label, effect, amount }] }). */

export type InvoiceSummaryLine = {
  key: string;
  label: string;
  amount: number;
  couponCode: string;
};

const SUBTRACT_EFFECTS = ['subtract', 'deduct', 'minus', 'discount', 'credit', 'less'];

export const summaryAmount = (value: any): number | null => {
  if (value == null || value === '' || typeof value === 'boolean') return null;
  const raw =
    typeof value === 'object'
      ? value.amount ?? value.flat ?? value.value ?? value.charge ?? value.charges ?? value.fee
      : value;
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

export const isSummaryBlock = (value: any) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const summaryLabel = (key: string) => {
  const text = String(key || '').replace(/[_-]+/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Charge';
};

export const isSummaryTax = (key: string, label = '') =>
  /(^|_)(gst|igst|cgst|sgst|ugst|tax)(_|$)/i.test(key) ||
  /\b(i?gst|cgst|sgst|tax)\b/i.test(label);

export const isSummaryTotal = (key: string) =>
  /^(total|total_amount|total_payable|total_payable_amount|payable_amount|grand_total|amount_paid|paid_amount|net_payable)$/i.test(
    key,
  );

export const isSummaryDeduction = (key: string) =>
  /discount|coupon|credit|cashback|wallet|redeem/i.test(key);

/** API summary lines with deductions already signed negative. */
export const readSummaryLines = (block: any): InvoiceSummaryLine[] => {
  const lines = Array.isArray(block?.lines) ? block.lines : [];
  const out: InvoiceSummaryLine[] = [];
  lines.forEach((line: any) => {
    if (!isSummaryBlock(line)) return;
    const amount = summaryAmount(line.amount ?? line.value ?? line.total ?? line.fee);
    if (amount == null) return;
    const key = String(line.key ?? line.code ?? '').trim().toLowerCase();
    const label = String(line.label ?? line.name ?? line.title ?? '').trim() || summaryLabel(key);
    const effect = String(line.effect ?? '').trim().toLowerCase();
    const deduct =
      SUBTRACT_EFFECTS.includes(effect) || (!effect && isSummaryDeduction(key || label));
    out.push({
      key,
      label,
      amount: deduct ? -Math.abs(amount) : amount,
      couponCode: String(line.coupon_code ?? '').trim(),
    });
  });
  return out;
};

export const summaryLineLabel = (line: InvoiceSummaryLine, fallbackCode = '') => {
  const code = line.couponCode || (line.amount < 0 ? fallbackCode : '');
  if (!code || line.label.includes(code)) return line.label;
  return `${line.label} (${code})`;
};
