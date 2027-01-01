import { formatSlipDate, hasPrescribedData } from './doctorSlipUtils';
import {
  getMedicineDiscountPercent,
  getMedicineGstPercent,
  getPrescribedPackagePricing,
  getPrescribedPackages,
  getPrescriptionPaymentLines,
} from './prescriptionPricing';
import {
  collectPrescriptionReferrals,
  getPrescriptionReferralLines,
} from './doctorReferralUtils';

/** Turn API diet / do / don't payloads into clean string lists. */
export const asAdviceList = (value: any): string[] => {
  if (value == null) return [];

  if (typeof value === 'string') {
    return value
      .split(/\n|•|;|\|/)
      .map(s => s.trim())
      .filter(Boolean);
  }

  if (Array.isArray(value)) {
    return value
      .map(item => {
        if (item == null) return '';
        if (typeof item === 'string' || typeof item === 'number') {
          return String(item).trim();
        }
        return String(
          item.name ??
            item.title ??
            item.text ??
            item.advice ??
            item.instruction ??
            item.description ??
            '',
        ).trim();
      })
      .filter(Boolean);
  }

  if (typeof value === 'object') {
    return asAdviceList(
      value.items ??
        value.list ??
        value.values ??
        value.advice ??
        value.text ??
        null,
    );
  }

  return [];
};

export const getPrescriptionRoot = (payload: any): any => {
  if (!payload || typeof payload !== 'object') return null;
  return (
    payload.prescription ||
    payload.appointment?.prescription ||
    payload.data?.prescription ||
    null
  );
};

/** Normalize patient/consultation OR doctor-slip consultation into one shape. */
export const normalizePrescriptionPayload = (raw: any) => {
  if (!raw || typeof raw !== 'object') {
    return {
      appointmentId: null as string | null,
      consultationId: null as string | null,
      prescriptionId: null as string | null,
      doctor: null as any,
      patient: null as any,
      appointment: null as any,
      prescription: null as any,
      issuedOn: null as string | null,
      status: null as string | null,
    };
  }

  // doctor-slip style consultation item
  const isSlipItem =
    !!raw.prescription ||
    !!raw.appointment_date ||
    !!raw.consultation_id;

  const appointment = raw.appointment || (isSlipItem ? raw : null);
  const doctor = raw.doctor || null;
  const patient =
    appointment?.patient || raw.patient || raw.appointment?.patient || null;
  const prescription = getPrescriptionRoot(raw) || getPrescriptionRoot(appointment);

  const appointmentId = String(
    appointment?.appointment_id ||
      raw.appointment_id ||
      appointment?.id ||
      '',
  ).trim() || null;

  const consultationId = String(
    appointment?.consultation_id ||
      raw.consultation_id ||
      appointment?.appointment_id ||
      raw.appointment_id ||
      appointment?.id ||
      '',
  ).trim() || null;

  const issuedOn =
    appointment?.appointment_date ||
    raw.appointment_date ||
    raw.date ||
    prescription?.issued_on ||
    prescription?.created_at ||
    null;

  const status =
    appointment?.appointment_status ||
    raw.appointment_status ||
    prescription?.status ||
    null;

  return {
    appointmentId,
    consultationId,
    prescriptionId: String(
      prescription?.id ||
        prescription?.prescription_id ||
        raw?.prescription_id ||
        raw?.id ||
        '',
    ).trim() || null,
    doctor,
    patient,
    appointment: appointment || raw,
    prescription,
    issuedOn,
    status,
  };
};

const flagOn = (value: any) => {
  if (value === true || value === 1) return true;
  const text = String(value ?? '').trim().toLowerCase();
  return text === 'true' || text === 'yes' || text === '1';
};

/** Consultation API: `data.is_prescription_updated` on `/customers/patient/consultation/`. */
export const isPrescriptionUpdatedFlag = (payload: any, prescription?: any) =>
  flagOn(payload?.is_prescription_updated) ||
  flagOn(payload?.data?.is_prescription_updated) ||
  flagOn(payload?.appointment?.is_prescription_updated) ||
  flagOn(payload?.prescription?.is_prescription_updated) ||
  flagOn(prescription?.is_prescription_updated);

const versionStatusText = (item: any) =>
  String(
    item?.version_status ||
      item?.revision_status ||
      item?.prescription_status ||
      '',
  )
    .trim()
    .toLowerCase();

const itemStatusText = (item: any) =>
  String(item?.status || '').trim().toLowerCase();

const itemWasReplaced = (item: any) =>
  flagOn(item?.is_replaced) ||
  flagOn(item?.replaced) ||
  flagOn(item?.is_superseded) ||
  flagOn(item?.superseded) ||
  versionStatusText(item).includes('replaced') ||
  versionStatusText(item).includes('superseded') ||
  itemStatusText(item) === 'replaced' ||
  itemStatusText(item) === 'superseded';

