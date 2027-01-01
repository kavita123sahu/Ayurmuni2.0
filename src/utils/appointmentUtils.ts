import { PAST_STATUS, UPCOMING_STATUS } from '../common/DataInterface';
import { formatWallClock } from './clockTime';

const normalizeStatus = (status?: string | null): string =>
  String(status || '')
    .trim()
    .toLowerCase();

/**
 * Prefer appointment_status over generic status so list cards match
 * detail (e.g. cancellation_requested vs confirmed).
 */
export const resolveAppointmentStatus = (item?: any): string => {
  if (item == null) return '';
  if (typeof item === 'string') return normalizeStatus(item);

  const root = item?.rawData ?? item;
  const appt = root?.appointment ?? item?.appointment ?? root;
  const candidates = [
    appt?.appointment_status,
    root?.appointment_status,
    item?.appointment_status,
    appt?.status,
    root?.status,
    item?.status,
  ]
    .map(normalizeStatus)
    .filter(Boolean);

  if (candidates.includes('cancellation_requested')) {
    return 'cancellation_requested';
  }

  return candidates[0] || '';
};

/** Patient-facing status label — keeps Cancellation Request consistent. */
export const formatAppointmentStatusLabel = (status?: string | null): string => {
  const key = normalizeStatus(status);
  if (!key) return '';
  // if (key === 'cancellation_requested') return 'Cancellation Request';
  if (key === 'testing' || key === 'test') return 'Processing';
  if (key === 'pending') return 'Pending';
  const raw = key.replace(/_/g, ' ').trim();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
};

/** Statuses where the patient can still reschedule the same appointment. */
export const RESCHEDULABLE_STATUSES = [
  ...UPCOMING_STATUS,
  'upcoming',
  'booked',
].filter(s => s !== 'cancelled' && s !== 'rescheduled');

/** Statuses that still allow Cancel (includes already-rescheduled). */
export const CANCELABLE_STATUSES = [
  'confirmed',
  'upcoming',
  'booked',
  'reschedule',
  'rescheduled',
  're-scheduled',
  're_scheduled',
];

/** Terminal / past statuses — never offer Reschedule or Cancel. */
export const NON_RESCHEDULABLE_STATUSES = [
  ...PAST_STATUS,
  'expired',
  'no_show',
  'noshow',
  // 'cancellation_requested',
  'rejected',
];

export const canRescheduleAppointment = (status?: string | null): boolean => {
  const value = normalizeStatus(status);
  if (!value) return false;
  if (NON_RESCHEDULABLE_STATUSES.includes(value)) return false;
  if (
    value === 'rescheduled' ||
    value === 're-scheduled' ||
    value === 're_scheduled'
  ) {
    return false;
  }
  return RESCHEDULABLE_STATUSES.includes(value);
};

/**
 * True when this appointment has already been rescheduled once.
 * After that, only Cancel should remain available.
 */
export const hasAlreadyRescheduled = (source?: any): boolean => {
  if (source == null) return false;

  if (typeof source === 'string') {
    const s = normalizeStatus(source);
    return (
      s === 'rescheduled' ||
      s === 're-scheduled' ||
      s === 're_scheduled'
    );
  }

  const root = source?.rawData ?? source;
  const appt = root?.appointment ?? root;
  const status = normalizeStatus(
    source?.status ??
      appt?.appointment_status ??
      root?.appointment_status ??
      appt?.status,
  );
  if (status === 'rescheduled') return true;
  // Display label variants from API
  if (status === 're-scheduled' || status === 're_scheduled') return true;

  const count = Number(
    appt?.reschedule_count ??
      root?.reschedule_count ??
      source?.reschedule_count ??
      0,
  );
  if (Number.isFinite(count) && count >= 1) return true;

  if (
    appt?.is_rescheduled === true ||
    root?.is_rescheduled === true ||
    appt?.already_rescheduled === true ||
    root?.already_rescheduled === true ||
    source?.is_rescheduled === true
  ) {
    return true;
  }

  if (
    appt?.previous_appointment_date ||
    appt?.original_appointment_date ||
    appt?.previous_start_time ||
    appt?.original_start_time ||
    root?.previous_appointment_date
  ) {
    return true;
  }

  return false;
};

