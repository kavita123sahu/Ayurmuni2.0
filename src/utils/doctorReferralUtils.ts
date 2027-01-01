import {
  formatAppointmentDateFull,
  formatAppointmentTimeLabel,
} from './appointmentUtils';

export type DoctorReferralDoctor = {
  id?: string;
  title?: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  profile_image?: string;
  qualification?: string;
  experience_years?: string | number;
  specializations?: string[];
  consultation_fee?: string | number;
  city?: string;
  is_dietitian?: boolean;
};

export type DoctorReferral = {
  id: string;
  referral_type?: string;
  status?: string;
  reason?: string | null;
  payment_waived?: boolean;
  waiver_eligible?: boolean;
  payment_required?: boolean;
  within_referral_window?: boolean;
  referral_window_days?: number;
  referral_window_ends_on?: string | null;
  source_appointment_id?: string | null;
  patient_id?: string | null;
  patient_name?: string | null;
  referring_doctor?: DoctorReferralDoctor | null;
  referred_doctor?: DoctorReferralDoctor | null;
  specialty_name?: string | null;
  additional_notes?: string | null;
  diet_plan_id?: string | null;
  referred_diet_plan_id?: string | null;
  patient_diet_plan_id?: string | null;
  diet_plan?: any;
  referred_diet?: any;
  diet?: any;
  plan_id?: string | null;
  preferred_slot?: {
    id?: string;
    date?: string;
    start_time?: string;
    end_time?: string;
    consultation_type?: string;
    amount?: string | number;
    status?: string;
  } | null;
  proposed_date?: string | null;
  proposed_start_time?: string | null;
  proposed_end_time?: string | null;
  booked_appointment_id?: string | null;
  booking_code?: string | null;
  appointment_status?: string | null;
  created_at?: string | null;
};

export const extractReferralList = (response: any): DoctorReferral[] => {
  const data = response?.data;
  const rows = Array.isArray(data?.results)
    ? data.results
    : Array.isArray(data)
      ? data
      : Array.isArray(response?.results)
        ? response.results
        : [];
  return rows.filter((item: any) => item && item.id);
};

export const extractReferral = (response: any): DoctorReferral | null => {
  const listFirst = Array.isArray(response?.data?.results)
    ? response.data.results[0]
    : Array.isArray(response?.results)
      ? response.results[0]
      : null;
  const candidates = [
    response?.data?.referral,
    response?.data?.result,
    response?.data,
    listFirst,
    response?.referral,
    response,
  ];
  for (const item of candidates) {
    if (item && typeof item === 'object' && item.id && !Array.isArray(item)) {
      return item;
    }
  }
  return null;
};

export const doctorReferralName = (doctor?: DoctorReferralDoctor | null) => {
  const full = String(doctor?.full_name || (doctor as any)?.doctor_name || '').trim();
  if (full) return full;
  const joined = [doctor?.title, doctor?.first_name, doctor?.last_name]
    .map(part => String(part || '').trim())
    .filter(Boolean)
    .join(' ');
  return joined || 'Doctor';
};

export type PrescriptionReferralPair = {
  referringDoctor: string;
  referredDoctor: string;
  referringDetails?: string;
  referredDetails?: string;
  reason?: string;
  referralType?: string;
};

const asReferralRows = (value: any): any[] => {
  if (Array.isArray(value)) return value.filter(item => item && typeof item === 'object');
  if (value && typeof value === 'object') return [value];
  return [];
};

export const formatPrescriptionDoctorName = (
  doctor?: DoctorReferralDoctor | string | null,
) => {
  const raw =
    typeof doctor === 'string'
      ? doctor.trim()
      : doctorReferralName(doctor);
  if (!raw || raw === 'Doctor') return '';
  if (/^dr\.?\s/i.test(raw)) return `Dr. ${raw.replace(/^dr\.?\s+/i, '')}`;
  return `Dr. ${raw}`;
};

const referralSpecialtyText = (referral?: DoctorReferral | null) => {
  const named = String(referral?.specialty_name || '').trim();
  if (named) return named;
  const specialty = (referral as any)?.specialty;
  if (typeof specialty === 'string' && specialty.trim()) return specialty.trim();
  if (specialty && typeof specialty === 'object') {
    return String(specialty?.name || specialty?.title || specialty?.label || '').trim();
  }
  return '';
};