const itemWasEdited = (item: any) =>
  flagOn(item?.is_edited) ||
  flagOn(item?.is_updated) ||
  flagOn(item?.edited) ||
  flagOn(item?.was_edited) ||
  flagOn(item?.has_been_edited) ||
  versionStatusText(item) === 'updated' ||
  versionStatusText(item).includes('edited') ||
  itemStatusText(item) === 'updated' ||
  itemStatusText(item) === 'edited';

const prescriptionItemId = (item: any) =>
  String(item?.id || item?.prescription_id || '').trim();

const collectPrescriptionVersions = (payload: any, prescription: any) => {
  const lists = [
    prescription?.versions,
    prescription?.revisions,
    prescription?.previous_versions,
    payload?.prescription_versions,
    payload?.prescription?.versions,
    payload?.versions,
  ];
  for (const list of lists) {
    if (Array.isArray(list) && list.length > 0) return list;
  }

  const previous =
    prescription?.previous_prescription ||
    prescription?.replaced_prescription ||
    payload?.previous_prescription;
  if (previous && typeof previous === 'object') {
    return [prescription, previous].filter(Boolean);
  }

  return prescription ? [prescription] : [];
};

export type PrescriptionVersionRow = {
  id: string;
  label: string;
  mark: 'updated' | 'replaced';
  isCurrent: boolean;
};

export type PrescriptionEditView = {
  notify: boolean;
  mark: 'updated' | 'replaced' | null;
  notice: string;
  versions: PrescriptionVersionRow[];
};

/** Latest edited prescription is "Updated"; earlier copies are "Replaced". */
export const getPrescriptionEditView = (
  payload: any,
  prescription: any,
): PrescriptionEditView => {
  const empty: PrescriptionEditView = {
    notify: false,
    mark: null,
    notice: '',
    versions: [],
  };
  if (!prescription) return empty;

  const list = collectPrescriptionVersions(payload, prescription);
  const updatedFromApi = isPrescriptionUpdatedFlag(payload, prescription);
  const edited =
    updatedFromApi ||
    itemWasEdited(prescription) ||
    itemWasEdited(payload) ||
    flagOn(payload?.prescription_edited) ||
    itemWasReplaced(prescription) ||
    list.length > 1;

  if (!edited) return empty;

  if (updatedFromApi && !itemWasReplaced(prescription)) {
    return {
      notify: true,
      mark: 'updated',
      notice:
        'This prescription has been updated. You are viewing the latest version.',
      versions: [],
    };
  }

  const currentId = prescriptionItemId(prescription);
  const ranked = list.map((item, index) => ({
    item,
    index,
    versionNo: Number(
      item?.version ?? item?.version_number ?? item?.revision ?? NaN,
    ),
    latestFlag:
      (flagOn(item?.is_latest) ||
        flagOn(item?.is_current) ||
        flagOn(item?.is_active)) &&
      !itemWasReplaced(item),
  }));

  let latestIndex = ranked.findIndex(row => row.latestFlag);
  if (latestIndex < 0) {
    const numbered = ranked.filter(row => Number.isFinite(row.versionNo));
    if (numbered.length) {
      const max = Math.max(...numbered.map(row => row.versionNo));
      latestIndex = ranked.findIndex(row => row.versionNo === max);
    } else if (!itemWasReplaced(prescription)) {
      latestIndex = ranked.findIndex(
        row => prescriptionItemId(row.item) === currentId,
      );
    }
  }

  const versions: PrescriptionVersionRow[] = ranked.map((row, index) => {
    const id = prescriptionItemId(row.item) || String(index);
    const isLatest = index === latestIndex;
    const code = String(row.item?.prescription_code || '').trim();
    const label = code
      ? code
      : Number.isFinite(row.versionNo)
        ? `Version ${row.versionNo}`
        : isLatest
          ? 'Latest prescription'
          : 'Earlier prescription';
    return {
      id,
      label,
      mark: isLatest ? 'updated' : 'replaced',
      isCurrent: currentId ? id === currentId : isLatest,
    };
  });

  const current =
    versions.find(row => row.isCurrent) ||
    (latestIndex >= 0 ? versions[latestIndex] : undefined);
  const mark = current?.mark || (itemWasReplaced(prescription) ? 'replaced' : 'updated');

  return {
    notify: true,
    mark,
    notice:
      mark === 'replaced'
        ? 'This prescription was replaced by a newer version.'
        : 'This prescription was edited. You are viewing the latest version.',
    versions: versions.length > 1 ? versions : [],
  };
};

