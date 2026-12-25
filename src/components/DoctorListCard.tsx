import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import { Fonts } from '../common/Fonts';
import { Colors } from '../common/Colors';
import { Ionicons } from '../common/Vector';
import { DOCTOR_GRID } from '../constants/doctorGridLayout';
import { RupeeAmount } from '../utils/currencyUtils';
import DoctorAvatar from './DoctorAvatar';
import DietitianBadge from './DietitianBadge';
import TablerIcon from './TablerIcon';

/** Doctor photo letterbox / empty slot — brand green across all cards. */
const DOCTOR_PHOTO_BG = '#055c4f';

type Props = {
  name: string;
  speciality?: string;
  ratingLabel: string;
  reviews?: string | number;
  experience: string | number;
  feeLabel?: string | null;
  imageUri?: string;
  available?: boolean;
  availabilityLabel?: string;
  onPress?: () => void;
  onConsultPress?: () => void;
  consultLabel?: string;
  topRight?: React.ReactNode;
  variant?: 'list' | 'grid';
  cardWidth?: number;
  /** `is_dietitian` → "Dietitian" badge on photo top-right. */
  isDietitian?: boolean;
  /** `is_verified` → Verified badge, matching the website doctor cards. */
  verified?: boolean;
  /** Full photo in the slot (same on Home, Consult, All Doctors, Favourites). */
  imageResizeMode?: 'cover' | 'contain';
};

const LIST_PHOTO_W = 108;

const formatExperience = (value: string | number, compact: boolean) => {
  const raw = String(value ?? '').trim();
  const match = raw.match(/(\d+)/);
  const years = match ? match[1] : '0';
  if (compact) return `${years}y Exp`;
  if (/yrs exp/i.test(raw)) return raw;
  return `${years} Yrs Exp`;
};

