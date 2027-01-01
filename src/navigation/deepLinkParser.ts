/**
 * Maps Ayurmuni HTTPS / custom-scheme URLs onto existing React Navigation screens.
 * Keep this file free of React Native imports so URL mapping can be unit-tested.
 */

export const DEEP_LINK_HOSTS = ['ayurmuni.com', 'www.ayurmuni.com'] as const;
export const DEEP_LINK_SCHEME = 'com.ayurmuniecosystem';

const MAX_ID_LENGTH = 80;
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;

export type DeepLinkTarget = {
  screen: string;
  params?: Record<string, unknown>;
  /** When true, a logged-out user must sign in before this screen opens. */
  requiresAuth: boolean;
  tabScreen?: string;
};

export type DeepLinkParseResult =
  | { ok: true; target: DeepLinkTarget; url: string }
  | { ok: false; reason: 'empty' | 'unsupported' | 'invalid' | 'unknown'; url: string };

const TAB_SCREENS = new Set([
  'Home',
  'Products',
  'MyCart',
  'Medicines',
  'Consult',
  'Profile',
]);

const AUTH_SCREENS = new Set([
  'OrderHistory',
  'OrderDetailsScreen',
  'ReturnRequestScreen',
  'ReturnDetailsScreen',
  'Appointments',
  'AppointmentDetails',
  'MyCart',
  'Checkout',
  'PrescriptionDetail',
  'MedicalReceipt',
  'ChatScreen',
  'PatientVideoCallScreen',
  'Wishlist',
  'Rewards',
  'PaymentsScreen',
  'TransactionDetailsScreen',
  'Notifications',
  'MedicalRecords',
  'MedicalHistory',
  'EditProfile',
  'ManageAdrees',
  'MyPlansScreen',
  'MyDietsScreen',
  'ConsultHistory',
]);

const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export const isSafeEntityId = (value: unknown): boolean => {
  const id = String(value ?? '').trim();
  if (!id || id.length > MAX_ID_LENGTH) return false;
  if (id.includes('..') || id.includes('/') || id.includes('\\')) return false;
  return ID_PATTERN.test(id);
};

const firstQuery = (
  query: Record<string, string>,
  keys: string[],
): string => {
  for (const key of keys) {
    const value = String(query[key] ?? '').trim();
    if (value) return value;
  }
  return '';
};

const parseQuery = (search: string): Record<string, string> => {
  const query: Record<string, string> = {};
  const raw = search.startsWith('?') ? search.slice(1) : search;
  if (!raw) return query;
  raw.split('&').forEach(pair => {
    if (!pair) return;
    const eq = pair.indexOf('=');
    const key = safeDecode(eq >= 0 ? pair.slice(0, eq) : pair).trim();
    const value = safeDecode(eq >= 0 ? pair.slice(eq + 1) : '').trim();
    if (key) query[key] = value;
  });
  return query;
};

type ParsedUrl = {
  host: string;
  path: string;
  query: Record<string, string>;
  scheme: string;
};

export const parseIncomingUrl = (rawUrl: string): ParsedUrl | null => {
  const raw = String(rawUrl || '').trim();
  if (!raw) return null;

  const schemeMatch = raw.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  if (!schemeMatch) {
    if (raw.startsWith('/')) {
      const [pathPart, searchPart = ''] = raw.split('?');
      return {
        scheme: 'https',
        host: 'ayurmuni.com',
        path: pathPart.replace(/\/+$/, '') || '/',
        query: parseQuery(searchPart),
      };
    }
    return null;
  }

  const scheme = schemeMatch[1].toLowerCase();
  const withoutScheme = raw.slice(schemeMatch[0].length);
  const hashIndex = withoutScheme.indexOf('#');
  const withoutHash =
    hashIndex >= 0 ? withoutScheme.slice(0, hashIndex) : withoutScheme;
  const qIndex = withoutHash.indexOf('?');
  const hostAndPath = qIndex >= 0 ? withoutHash.slice(0, qIndex) : withoutHash;
  const search = qIndex >= 0 ? withoutHash.slice(qIndex + 1) : '';

  if (scheme === 'http' || scheme === 'https') {
    const slash = hostAndPath.indexOf('/');
    const host = (slash >= 0 ? hostAndPath.slice(0, slash) : hostAndPath)
      .split(':')[0]
      .toLowerCase();
    const path = slash >= 0 ? hostAndPath.slice(slash) : '/';
    return {
      scheme,
      host,
      path: path.replace(/\/+$/, '') || '/',
      query: parseQuery(search),
    };
  }

  if (scheme === DEEP_LINK_SCHEME) {
    const path = `/${hostAndPath.replace(/^\/+/, '')}`.replace(/\/+$/, '') || '/';
    return {
      scheme,
      host: 'ayurmuni.com',
      path,
      query: parseQuery(search),
    };
  }

  return null;
};