/** Reschedule only when start is MORE than 2 hours away. */
export const RESCHEDULE_WINDOW_MINUTES = 120;
/** Refund on cancel only when start is MORE than 3 hours away. */
export const CANCEL_REFUND_WINDOW_MINUTES = 180;

/**
 * True when appointment start is still MORE than `windowMinutes` away
 * (used for reschedule lock + refund eligibility).
 */
export const isWithinModifyWindow = (
  dateStr?: string,
  timeStr?: string,
  windowMinutes = CANCEL_REFUND_WINDOW_MINUTES,
): boolean => {
  const date = String(dateStr || '').trim();
  const time = String(timeStr || '').trim();
  if (!date) return false;

  const mins = getMinutesUntilAppointment(date, time || undefined);
  if (mins == null || !Number.isFinite(mins)) return false;
  if (mins <= 0) return false;

  const lockWindow = Math.max(
    1,
    Math.floor(Number(windowMinutes) || CANCEL_REFUND_WINDOW_MINUTES),
  );
  if (mins <= lockWindow) return false;
  return true;
};

/** Cancel refund initiates only outside the 3-hour lock window. */
export const isCancelRefundEligible = (
  dateStr?: string,
  timeStr?: string,
): boolean =>
  isWithinModifyWindow(dateStr, timeStr, CANCEL_REFUND_WINDOW_MINUTES);

/**
 * Allow reschedule when status is reschedulable, not already rescheduled once,
 * and start is MORE than `windowMinutes` away (default 2 hours).
 */
export const canModifyAppointment = (
  status?: string | null,
  dateStr?: string,
  timeStr?: string,
  windowMinutes = RESCHEDULE_WINDOW_MINUTES,
  item?: any,
): boolean => {
  if (hasAlreadyRescheduled(item ?? status)) return false;
  if (!canRescheduleAppointment(status)) return false;
  return isWithinModifyWindow(dateStr, timeStr, windowMinutes);
};

/** Reschedule button — hidden inside 2h window and after one successful reschedule. */
export const canOfferReschedule = (
  status?: string | null,
  dateStr?: string,
  timeStr?: string,
  item?: any,
  windowMinutes = RESCHEDULE_WINDOW_MINUTES,
): boolean => canModifyAppointment(status, dateStr, timeStr, windowMinutes, item);

/**
 * Cancel stays available for cancelable statuses until the visit starts,
 * even inside the 3-hour window (refund may not apply — see isCancelRefundEligible).
 */
export const canOfferCancel = (
  status?: string | null,
  dateStr?: string,
  timeStr?: string,
  _windowMinutes?: number,
): boolean => {
  const value = normalizeStatus(status);
  if (!value) return false;
  if (
    [
      'cancelled',
      'canceled',
      'completed',
      'missed',
      'expired',
      'no_show',
      'noshow',
      'rejected',
      // 'cancellation_requested',
    ].includes(value)
  ) {
    return false;
  }
  if (!CANCELABLE_STATUSES.includes(value)) return false;

  const date = String(dateStr || '').trim();
  const time = String(timeStr || '').trim();
  if (!date) return true;

  const mins = getMinutesUntilAppointment(date, time || undefined);
  if (mins == null || !Number.isFinite(mins)) return true;
  // Hide cancel once the consultation has started / passed
  return mins > 0;
};

/** Resolve date/time from list or detail appointment payloads. */
export const resolveAppointmentDateTime = (
  item: any,
): { date?: string; time?: string } => {
  if (!item) return {};
  const root = item?.rawData ?? item;
  const appt = root?.appointment ?? item?.appointment ?? root;
  const date = String(
    item?.date ||
      appt?.appointment_date ||
      appt?.date ||
      root?.appointment_date ||
      '',
  ).trim();
  const time = String(
    item?.time ||
      appt?.start_time ||
      appt?.time ||
      root?.start_time ||
      '',
  ).trim();
  return {
    date: date || undefined,
    time: time || undefined,
  };
};

/** Receipt is available for any consultation that has an id (including past). */
export const canShowConsultationReceipt = (
  status?: string | null,
  consultationId?: string | null,
): boolean => {
  if (consultationId != null && String(consultationId).trim() !== '') {
    return true;
  }
  // Fallback: allow for known past statuses even if id wiring is odd
  return NON_RESCHEDULABLE_STATUSES.includes(normalizeStatus(status));
};