const medicineSequence = (item: any, index: number) => {
  const raw =
    item?.sequence ??
    item?.sort_order ??
    item?.display_order ??
    item?.order ??
    item?.position ??
    item?.serial_no ??
    item?.sr_no;
  const num = Number(raw);
  return Number.isFinite(num) ? num : index;
};

export const getMedicineItems = (prescription: any): any[] => {
  if (!prescription) return [];
  const list = Array.isArray(prescription.items)
    ? prescription.items
    : Array.isArray(prescription.medicines)
      ? prescription.medicines
      : Array.isArray(prescription.medicine_items)
        ? prescription.medicine_items
        : Array.isArray(prescription.prescribed_medicines)
          ? prescription.prescribed_medicines
          : [];
  return list
    .map((item: any, index: number) => ({ item, index }))
    .sort((a, b) => {
      const diff = medicineSequence(a.item, a.index) - medicineSequence(b.item, b.index);
      return diff !== 0 ? diff : a.index - b.index;
    })
    .map(row => row.item);
};

/** "₹1,299.00" / "199" / 199 → number; empty / invalid → null. */
export const parseAmount = (value: any): number | null => {
  if (value == null || typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const cleaned = String(value).replace(/[^0-9.-]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
};

const NESTED_PRICE_KEYS = ['variant', 'product_variant', 'product', 'medicine', 'inventory', 'pricing'];
const SELLING_KEYS = [
  'selling_price',
  'sale_price',
  'discounted_price',
  'special_price',
  'final_price',
  'price',
  'unit_price',
  'amount',
];
const MRP_KEYS = ['mrp', 'mrp_price', 'max_retail_price', 'original_price', 'list_price'];

const findAmount = (medicine: any, keys: string[]): number | null => {
  if (!medicine || typeof medicine !== 'object') return null;
  const sources = [
    medicine,
    ...NESTED_PRICE_KEYS.map(key => medicine[key]).filter(v => v && typeof v === 'object'),
  ];
  for (const source of sources) {
    for (const key of keys) {
      const num = parseAmount(source[key]);
      if (num != null && num > 0) return num;
    }
  }
  return null;
};

/** Unit MRP of a prescribed medicine (flat or nested product / variant keys). */
export const getMedicineMrp = (medicine: any): number | null => findAmount(medicine, MRP_KEYS);

/** Unit selling price; falls back to MRP when no selling price is sent. */
export const getMedicineUnitPrice = (medicine: any): number | null =>
  findAmount(medicine, SELLING_KEYS) ?? getMedicineMrp(medicine);

/** "10 tablets" / "2" / 2 → 2; missing → 1. */
export const getMedicineQuantity = (medicine: any): number => {
  const sources = [
    medicine?.quantity,
    medicine?.qty,
    medicine?.prescribed_quantity,
    medicine?.medicine_quantity,
    medicine?.dose_quantity,
    medicine?.units,
    medicine?.variant?.quantity,
    medicine?.product?.quantity,
  ];
  for (const raw of sources) {
    if (raw == null || raw === '') continue;
    const match = String(raw).match(/\d+(\.\d+)?/);
    const num = match ? Number(match[0]) : NaN;
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 1;
};

/** Prefer selling / unit / mrp style fields from medicine item. */
export const getMedicinePrice = (medicine: any): string | number | null =>
  getMedicineUnitPrice(medicine);

const medicineKey = (medicine: any) =>
  String(
    medicine?.id ??
      medicine?.medicine_id ??
      medicine?.product_id ??
      medicine?.variant_id ??
      medicine?.medicine_name ??
      medicine?.name ??
      '',
  )
    .trim()
    .toLowerCase();

const withoutEmpty = (obj: any) =>
  Object.fromEntries(
    Object.entries(obj ?? {}).filter(
      ([, v]) => v != null && !(typeof v === 'string' && v.trim() === ''),
    ),
  );

/** Download items win, but missing fields (price, mrp…) are filled from the screen items. */
export const mergeMedicineItems = (primary: any[], fallback: any[]): any[] => {
  if (!primary.length) return fallback;
  if (!fallback.length) return primary;
  const byKey = new Map(fallback.map(item => [medicineKey(item), item]));
  return primary.map((item, index) => {
    const match = byKey.get(medicineKey(item)) ?? fallback[index] ?? {};
    return { ...match, ...withoutEmpty(item) };
  });
};

const isBareNumber = (value: string) => /^\d+(\.\d+)?$/.test(value.trim());

/** "200" → "200 mg"; leave already-labeled values alone. */
export const formatMedicineDosage = (value?: string | number | null): string => {
  if (value == null || String(value).trim() === '') return '';
  const raw = String(value).trim();
  if (!isBareNumber(raw)) return raw;
  return `${raw} mg`;
};

/** "2" → "2 times / day" */
export const formatMedicineFrequency = (
  value?: string | number | null,
): string => {
  if (value == null || String(value).trim() === '') return '';
  const raw = String(value).trim();
  const lower = raw.toLowerCase();
  if (
    lower.includes('day') ||
    lower.includes('time') ||
    lower.includes('hour') ||
    lower.includes('/')
  ) {
    return raw;
  }
  if (isBareNumber(raw)) {
    const n = Number(raw);
    return n === 1 ? '1 time / day' : `${n} times / day`;
  }
  return raw;
};

/** "7" → "7 days" */
export const formatMedicineDuration = (
  value?: string | number | null,
): string => {
  if (value == null || String(value).trim() === '') return '';
  const raw = String(value).trim();
  const lower = raw.toLowerCase();
  if (
    lower.includes('day') ||
    lower.includes('week') ||
    lower.includes('month')
  ) {
    return raw;
  }
  if (isBareNumber(raw)) {
    const n = Number(raw);
    return n === 1 ? '1 day' : `${n} days`;
  }
  return raw;
};

export type MedicineScheduleChip = {
  key: string;
  label: string;
  caption: string;
};

/** Labeled chips so dose / frequency / duration are readable. */
export const getMedicineScheduleChips = (
  medicine: any,
): MedicineScheduleChip[] => {
  if (!medicine || typeof medicine !== 'object') return [];
  const chips: MedicineScheduleChip[] = [];

  const dosage = formatMedicineDosage(medicine.dosage);
  if (dosage) {
    chips.push({ key: 'dose', caption: 'Dose', label: dosage });
  }

  const frequency = formatMedicineFrequency(medicine.frequency);
  if (frequency) {
    chips.push({ key: 'freq', caption: 'Frequency', label: frequency });
  }

  const duration = formatMedicineDuration(medicine.duration);
  if (duration) {
    chips.push({ key: 'dur', caption: 'Duration', label: duration });
  }

  const qtyRaw =
    medicine.quantity ?? medicine.qty ?? medicine.Quantity ?? medicine.Qty;
  const qtyLabel =
    qtyRaw != null && String(qtyRaw).trim() !== ''
      ? String(qtyRaw).trim()
      : String(getMedicineQuantity(medicine));
  chips.push({
    key: 'qty',
    caption: 'Quantity',
    label: qtyLabel,
  });

  return chips;
};

/** Diet plans recommended on the consultation payload (`diets` array). */
export const getRecommendedDietPlans = (payload: any): any[] => {
  if (!payload || typeof payload !== 'object') return [];
  const lists = [
    payload.diets,
    payload.appointment?.diets,
    payload.prescription?.diets,
    payload.recommended_diets,
  ];
  for (const list of lists) {
    if (Array.isArray(list) && list.length) {
      return list.filter(Boolean);
    }
  }
  return [];
};

const asPlanList = (value: any): any[] => {
  if (Array.isArray(value)) return value.filter(item => item != null && item !== '');
  if (value && typeof value === 'object') return [value];
  return [];
};

/** Care plans recommended on the consultation / prescription payload. */
export const getRecommendedCarePlans = (payload: any): any[] => {
  if (!payload || typeof payload !== 'object') return [];
  const lists = [
    payload.prescribe_package,
    payload.prescribe_packages,
    payload.packages,
    payload.care_plans,
    payload.recommended_packages,
    payload.recommended_care_plans,
    payload.appointment?.prescribe_package,
    payload.appointment?.prescribe_packages,
    payload.appointment?.packages,
    payload.appointment?.care_plans,
    payload.appointment?.recommended_packages,
    payload.appointment?.prescription?.prescribe_package,
    payload.appointment?.prescription?.prescribe_packages,
    payload.prescription?.prescribe_package,
    payload.prescription?.prescribe_packages,
    payload.prescription?.packages,
    payload.prescription?.care_plans,
    payload.prescription?.recommended_packages,
    payload.prescription?.recommended_care_plans,
  ];
  for (const list of lists) {
    const items = asPlanList(list);
    if (items.length) return items;
  }
  return [];
};

export const carePlanId = (plan: any): string => {
  if (plan == null) return '';
  if (typeof plan === 'string' || typeof plan === 'number') {
    return String(plan).trim();
  }
  return String(
    plan?.id ||
      plan?.package_id ||
      plan?.package?.id ||
      plan?.plan?.id ||
      plan?.plan_id ||
      '',
  ).trim();
};

/** Shape a recommended care-plan row so the existing plan sheet can open it. */
export const normalizeRecommendedCarePlan = (raw: any) => {
  if (raw == null || raw === '') return null;
  const nested =
    raw && typeof raw === 'object'
      ? raw.package && typeof raw.package === 'object'
        ? { ...raw, ...raw.package }
        : raw.plan && typeof raw.plan === 'object'
          ? { ...raw, ...raw.plan }
          : raw
      : {};
  const id = carePlanId(raw) || carePlanId(nested);
  const name = String(
    nested?.name || nested?.package_name || nested?.title || 'Care Plan',
  ).trim();
  if (!id && !name) return null;
  const includes = Array.isArray(nested?.benefits?.includes)
    ? nested.benefits.includes
    : Array.isArray(nested?.benefits)
      ? nested.benefits
      : [];
  return {
    id: id || name,
    name: name || 'Care Plan',
    description: String(nested?.description || ''),
    category_code: String(nested?.category_code || ''),
    category_name: String(nested?.category_name || ''),
    image_url: String(nested?.image_url || nested?.image || ''),
    purchase_type: nested?.purchase_type || 'prepaid_package',
    button_action: nested?.button_action || 'purchase_package',
    can_be_purchased: nested?.can_be_purchased !== false,
    available_to_all_users: nested?.available_to_all_users !== false,
    original_price: String(nested?.original_price ?? nested?.mrp ?? ''),
    selling_price: String(nested?.selling_price ?? nested?.price ?? ''),
    validity_days: nested?.validity_days ?? null,
    billing_mode: nested?.billing_mode || 'one_time',
    billing_period: nested?.billing_period ?? null,
    billing_interval: nested?.billing_interval ?? null,
    billing_cycle_count: nested?.billing_cycle_count ?? null,
    benefits: { includes },
    fees: nested?.fees ?? null,
    gst_percent: nested?.gst_percent ?? null,
    gst_amount: nested?.gst_amount ?? null,
    platform_fee_percent: nested?.platform_fee_percent ?? null,
    platform_fee: nested?.platform_fee ?? null,
    total_payable_amount: nested?.total_payable_amount ?? null,
  };
};

export const getPaymentAmount = (payload: any): string | number | null => {
  const payment =
    payload?.payment ||
    payload?.appointment?.payment ||
    payload?.consultation?.payment ||
    null;
  if (!payment) return null;
  const summary =
    payment?.summary && typeof payment.summary === 'object'
      ? payment.summary
      : null;
  return (
    summary?.total_payable_amount ??
    payment.amount ??
    payment.total_amount ??
    payment.paid_amount ??
    summary?.consultation_fee ??
    payment.consultation_fee ??
    null
  );
};

export const getConcernText = (payload: any): string => {
  const normalized = normalizePrescriptionPayload(payload);
  return String(
    normalized.appointment?.concern ||
      payload?.concern ||
      normalized.prescription?.symptom_description ||
      normalized.prescription?.diagnosis ||
      normalized.prescription?.chief_complaint ||
      '',
  ).trim();
};

export const getDiagnosisText = (prescription: any): string => {
  if (!prescription) return '';
  return String(
    prescription.diagnosis_advice ||
      prescription.diagnosis ||
      prescription.provisional_diagnosis ||
      prescription.clinical_diagnosis ||
      prescription.condition ||
      '',
  ).trim();
};

export const getDietAdvice = (prescription: any): string[] => {
  if (!prescription) return [];
  return asAdviceList(
    prescription.diet ||
      prescription.diet_advice ||
      prescription.dietary_advice ||
      prescription.diet_recommendations ||
      prescription.suggested_diet ||
      prescription.diet_plan ||
      prescription.lifestyle?.diet ||
      prescription.lifestyle?.diet_advice,
  );
};

export const getDoList = (prescription: any): string[] => {
  if (!prescription) return [];
  return asAdviceList(
    prescription.dos ||
      prescription.do_list ||
      prescription["do's"] ||
      prescription.do_and_dont?.dos ||
      prescription.do_and_dont?.["do's"] ||
      prescription.dos_and_donts?.dos ||
      prescription.lifestyle?.["do's"] ||
      prescription.lifestyle?.dos,
  );
};

export const getDontList = (prescription: any): string[] => {
  if (!prescription) return [];
  return asAdviceList(
    prescription.donts ||
      prescription.dont_list ||
      prescription["don'ts"] ||
      prescription.do_and_dont?.donts ||
      prescription.do_and_dont?.["don'ts"] ||
      prescription.dos_and_donts?.donts ||
      prescription.lifestyle?.["don'ts"] ||
      prescription.lifestyle?.donts,
  );
};

export const getSuggestionList = (prescription: any): string[] => {
  if (!prescription) return [];
  // Keep diagnosis_advice in getDiagnosisText — do not duplicate here
  return asAdviceList(
    prescription.suggestions ||
      prescription.suggestion ||
      prescription.general_instructions ||
      prescription.patient_instructions ||
      prescription.instructions,
  );
};

export const getClinicalAdvisory = (prescription: any): string => {
  if (!prescription) return '';
  return String(
    prescription.clinical_notes ||
      prescription.clinical_advisory ||
      prescription.warning ||
      prescription.important_notes ||
      '',
  ).trim();
};

/** Normalize free-form clinical text (string / array / object). */
export const getClinicalText = (value: any): string => {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  const list = asAdviceList(value);
  return list.join(', ').trim();
};

export const getAllergiesList = (prescription: any): string[] => {
  if (!prescription) return [];
  return asAdviceList(
    prescription.allergies ||
      prescription.allergy ||
      prescription.known_allergies ||
      prescription.allergy_history,
  );
};

export const getPastIllnessText = (prescription: any): string =>
  getClinicalText(
    prescription?.history_of_past_illness ||
      prescription?.history_of_past_illnesses ||
      prescription?.past_illness ||
      prescription?.past_illness_history ||
      prescription?.past_medical_history ||
      prescription?.medical_history ||
      prescription?.hopi ||
      prescription?.clinical_findings?.history_of_past_illness ||
      prescription?.clinical_findings?.past_illness,
  );

export const getFamilyHistoryText = (prescription: any): string =>
  getClinicalText(
    prescription?.family_history ||
      prescription?.family_medical_history ||
      prescription?.hereditary_history,
  );

const humanizeKey = (key: string) =>
  key
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\w/, c => c.toUpperCase());

const isEmptyValue = (value: any) =>
  value == null ||
  (typeof value === 'string' && value.trim() === '') ||
  (Array.isArray(value) && value.length === 0);

/** String / array / `{ key: value }` history payload → readable lines ("Diet: Veg"). */
export const getHistoryLines = (value: any): string[] => {
  if (isEmptyValue(value)) return [];
  if (typeof value === 'string' || typeof value === 'number') {
    return [String(value).trim()].filter(Boolean);
  }
  if (typeof value === 'boolean') return [value ? 'Yes' : 'No'];
  if (Array.isArray(value)) {
    return value.flatMap(item => getHistoryLines(item));
  }
  if (typeof value === 'object') {
    return Object.entries(value).flatMap(([key, inner]) => {
      if (isEmptyValue(inner)) return [];
      const text = getHistoryLines(inner).join(', ');
      return text ? [`${humanizeKey(key)}: ${text}`] : [];
    });
  }
  return [];
};

export const getPersonalHistoryLines = (prescription: any): string[] =>
  getHistoryLines(prescription?.personal_history);

export const getGynaecologicalLines = (prescription: any): string[] =>
  getHistoryLines(
    prescription?.gynaecological ??
      prescription?.gynaecological_history ??
      prescription?.gynecological ??
      prescription?.gynecological_history,
  );

export const getSymptomDescription = (prescription: any): string =>
  getClinicalText(
    prescription?.symptom_description ||
      prescription?.symptoms ||
      prescription?.chief_complaint ||
      prescription?.presenting_complaint ||
      prescription?.clinical_findings?.chief_complaint ||
      prescription?.clinical_findings?.symptom_description,
  );

export type FollowUpInfo = {
  date: string | null;
  dateLabel: string | null;
  reason: string | null;
  schedule: boolean;
  notes: string | null;
  status: string | null;
  hasContent: boolean;
};

export const getFollowUpInfo = (
  prescription: any,
  appointment?: any,
): FollowUpInfo => {
  // Prefer prescription follow_up — appointment copy can be stale after doctor clears it
  const rxFollowUp =
    prescription?.follow_up && typeof prescription.follow_up === 'object'
      ? prescription.follow_up
      : null;
  const apptFollowUp =
    appointment?.follow_up && typeof appointment.follow_up === 'object'
      ? appointment.follow_up
      : null;
  const followUp = rxFollowUp || apptFollowUp || null;

  const explicitlyOff =
    prescription?.schedule_follow_up === false ||
    prescription?.schedule_followup === false ||
    prescription?.is_follow_up_scheduled === false ||
    prescription?.follow_up_scheduled === false ||
    followUp?.schedule === false ||
    followUp?.scheduled === false ||
    followUp?.follow_up_active === false ||
    followUp?.active === false ||
    String(followUp?.status || '')
      .toLowerCase()
      .includes('cancel') ||
    String(followUp?.status || '')
      .toLowerCase()
      .includes('removed');

  if (explicitlyOff) {
    return {
      date: null,
      dateLabel: null,
      reason: null,
      schedule: false,
      notes: null,
      status: null,
      hasContent: false,
    };
  }

  // If prescription has a follow_up object, do not fall back to appointment.follow_up_date
  const dateRaw = rxFollowUp
    ? rxFollowUp?.date || rxFollowUp?.follow_up_date || null
    : followUp?.date ||
      followUp?.follow_up_date ||
      appointment?.follow_up_date ||
      null;
  const date = dateRaw ? String(dateRaw).trim() : null;
  const reason = getClinicalText(
    followUp?.reason || followUp?.note || followUp?.notes || followUp?.purpose,
  );
  const notes = getClinicalText(
    followUp?.instructions || followUp?.advice || followUp?.description,
  );
  const status = getClinicalText(followUp?.status || followUp?.appointment_status);
  // Doctor cleared date/reason but left schedule true — treat as removed
  const fieldsCleared =
    Boolean(rxFollowUp) && !date && !reason && !notes && !status;

  if (fieldsCleared) {
    return {
      date: null,
      dateLabel: null,
      reason: null,
      schedule: false,
      notes: null,
      status: null,
      hasContent: false,
    };
  }

  const schedule = Boolean(
    followUp?.schedule ?? followUp?.scheduled ?? (date || reason || notes),
  );

  return {
    date,
    dateLabel: date ? formatIssuedLabel(date) : null,
    reason: reason || null,
    schedule,
    notes: notes || null,
    status: status || null,
    hasContent: Boolean(date || reason || notes || status || schedule),
  };
};

export const formatIssuedLabel = (value?: string | null): string => {
  if (!value) return '—';
  return formatSlipDate(value);
};

export const consultationHasPrescription = (payload: any): boolean => {
  const normalized = normalizePrescriptionPayload(payload);
  if (hasPrescribedData({ prescription: normalized.prescription })) {
    return true;
  }
  if (getRecommendedDietPlans(payload).length > 0) {
    return true;
  }
  if (getRecommendedCarePlans(payload).length > 0) {
    return true;
  }
  return (
    getDietAdvice(normalized.prescription).length > 0 ||
    getDoList(normalized.prescription).length > 0 ||
    getDontList(normalized.prescription).length > 0 ||
    getSuggestionList(normalized.prescription).length > 0
  );
};

const lineList = (title: string, items: string[]): string[] => {
  if (!items.length) return [];
  return [title, ...items.map(item => `  • ${item}`), ''];
};

const medicineLine = (medicine: any, index: number): string => {
  const name = String(
    medicine?.name ||
      medicine?.medicine_name ||
      medicine?.product_name ||
      medicine?.title ||
      `Medicine ${index + 1}`,
  ).trim();
  const chips = getMedicineScheduleChips(medicine)
    .map(c => `${c.caption}: ${c.label}`)
    .join(' | ');
  const notes = String(
    medicine?.instructions || medicine?.notes || medicine?.advice || '',
  ).trim();
  const unit = getMedicineUnitPrice(medicine);
  const mrp = getMedicineMrp(medicine);
  const qty = getMedicineQuantity(medicine);
  const gstPercent = getMedicineGstPercent(medicine);
  const discountPercent = getMedicineDiscountPercent(medicine, mrp, unit);
  const priceLine =
    unit != null
      ? `     Price: Rs ${unit.toFixed(2)} x ${qty} = Rs ${(unit * qty).toFixed(2)}${
          mrp != null && mrp > unit ? ` (MRP Rs ${mrp.toFixed(2)})` : ''
        }${discountPercent > 0 ? ` (${discountPercent.toFixed(2)}% off)` : ''}${
          gstPercent > 0 ? ` (GST ${gstPercent.toFixed(2)}%)` : ''
        }`
      : '';
  return [
    `  ${index + 1}. ${name}`,
    chips ? `     ${chips}` : '',
    priceLine,
    notes ? `     Notes: ${notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
};

/** Build a readable prescription text file from download API JSON `data`. */
export const buildPrescriptionDownloadText = (data: any): string => {
  const root = data?.data && typeof data.data === 'object' ? data.data : data;
  if (!root || typeof root !== 'object') {
    throw new Error('Prescription data is empty');
  }

  const doctor = root.doctor || {};
  const patient = root.patient || {};
  const appointment = root.appointment || {};
  const prescription = root.prescription || root;

  const doctorName = String(
    doctor.name || doctor.doctor_name || doctor.full_name || '',
  ).trim();
  const specialization = Array.isArray(doctor.doctor_specialization)
    ? doctor.doctor_specialization.join(', ')
    : String(
        doctor.doctor_specialization ||
          doctor.specialization ||
          doctor.speciality ||
          '',
      ).trim();
  const patientName = String(
    patient.name || patient.patient_name || patient.full_name || '',
  ).trim();
  const code = String(
    prescription.prescription_code || root.prescription_code || root.id || '',
  ).trim();
  const issuedOn = formatIssuedLabel(
    appointment.appointment_date ||
      root.issued_on ||
      prescription.created_at ||
      appointment.date ||
      null,
  );

  const medicines = getMedicineItems(prescription);
  const dos = getDoList(prescription);
  const donts = getDontList(prescription);
  const diets = getDietAdvice(prescription);
  const dietPlans = getRecommendedDietPlans(root);
  const suggestions = getSuggestionList(prescription);
  const allergies = getAllergiesList(prescription);
  const followUp = getFollowUpInfo(prescription, appointment);
  const symptoms = getSymptomDescription(prescription);
  const pastIllness = getPastIllnessText(prescription);
  const familyHistory = getFamilyHistoryText(prescription);
  const personalHistory = getPersonalHistoryLines(prescription);
  const gynaecological = getGynaecologicalLines(prescription);
  const diagnosis = getDiagnosisText(prescription);

  const sections: string[] = [
    'AYURMUNI',
    'Digital Prescription',
    '----------------------------------------',
    `Prescription: ${code || '-'}`,
    `Issued on: ${issuedOn}`,
    `Doctor: ${doctorName || '-'}`,
    `Specialization: ${specialization || '-'}`,
    `Patient: ${patientName || '-'}`,
    '----------------------------------------',
    '',
  ];
  const referralLines = getPrescriptionReferralLines(
    collectPrescriptionReferrals(root),
  );
  if (referralLines.length) {
    sections.push('Referral');
    referralLines.forEach(line => sections.push(`  ${line}`));
    sections.push('');
  }

  if (symptoms) {
    sections.push('Symptoms', `  ${symptoms}`, '');
  }
  if (diagnosis) {
    sections.push('Diagnosis', `  ${diagnosis}`, '');
  }
  if (pastIllness) {
    sections.push('History of past illness', `  ${pastIllness}`, '');
  }
  if (allergies.length) {
    sections.push(...lineList('Allergies', allergies));
  }
  if (familyHistory) {
    sections.push('Family history', `  ${familyHistory}`, '');
  }
  sections.push(...lineList('Personal history', personalHistory));
  sections.push(...lineList('Gynaecological history', gynaecological));

  if (medicines.length) {
    sections.push('Medicines');
    medicines.forEach((med, i) => sections.push(medicineLine(med, i)));
    const total = medicines.reduce((sum, med) => {
      const unit = getMedicineUnitPrice(med);
      return unit != null ? sum + unit * getMedicineQuantity(med) : sum;
    }, 0);
    if (total > 0) sections.push(`  Total amount: Rs ${total.toFixed(2)}`);
    sections.push('');
  }

  const packages = getPrescribedPackages(root, prescription).map(getPrescribedPackagePricing);
  if (packages.length) {
    sections.push('Package Plans');
    packages.forEach((pkg, i) => {
      sections.push(`  ${i + 1}. ${pkg.name}${pkg.selling != null ? ` - Rs ${pkg.selling.toFixed(2)}` : ''}`);
      if (pkg.platformFee > 0) sections.push(`     Platform fee: Rs ${pkg.platformFee.toFixed(2)}`);
      if (pkg.gst > 0) sections.push(`     GST: Rs ${pkg.gst.toFixed(2)}`);
      if (pkg.total != null) sections.push(`     Total amount: Rs ${pkg.total.toFixed(2)}`);
    });
    sections.push('');
  }

  const paymentLines = getPrescriptionPaymentLines(root);
  if (paymentLines.length) {
    sections.push('Payment Breakdown');
    paymentLines.forEach(line => {
      sections.push(`  ${line.label}: Rs ${line.value}`);
    });
    sections.push('');
  }

  sections.push(...lineList("Do's", dos));
  sections.push(...lineList("Don'ts", donts));
  sections.push(...lineList('Diet advice', diets));

  if (dietPlans.length) {
    sections.push(
      ...lineList(
        'Recommended diet plans',
        dietPlans.map(d =>
          String(d?.name || d?.title || d?.diet_name || d).trim(),
        ).filter(Boolean),
      ),
    );
  }

  sections.push(...lineList('Advice / suggestions', suggestions));

  if (followUp.hasContent) {
    sections.push('Follow-up');
    if (followUp.dateLabel) sections.push(`  Date: ${followUp.dateLabel}`);
    if (followUp.reason) sections.push(`  Reason: ${followUp.reason}`);
    if (followUp.notes) sections.push(`  Notes: ${followUp.notes}`);
    sections.push('');
  }

  sections.push(
    '----------------------------------------',
    'This is a computer generated prescription.',
  );

  return sections.join('\n');
};
