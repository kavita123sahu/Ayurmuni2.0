import { Utils } from '../common/Utils';
import { getPatientList } from './PatientServices';

export type CustomerDetails = {
  id: string | null;
  name: string;
  email: string;
  phone: string;
};

export type PatientDetails = {
  id: string;
  name: string;
  phone: string;
};

/** Values passed to Razorpay `prefill` (name / email / contact). */
export type RazorpayPrefill = {
  name: string;
  email: string;
  contact: string;
};

export type PayerDetails = {
  customer: CustomerDetails;
  patient: PatientDetails | null;
  prefill: RazorpayPrefill;
};

const DEFAULT_NAME = 'AyurMuni Customer';
const DEFAULT_EMAIL = 'customer@ayurmuni.com';
const DEFAULT_CONTACT = '919999999999';

const digitsOnly = (value: unknown) => String(value ?? '').replace(/\D/g, '');

const fullName = (first?: string, last?: string, fallback?: string) =>
  `${first ?? ''} ${last ?? ''}`.trim() || String(fallback ?? '').trim();

/** Razorpay contact → `91XXXXXXXXXX`. */
export const toRazorpayContact = (phone: string) => {
  const digits = digitsOnly(phone);
  return digits.length >= 10 ? `91${digits.slice(-10)}` : DEFAULT_CONTACT;
};

/** Logged-in customer from the `_USER_INFO` cache. */
export const getCustomerDetails = async (): Promise<CustomerDetails> => {
  const user: any = (await Utils.getData('_USER_INFO')) || {};
  return {
    id: user?.customer_id
      ? String(user.customer_id)
      : user?.id
        ? String(user.id)
        : null,
    name: fullName(user?.first_name, user?.last_name, user?.full_name),
    email: String(user?.email ?? '').trim(),
    phone: digitsOnly(user?.phone_number ?? user?.mobile),
  };
};

/** Patient row that belongs to this customer. Do not use is_active_profile / is_selected. */
export const findPatientForCustomer = (list: any[], customerId: string) => {
  const id = String(customerId || '').trim();
  if (!id || !Array.isArray(list)) return null;
  const sameId = (item: any) =>
    [item?.id, item?.patient_id, item?.customer_id, item?.user_id].some(
      value => String(value ?? '').trim() === id,
    );
  return (
    list.find(sameId) ||
    list.find(item => String(item?.relation || '').trim().toLowerCase() === 'self') ||
    null
  );
};

/**
 * Id sent on purchase is the customer id.
 * GET /patients/ is only used to read that customer's name.
 */
export const getActivePatientDetails = async (): Promise<PatientDetails | null> => {
  try {
    const customer = await getCustomerDetails();
    const customerId = String(customer.id || '').trim();
    if (!customerId) return null;

    let matched: any = null;
    try {
      const res: any = await getPatientList();
      const list: any[] = res?.data?.results ?? res?.data ?? [];
      matched = findPatientForCustomer(Array.isArray(list) ? list : [], customerId);
    } catch {
      matched = null;
    }

    return {
      id: customerId,
      name:
        fullName(
          matched?.first_name,
          matched?.last_name,
          matched?.full_name ?? matched?.name ?? matched?.patient_name,
        ) || customer.name,
      phone: digitsOnly(
        matched?.phone_number ?? matched?.phone ?? customer.phone,
      ),
    };
  } catch {
    return null;
  }
};

/**
 * Customer + active patient + Razorpay prefill, shared by every payment flow.
 * Customer details win; patient details fill the gaps.
 */
export const getPayerDetails = async (): Promise<PayerDetails> => {
  const [customer, patient] = await Promise.all([
    getCustomerDetails(),
    getActivePatientDetails(),
  ]);

  return {
    customer,
    patient,
    prefill: {
      name: customer.name || patient?.name || DEFAULT_NAME,
      email: customer.email || DEFAULT_EMAIL,
      contact: toRazorpayContact(customer.phone || patient?.phone || ''),
    },
  };
};