const DoctorListCard = ({
  name,
  speciality,
  ratingLabel,
  reviews,
  experience,
  feeLabel,
  imageUri,
  available = false,
  availabilityLabel,
  onPress,
  onConsultPress,
  consultLabel = 'Consult Now',
  topRight,
  variant = 'list',
  isDietitian = false,
  verified = false,
  imageResizeMode = 'contain',
}: Props) => {
  const isGrid = variant === 'grid';
  const reviewText =
    reviews != null && String(reviews).trim() !== ''
      ? ` (${reviews})`
      : '';
  const expLabel = formatExperience(experience, isGrid);
  const statusLabel = available
    ? 'Available'
    : String(availabilityLabel || '').trim() || 'Unavailable';

  const handleConsult = () => {
    if (onConsultPress) {
      onConsultPress();
      return;
    }
    onPress?.();
  };

  const ctaLabel = String(consultLabel || '').trim() || 'Consult Now';

  const renderStatusBadge = () => (
    <View
      style={[
        styles.statusBadge,
        available ? styles.statusBadgeAvailable : styles.statusBadgeUnavailable,
      ]}
    >
      <Text style={styles.statusBadgeText} numberOfLines={1}>
        {statusLabel}
      </Text>
    </View>
  );

  const renderAvailabilityStrip = () => (
    <View
      style={[
        styles.availabilityStrip,
        available ? styles.availabilityStripOn : styles.availabilityStripOff,
      ]}
    >
      <Text
        style={[
          styles.availabilityStripText,
          available
            ? styles.availabilityStripTextOn
            : styles.availabilityStripTextOff,
        ]}
        numberOfLines={1}
      >
        {statusLabel}
      </Text>
    </View>
  );

  const renderSpecialityRow = (compact: boolean) => {
    const label = String(speciality || '').trim();
    if (!label) {
      return null;
    }
    return (
      <View style={[styles.specialityRow, compact && styles.gridSpecialityRow]}>
        <Text
          style={compact ? styles.gridSpeciality : styles.listSpeciality}
          numberOfLines={2}
        >
          {label}
        </Text>
      </View>
    );
  };

  const renderDietitianOverlay = () =>
    isDietitian ? (
      <View style={styles.dietitianOverlay} pointerEvents="none">
        <DietitianBadge visible style={styles.dietitianOverlayBadge} />
      </View>
    ) : null;

  const renderVerifiedBadge = () =>
    verified ? (
      <View style={styles.verifiedBadge} pointerEvents="none">
        <TablerIcon name="shield" size={10} color="#FFFFFF" />
        <Text style={styles.verifiedBadgeText}>Verified</Text>
      </View>
    ) : null;

  const renderStatsFeeRow = (compact = false) => (
    <View style={[styles.statsFeeRow, compact && styles.gridStatsFeeRow]}>
      <View style={[styles.statsLeft, compact && styles.gridStatsLeft]}>
        <View style={styles.statItem}>
          <Ionicons name="star" size={compact ? 11 : 13} color="#F5B301" />
          <Text
            style={[styles.ratingText, compact && styles.gridRatingText]}
            numberOfLines={1}
          >
            {ratingLabel}
            {compact ? '' : reviewText}
          </Text>
        </View>
        <View style={styles.statDot} />
        <View style={styles.statItem}>
          <Ionicons
            name="time-outline"
            size={compact ? 11 : 13}
            color="#16A34A"
          />
          <Text
            style={[styles.expText, compact && styles.gridExpText]}
            numberOfLines={1}
          >
            {expLabel}
          </Text>
        </View>
      </View>
      {feeLabel ? (
        <RupeeAmount
          value={feeLabel}
          style={[styles.fee, compact && styles.gridFee]}
        />
      ) : (
        <View style={styles.feePlaceholder} />
      )}
    </View>
  );

  if (isGrid) {
    return (
      <Pressable
        style={({ pressed }) => [
          styles.gridCard,
          pressed && styles.cardPressed,
        ]}
        onPress={onPress}
      >
        <View style={styles.gridPhotoOuter}>
          <DoctorAvatar
            uri={imageUri}
            name={name}
            fill
            shape="rounded"
            borderRadius={0}
            emptyMode="icon"
            resizeMode={imageResizeMode}
            style={styles.photoAvatar}
            imageStyle={styles.photoAvatarImage}
          />
          {renderStatusBadge()}
          {renderDietitianOverlay()}
          {renderVerifiedBadge()}
          {topRight ? (
            <View
              style={[
                styles.overlayRight,
                isDietitian && styles.overlayRightBelowBadge,
              ]}
            >
              {topRight}
            </View>
          ) : null}
        </View>

        <View style={styles.gridBody}>
          <Text style={styles.gridName} numberOfLines={2}>
            {name}
          </Text>

          {renderSpecialityRow(true)}

          {renderStatsFeeRow(true)}

          <View style={styles.gridCtaSpacer} />
          <Pressable style={styles.gridCta} onPress={handleConsult}>
            <Text style={styles.gridCtaText}>{ctaLabel}</Text>
          </Pressable>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      style={({ pressed }) => [styles.listCard, pressed && styles.cardPressed]}
      onPress={onPress}
    >
      <View style={styles.photoCol}>
        <DoctorAvatar
          uri={imageUri}
          name={name}
          fill
          shape="rounded"
          borderRadius={0}
          emptyMode="icon"
          resizeMode={imageResizeMode}
          style={styles.photoAvatar}
          imageStyle={styles.photoAvatarImage}
        />
        {renderStatusBadge()}
        {renderDietitianOverlay()}
        {renderVerifiedBadge()}
        {topRight ? (
          <View
            style={[
              styles.overlayRight,
              isDietitian && styles.overlayRightBelowBadge,
            ]}
          >
            {topRight}
          </View>
        ) : null}
      </View>

      <View style={styles.listBody}>
        {renderAvailabilityStrip()}

        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>

        <View style={styles.listSpecialitySlot}>
          {renderSpecialityRow(false)}
        </View>

        {renderStatsFeeRow(false)}

        <Pressable style={styles.consultBtn} onPress={handleConsult}>
          <Text style={styles.consultText}>{ctaLabel}</Text>
        </Pressable>
      </View>
    </Pressable>
  );
};

export default React.memo(DoctorListCard);

const styles = StyleSheet.create({
  specialityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
    marginTop: 2,
  },
  gridSpecialityRow: {
    marginTop: DOCTOR_GRID.nameToSpecialty,
    justifyContent: 'flex-start',
  },
  dietitianOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 6,
    maxWidth: '58%',
  },
  dietitianOverlayBadge: {
    marginTop: 0,
    alignSelf: 'flex-end',
  },
  verifiedBadge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.primaryColor,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    zIndex: 6,
  },
  verifiedBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    lineHeight: 12,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  cardPressed: {
    opacity: 0.96,
  },
  statusBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    zIndex: 5,
    maxWidth: '55%',
  },
  statusBadgeAvailable: {
    backgroundColor: '#059669',
  },
  statusBadgeUnavailable: {
    backgroundColor: '#64748B',
  },
  statusBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    lineHeight: 12,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  availabilityStrip: {
    alignSelf: 'stretch',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 4,
  },
  availabilityStripOn: {
    backgroundColor: '#ECFDF5',
  },
  availabilityStripOff: {
    backgroundColor: '#F1F5F9',
  },
  availabilityStripText: {
    fontSize: 9,
    lineHeight: 12,
    fontFamily: Fonts.PoppinsSemiBold,
    textAlign: 'center',
    includeFontPadding: false,
  },
  availabilityStripTextOn: {
    color: '#047857',
  },
  availabilityStripTextOff: {
    color: '#64748B',
  },
  statsFeeRow: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 6,
  },
  statsLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 1,
    minWidth: 0,
  },
  statDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginHorizontal: 5,
    flexShrink: 0,
  },
  gridCard: {
    width: '100%',
    flex: 1,
    alignSelf: 'stretch',
    backgroundColor: '#FFFFFF',
    borderRadius: DOCTOR_GRID.cardRadius,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E8E0',
  },
  gridPhotoOuter: {
    width: '100%',
    height: DOCTOR_GRID.photoHeight,
    overflow: 'hidden',
    backgroundColor: DOCTOR_PHOTO_BG,
    position: 'relative',
    borderTopLeftRadius: DOCTOR_GRID.cardRadius,
    borderTopRightRadius: DOCTOR_GRID.cardRadius,
  },
  photoAvatar: {
    backgroundColor: DOCTOR_PHOTO_BG,
  },
  photoAvatarImage: {
    backgroundColor: DOCTOR_PHOTO_BG,
  },
  gridBody: {
    flex: 1,
    paddingHorizontal: DOCTOR_GRID.cardPaddingH,
    paddingTop: DOCTOR_GRID.bodyPaddingTop,
    paddingBottom: DOCTOR_GRID.cardPaddingBottom,
  },
  gridName: {
    width: '100%',
    fontSize: 13,
    lineHeight: DOCTOR_GRID.nameLineHeight,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  gridStatsFeeRow: {
    marginTop: DOCTOR_GRID.specialtyToStats,
    height: DOCTOR_GRID.statsHeight,
    flexWrap: 'nowrap',
    alignItems: 'center',
  },
  gridStatsLeft: {
    flexWrap: 'nowrap',
    gap: 0,
    flexShrink: 1,
    minWidth: 0,
  },
  gridSpeciality: {
    flexShrink: 1,
    minWidth: 0,
    width: '100%',
    fontSize: 11,
    lineHeight: DOCTOR_GRID.specialtyLineHeight,
    color: '#64748B',
    fontFamily: Fonts.PoppinsRegular,
    includeFontPadding: false,
  },
  gridRatingText: {
    fontSize: 11,
    lineHeight: 14,
    color: '#475569',
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
  gridExpText: {
    fontSize: 11,
    lineHeight: 14,
    color: '#16A34A',
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
  gridFee: {
    fontSize: 13,
    lineHeight: 16,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
    flexShrink: 0,
    textAlign: 'right',
    includeFontPadding: false,
  },
  feePlaceholder: {
    width: 28,
  },
  gridCtaSpacer: {
    flex: 1,
    minHeight: DOCTOR_GRID.statsToCta,
  },
  gridCta: {
    height: DOCTOR_GRID.ctaHeight,
    borderRadius: DOCTOR_GRID.ctaRadius,
    backgroundColor: Colors.primaryColor,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    alignSelf: 'stretch',
  },
  gridCtaText: {
    color: '#FFFFFF',
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
    textAlign: 'center',
  },
  listCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E8EEEA',
    minHeight: 158,
  },
  photoCol: {
    width: LIST_PHOTO_W,
    alignSelf: 'stretch',
    backgroundColor: DOCTOR_PHOTO_BG,
    position: 'relative',
    overflow: 'hidden',
  },
  overlayRight: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 7,
  },
  overlayRightBelowBadge: {
    top: 34,
  },
  listBody: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  listSpecialitySlot: {
    minHeight: 30,
    justifyContent: 'flex-start',
  },
  name: {
    width: '100%',
    fontSize: 15,
    lineHeight: 19,
    color: '#1E293B',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  fee: {
    fontSize: 15,
    lineHeight: 19,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
    flexShrink: 0,
    textAlign: 'right',
  },
  listSpeciality: {
    marginTop: 2,
    minHeight: 28,
    fontSize: 11,
    lineHeight: 14,
    color: '#64748B',
    fontFamily: Fonts.PoppinsRegular,
    includeFontPadding: false,
  },
  ratingText: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 14,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
  expText: {
    fontSize: 11,
    color: '#16A34A',
    fontFamily: Fonts.PoppinsMedium,
  },
  consultBtn: {
    marginTop: 8,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.primaryColor,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    alignSelf: 'stretch',
  },
  consultText: {
    color: '#FFFFFF',
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
    textAlign: 'center',
  },
});