const doctorSpecialtyText = (doctor?: DoctorReferralDoctor | null) =>
  Array.isArray(doctor?.specializations)
    ? doctor.specializations
        .map((item: any) =>
          typeof item === 'string'
            ? item
            : item?.name || item?.title || item?.label || '',
        )
        .filter(Boolean)
        .join(', ')
    : '';

export const formatPrescriptionDoctorDetails = (
  doctor?: DoctorReferralDoctor | null,
  extraSpecialty?: string,
) =>
  [
    doctor?.qualification,
    doctorSpecialtyText(doctor) || extraSpecialty,
    doctor?.city,
  ]
    .map(part => String(part || '').trim())
    .filter(Boolean)
    .join(' · ');

export const collectPrescriptionReferrals = (data: any): DoctorReferral[] => {
  const buckets = [
    data?.referrals,
    data?.doctor_referrals,
    data?.allopathy_referrals,
    data?.referral,
    data?.appointment?.referrals,
    data?.appointment?.allopathy_referrals,
    data?.appointment?.referral,
    data?.prescription?.referrals,
    data?.prescription?.allopathy_referrals,
    data?.prescription?.referral,
    data?.data?.referrals,
    data?.data?.allopathy_referrals,
  ];
  const seen = new Set<string>();
  const rows: DoctorReferral[] = [];
  for (const bucket of buckets) {
    for (const item of asReferralRows(bucket)) {
      const type = String(item?.referral_type || 'doctor').trim().toLowerCase();
      if (type === 'diet') continue;
      if (
        !item?.referring_doctor &&
        !item?.referred_doctor &&
        !referralSpecialtyText(item)
      ) {
        continue;
      }
      const id = String(
        item?.id ||
          `${doctorReferralName(item?.referring_doctor)}-${doctorReferralName(item?.referred_doctor)}-${referralSpecialtyText(item)}`,
      );
      if (seen.has(id)) continue;
      seen.add(id);
      rows.push(item);
    }
  }
  return rows;
};

export const getPrescriptionReferralPairs = (
  referrals: DoctorReferral[],
): PrescriptionReferralPair[] =>
  referrals
    .map(item => {
      const specialty = referralSpecialtyText(item);
      const referredDoctor =
        formatPrescriptionDoctorName(item?.referred_doctor) || specialty;
      return {
        referringDoctor: formatPrescriptionDoctorName(item?.referring_doctor),
        referredDoctor,
        referringDetails: formatPrescriptionDoctorDetails(item?.referring_doctor),
        referredDetails: formatPrescriptionDoctorDetails(
          item?.referred_doctor,
          specialty,
        ),
        reason: String(item?.reason || '').trim(),
        referralType: String(item?.referral_type || 'doctor').trim().toLowerCase(),
      };
    })
    .filter(pair => pair.referringDoctor || pair.referredDoctor);

export const getPrescriptionReferralLines = (
  referrals: DoctorReferral[],
): string[] => {
  const pairs = getPrescriptionReferralPairs(referrals);
  if (!pairs.length) return [];
  const lines: string[] = [];
  pairs.forEach((pair, index) => {
    if (pairs.length > 1) lines.push(`Referral ${index + 1}`);
    if (pair.referralType === 'allopathy') lines.push('Allopathy referral');
    if (pair.referringDoctor) {
      lines.push(`Referred By: ${pair.referringDoctor}`);
      if (pair.referringDetails) lines.push(pair.referringDetails);
    }
    if (pair.referredDoctor) {
      lines.push(`Referred To: ${pair.referredDoctor}`);
      if (pair.referredDetails && pair.referredDetails !== pair.referredDoctor) {
        lines.push(pair.referredDetails);
      }
    }
    if (pair.reason) {
      lines.push(`Reason: ${pair.reason}`);
    }
  });
  return lines;
};

export const referralStatusKey = (status?: string | null) =>
  String(status || '')
    .trim()
    .toLowerCase();

export const referralStatusLabel = (status?: string | null) => {
  const key = referralStatusKey(status);
  if (key === 'pending_patient_confirmation') return 'Needs confirmation';
  if (key === 'awaiting_payment') return 'Payment required';
  if (key === 'booked') return 'Booked';
  if (key === 'declined') return 'Declined';
  if (key === 'cancelled') return 'Cancelled';
  return key ? key.replace(/_/g, ' ') : 'Referral';
};

