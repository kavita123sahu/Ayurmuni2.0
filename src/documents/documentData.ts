import { formatConsultationId } from '../utils/formatDisplayId';
import {
  buildConsultationReceiptBillRows,
  parseConsultationReceiptBreakdown,
} from '../utils/consultationReceiptUtils';
import { readInvoiceCode } from './invoiceCode';

export type AddressBlock = {
  title: string;
  lines: string[];
};

export type MetaField = {
  label: string;
  value: string;
};

export type LineItem = {
  sno: number | string;
  description: string;
  qty?: string | number;
  rate?: string | number;
  taxableValue?: string | number;
  tax?: string | number;
  total?: string | number;
  directions?: string;
  [key: string]: any;
};

export type TaxBreakdownRow = {
  type?: string;
  rate?: string;
  amount?: string;
};

export type DocumentColumn = {
  key: string;
  label: string;
  width?: number;
  numeric?: boolean;
};

export type StructuredDocumentInput = {
  variant?: 'invoice' | string;
  brand?: string;
  documentHeading?: string;
  from: AddressBlock;
  billTo: AddressBlock;
  shipTo?: AddressBlock | null;
  leftMetaTitle?: string;
  leftMeta?: MetaField[];
  rightMeta?: MetaField[];
  lineItems?: LineItem[];
  totals?: MetaField[];
  taxBreakdown?: TaxBreakdownRow[];
  grandTotal?: string;
  amountDue?: string;
  sections?: { title: string; lines: string[]; bullet?: boolean }[];
  declaration?: string[];
  signatoryFor?: string;
  showSignature?: boolean;
  hideDeclaration?: boolean;
  reverseCharge?: string;
  footerNote?: string;
  columns?: DocumentColumn[];
  hideTotals?: boolean;
  afterTotals?: { label?: string; values?: any[] }[];
};

export const SUPPORT_PHONE_DISPLAY = '+91 70423 76400';

export const pick = (...values: any[]) => {
  for (const value of values) {
    if (value == null) continue;
    const text = String(value).trim();
    if (text && text !== 'null' && text !== 'undefined') return text;
  }
  return '';
};

/** Payment date first. `receipt.date` is the visit date and is only a fallback. */
export const consultationInvoiceDate = (receipt: any) => {
  const payment =
    receipt?.payment && typeof receipt.payment === 'object' ? receipt.payment : null;
  const info =
    receipt?.payment_information && typeof receipt.payment_information === 'object'
      ? receipt.payment_information
      : null;
  const entity = info?.payload?.payment?.entity || info?.payment?.entity || null;
  return pick(
    receipt?.invoice_date,
    receipt?.invoiced_at,
    receipt?.paid_at,
    payment?.paid_at,
    payment?.created_at,
    info?.paid_at,
    info?.payment_time,
    entity?.created_at,
    receipt?.created_at,
    receipt?.date,
  );
};

export const money = (value: any) => {
  if (value == null || value === '') return '-';
  const num = Number(value);
  if (!Number.isFinite(num)) return '-';
  if (Math.round(Math.abs(num) * 100) === 0) return '';
  const sign = num < 0 ? '-' : '';
  return `${sign}${Math.abs(num).toFixed(2)}`;
};

const joinAddress = (address: any): string => {
  if (!address || typeof address !== 'object') {
    return typeof address === 'string' ? address.trim() : '';
  }
  return [
    address.address_line_1,
    address.address_line_2,
    address.line1,
    address.line2,
    address.street,
    address.city,
    address.state,
    address.zipcode,
    address.pincode,
    address.postal_code,
    address.country,
  ]
    .map(part => (part != null ? String(part).trim() : ''))
    .filter(Boolean)
    .join(', ');
};

export const INVOICE_SELLER_FALLBACK = {
  wellness_name: 'TruIndya Wellness Private Limited',
  company_name: 'TruIndya Wellness Private Limited',
  seller_address:
    '3rd Floor, Tower 3A, DLF Corporate Greens, Sector 74A, Gurugram 122004, Haryana, India.',
  seller_phone: SUPPORT_PHONE_DISPLAY,
  gstin: '',
  company_email: 'https://ayurmuni.com/',
};

