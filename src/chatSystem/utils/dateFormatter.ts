import { formatClockTime } from '../../utils/appointmentUtils';

/** Always show wall-clock time with AM/PM (e.g. 10:45 AM). */
export const formatMessageTime = (dateString: string): string => {
  if (!dateString) return '';

  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';

  return formatClockTime(date);
};
