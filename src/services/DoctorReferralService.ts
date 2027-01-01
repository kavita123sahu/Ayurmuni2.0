import { apiClient } from './APIconfig';

export type DoctorReferralFilters = {
  id?: string;
  referral_type?: string;
  status?: string;
  appointment_status?: string;
  appointment_id?: string;
  patient_id?: string;
  doctor_id?: string;
  referring_doctor_id?: string;
  referred_doctor_id?: string;
  specialization?: string;
  search?: string;
  payment_waived?: boolean | string;
  from_date?: string;
  to_date?: string;
  appointment_date?: string;
  timeframe?: string;
  ordering?: string;
  page?: number | string;
  page_size?: number | string;
};

const cleanFilters = (params?: DoctorReferralFilters) =>
  Object.fromEntries(
    Object.entries(params || {}).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  );

const toQuery = (params?: DoctorReferralFilters) => {
  const clean = cleanFilters(params);
  return Object.entries(clean)
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    )
    .join('&');
};

/** GET customers/doctors/referrals/ — every query param is optional. */
export const getDoctorReferrals = async (params?: DoctorReferralFilters) => {
  const query = toQuery({
    referral_type: 'doctor',
    ...params,
  });
  const path = query
    ? `customers/doctors/referrals/?${query}`
    : 'customers/doctors/referrals/';
  return apiClient(path, { method: 'GET' });
};

/** GET customers/doctors/referrals/{referral_id}/ */
export const getDoctorReferral = async (referralId: string) => {
  const id = encodeURIComponent(String(referralId || '').trim());
  return apiClient(`customers/doctors/referrals/${id}/`, { method: 'GET' });
};

/** POST customers/doctors/referrals/{referral_id}/action/ */
export const actOnDoctorReferral = async (
  referralId: string,
  action: 'confirm' | 'decline',
) => {
  const id = encodeURIComponent(String(referralId || '').trim());
  return apiClient(`customers/doctors/referrals/${id}/action/`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
};
