import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Fonts } from '../common/Fonts';
import { Colors } from '../common/Colors';
import TablerIcon from './TablerIcon';
import {
  couponExpiryLabel,
  couponMaxNote,
  couponMinNote,
  couponOfferTitle,
  couponSavingsLabel,
  type Coupon,
} from '../utils/couponUtils';

type Props = {
  coupon: Coupon;
  onApply?: (code: string) => void;
  onCopy?: (code: string) => void;
  applied?: boolean;
  /** Shown, but the offer cannot be used on this order. */
  disabled?: boolean;
  disabledReason?: string;
  applyLabel?: string;
  notchColor?: string;
  /** Denser row for checkout embed */
  compact?: boolean;
};

/** Compact coupon row — all key details, minimal height */
const CouponTicket = ({
  coupon,
  onApply,
  onCopy,
  applied,
  disabled,
  disabledReason,
  applyLabel = 'APPLY',
  compact,
}: Props) => {
  const minNote = couponMinNote(coupon);
  const maxNote = couponMaxNote(coupon);

  return (
    <View
      style={[
        styles.wrap,
        compact && styles.wrapCompact,
        applied && styles.wrapApplied,
        disabled && styles.wrapDisabled,
      ]}
    >
      {!compact ? (
        <View style={styles.logoWrap}>
          {coupon.image_url ? (
            <Image
              source={{ uri: coupon.image_url }}
              style={styles.logo}
              resizeMode="cover"
            />
          ) : (
            <TablerIcon name="receipt" size={16} color={Colors.primaryColor} />
          )}
        </View>
      ) : null}

      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text
            style={[styles.title, compact && styles.titleCompact]}
            numberOfLines={1}
          >
            {couponOfferTitle(coupon)}
          </Text>
          {onApply ? (
            <TouchableOpacity
              style={[
                styles.applyBtn,
                compact && styles.applyBtnCompact,
                applied && styles.applyBtnOn,
                disabled && styles.applyBtnDisabled,
              ]}
              onPress={() => onApply(coupon.code)}
              disabled={applied || disabled}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.applyText,
                  compact && styles.applyTextCompact,
                  applied && styles.applyTextOn,
                  disabled && styles.applyTextDisabled,
                ]}
              >
                {applied
                  ? 'APPLIED'
                  : applyLabel === 'CHECKING'
                    ? 'CHECKING'
                    : disabled
                      ? 'UNAVAILABLE'
                      : applyLabel}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.midRow}>
          <TouchableOpacity
            onPress={() =>
              onCopy ? onCopy(coupon.code) : onApply?.(coupon.code)
            }
            activeOpacity={0.85}
          >
            <Text style={[styles.code, compact && styles.codeCompact]}>
              {coupon.code}
            </Text>
          </TouchableOpacity>
          <Text style={styles.dot}>·</Text>
          <Text
            style={[styles.save, compact && styles.saveCompact]}
            numberOfLines={1}
          >
            {couponSavingsLabel(coupon)}
          </Text>
        </View>

        {!compact || disabledReason ? (
          <Text
            style={[styles.meta, disabled && styles.metaDisabled]}
            numberOfLines={2}
          >
            {disabledReason ||
              [
                maxNote,
                minNote,
                couponExpiryLabel(coupon),
                coupon.visibility === 'private' ? 'For you' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
          </Text>
        ) : null}
      </View>
    </View>
  );
};

export default CouponTicket;

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 8,
    paddingHorizontal: 8,
    gap: 8,
  },
  wrapCompact: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    gap: 0,
  },
  wrapApplied: {
    borderColor: Colors.primaryColor,
    backgroundColor: '#F4FBF8',
  },
  wrapDisabled: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    opacity: 0.72,
  },
  logoWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#EEF4F2',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 16,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  titleCompact: {
    fontSize: 11,
    lineHeight: 14,
  },
  applyBtn: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: Colors.primaryColor,
  },
  applyBtnCompact: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
  },
  applyBtnOn: {
    backgroundColor: '#D7E8E1',
  },
  applyBtnDisabled: {
    backgroundColor: '#E2E8F0',
  },
  applyText: {
    color: '#FFFFFF',
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 0.3,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  applyTextCompact: {
    fontSize: 9,
    lineHeight: 12,
  },
  applyTextOn: {
    color: Colors.primaryColor,
  },
  applyTextDisabled: {
    color: '#64748B',
  },
  midRow: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    minWidth: 0,
  },
  code: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.4,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  codeCompact: {
    fontSize: 10,
  },
  dot: {
    fontSize: 11,
    color: '#CBD5E1',
  },
  save: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: 11,
    lineHeight: 15,
    color: '#15803D',
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
  saveCompact: {
    fontSize: 10,
  },
  meta: {
    marginTop: 2,
    fontSize: 10,
    lineHeight: 14,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsRegular,
    includeFontPadding: false,
  },
  metaDisabled: {
    color: '#64748B',
  },
});