export const mergeWithInvoiceSellerDefaults = (source: any) => ({
  ...INVOICE_SELLER_FALLBACK,
  ...source,
  wellness:
    source?.wellness ??
    source?.wellness_info ??
    source?.seller ?? {
      name: INVOICE_SELLER_FALLBACK.wellness_name,
      company_name: INVOICE_SELLER_FALLBACK.company_name,
      address: INVOICE_SELLER_FALLBACK.seller_address,
      phone: INVOICE_SELLER_FALLBACK.seller_phone,
      gstin: INVOICE_SELLER_FALLBACK.gstin,
      email: INVOICE_SELLER_FALLBACK.company_email,
    },
});

export const INVOICE_DECLARATION = [
  '1. All claims, if any, for shortages or damages must be reported to customer service on the day of delivery through the contact us page on the web store.',
  '2. All Disputes are subject to Maharashtra (27) jurisdiction only.',
];

export const INVOICE_FOOTER = 'This is a computer generated Invoice';

export const RECEIPT_BRAND = 'AyurMuni';

const INVOICE_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** 23-Nov-2026. Strings that are already in that shape are kept. */
export const formatInvoiceDate = (value: any) => {
  if (value == null || value === '') return '';
  const raw = value instanceof Date ? '' : String(value).trim();
  if (/^\d{1,2}-[A-Za-z]{3}-\d{4}$/.test(raw)) return raw;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return raw;
  return `${String(date.getDate()).padStart(2, '0')}-${INVOICE_MONTHS[date.getMonth()]}-${date.getFullYear()}`;
};

