import { PixelRatio } from 'react-native';
import { SCREEN, SCREEN_PADDING_H } from './layout';

/**
 * Doctor grid card (Home, Consult, All Doctors).
 * Name and specialty use only the lines they need.
 * Skeleton height uses the two-line max so loading cards stay stable.
 */
export const DOCTOR_GRID = {
  gap: 10,
  cardRadius: 14,
  imageRadius: 14,
  cardPaddingH: 8,
  cardPaddingTop: 0,
  cardPaddingBottom: 8,
  bodyPaddingTop: 6,
  photoHeight: 118,
  nameLineHeight: 18,
  nameHeight: 36,
  nameToSpecialty: 2,
  specialtyLineHeight: 14,
  specialtyHeight: 28,
  specialtyToStats: 4,
  statsHeight: 16,
  statsToCta: 6,
  statsGap: 4,
  ctaGap: 6,
  ctaHeight: 32,
  ctaRadius: 10,
} as const;

export const DOCTOR_GRID_BODY_HEIGHT =
  DOCTOR_GRID.bodyPaddingTop +
  DOCTOR_GRID.nameHeight +
  DOCTOR_GRID.nameToSpecialty +
  DOCTOR_GRID.specialtyHeight +
  DOCTOR_GRID.specialtyToStats +
  DOCTOR_GRID.statsHeight +
  DOCTOR_GRID.statsToCta +
  DOCTOR_GRID.ctaHeight +
  DOCTOR_GRID.cardPaddingBottom;

export const DOCTOR_GRID_CARD_HEIGHT =
  DOCTOR_GRID.cardPaddingTop +
  DOCTOR_GRID.photoHeight +
  DOCTOR_GRID_BODY_HEIGHT;

export const getDoctorGridCardWidth = () =>
  PixelRatio.roundToNearestPixel(
    (SCREEN.width - SCREEN_PADDING_H * 2 - DOCTOR_GRID.gap) / 2,
  );
