/** 12-hour wall clock. `18:00` and `18.00` both become `6:00 PM`. */
export const formatWallClock = (timeStr?: string): string => {
  if (!timeStr) return '';

  const raw = String(timeStr).trim();
  const match = raw.match(/(\d{1,2})[:.](\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!match) return raw;

  let hours = Number(match[1]);
  const minutes = match[2];
  const meridiemRaw = (match[4] || '').toUpperCase();

  if (!Number.isFinite(hours)) return raw;
  if (meridiemRaw === 'PM' && hours < 12) hours += 12;
  if (meridiemRaw === 'AM' && hours === 12) hours = 0;

  const meridiem = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${hour12}:${minutes} ${meridiem}`;
};