export const buildWellnessFromBlock = (
  source: any,
  options: { phoneLabel?: string; title?: string; showEmptyGstin?: boolean } = {},
): AddressBlock => {
  const merged = mergeWithInvoiceSellerDefaults(source);
  const wellness =
    merged.wellness ??
    merged.wellness_info ??
    merged.seller ??
    merged.vendor ??
    merged.company ??
    merged.clinic ??
    {};
  const name = pick(
    wellness?.name,
    wellness?.company_name,
    wellness?.wellness_name,
    wellness?.business_name,
    merged?.wellness_name,
    merged?.company_name,
    merged?.seller_name,
    merged?.vendor_name,
    INVOICE_SELLER_FALLBACK.wellness_name,
  );
  const address = joinAddress(
    wellness?.address ?? merged?.seller_address ?? merged?.company_address ?? wellness,
  );
  const phone = pick(
    wellness?.phone,
    wellness?.phone_number,
    wellness?.tel,
    merged?.seller_phone,
    merged?.company_phone,
    INVOICE_SELLER_FALLBACK.seller_phone,
  );
  const gstin = pick(
    wellness?.gstin,
    wellness?.gst_number,
    wellness?.gst_no,
    merged?.gstin,
    merged?.gst_number,
    INVOICE_SELLER_FALLBACK.gstin,
  );
  const email = pick(
    wellness?.email,
    merged?.seller_email,
    merged?.company_email,
    INVOICE_SELLER_FALLBACK.company_email,
  );
  const gstinText = gstin && !/^gstin$/i.test(gstin) ? gstin : '';
  const lines = [name];
  if (address) lines.push(address);
  if (phone) lines.push(`${options.phoneLabel || 'Tel'}: ${phone}`);
  if (gstinText) lines.push(`GSTIN: ${gstinText}`);
  else if (options.showEmptyGstin) lines.push('GSTIN:');
  if (email && !/^https?:\/\//i.test(email)) lines.push(email);
  return { title: options.title || 'From', lines };
};

/** Seller block used by every tax invoice (product, diet, consultation). */
export const invoiceSellerBlock = (source: any): AddressBlock => {
  const block = buildWellnessFromBlock(source, { title: 'Sender:', phoneLabel: 'T' });
  const lines = block.lines || [];
  if (lines[0] === RECEIPT_BRAND) return block;
  return { ...block, lines: [RECEIPT_BRAND, ...lines] };
};

export const buildBillToBlock = (source: any): AddressBlock => {
  const patient =
    source?.patient ?? source?.billing_address ?? source?.customer ?? source?.user ?? {};
  const name = pick(
    source?.patient_name,
    patient?.patient_name,
    patient?.name,
    patient?.full_name,
    source?.customer_name,
    source?.billing_name,
  );
  const address = joinAddress(
    typeof source?.billing_address === 'string'
      ? source.billing_address
      : patient?.address ??
          patient?.billing_address ??
          source?.billing_address ??
          source?.patient_address,
  );
  const phone = pick(
    patient?.phone_number,
    patient?.phone,
    source?.patient_phone,
    source?.billing_phone,
  );
  const email = pick(patient?.email, source?.patient_email);
  const lines = [name || '-'];
  if (address) lines.push(address);
  if (phone) lines.push(`Phone: ${phone}`);
  if (email) lines.push(`Email: ${email}`);
  return { title: 'Bill To', lines };
};

export const buildShipToBlock = (source: any): AddressBlock | null => {
  const ship =
    source?.ship_to ?? source?.shipping_address ?? source?.delivery_address ?? null;
  const hospitalName = pick(
    source?.hospital_name,
    source?.clinic_name,
    source?.clinic?.name,
    ship?.name,
  );
  const address = joinAddress(ship ?? source?.clinic_address ?? source?.hospital_address);
  const lines = [hospitalName, address].filter(Boolean);
  if (!lines.length) return null;
  return { title: ship?.title ? String(ship.title) : 'Ship To', lines };
};

const shownMoney = (value: any) => {
  const text = money(value);
  return text === '' || text === '-' ? '0.00' : text;
};

const isGstBillRow = (row: any) => {
  const key = String(row?.key || '');
  const label = String(row?.label || '');
  return (
    /^(gst|igst|cgst|sgst|ugst)(_amount)?$/i.test(key) ||
    /^(gst|igst|cgst|sgst|ugst)\b/i.test(label)
  );
};

const isPackageCoverRow = (row: any) =>
  row?.key === 'package' ||
  /covered by package|package cover/i.test(String(row?.label || row?.description || ''));

export const taxRateLabel = (percent: any) => {
  const n = Number(percent);
  if (!(n > 0)) return '-';
  const rounded = Math.round(n * 100) / 100;
  const shown = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return `${shown}%`;
};

/** GST is not part of the item amount. The tax table under the items shows it once. */
const consultationSupplyLines = (billRows: any[], gstAmount: number) => {
  const supply = billRows.filter(row => !isGstBillRow(row) && !isPackageCoverRow(row));
  const gstFromRows = billRows
    .filter(isGstBillRow)
    .reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const gstTotal = gstFromRows || gstAmount || 0;
  return {
    gstTotal,
    rows: supply.map((row, index) => {
      const signed = row.effect === 'subtract' ? -Number(row.amount) : Number(row.amount);
      return {
        sno: index + 1,
        description: row.description,
        qty: 1,
        rate: shownMoney(signed),
        taxableValue: shownMoney(signed),
        total: shownMoney(signed),
      };
    }),
  };
};

const isConsultationFeeRow = (row: any) =>
  row?.key === 'consultation_fee' ||
  row?.key === 'consultation_fees' ||
  row?.key === 'consultation';

const asRecord = (value: any) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : null;

const textOf = (value: any) => {
  if (value == null) return '';
  if (typeof value === 'object') {
    return textOf(value.name || value.package_name || value.plan_name || value.title);
  }
  const text = String(value).trim();
  return text && text !== 'null' && text !== 'undefined' ? text : '';
};

const isTrue = (value: any) =>
  value === true || value === 1 || String(value || '').toLowerCase() === 'true';

/** Minimal payment-source line for consultation invoices. */
export const getConsultationPaymentSource = (consultation: any) => {
  const payment =
    asRecord(consultation?.payment) || asRecord(consultation?.payment_details) || {};
  const summary = asRecord(payment.summary) || asRecord(consultation?.summary) || {};
  const nodes = [
    consultation,
    payment,
    summary,
    asRecord(consultation?.booking),
    asRecord(payment.package),
    asRecord(consultation?.package),
    asRecord(summary.package),
  ].filter(Boolean) as Record<string, any>[];

  const packageId = nodes
    .map(node =>
      textOf(
        node.package_purchase_id ||
          node.package_id ||
          node.user_package_id ||
          node.plan_purchase_id,
      ),
    )
    .find(Boolean) || '';
  const packageName =
    nodes
      .map(node =>
        textOf(
          node.package_name ||
            node.plan_name ||
            node.package_title ||
            (typeof node.package === 'object' ? node.package : null),
        ),
      )
      .find(Boolean) || '';
  const funded = nodes.some(
    node =>
      isTrue(node.funded_by_package) ||
      isTrue(node.is_package) ||
      isTrue(node.package_funded) ||
      isTrue(node.covered_by_package),
  );
  if (funded || packageName || packageId) {
    return {
      line: [packageName || 'Care plan', packageId ? `ID ${packageId}` : '']
        .filter(Boolean)
        .join(' · '),
      packageName,
      packageId,
    };
  }
  return { line: '', packageName: '', packageId: '' };
};

/** Consultation receipt / invoice (MedicalReceipt page). */
export const buildReceiptDocument = (receipt: any): StructuredDocumentInput => {
  const doctorName = pick(receipt?.info?.doctor_name, receipt?.doctor_name);
  const breakdown = parseConsultationReceiptBreakdown(receipt);
  const { consultationFee, platformFee, gstAmount, discount, convenienceFee } = breakdown;
  const adminFee = breakdown.administrativeCharges || 0;
  const digitalFee = breakdown.digitalReportAccess || 0;

  const billRows = buildConsultationReceiptBillRows(breakdown).map((row: any) => ({
    ...row,
    description: isConsultationFeeRow(row) ? 'Online Consultation' : row.label,
  }));
  const supply = consultationSupplyLines(billRows, gstAmount);
  const lineItems = supply.rows;
  const taxableSum = lineItems.reduce(
    (sum, row) => sum + (Number(row.taxableValue) || 0),
    0,
  );
  const invoiceTotal = Math.round((taxableSum + (supply.gstTotal || 0)) * 100) / 100;
  const grandTotal = breakdown.packageVisit
    ? invoiceTotal
    : breakdown.apiAmount != null
      ? breakdown.apiAmount
      : consultationFee -
        discount +
        platformFee +
        convenienceFee +
        gstAmount +
        adminFee +
        digitalFee;
  const patient = receipt?.patient ?? {};
  const invoiceCode = readInvoiceCode(receipt);
  const paymentSourceLine = getConsultationPaymentSource(receipt).line;
  const status = breakdown.paymentStatus
    ? breakdown.paymentStatus.charAt(0).toUpperCase() + breakdown.paymentStatus.slice(1)
    : '';

  const billTo = buildBillToBlock({
    ...receipt,
    patient_name: receipt?.patient_name || receipt?.patient?.name,
    patient,
  });
  return {
    variant: 'invoice',
    brand: RECEIPT_BRAND,
    documentHeading: 'INVOICE',
    from: invoiceSellerBlock(mergeWithInvoiceSellerDefaults(receipt)),
    billTo,
    shipTo: null,
    leftMeta: [
      {
        label: 'Invoice Date',
        value: formatInvoiceDate(consultationInvoiceDate(receipt)) || '-',
      },
      ...(invoiceCode ? [{ label: 'Invoice Code', value: invoiceCode }] : []),
      ...(breakdown.paymentId
        ? [{ label: 'Payment ID', value: breakdown.paymentId }]
        : []),
      ...(breakdown.orderId ? [{ label: 'Order ID', value: breakdown.orderId }] : []),
    ],
    rightMeta: [
      {
        label: 'Consultation No',
        value: formatConsultationId(receipt?.consultation_id),
      },
      { label: 'Doctor', value: doctorName || '-' },
      { label: 'Payment Method', value: breakdown.paymentMethod || '-' },
      ...(breakdown.packageName
        ? [{ label: 'Package', value: breakdown.packageName }]
        : []),
      ...(breakdown.packageId
        ? [{ label: 'Package ID', value: breakdown.packageId }]
        : []),
      ...(paymentSourceLine
        ? [{ label: 'Payment source', value: paymentSourceLine }]
        : []),
      ...(status ? [{ label: 'Payment Status', value: status }] : []),
      ...(breakdown.bank ? [{ label: 'Bank', value: breakdown.bank }] : []),
      ...(breakdown.bankTransactionId
        ? [{ label: 'Bank Txn ID', value: breakdown.bankTransactionId }]
        : []),
    ],
    lineItems,
    totals: [
      { label: 'Qty', value: String(lineItems.length) },
      { label: 'Rate', value: '-' },
      { label: 'Taxable', value: shownMoney(taxableSum) },
      { label: 'Amount', value: shownMoney(taxableSum) },
    ],
    taxBreakdown: [
      {
        type: 'IGST',
        rate: taxRateLabel(breakdown.gstPercent),
        amount: shownMoney(supply.gstTotal),
      },
    ],
    grandTotal: shownMoney(grandTotal),
    amountDue: breakdown.packageVisit ? '0.00' : '',
    showSignature: false,
    hideDeclaration: true,
    leftMetaTitle: 'Invoice Details-',
    footerNote: INVOICE_FOOTER,
  };
};