export const referralScheduleLabel = (referral?: DoctorReferral | null) => {
  const date =
    referral?.proposed_date ||
    referral?.preferred_slot?.date ||
    '';
  const start =
    referral?.proposed_start_time ||
    referral?.preferred_slot?.start_time ||
    '';
  const dateLabel = formatAppointmentDateFull(String(date || ''));
  const timeLabel = formatAppointmentTimeLabel(String(start || ''));
  return [dateLabel, timeLabel].filter(Boolean).join(' · ');
};

export const canConfirmReferral = (referral?: DoctorReferral | null) =>
  referralStatusKey(referral?.status) === 'pending_patient_confirmation';

export const needsReferralPayment = (referral?: DoctorReferral | null) => {
  const status = referralStatusKey(referral?.status);
  if (status === 'awaiting_payment') return true;
  if (
    referral?.payment_required === true &&
    status !== 'booked' &&
    status !== 'declined' &&
    status !== 'cancelled'
  ) {
    return true;
  }
  return false;
};

export const referralAppointmentId = (referral?: DoctorReferral | null) =>
  String(
    referral?.booked_appointment_id ||
      referral?.source_appointment_id ||
      '',
  ).trim();

export const referralMatchesAppointment = (
  referral: DoctorReferral | null | undefined,
  lookupIds: Array<string | number | null | undefined>,
) => {
  const wanted = new Set(
    lookupIds.map(id => String(id || '').trim()).filter(Boolean),
  );
  if (!wanted.size) return true;
  return [
    referral?.source_appointment_id,
    referral?.booked_appointment_id,
    (referral as any)?.appointment_id,
    (referral as any)?.consultation_id,
  ]
    .map(id => String(id || '').trim())
    .some(id => wanted.has(id));
};

export const openReferralTarget = (navigation: any, referral: DoctorReferral) => {
  if (referralDietPlanId(referral) && openReferralDietPlan(navigation, referral)) {
    return true;
  }
  const appointmentId = referralAppointmentId(referral);
  if (!appointmentId) return false;
  navigation.navigate('AppointmentDetails', {
    appointment_id: appointmentId,
  });
  return true;
};

const firstText = (...values: any[]) => {
  for (const value of values) {
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const text = String(value || '').trim();
    if (text) return text;
  }
  return '';
};

export const referralDietPlanId = (referral?: DoctorReferral | null) =>
  firstText(
    referral?.diet_plan_id,
    referral?.referred_diet_plan_id,
    referral?.diet_plan?.diet_plan_id,
    referral?.diet_plan?.id,
    referral?.referred_diet?.diet_plan_id,
    referral?.referred_diet?.id,
    referral?.diet?.diet_plan_id,
    referral?.diet?.id,
    referral?.plan_id,
  );

export const referralPatientDietPlanId = (referral?: DoctorReferral | null) =>
  firstText(
    referral?.patient_diet_plan_id,
    referral?.diet_plan?.patient_diet_plan_id,
    referral?.referred_diet?.patient_diet_plan_id,
    referral?.diet?.patient_diet_plan_id,
  );

export const referralDietPlanName = (referral?: DoctorReferral | null) =>
  firstText(
    referral?.diet_plan?.name,
    referral?.diet_plan?.title,
    referral?.referred_diet?.name,
    referral?.referred_diet?.title,
    referral?.diet?.name,
    referral?.diet?.title,
    'Diet plan',
  );

export type ConsultationReferralHint = {
  id: string;
  eyebrow: string;
  name: string;
  status: string;
};

export const collectConsultationReferrals = (data: any): DoctorReferral[] => {
  const root = data?.rawData ?? data;
  const buckets = [
    root?.referrals,
    root?.referral,
    data?.referrals,
    data?.referral,
    root?.appointment?.referrals,
    root?.appointment?.referral,
  ];
  const seen = new Set<string>();
  const rows: DoctorReferral[] = [];
  for (const bucket of buckets) {
    for (const item of asReferralRows(bucket)) {
      if (!item?.referring_doctor && !item?.referred_doctor && !item?.diet_plan) {
        continue;
      }
      const id = String(item?.id || doctorReferralName(item?.referring_doctor));
      if (seen.has(id)) continue;
      seen.add(id);
      rows.push(item);
    }
  }
  return rows;
};