/**
 * Any screen/object that represents an appointment may store ids on different fields.
 * Pass the whole item (or `{ rawData, appointment }`) into the helpers below.
 */
export type AppointmentIdSource = {
  consultation_id?: string | null;
  appointment_id?: string | null;
  id?: string | null;
  rawData?: any;
  appointment?: any;
};

export type AppointmentIds = {
  /** Preferred for video call API (`/appointments/{id}/call/`) */
  appointmentId: string;
  /** Used by chat, detail lookup, and video call fallback */
  consultationId: string;
};

const firstNonEmpty = (values: Array<string | null | undefined>): string => {
  for (const value of values) {
    if (value != null && String(value).trim() !== '') {
      return String(value).trim();
    }
  }
  return '';
};

/** Reads both ids from list items, detail API responses, or route params. */
export function getAppointmentIds(
  source?: AppointmentIdSource | null,
): AppointmentIds {
  if (!source) {
    return { appointmentId: '', consultationId: '' };
  }

  const appointmentId = firstNonEmpty([
    source.appointment_id,
    source.rawData?.appointment_id,
    source.appointment?.appointment_id,
    source.id,
    source.rawData?.id,
    source.appointment?.id,
    source.rawData?.appointment?.id,
  ]);

  const consultationId = firstNonEmpty([
    source.consultation_id,
    source.rawData?.consultation_id,
    source.appointment?.consultation_id,
    source.rawData?.appointment?.consultation_id,
  ]);

  return { appointmentId, consultationId };
}

/** Detail/chat/action APIs — prefers consultation id, then appointment id. */
export function resolveAppointmentLookupId(
  source?: AppointmentIdSource | null,
): string {
  const { appointmentId, consultationId } = getAppointmentIds(source);
  return consultationId || appointmentId;
}

/** Video call API — prefers appointment id, then consultation id. */
export function getVideoCallId(source?: AppointmentIdSource | null): string {
  const { appointmentId, consultationId } = getAppointmentIds(source);
  return appointmentId || consultationId;
}

/** Route params for PatientVideoCallScreen. */
export function buildVideoCallNavParams(
  source?: AppointmentIdSource | null,
  extras?: {
    role?: 'doctor' | 'patient';
    otherPartyName?: string;
    otherPartyImage?: string;
  },
) {
  const ids = getAppointmentIds(source);
  const primaryId = ids.appointmentId || ids.consultationId;
  const slot = resolveAppointmentSlot(source);

  return {
    appointmentId: primaryId,
    ...(ids.consultationId ? { consultationId: ids.consultationId } : {}),
    ...(slot.date ? { appointmentDate: slot.date } : {}),
    ...(slot.startTime ? { startTime: slot.startTime } : {}),
    ...(slot.endTime ? { endTime: slot.endTime } : {}),
    ...extras,
  };
}

/** Date / start / end from list items, raw API rows or detail payloads. */
export function resolveAppointmentSlot(source?: any): {
  date?: string;
  startTime?: string;
  endTime?: string;
} {
  if (!source) return {};
  const root = source?.rawData ?? source;
  const appt = source?.appointment ?? root?.appointment ?? root;
  const pick = (...values: any[]) => {
    const found = values.find(v => v != null && String(v).trim() !== '');
    return found != null ? String(found).trim() : undefined;
  };
  return {
    date: pick(source?.date, appt?.appointment_date, root?.appointment_date),
    startTime: pick(source?.time, appt?.start_time, root?.start_time),
    endTime: pick(source?.endTime, appt?.end_time, root?.end_time),
  };
}

/** Slot start / end timestamps; `endMs` is null when end_time is missing or invalid. */
export function getAppointmentSlotMs(
  date?: string,
  startTime?: string,
  endTime?: string,
): { startMs: number | null; endMs: number | null } {
  const start = parseAppointmentStart(date, startTime);
  const end = endTime ? parseAppointmentStart(date, endTime) : null;
  const startMs = start ? start.getTime() : null;
  const endMs =
    end && (startMs == null || end.getTime() > startMs) ? end.getTime() : null;
  return { startMs, endMs };
}