const target = (
  screen: string,
  params?: Record<string, unknown>,
  extras?: Partial<DeepLinkTarget>,
): DeepLinkTarget => ({
  screen,
  params,
  requiresAuth: extras?.requiresAuth ?? AUTH_SCREENS.has(screen),
  tabScreen: extras?.tabScreen,
});

const tabTarget = (tabScreen: string): DeepLinkTarget =>
  target('TabStack', { screen: tabScreen }, { tabScreen, requiresAuth: false });

const invalid = (
  url: string,
  reason: DeepLinkParseResult extends { ok: false } ? DeepLinkParseResult['reason'] : never,
): DeepLinkParseResult => ({ ok: false, reason, url });

const requireId = (value: string): string | null =>
  isSafeEntityId(value) ? value.trim() : null;

/**
 * Convert a notification / website URL into an in-app destination.
 * Unknown marketing pages return `unknown` so the website can keep handling them.
 */
export const parseDeepLink = (rawUrl: string): DeepLinkParseResult => {
  const url = String(rawUrl || '').trim();
  if (!url) return invalid(url, 'empty');

  const parsed = parseIncomingUrl(url);
  if (!parsed) return invalid(url, 'unsupported');

  if (parsed.scheme === 'http' || parsed.scheme === 'https') {
    if (!DEEP_LINK_HOSTS.includes(parsed.host as (typeof DEEP_LINK_HOSTS)[number])) {
      return invalid(url, 'unsupported');
    }
  }

  const segments = parsed.path
    .split('/')
    .map(part => safeDecode(part).trim())
    .filter(Boolean);
  const query = parsed.query;
  const head = (segments[0] || '').toLowerCase();
  const second = segments[1] || '';
  const third = segments[2] || '';
  const fourth = segments[3] || '';

  if (!head || head === 'home') {
    return { ok: true, target: tabTarget('Home'), url };
  }

  if (head === 'products' && !second) return { ok: true, target: tabTarget('Products'), url };
  if (head === 'medicines' && !second) return { ok: true, target: tabTarget('Medicines'), url };
  if (head === 'consult' && !second) return { ok: true, target: tabTarget('Consult'), url };
  if (head === 'cart' || (head === 'mycart' && !second)) {
    return { ok: true, target: tabTarget('MyCart'), url };
  }
  if (head === 'profile' && !second) {
    return { ok: true, target: tabTarget('Profile'), url };
  }

  if (head === 'product' || head === 'products' || head === 'medicine' || head === 'medicines') {
    const variantId =
      requireId(firstQuery(query, ['variant_id', 'variantId', 'varientID'])) ||
      requireId(second);
    if (!variantId) {
      return {
        ok: true,
        target: tabTarget(head.startsWith('medicine') ? 'Medicines' : 'Products'),
        url,
      };
    }
    return {
      ok: true,
      target: target('ProductDetails', { varientID: variantId }),
      url,
    };
  }

  if (head === 'order' || head === 'orders') {
    if (!second) {
      return { ok: true, target: target('OrderHistory'), url };
    }
    const orderId = requireId(second);
    if (!orderId) return invalid(url, 'invalid');
    if (third.toLowerCase() === 'return') {
      return {
        ok: true,
        target: target('ReturnRequestScreen', { orderId, order_id: orderId }),
        url,
      };
    }
    return {
      ok: true,
      target: target('OrderDetailsScreen', {
        orderId,
        order_id: orderId,
        order: { id: orderId, order_id: orderId },
      }),
      url,
    };
  }

  if (head === 'appointment' || head === 'appointments') {
    if (!second) {
      return { ok: true, target: target('Appointments'), url };
    }
    const appointmentId = requireId(second);
    if (!appointmentId) return invalid(url, 'invalid');
    return {
      ok: true,
      target: target('AppointmentDetails', {
        appointment_id: appointmentId,
        consultation_id: appointmentId,
        id: appointmentId,
      }),
      url,
    };
  }

  if (head === 'doctor' && second.toLowerCase() === 'consultation') {
    const appointmentId = requireId(third);
    if (!appointmentId) return invalid(url, 'invalid');
    return {
      ok: true,
      target: target('AppointmentDetails', {
        appointment_id: appointmentId,
        consultation_id: appointmentId,
        id: appointmentId,
      }),
      url,
    };
  }

  if (head === 'consult') {
    if (second.toLowerCase() === 'doctors' && third) {
      const doctorId = requireId(third);
      if (!doctorId) return invalid(url, 'invalid');
      return {
        ok: true,
        target: target('DoctorProfile', {
          doctorData: { id: doctorId, doctor_id: doctorId },
        }),
        url,
      };
    }
    if (second.toLowerCase() === 'history') {
      return { ok: true, target: target('ConsultHistory'), url };
    }
    if (
      second.toLowerCase() === 'general' ||
      second.toLowerCase() === 'general-consultation'
    ) {
      return {
        ok: true,
        target: target('generalconsultationScreen', undefined, { requiresAuth: false }),
        url,
      };
    }
    if (second.toLowerCase() === 'concern' && third) {
      const categoryId = requireId(third);
      if (!categoryId) return invalid(url, 'invalid');
      return {
        ok: true,
        target: target('CategoryDoctor', { categoryId }),
        url,
      };
    }
  }

  if (head === 'doctor' || head === 'doctors') {
    const doctorId = requireId(second || firstQuery(query, ['doctor_id', 'doctorId']));
    if (!doctorId) {
      return { ok: true, target: target('AllDoctors', undefined, { requiresAuth: false }), url };
    }
    return {
      ok: true,
      target: target('DoctorProfile', {
        doctorData: { id: doctorId, doctor_id: doctorId },
      }),
      url,
    };
  }

  if (head === 'diet') {
    if (!second || second.toLowerCase() === 'weekly') {
      return {
        ok: true,
        target: target('DietScreen', { listType: 'all', viewAll: true, listOnly: true }, { requiresAuth: false }),
        url,
      };
    }
    const planId = requireId(second);
    if (!planId) return invalid(url, 'invalid');
    if (third.toLowerCase() === 'weekly') {
      return { ok: true, target: target('WeeklyMeal', { planId }), url };
    }
    if (third.toLowerCase() === 'meals' && fourth) {
      const mealId = requireId(fourth);
      if (!mealId) return invalid(url, 'invalid');
      return { ok: true, target: target('MealDetails', { planId, mealId }), url };
    }
    return {
      ok: true,
      target: target('DietPlanDetail', {
        planId,
        item: { id: planId, diet_plan_id: planId },
      }),
      url,
    };
  }

  if (
    head === 'packages' ||
    head === 'package' ||
    head === 'care-plan' ||
    head === 'care-plans' ||
    head === 'careplan'
  ) {
    const packageId =
      requireId(second.toLowerCase() === 'plans' ? third : second) ||
      requireId(firstQuery(query, ['id', 'package_id', 'packageId', 'planId']));
    if (!packageId) {
      return { ok: true, target: target('PackagesScreen', undefined, { requiresAuth: false }), url };
    }
    return {
      ok: true,
      target: target('PackagesScreen', { packageId, package_id: packageId, planId: packageId }, { requiresAuth: false }),
      url,
    };
  }

  if (head === 'yoga') {
    if (!second) {
      return { ok: true, target: target('YogaScreen', undefined, { requiresAuth: false }), url };
    }
    const sessionId = requireId(second);
    if (!sessionId) return invalid(url, 'invalid');
    return { ok: true, target: target('YogaSession', { sessionId, id: sessionId }), url };
  }

  if (head === 'prescriptions' || head === 'prescription') {
    const lookupId = requireId(second);
    if (!lookupId) return invalid(url, 'invalid');
    return {
      ok: true,
      target: target('PrescriptionDetail', {
        appointment_id: lookupId,
        consultation_id: lookupId,
        prescription_id: lookupId,
      }),
      url,
    };
  }

  if (head === 'notifications') {
    return { ok: true, target: target('Notifications'), url };
  }
  if (head === 'wishlist') {
    return { ok: true, target: target('Wishlist'), url };
  }
  if (head === 'rewards' || head === 'coupons') {
    return { ok: true, target: target('Rewards'), url };
  }
  if (head === 'search') {
    return { ok: true, target: target('SearchScreen', undefined, { requiresAuth: false }), url };
  }
  if (head === 'login' || head === 'welcome' || head === 'otp') {
    return { ok: true, target: tabTarget('Home'), url };
  }

  if (head === 'profile') {
    const section = second.toLowerCase();
    const entityId = third;

    if (section === 'orders') {
      if (!entityId) return { ok: true, target: target('OrderHistory'), url };
      const orderId = requireId(entityId);
      if (!orderId) return invalid(url, 'invalid');
      if (fourth.toLowerCase() === 'return') {
        return {
          ok: true,
          target: target('ReturnRequestScreen', { orderId, order_id: orderId }),
          url,
        };
      }
      return {
        ok: true,
        target: target('OrderDetailsScreen', {
          orderId,
          order_id: orderId,
          order: { id: orderId, order_id: orderId },
        }),
        url,
      };
    }

    if (section === 'appointments') {
      if (!entityId) return { ok: true, target: target('Appointments'), url };
      const appointmentId = requireId(entityId);
      if (!appointmentId) return invalid(url, 'invalid');
      return {
        ok: true,
        target: target('AppointmentDetails', {
          appointment_id: appointmentId,
          consultation_id: appointmentId,
          id: appointmentId,
        }),
        url,
      };
    }

    if (section === 'prescriptions') {
      const lookupId = requireId(entityId);
      if (!lookupId) return invalid(url, 'invalid');
      return {
        ok: true,
        target: target('PrescriptionDetail', {
          appointment_id: lookupId,
          consultation_id: lookupId,
          prescription_id: lookupId,
        }),
        url,
      };
    }

    if (section === 'chat' || section === 'chats') {
      if (!entityId) return { ok: true, target: target('Appointments'), url };
      const appointmentId = requireId(entityId);
      if (!appointmentId) return invalid(url, 'invalid');
      return {
        ok: true,
        target: target('ChatScreen', {
          appointmentId,
          role: 'patient',
          doctorName: firstQuery(query, ['doctor_name', 'doctorName']) || 'Doctor',
          patientName: firstQuery(query, ['patient_name', 'patientName']),
        }),
        url,
      };
    }

    if (section === 'video') {
      const appointmentId = requireId(entityId);
      if (!appointmentId) return invalid(url, 'invalid');
      return {
        ok: true,
        target: target('PatientVideoCallScreen', {
          appointmentId,
          appointment_id: appointmentId,
          consultation_id: appointmentId,
        }),
        url,
      };
    }

    if (section === 'receipts') {
      const consultationId = requireId(entityId);
      if (!consultationId) return invalid(url, 'invalid');
      return {
        ok: true,
        target: target('MedicalReceipt', {
          consultationId,
          consultation_id: consultationId,
        }),
        url,
      };
    }

    if (section === 'returns') {
      const returnId = requireId(entityId);
      if (!returnId) return invalid(url, 'invalid');
      return {
        ok: true,
        target: target('ReturnDetailsScreen', { returnId, return_id: returnId }),
        url,
      };
    }

    if (section === 'wishlist') return { ok: true, target: target('Wishlist'), url };
    if (section === 'rewards') return { ok: true, target: target('Rewards'), url };
    if (section === 'payments') {
      if (!entityId) return { ok: true, target: target('PaymentsScreen'), url };
      const transactionId = requireId(entityId);
      if (!transactionId) return invalid(url, 'invalid');
      return {
        ok: true,
        target: target('TransactionDetailsScreen', { transactionId }),
        url,
      };
    }
    if (section === 'records') return { ok: true, target: target('MedicalRecords'), url };
    if (section === 'diets') return { ok: true, target: target('MyDietsScreen'), url };
    if (section === 'edit') return { ok: true, target: target('EditProfile'), url };
  }

  if (TAB_SCREENS.has(segments[0])) {
    return { ok: true, target: tabTarget(segments[0]), url };
  }

  return invalid(url, 'unknown');
};