export const getConsultationReferralHints = (item: any): ConsultationReferralHint[] => {
  const root = item?.rawData ?? item;
  const currentId = String(
    item?.appointment_id ||
      item?.consultation_id ||
      root?.consultation_id ||
      root?.appointment_id ||
      '',
  ).trim();
  const currentDoctorId = String(
    root?.doctor?.doctor_id ||
      root?.doctor?.id ||
      item?.doctor?.doctor_id ||
      item?.doctor?.id ||
      '',
  ).trim();

  return collectConsultationReferrals(item)
    .map(referral => {
      const bookedId = String(referral.booked_appointment_id || '').trim();
      const sourceId = String(referral.source_appointment_id || '').trim();
      const viewingBooked = Boolean(currentId && bookedId && currentId === bookedId);
      const viewingSource = Boolean(currentId && sourceId && currentId === sourceId);
      const referringId = String(referral.referring_doctor?.id || '').trim();
      const referredByCurrent = Boolean(currentDoctorId && referringId === currentDoctorId);
      const type = String(referral.referral_type || 'doctor').trim().toLowerCase();
      const status = referralStatusLabel(referral.status);
      const showReferredBy = viewingBooked || (!viewingSource && !referredByCurrent && Boolean(bookedId));

      if (type === 'diet') {
        const plan = referralDietPlanName(referral);
        if (showReferredBy) {
          return {
            id: String(referral.id || plan),
            eyebrow: 'Referred by',
            name: doctorReferralName(referral.referring_doctor),
            status,
          };
        }
        return {
          id: String(referral.id || plan),
          eyebrow: plan && plan !== 'Diet plan' ? 'Referred diet' : 'Referred to',
          name: plan && plan !== 'Diet plan' ? plan : doctorReferralName(referral.referred_doctor),
          status,
        };
      }

      const kind = type === 'allopathy' ? 'Allopathy · ' : '';
      if (showReferredBy) {
        return {
          id: String(referral.id),
          eyebrow: `${kind}Referred by`,
          name: doctorReferralName(referral.referring_doctor),
          status,
        };
      }
      return {
        id: String(referral.id),
        eyebrow: `${kind}Referred to`,
        name: doctorReferralName(referral.referred_doctor),
        status,
      };
    })
    .filter(hint => hint.name && hint.name !== 'Doctor');
};

export const mergeConsultationReferrals = (
  item: any,
  extra: DoctorReferral[] = [],
) => {
  const ids = [
    item?.appointment_id,
    item?.consultation_id,
    item?.rawData?.consultation_id,
    item?.rawData?.appointment_id,
  ];
  const matched = extra.filter(referral => referralMatchesAppointment(referral, ids));
  return collectConsultationReferrals({
    referrals: [...collectConsultationReferrals(item), ...matched],
  });
};

export const referralDietPlanImage = (referral?: DoctorReferral | null) =>
  firstText(
    referral?.diet_plan?.image,
    referral?.diet_plan?.cover_image,
    referral?.diet_plan?.thumbnail,
    referral?.referred_diet?.image,
    referral?.diet?.image,
  );

export const referralMatchesDietPlan = (
  referral: DoctorReferral | null | undefined,
  planIds: Array<string | number | null | undefined>,
) => {
  const wanted = new Set(
    planIds.map(id => String(id || '').trim()).filter(Boolean),
  );
  if (!wanted.size) return false;
  return [
    referralDietPlanId(referral),
    referralPatientDietPlanId(referral),
  ].some(id => wanted.has(id));
};

export const openReferralDietPlan = (navigation: any, referral: DoctorReferral) => {
  const planId = referralDietPlanId(referral);
  if (!planId) return false;
  navigation.navigate('DietPlanDetail', {
    planId,
    item: {
      ...(referral.diet_plan || referral.referred_diet || referral.diet || {}),
      id: planId,
      diet_plan_id: planId,
      name: referralDietPlanName(referral),
      patient_diet_plan_id: referralPatientDietPlanId(referral) || undefined,
    },
  });
  return true;
};