/** Params for AppointmentDetails screen. */
export function buildAppointmentDetailsParams(
  source?: AppointmentIdSource | null,
) {
  const ids = getAppointmentIds(source);
  const lookupId = ids.consultationId || ids.appointmentId;

  return {
    consultation_id: lookupId,
    appointment_id: ids.appointmentId || lookupId,
  };
}

export function normalizeAppointmentListItem(item: any) {
  const ids = getAppointmentIds({ rawData: item, ...item });
  const root = item?.rawData ?? item;
  const doctor = root?.doctor ?? item?.doctor ?? {};
  const appointment = root?.appointment ?? item ?? {};

  const doctorName =
    doctor?.doctor_name ||
    doctor?.full_name ||
    doctor?.name ||
    item?.doctorName ||
    '';

  const image =
    doctor?.doctor_image ||
    doctor?.profile_image ||
    doctor?.image ||
    item?.image ||
    '';

  const specialty =
    doctor?.doctor_specialization ||
    (Array.isArray(doctor?.health_diseases)
      ? doctor.health_diseases.map((i: any) => i?.name).filter(Boolean).join(', ')
      : '') ||
    item?.therapies ||
    '';

  const date =
    appointment?.appointment_date ??
    item?.appointment_date ??
    item?.date ??
    '';

  const time =
    appointment?.start_time ??
    item?.start_time ??
    item?.time ??
    '';

  const endTime = appointment?.end_time || item?.end_time || null;
  const timeLabel = formatAppointmentTimeLabel(time);
  const endTimeLabel = endTime ? formatAppointmentTimeLabel(endTime) : null;
  const timeRangeLabel =
    timeLabel && endTimeLabel
      ? `${timeLabel} – ${endTimeLabel}`
      : timeLabel;

  const patient =
    appointment?.patient ?? root?.patient ?? item?.patient ?? null;
  const patientId = String(
    patient?.id ??
      patient?.patient_id ??
      patient?.user_id ??
      appointment?.patient_id ??
      root?.patient_id ??
      item?.patient_id ??
      '',
  ).trim();
  const patientName = String(
    patient?.patient_name ??
      patient?.full_name ??
      patient?.name ??
      item?.patientName ??
      '',
  ).trim();

  // Who cancelled / missed — support common API field names
  const cancelledByRaw =
    appointment?.cancelled_by ??
    appointment?.canceled_by ??
    appointment?.cancelled_by_role ??
    appointment?.cancelled_by_type ??
    appointment?.cancellation_actor ??
    root?.cancelled_by ??
    item?.cancelled_by ??
    '';
  const missedByRaw =
    appointment?.missed_by ??
    appointment?.missed_by_role ??
    appointment?.no_show_by ??
    root?.missed_by ??
    item?.missed_by ??
    '';
  const formatActor = (raw: any) => {
    const key = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_');
    if (!key) return '';
    if (key.includes('doctor') || key === 'provider' || key === 'clinic') {
      return 'Doctor';
    }
    if (key.includes('patient') || key.includes('user') || key === 'customer') {
      return 'You';
    }
    if (key.includes('system') || key.includes('admin') || key.includes('auto')) {
      return 'System';
    }
    return String(raw)
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());
  };

  return {
    consultation_id: ids.consultationId || ids.appointmentId,
    appointment_id: ids.appointmentId || ids.consultationId,
    doctorName,
    specialty,
    therapies: Array.isArray(doctor?.health_diseases)
      ? doctor.health_diseases.map((i: any) => i.name).join(', ')
      : specialty,
    date,
    time,
    timeLabel,
    timeRangeLabel,
    endTime,
    endTimeLabel,
    status: resolveAppointmentStatus({
      appointment,
      appointment_status: item?.appointment_status ?? appointment?.appointment_status,
      status: item?.status ?? appointment?.status,
      rawData: root,
    }),
    call_status:
      appointment?.call_status ??
      item?.call_status ??
      item?.rawData?.call_status,
    doctor_join:
      appointment?.doctor_join ??
      item?.doctor_join ??
      root?.doctor_join ??
      item?.rawData?.doctor_join,
    cancelledBy: formatActor(cancelledByRaw),
    missedBy: formatActor(missedByRaw),
    image,
    patientId,
    patientName,
    patient,
    rawData: root,
  };
}

