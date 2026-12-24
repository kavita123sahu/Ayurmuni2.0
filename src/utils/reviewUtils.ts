import { Asset } from 'react-native-image-picker';
import { UploadProfilePhoto } from '../services/ProfileServices';

export type ReviewEntityType = 'doctor' | 'product' | 'diet_plan';

export const REVIEW_UPLOAD_DIRS = {
  doctor: 'review_files',
  product: 'review_files',
  diet_plan: 'review_files',
} as const;

export type ReviewSubmitPayload = {
  rating: number;
  review: string;
  image_urls?: string[];
  appointment_id?: string;
  order_id?: string;
  variant_id?: string;
  patient_diet_plan_id?: string;
  tags?: string[];
};

/** Normalize AWS / CDN URL from `user/upload/` responses across call sites. */
export const extractUploadUrl = (response: any): string => {
  const root = response?.data ?? response;
  const nested = root?.data ?? root;

  const url =
    nested?.url ??
    root?.url ??
    nested?.image ??
    root?.image ??
    nested?.profile_picture ??
    root?.profile_picture ??
    '';

  return url ? String(url) : '';
};

export const getReviewUploadDir = (entityType: ReviewEntityType) =>
  REVIEW_UPLOAD_DIRS[entityType] || REVIEW_UPLOAD_DIRS.product;

export const buildReviewSubmitPayload = ({
  rating,
  review = '',
  imageUrls = [],
  entityType,
  appointmentId,
  orderId,
  variantId,
  patientDietPlanId,
  tags,
}: {
  rating: number;
  review?: string;
  imageUrls?: string[];
  entityType: ReviewEntityType;
  appointmentId?: string;
  orderId?: string;
  variantId?: string;
  patientDietPlanId?: string;
  isEdit?: boolean;
  tags?: string[];
}): ReviewSubmitPayload => {
  const payload: ReviewSubmitPayload = {
    rating,
    review: review.trim(),
  };

  const cleanedUrls = imageUrls.filter(Boolean);
  if (cleanedUrls.length) {
    payload.image_urls = cleanedUrls;
  }

  if (entityType === 'doctor' && appointmentId) {
    payload.appointment_id = appointmentId;
  }

  if (entityType === 'product') {
    if (orderId) payload.order_id = orderId;
    if (variantId) payload.variant_id = variantId;
  }

  if (entityType === 'diet_plan' && patientDietPlanId) {
    payload.patient_diet_plan_id = patientDietPlanId;
  }

  if (tags?.length) {
    payload.tags = tags;
  }

  return payload;
};

/** Normalize GET /review/ list payloads into a flat array. */
export const extractReviewsList = (response: any): any[] => {
  const data = response?.data ?? response;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.reviews)) return data.reviews;
  if (Array.isArray(response?.results)) return response.results;
  return [];
};

export const uploadReviewAsset = async (
  asset: Pick<Asset, 'uri' | 'type' | 'fileName'>,
  entityType: ReviewEntityType,
): Promise<string> => {
  if (!asset.uri) {
    throw new Error('Missing file uri');
  }

  const formData = new FormData();
  formData.append(
    'image',
    {
      uri: asset.uri,
      type: asset.type || 'image/jpeg',
      name: asset.fileName || `review_${Date.now()}.jpg`,
    } as any,
  );
  formData.append('dir', getReviewUploadDir(entityType));

  const response = await UploadProfilePhoto(formData);
  const uploadedUrl = extractUploadUrl(response);

  if (!response?.success || !uploadedUrl) {
    throw new Error(response?.message || 'Upload failed');
  }

  return uploadedUrl;
};

export const normalizeReviewMediaUrls = (review: any): string[] => {
  if (!review || typeof review !== 'object') {
    return [];
  }

  const urls: string[] = [];
  const push = (value: unknown) => {
    if (!value) return;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) urls.push(trimmed);
      return;
    }
    if (typeof value === 'object') {
      const record = value as Record<string, unknown>;
      const candidate =
        record.url ??
        record.image_urls ??
        record.file_url ??
        record.media_url ??
        record.uri ??
        record.image;
      if (typeof candidate === 'string' && candidate.trim()) {
        urls.push(candidate.trim());
      }
    }
  };

  (Array.isArray(review.image_urls) ? review.image_urls : []).forEach(push);
  (Array.isArray(review.attachments) ? review.attachments : []).forEach(push);
  push(review.media_url);

  // de-dupe while preserving order
  return Array.from(new Set(urls));
};

export const collectReviewImageUrls = (reviews: any[] | null | undefined): string[] => {
  if (!Array.isArray(reviews)) {
    return [];
  }

  return reviews.flatMap(normalizeReviewMediaUrls);
};

/** Ensure ReviewPage / gallery receive a flat `image_urls` array (doctor + product). */
const GENERIC_REVIEWER = /^(ayurmuni user|user|customer|patient|anonymous|guest)$/i;

const personName = (value: any) => {
  if (!value || typeof value !== 'object') return '';
  const joined = [value.first_name, value.last_name]
    .map(part => String(part || '').trim())
    .filter(Boolean)
    .join(' ');
  return String(value.full_name || value.name || joined || '').trim();
};

const reviewBody = (review: any) =>
  String(
    review?.review ??
      review?.review_text ??
      review?.comment ??
      review?.feedback ??
      review?.message ??
      '',
  ).trim();

const reviewerName = (review: any) => {
  const candidates = [
    personName(review?.patient),
    personName(review?.customer),
    review?.patient_name,
    review?.customer_name,
    personName(review?.user),
    review?.reviewer_name,
    review?.name,
  ];
  for (const candidate of candidates) {
    const text = String(candidate || '').trim();
    if (text && !GENERIC_REVIEWER.test(text)) return text;
  }
  return 'Patient';
};

export const normalizeReviewsForDisplay = (reviews: any[] | null | undefined): any[] => {
  if (!Array.isArray(reviews)) {
    return [];
  }

  return reviews
    .map(review => {
      const text = reviewBody(review);
      const image_urls = normalizeReviewMediaUrls(review);
      const name = reviewerName(review);
      return {
        ...review,
        review: text,
        image_urls,
        patient_name: name,
        reviewer_name: name,
      };
    })
    .filter(review => {
      const hasText = String(review.review || '').trim().length > 0;
      const hasMedia = Array.isArray(review.image_urls) && review.image_urls.length > 0;
      return hasText || hasMedia;
    });
};

export const isReviewVideoUrl = (url?: string | null): boolean => {
  if (!url) return false;
  return /\.(mp4|mov|m4v|webm)(\?|$)/i.test(String(url));
};

export const getAverageRating = (reviews: any[] | null | undefined): number => {
  if (!Array.isArray(reviews) || reviews.length === 0) {
    return 0;
  }

  const total = reviews.reduce((sum, item) => sum + Number(item?.rating ?? 0), 0);
  return Math.round((total / reviews.length) * 10) / 10;
};
