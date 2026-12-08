const normalizeType = (value: unknown) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .trim();

const FOLLOW_UP_KEYS = ['follow_up', 'followup', 'follow_ups', 'followups'];

const isFollowUpFilter = (wanted: string) =>
  FOLLOW_UP_KEYS.includes(wanted) || wanted.includes('follow');

/** Follow-up chip must match follow-up rows only, including alternate API spellings. */
export const notificationMatchesType = (
  item: {
    type?: string;
    notificationType?: string;
    eventType?: string;
    title?: string;
    description?: string;
    rawData?: any;
  },
  typeFilter: string,
): boolean => {
  const wanted = normalizeType(typeFilter);
  if (!wanted || wanted === 'all' || wanted === 'all_types') return true;

  const fields = [
    item?.type,
    item?.notificationType,
    item?.eventType,
    item?.rawData?.notification_type,
    item?.rawData?.event_type,
    item?.rawData?.data?.notification_type,
    item?.rawData?.data?.type,
  ]
    .map(normalizeType)
    .filter(Boolean);

  if (isFollowUpFilter(wanted)) {
    const fieldHit = fields.some(field =>
      FOLLOW_UP_KEYS.some(key => field === key || field.includes('follow')),
    );
    const text = `${item?.title || ''} ${item?.description || ''}`;
    const textHit = /follow[\s_-]*ups?/i.test(text);
    return fieldHit || textHit;
  }

  return fields.some(field => field === wanted || field.includes(wanted));
};
