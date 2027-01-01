const AYURMUNI_WEB = 'https://www.ayurmuni.com';

const sharePath = (path: string, id?: string | null) => {
  const value = String(id ?? '').trim();
  if (!value) return `${AYURMUNI_WEB}/${path}`;
  return `${AYURMUNI_WEB}/${path}/${encodeURIComponent(value)}`;
};

/** Live website product page. App Links / Universal Links open this same path in the app. */
export const getProductShareUrl = (variantId?: string | null) => {
  const id = String(variantId ?? '').trim();
  if (!id) return '';
  return sharePath('products', id);
};

export const getDoctorShareUrl = (doctorId?: string | null) => {
  const id = String(doctorId ?? '').trim();
  if (!id) return '';
  return sharePath('doctors', id);
};

export const getDietShareUrl = (planId?: string | null) => {
  const id = String(planId ?? '').trim();
  if (!id) return '';
  return sharePath('diet', id);
};

export const getYogaShareUrl = (sessionId?: string | null) => {
  const id = String(sessionId ?? '').trim();
  if (!id) return '';
  return sharePath('yoga', id);
};

export const getCarePlanShareUrl = (packageId?: string | null) =>
  sharePath('packages', packageId);

export const getAppointmentShareUrl = (appointmentId?: string | null) => {
  const id = String(appointmentId ?? '').trim();
  if (!id) return '';
  return sharePath('appointment', id);
};

const cleanSharePart = (value?: string | number | null) => {
  const text = String(value ?? '').trim();
  return text || '';
};

const formatSharePrice = (value?: string | number | null) => {
  if (value == null || value === '') return '';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return cleanSharePart(value);
  const decimals = Number.isInteger(amount) ? 0 : 2;
  return `₹${amount.toFixed(decimals)}`;
};

/** Four identifying lines: module + name, detail, extra detail, URL. */
export const getModuleShareMessage = (args: {
  module: string;
  name?: string | null;
  detail?: string | null;
  extra?: string | null;
  url?: string | null;
}) =>
  [
    [cleanSharePart(args.module), cleanSharePart(args.name)].filter(Boolean).join(': '),
    cleanSharePart(args.detail) || null,
    cleanSharePart(args.extra) || null,
    cleanSharePart(args.url) || null,
  ]
    .filter(Boolean)
    .join('\n');

export const getPageShareMessage = (args: {
  title?: string | null;
  url?: string | null;
}) =>
  getModuleShareMessage({
    module: '',
    name: args.title,
    url: args.url,
  });

export const getProductShareMessage = (args: {
  name?: string | null;
  size?: string | null;
  price?: string | number | null;
  url?: string | null;
}) =>
  getModuleShareMessage({
    module: 'Product',
    name: args.name || 'Ayurmuni product',
    detail: cleanSharePart(args.size) ? `Size: ${cleanSharePart(args.size)}` : '',
    extra: formatSharePrice(args.price) ? `Price: ${formatSharePrice(args.price)}` : '',
    url: args.url,
  });

export const getDoctorShareMessage = (args: {
  name?: string | null;
  specialty?: string | null;
  fee?: string | number | null;
  dietitian?: boolean;
  url?: string | null;
}) =>
  getModuleShareMessage({
    module: args.dietitian ? 'Dietitian' : 'Doctor',
    name: args.name,
    detail: cleanSharePart(args.specialty),
    extra: formatSharePrice(args.fee) ? `Fee: ${formatSharePrice(args.fee)}` : '',
    url: args.url,
  });

export const getDietShareMessage = (args: {
  name?: string | null;
  duration?: string | null;
  price?: string | number | null;
  url?: string | null;
}) =>
  getModuleShareMessage({
    module: 'Diet Plan',
    name: args.name,
    detail: cleanSharePart(args.duration)
      ? `Duration: ${cleanSharePart(args.duration)}`
      : '',
    extra: formatSharePrice(args.price) ? `Price: ${formatSharePrice(args.price)}` : '',
    url: args.url,
  });

export const getYogaShareMessage = (args: {
  name?: string | null;
  duration?: string | null;
  level?: string | null;
  url?: string | null;
}) =>
  getModuleShareMessage({
    module: 'Yoga',
    name: args.name,
    detail: cleanSharePart(args.duration)
      ? `Duration: ${cleanSharePart(args.duration)}`
      : '',
    extra: cleanSharePart(args.level) ? `Level: ${cleanSharePart(args.level)}` : '',
    url: args.url,
  });

export const getCarePlanShareMessage = (args: {
  name?: string | null;
  duration?: string | null;
  price?: string | number | null;
  url?: string | null;
}) =>
  getModuleShareMessage({
    module: 'Care Plan',
    name: args.name,
    detail: cleanSharePart(args.duration),
    extra: formatSharePrice(args.price) ? `Price: ${formatSharePrice(args.price)}` : '',
    url: args.url,
  });

export const getAppointmentShareMessage = (args: {
  doctorName?: string | null;
  patientPhone?: string | null;
  date?: string | null;
  time?: string | null;
  status?: string | null;
  hospitalName?: string | null;
  consultationMode?: string | null;
  appointmentId?: string | null;
  url?: string | null;
}) => {
  const mode = String(args.consultationMode || 'Video consultation').trim();
  const isVideo =
    /video|online|virtual/i.test(mode) || !/in[- ]?person|clinic/i.test(mode);
  const phone = String(args.patientPhone || '').trim();
  const appointmentUrl =
    cleanSharePart(args.url) || getAppointmentShareUrl(args.appointmentId);

  const lines = [
    '🏥 *Ayurmuni Appointment Confirmation*',
    '',
    `👨‍⚕️ Doctor: ${args.doctorName || '—'}`,
    args.hospitalName ? `🏥 Clinic: ${args.hospitalName}` : null,
    '',
    `📅 Date: ${args.date || '—'}`,
    `⏰ Time: ${args.time || '—'}`,
    `📍 Status: ${args.status || 'Confirmed'}`,
    mode ? `💻 Mode: ${mode}` : null,
    phone ? `📞 Patient contact: ${phone}` : null,
    '',
    '— How to open this appointment —',
    appointmentUrl
      ? '1. Tap the appointment link below to open it in the Ayurmuni app.'
      : '1. Open the *Ayurmuni* app on your phone.',
    '2. Go to *My Appointments* from Home or Profile.',
    phone
      ? `3. Sign in with the registered patient number *${phone}*.`
      : '3. Sign in with the registered patient mobile number used for this booking.',
    '4. Open this appointment and tap *Join* / *Start consultation*.',
    isVideo
      ? '5. Allow camera & microphone when prompted for your video call.'
      : '5. Follow in-app directions for your clinic visit.',
    appointmentUrl ? '' : null,
    appointmentUrl || null,
    '',
    'Thank you for choosing Ayurmuni 🌿',
    'Shared via Ayurmuni App',
  ];

  return lines.filter(line => line != null).join('\n');
};