/** Human label for who cancelled / missed (list + details). */
export function getAppointmentActorLabel(item: any): string {
  const normalized =
    item?.cancelledBy || item?.missedBy
      ? item
      : normalizeAppointmentListItem(item);
  const status = String(
    normalized?.status || resolveAppointmentStatus(item) || '',
  ).toLowerCase();
  if (['cancelled', 'canceled', 'cancellation_requested'].includes(status)) {
    return normalized?.cancelledBy
      ? `Cancelled by ${normalized.cancelledBy}`
      : '';
  }
  if (['missed', 'no_show', 'noshow'].includes(status)) {
    return normalized?.missedBy
      ? `Missed by ${normalized.missedBy}`
      : normalized?.cancelledBy
        ? `Missed by ${normalized.cancelledBy}`
        : '';
  }
  return '';
}

/** Appointment patient id for active-profile / switch checks. */
export function getAppointmentPatientId(item: any): string {
  if (!item) return '';
  if (item?.patientId) return String(item.patientId).trim();
  const normalized = normalizeAppointmentListItem(item);
  return String(normalized?.patientId || '').trim();
}

/** Local calendar date parts — avoids UTC midnight shift on `YYYY-MM-DD`. */
const parseLocalDateParts = (
  dateStr?: string,
): { year: number; month: number; day: number } | null => {
  if (!dateStr) return null;
  const raw = String(dateStr).trim();

  let match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
    };
  }

  // DD-MM-YYYY / DD/MM/YYYY
  match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (match) {
    return {
      year: Number(match[3]),
      month: Number(match[2]),
      day: Number(match[1]),
    };
  }

  const fallback = new Date(raw);
  if (Number.isNaN(fallback.getTime())) return null;
  return {
    year: fallback.getFullYear(),
    month: fallback.getMonth() + 1,
    day: fallback.getDate(),
  };
};

const parseTimeParts = (
  timeStr?: string,
): { hours: number; minutes: number; seconds: number } | null => {
  if (!timeStr) return null;
  const raw = String(timeStr).trim();

  // Full ISO / datetime → let Date parse (keeps timezone)
  if (/T/.test(raw) || /^\d{4}-\d{2}-\d{2}\s+\d{1,2}:/.test(raw)) {
    const iso = new Date(raw);
    if (!Number.isNaN(iso.getTime())) {
      return {
        hours: iso.getHours(),
        minutes: iso.getMinutes(),
        seconds: iso.getSeconds(),
      };
    }
  }

  const match = raw.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] || 0);
  const meridiem = match[4]?.toUpperCase();

  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;

  return { hours, minutes, seconds };
};

const parseAppointmentStart = (dateStr?: string, timeStr?: string): Date | null => {
  const timeRaw = timeStr != null ? String(timeStr).trim() : '';

  // Prefer full datetime on the time field
  if (timeRaw && (/T/.test(timeRaw) || /^\d{4}-\d{2}-\d{2}/.test(timeRaw))) {
    const iso = new Date(timeRaw);
    if (!Number.isNaN(iso.getTime())) {
      return iso;
    }
  }

  const parts = parseLocalDateParts(dateStr);
  if (!parts) {
    if (timeRaw) {
      const onlyTime = new Date(timeRaw);
      if (!Number.isNaN(onlyTime.getTime())) return onlyTime;
    }
    return null;
  }

  const timeParts = parseTimeParts(timeRaw);
  const hours = timeParts?.hours ?? 0;
  const minutes = timeParts?.minutes ?? 0;
  const seconds = timeParts?.seconds ?? 0;

  return new Date(
    parts.year,
    parts.month - 1,
    parts.day,
    hours,
    minutes,
    seconds,
    0,
  );
};

/** Soonest upcoming first (date + start time). */
export function sortAppointmentsByDateTime(items: any[] = []): any[] {
  return [...items].sort((a, b) => {
    const aStart =
      parseAppointmentStart(a?.date, a?.time)?.getTime() ??
      new Date(a?.date || 0).getTime();
    const bStart =
      parseAppointmentStart(b?.date, b?.time)?.getTime() ??
      new Date(b?.date || 0).getTime();
    return aStart - bStart;
  });
}

