const DAY_MS = 24 * 60 * 60 * 1000;

const readAppointmentDate = (item: any): number | null => {
  const raw =
    item?.appointment_date ||
    item?.date ||
    item?.slot_date ||
    item?.created_at ||
    item?.consultation_date;
  if (!raw) return null;
  const time = new Date(raw).getTime();
  return Number.isFinite(time) ? time : null;
};

/**
 * Period tabs on consultation history. Rows with no date stay visible so a
 * missing field does not look like an empty filter.
 */
export const isWithinConsultPeriod = (
  item: any,
  period: string,
  now: Date = new Date(),
): boolean => {
  if (!period || period === 'all') return true;
  const time = readAppointmentDate(item);
  if (time == null) return true;
  const age = now.getTime() - time;
  if (period === 'last_30_days') return age <= 30 * DAY_MS && age >= -DAY_MS;
  if (period === 'last_6_months') return age <= 183 * DAY_MS && age >= -DAY_MS;
  return true;
};
