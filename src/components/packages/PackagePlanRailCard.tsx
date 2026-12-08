import React, { memo } from 'react';
import {
  Animated,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import LinearGradient from 'react-native-linear-gradient';
import { Fonts } from '../../common/Fonts';
import TablerIcon from '../TablerIcon';
import { RupeeAmount } from '../../utils/currencyUtils';
import type { PackagePlan } from '../../services/PackageServices';
import {
  PLAN_GOLD,
  getCatalogConsultCredits,
  getDiscountPercent,
  getPlanDurationLabel,
  getPlanTheme,
  isCarePlan,
  toAmount,
} from './packageUi';

/** Shorter fixed height — CTA stays pinned so every Buy now aligns. */
export const RAIL_CARD_HEIGHT = Platform.OS === 'ios' ? 178 : 172;

type Props = {
  plan: PackagePlan;
  width: number;
  onPress: (plan: PackagePlan) => void;
  shine?: Animated.Value;
  owned?: boolean;
};

const SHINE_W = 46;

const PackagePlanRailCard = ({ plan, width, onPress, shine, owned = false }: Props) => {
  const shineX = shine?.interpolate({
    inputRange: [0, 1],
    outputRange: [-SHINE_W * 2, width + SHINE_W],
  });
  const theme = getPlanTheme(plan);
  const carePlan = isCarePlan(plan);
  const discount = getDiscountPercent(plan);
  const showOriginal = toAmount(plan.original_price) > toAmount(plan.selling_price);
  const consultCredits = getCatalogConsultCredits(plan);

  return (
    <Pressable
      onPress={() => onPress(plan)}
      style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]}
    >
      {/*
        absoluteFill — iOS LinearGradient often ignores flex:1 height inside
        Pressable, which pushes Buy now past overflow:hidden and clips it.
      */}
      <LinearGradient
        colors={theme.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.fill}
      >
        <View pointerEvents="none" style={[styles.orb, styles.orbLarge]} />
        <View pointerEvents="none" style={[styles.orb, styles.orbSmall]} />
        {shineX ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.shine,
              { transform: [{ translateX: shineX }, { rotate: '18deg' }] },
            ]}
          />
        ) : null}

        <View style={styles.body}>
          <View style={styles.topRow}>
            {plan.image_url ? (
              <Image
                source={{ uri: plan.image_url }}
                style={styles.icon}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.icon}>
                <TablerIcon name={theme.icon} size={14} color="#FFFFFF" />
              </View>
            )}
            {plan.category_name ? (
              <Text
                style={styles.category}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {plan.category_name}
              </Text>
            ) : (
              <View style={styles.flex} />
            )}
            {carePlan ? (
              <View style={styles.badge}>
                <TablerIcon name="star-filled" size={9} color="#3B2A06" />
                <Text style={styles.badgeText} allowFontScaling={false}>
                  CARE PLAN
                </Text>
              </View>
            ) : discount > 0 ? (
              <View style={styles.offBadge}>
                <Text style={styles.offBadgeText} allowFontScaling={false}>
                  {discount}% OFF
                </Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.name} numberOfLines={2} allowFontScaling={false}>
            {plan.name}
          </Text>
          {/* Validity / date line — keep tight under title like Android */}
          <Text style={styles.duration} numberOfLines={1} allowFontScaling={false}>
            {getPlanDurationLabel(plan)}
            {consultCredits != null
              ? ` · ${consultCredits} consult${consultCredits === 1 ? '' : 's'}`
              : ''}
          </Text>

          {/* Small flex gap only — keeps validity near title and CTA at bottom. */}
          <View style={styles.midGap} />

          <View style={styles.bottomRow}>
            <View style={styles.priceWrap}>
              <RupeeAmount
                value={plan.selling_price}
                style={styles.price}
                iconColor="#FFFFFF"
                decimals={false}
              />
              {showOriginal ? (
                <RupeeAmount
                  value={plan.original_price}
                  style={styles.original}
                  iconColor="rgba(255,255,255,0.6)"
                  decimals={false}
                />
              ) : null}
            </View>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => onPress(plan)}
              style={styles.cta}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            >
              <Text
                style={[styles.ctaText, { color: theme.accent }]}
                allowFontScaling={false}
                numberOfLines={1}
              >
                {carePlan ? (owned ? 'Buy again' : 'Buy now') : 'Book'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.goldLine} />
      </LinearGradient>
    </Pressable>
  );
};

export default memo(PackagePlanRailCard);

const styles = StyleSheet.create({
  card: {
    height: RAIL_CARD_HEIGHT,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#1B4D3E',
    shadowColor: '#0A3D31',
    shadowOpacity: Platform.OS === 'ios' ? 0.1 : 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  pressed: {
    opacity: 0.92,
  },
  fill: {
    ...StyleSheet.absoluteFillObject,
  },
  body: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    justifyContent: 'flex-start',
  },
  flex: {
    flex: 1,
  },
  orb: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  orbLarge: {
    width: 130,
    height: 130,
    top: -55,
    right: -40,
  },
  shine: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    left: 0,
    width: SHINE_W,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  orbSmall: {
    width: 64,
    height: 64,
    bottom: -22,
    right: 60,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
    width: '100%',
  },
  icon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  category: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 10.5,
    lineHeight: 14,
    color: 'rgba(255,255,255,0.85)',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 3,
    backgroundColor: PLAN_GOLD,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 10,
  },
  badgeText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 8,
    lineHeight: 10,
    letterSpacing: 0.3,
    color: '#3B2A06',
  },
  offBadge: {
    flexShrink: 0,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 10,
  },
  offBadgeText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 9,
    lineHeight: 12,
    color: '#FFFFFF',
  },
  name: {
    marginTop: 6,
    // iOS: ExtraBold so "Personalised 1-Month…" matches Android bold title.
    fontFamily:
      Platform.OS === 'ios' ? Fonts.PoppinsExtraBold : Fonts.PoppinsBold,
    fontSize: Platform.OS === 'ios' ? 14 : 13,
    lineHeight: Platform.OS === 'ios' ? 19 : 17,
    color: '#FFFFFF',
  },
  duration: {
    marginTop: 2,
    // iOS: match Android weight so validity/date reads clearly.
    fontFamily:
      Platform.OS === 'ios' ? Fonts.PoppinsSemiBold : Fonts.PoppinsMedium,
    fontSize: 11,
    lineHeight: 14,
    color: PLAN_GOLD,
  },
  /** Fills leftover space so price + CTA stay on one baseline across cards. */
  midGap: {
    flex: 1,
    minHeight: 4,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minWidth: 0,
    width: '100%',
  },
  priceWrap: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    gap: 6,
  },
  price: {
    fontFamily: Fonts.PoppinsBold,
    fontSize: 16,
    lineHeight: 20,
    color: '#FFFFFF',
  },
  original: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 11,
    lineHeight: 14,
    color: 'rgba(255,255,255,0.6)',
    textDecorationLine: 'line-through',
  },
  cta: {
    flexShrink: 0,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 12,
    lineHeight: 16,
  },
  goldLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: PLAN_GOLD,
    opacity: 0.85,
  },
});
