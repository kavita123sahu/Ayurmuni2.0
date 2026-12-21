import { PixelRatio } from 'react-native';
import { SCREEN, SCREEN_PADDING_H } from './layout';

/**
 * Doctor grid card (Home, Consult, All Doctors).
 * Fixed vertical slots keep every card in a row the same height.
 */
export const DOCTOR_GRID = {
  gap: 12,
  cardRadius: 14,
  imageRadius: 14,
  cardPaddingH: 10,
  cardPaddingTop: 0,
  cardPaddingBottom: 10,
  bodyPaddingTop: 8,
  photoHeight: 128,
  /** Two reserved name lines so short and long names keep the same card height */
  nameLineHeight: 18,
  nameHeight: 36,
  nameToSpecialty: 3,
  /** Specialty under name */
  specialtyHeight: 15,
  specialtyToStats: 6,
  statsHeight: 18,
  statsToCta: 8,
  /** Same as specialtyToStats / statsToCta — used by shimmer skeletons */
  statsGap: 6,
  ctaGap: 8,
  ctaHeight: 34,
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