export function filterUpcomingAppointments(items: any[] = [], limit?: number) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const upcoming = sortAppointmentsByDateTime(
    items
      .map(item => normalizeAppointmentListItem(item))
      .filter(item => {
        const status = String(item.status || '').toLowerCase();
        if (!UPCOMING_STATUS.includes(status)) {
          return false;
        }

        const appointmentDate = new Date(item.date);
        if (Number.isNaN(appointmentDate.getTime())) {
          return false;
        }

        appointmentDate.setHours(0, 0, 0, 0);
        return appointmentDate >= today;
      }),
  );

  if (typeof limit === 'number') {
    return upcoming.slice(0, limit);
  }

  return upcoming;
}

const ENDED_CALL_STATUSES = new Set([
  'ended',
  'left',
  'completed',
  'cancelled',
  'canceled',
  'no_show',
  'missed',
  'rejected',
]);

/** True when appointment should leave Home "Upcoming" (ended call or past end_time). */
export function isAppointmentFinished(raw: any): boolean {
  const item = normalizeAppointmentListItem(raw);
  const callStatus = String(item.call_status || '').toLowerCase().trim();
  if (ENDED_CALL_STATUSES.has(callStatus)) {
    return true;
  }

  return isAppointmentInPast(raw);
}

/**
 * True when appointment end (or start + 60m grace) is already over.
 * Ignores status — use for Add to Calendar (show even if completed, hide if past).
 */
export function isAppointmentInPast(raw: any): boolean {
  const item = normalizeAppointmentListItem(raw);
  const now = Date.now();

  const start = parseAppointmentStart(item.date, item.time);
  const parsedEnd = item.endTime
    ? parseAppointmentStart(item.date, item.endTime)
    : null;
  // Ignore bad end_time (missing / before start) so the slot is not hidden early
  const end =
    parsedEnd && (!start || parsedEnd.getTime() > start.getTime())
      ? parsedEnd
      : null;
  if (end && now >= end.getTime()) {
    return true;
  }

  // No usable end_time: treat as past ~60 min after start
  if (start && !end && now >= start.getTime() + 60 * 60 * 1000) {
    return true;
  }

  if (!start && item.date) {
    const day = new Date(item.date);
    if (!Number.isNaN(day.getTime())) {
      day.setHours(23, 59, 59, 999);
      return now > day.getTime();
    }
  }

  return false;
}

export function filterActiveHomeAppointments(items: any[] = []): any[] {
  return sortAppointmentsByDateTime(
    items.filter(item => !isAppointmentFinished(item)),
  );
}

export const formatAppointmentDayLabel = (dateStr?: string) => {
  if (!dateStr) {
    return '';
  }

  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) {
    return dateStr;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);

  if (target.getTime() === today.getTime()) {
    return 'Today';
  }

  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (target.getTime() === tomorrow.getTime()) {
    return 'Tomorrow';
  }

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
};

/** Weekday name: Thu / Thursday */
export const formatAppointmentWeekday = (
  dateStr?: string,
  short = true,
): string => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', {
    weekday: short ? 'short' : 'long',
  });
};

/** Calendar date: 31 Jul 2026 */
export const formatAppointmentDateFull = (dateStr?: string): string => {
  if (!dateStr) return '';
  const trimmed = String(dateStr).trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (ymd) {
    const date = new Date(
      Number(ymd[1]),
      Number(ymd[2]) - 1,
      Number(ymd[3]),
    );
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return String(dateStr);
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

/** 12-hour clock from a Date. Does not follow the phone's 24-hour setting. */
export const formatClockTime = (date: Date): string => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const meridiem = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${hour12}:${minutes} ${meridiem}`;
};

/** Always 12-hour wall clock, e.g. `10:30 AM` (never 24-hour `22:30`). */
export const formatAppointmentTimeLabel = (timeStr?: string) =>
  formatWallClock(timeStr);

/** Normalize history/recent API item into display fields */
// export const getConsultationScheduleLabels = (item: any) => {
//   const dateRaw =
//     item?.date ||
//     item?.appointment_date ||
//     item?.appointment?.appointment_date ||
//     '';
//   const timeRaw =
//     item?.time ||
//     item?.start_time ||
//     item?.appointment?.start_time ||
//     '';
//   const status =
//     item?.status ||
//     item?.appointment_status ||
//     item?.appointment?.appointment_status ||
//     '';
// const endTime = item?.end_time || item?.appointment?.end_time || null;

export const getConsultationScheduleLabels = (item: any) => {
  const dateRaw =
    item?.date ||
    item?.appointment_date ||
    item?.appointment?.appointment_date ||
    '';

  const timeRaw =
    item?.time ||
    item?.start_time ||
    item?.appointment?.start_time ||
    '';

  const status = resolveAppointmentStatus(item);

  const endTime =
    item?.end_time ||
    item?.appointment?.end_time ||
    null;

  // Always show weekday: Monday, Tuesday, Wednesday...
  const weekday = formatAppointmentWeekday(dateRaw);

  // Don't use Today/Tomorrow label
  const dayLabel = weekday;

  const dateLabel = formatAppointmentDateFull(dateRaw);

  const timeLabel = formatAppointmentTimeLabel(timeRaw);

  const endTimeLabel = endTime
    ? formatAppointmentTimeLabel(endTime)
    : null;

  return {
    dateRaw,
    timeRaw,
    status: String(status || ''),
    weekday,
    dayLabel,
    dateLabel,
    timeLabel,
    endTimeLabel,

    // Example:
    // Monday · 31 Jul 2026 · 10:30 AM
    scheduleLine: [weekday, dateLabel, timeLabel]
      .filter(Boolean)
      .join(' · '),
  };
};

export const formatDoctorDisplayName = (name?: string) => {
  const trimmed = String(name || '').trim();
  if (!trimmed) {
    return 'Doctor';
  }
  return /^dr\.?\s/i.test(trimmed) ? trimmed : `Dr. ${trimmed}`;
};

export const getMinutesUntilAppointment = (
  dateStr?: string,
  timeStr?: string,
): number | null => {
  const start = parseAppointmentStart(dateStr, timeStr);
  if (!start) {
    return null;
  }

  // Signed minutes: negative = already started/past
  return Math.ceil((start.getTime() - Date.now()) / 60000);
};

export type JoinableAppointment = {
  item: ReturnType<typeof normalizeAppointmentListItem>;
  minutesLeft: number;
  isLive: boolean;
};

const DEFAULT_JOIN_WINDOW_MINUTES = 5;

/** Call states that close the join window (patient `left` can still rejoin inside the slot). */
const JOIN_CLOSED_CALL_STATUSES = new Set([
  'ended',
  'completed',
  'cancelled',
  'canceled',
  'no_show',
  'missed',
  'rejected',
]);

/** Appointment states that can still have a live consultation. */
const JOINABLE_APPOINTMENT_STATUSES = new Set([
  'confirmed',
  'upcoming',
  'booked',
  'scheduled',
  'reschedule',
  'rescheduled',
  're-scheduled',
  're_scheduled',
  'cancellation_requested',
  'in_progress',
  'ongoing',
  'started',
  'live',
]);

export const isActiveAppointmentStatus = (status?: string | null) =>
  JOINABLE_APPOINTMENT_STATUSES.has(String(status || '').trim().toLowerCase());

/** Start / effective end (end_time, or start + 15 min) of an appointment slot. */
const getSlotBounds = (item: ReturnType<typeof normalizeAppointmentListItem>) => {
  const start = parseAppointmentStart(item.date, item.time);
  if (!start) return null;
  const end = item.endTime ? parseAppointmentStart(item.date, item.endTime) : null;
  const endMs =
    end && end.getTime() > start.getTime()
      ? end.getTime()
      : start.getTime() + 15 * 60 * 1000;
  return { startMs: start.getTime(), endMs };
};

/** True while the appointment is inside its join window (5 min before start → end). */
export function isAppointmentJoinable(
  raw: any,
  windowMinutes = DEFAULT_JOIN_WINDOW_MINUTES,
): boolean {
  if (!raw) return false;
  const item = normalizeAppointmentListItem(raw);
  const callStatus = String(item.call_status || '').toLowerCase().trim();
  const appointmentStatus = String(item.status || '').toLowerCase().trim();
  if (JOIN_CLOSED_CALL_STATUSES.has(callStatus)) return false;
  // Completed / cancelled visits must not stay Live, even if call_status is stale.
  if (appointmentStatus && !isActiveAppointmentStatus(appointmentStatus)) {
    return false;
  }
  if (callStatus !== 'in_progress' && !isActiveAppointmentStatus(appointmentStatus)) {
    return false;
  }
  const bounds = getSlotBounds(item);
  if (!bounds) return callStatus === 'in_progress';
  const now = Date.now();
  if (now >= bounds.endMs) return false;
  if (callStatus === 'in_progress') return true;
  return bounds.startMs - now <= windowMinutes * 60 * 1000;
}

/** ms until the join window opens or closes (null when nothing changes anymore). */
export function getMsUntilJoinWindowChange(
  raw: any,
  windowMinutes = DEFAULT_JOIN_WINDOW_MINUTES,
): number | null {
  if (!raw) return null;
  const item = normalizeAppointmentListItem(raw);
  const appointmentStatus = String(item.status || '').toLowerCase().trim();
  if (appointmentStatus && !isActiveAppointmentStatus(appointmentStatus)) {
    return null;
  }
  const bounds = getSlotBounds(item);
  if (!bounds) return null;
  const now = Date.now();
  const opensAt = bounds.startMs - windowMinutes * 60 * 1000;
  const next = [opensAt, bounds.endMs].find(t => t > now);
  return next != null ? next - now : null;
}

/**
 * Home "Join Now" banner — same rules as list/details Join:
 * - Show from `windowMinutes` (default 5) before start until end_time
 *   (no end_time → start + 15 min)
 * - Doctor started early (`in_progress`) → show until end_time
 * - Hide when end_time is reached, or call is ended/completed/cancelled
 */
export function getJoinableAppointment(
  items: any[] = [],
  windowMinutes = DEFAULT_JOIN_WINDOW_MINUTES,
): JoinableAppointment | null {
  const now = Date.now();
  const windowMs = windowMinutes * 60 * 1000;

  for (const raw of items) {
    const item = normalizeAppointmentListItem(raw);
    const callStatus = String(item.call_status || '').toLowerCase().trim();

    // Doctor finished / cancelled consultation → no Join (matches list/details)
    if (JOIN_CLOSED_CALL_STATUSES.has(callStatus)) {
      continue;
    }

    const start = parseAppointmentStart(item.date, item.time);
    if (!start) {
      continue;
    }

    const end = item.endTime
      ? parseAppointmentStart(item.date, item.endTime)
      : null;
    const validEnd =
      end && end.getTime() > start.getTime() ? end : null;

    // Without a usable end_time, treat the slot as ending 15 min after start
    const endMs = validEnd
      ? validEnd.getTime()
      : start.getTime() + 15 * 60 * 1000;

    // Slot ended → remove banner (even if call_status stuck on in_progress)
    if (now >= endMs) {
      continue;
    }

    const msUntilStart = start.getTime() - now;

    // Doctor already started — show even if before the 5‑min pre-window
    if (callStatus === 'in_progress') {
      return {
        item,
        // Floor so 3:45→3:48 shows 3 min left; 0 when under a minute
        minutesLeft: Math.max(0, Math.floor((endMs - now) / 60000)),
        isLive: true,
      };
    }

    // Not yet inside the pre-start window (e.g. 9:12 slot → visible from 9:07)
    if (msUntilStart > windowMs) {
      continue;
    }

    // Skip terminal appointment statuses
    if (!isActiveAppointmentStatus(item.status)) {
      continue;
    }

    const withinPreWindow = msUntilStart >= 0;
    const afterStartBeforeEnd = msUntilStart < 0 && now < endMs;

    if (withinPreWindow || afterStartBeforeEnd) {
      // Before start → minutes until start; after start → minutes until end
      const minutesLeft = withinPreWindow
        ? Math.max(0, Math.ceil(msUntilStart / 60000))
        : Math.max(0, Math.floor((endMs - now) / 60000));
      return {
        item,
        minutesLeft,
        isLive: false,
      };
    }
  }

  return null;
}
