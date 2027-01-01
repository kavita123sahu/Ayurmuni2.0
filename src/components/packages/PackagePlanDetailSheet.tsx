import React from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import { Fonts } from '../../common/Fonts';
import TablerIcon, { TablerIconName } from '../TablerIcon';
import { RupeeAmount } from '../../utils/currencyUtils';
import PackagePriceSummary, { readPackageFees } from './PackagePriceSummary';
import type { PackagePlan } from '../../services/PackageServices';
import { handleShareAction } from '../../hooks/DownloadFuction';
import {
  getCarePlanShareMessage,
  getCarePlanShareUrl,
} from '../../utils/shareMessage';
import {
  PLAN_GOLD,
  getCatalogConsultCredits,
  getDiscountPercent,
  getPlanCtaLabel,
  getPlanDurationLabel,
  getPlanTheme,
  isCarePlan,
  toAmount,
} from './packageUi';

type Props = {
  plan: PackagePlan | null;
  processing?: boolean;
  /** User already has this package active → "Buy again". */
  owned?: boolean;
  onClose: () => void;
  onCta: (plan: PackagePlan) => void;
};

const humanize = (value: string | null | undefined) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ') : '';

const getBillingLabel = (plan: PackagePlan) => {
  if (!plan.billing_mode || plan.billing_mode === 'one_time') return 'One-time payment';
  const every =
    plan.billing_period &&
    `every ${plan.billing_interval && plan.billing_interval > 1 ? `${plan.billing_interval} ` : ''}${plan.billing_period}`;
  const cycles = plan.billing_cycle_count ? ` · ${plan.billing_cycle_count} cycles` : '';
  return `Autopay${every ? ` ${every}` : ''}${cycles}`;
};

/** Full plan details — every field from `packages/plans/`. */
export default function PackagePlanDetailSheet({
  plan,
  processing = false,
  owned = false,
  onClose,
  onCta,
}: Props) {
  const insets = useSafeAreaInsets();
  if (!plan) return null;

  const theme = getPlanTheme(plan);
  const carePlan = isCarePlan(plan);
  const discount = getDiscountPercent(plan);
  const benefits = plan.benefits?.includes ?? [];
  const original = toAmount(plan.original_price);
  const fees = readPackageFees(plan);
  const selling = toAmount(fees?.sellingPrice ?? plan.selling_price);
  const payable = toAmount(fees?.totalPayable ?? plan.selling_price);
  const saving = original > selling ? original - selling : 0;
  const consultCredits = getCatalogConsultCredits(plan);

  const facts: { icon: TablerIconName; label: string; value: string }[] = [
    {
      icon: 'certificate',
      label: 'Plan type',
      value: plan.purchase_type === 'prepaid_package' ? 'Prepaid package' : 'Open plan',
    },
    {
      icon: 'calendar',
      label: 'Validity',
      value: getPlanDurationLabel(plan),
    },
    { icon: 'credit-card', label: 'Billing', value: getBillingLabel(plan) },
    {
      icon: 'users',
      label: 'Available for',
      value: plan.available_to_all_users ? 'All users' : 'Selected users',
    },
    ...(consultCredits != null
      ? [
          {
            icon: 'stethoscope' as TablerIconName,
            label: 'Consultations',
            value: `${consultCredits} included`,
          },
        ]
      : []),
  ];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
        <View style={styles.topBar}>
          <View style={styles.handle} />
          <TouchableOpacity
            onPress={() =>
              handleShareAction({
                type: 'native',
                message: getCarePlanShareMessage({
                  name: plan.name,
                  duration: getPlanDurationLabel(plan),
                  price: payable,
                  url: getCarePlanShareUrl(plan.id),
                }),
              })
            }
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.shareBtn}
            accessibilityRole="button"
            accessibilityLabel="Share"
          >
            <TablerIcon name="share" size={16} color="#334155" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <TablerIcon name="x" size={18} color="#334155" />
          </TouchableOpacity>
        </View>
        <ScrollView
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
        >
          {/* View sizes head — absolute gradient avoids iOS badge/text clip */}
          <View
            style={[styles.head, { backgroundColor: theme.gradient[0] }]}
          >
            <LinearGradient
              colors={theme.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFillObject}
              pointerEvents="none"
            />
            <View style={styles.headRow}>
              {plan.image_url ? (
                <Image source={{ uri: plan.image_url }} style={styles.headIcon} />
              ) : (
                <View style={styles.headIcon}>
                  <TablerIcon name={theme.icon} size={20} color="#FFFFFF" />
                </View>
              )}
              <Text style={styles.category} numberOfLines={1}>
                {plan.category_name || humanize(plan.category_code)}
              </Text>
              {carePlan ? (
                <View style={styles.ribbon}>
                  <TablerIcon name="star-filled" size={10} color="#3B2A06" />
                  <Text style={styles.ribbonText} numberOfLines={1}>
                    CARE PLAN
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.title}>{plan.name}</Text>
            <Text style={styles.headDuration}>{getPlanDurationLabel(plan)}</Text>
            <View style={styles.goldLine} pointerEvents="none" />
          </View>

          {plan.description ? <Text style={styles.desc}>{plan.description}</Text> : null}

          <View style={styles.facts}>
            {facts.map(fact => (
              <View key={fact.label} style={styles.fact}>
                <TablerIcon name={fact.icon} size={15} color={theme.accent} />
                <View style={styles.factText}>
                  <Text style={styles.factLabel}>{fact.label}</Text>
                  <Text style={styles.factValue}>{fact.value}</Text>
                </View>
              </View>
            ))}
          </View>

          {benefits.length > 0 ? (
            <>
              <Text style={styles.section}>What's included ({benefits.length})</Text>
              {benefits.map((benefit, index) => (
                <View key={`${plan.id}-d-${index}`} style={styles.benefit}>
                  <View style={[styles.check, { backgroundColor: theme.tint }]}>
                    <TablerIcon name="check" size={12} color={theme.accent} strokeWidth={3} />
                  </View>
                  <Text style={styles.benefitText}>{benefit}</Text>
                </View>
              ))}
            </>
          ) : null}

          <Text style={styles.section}>Price details</Text>
          {fees ? (
            <PackagePriceSummary source={plan} totalLabel="You pay" />
          ) : (
            <View style={styles.priceBox}>
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>Selling price</Text>
                <RupeeAmount value={plan.selling_price} style={styles.priceValue} decimals={2} />
              </View>
              <View style={[styles.priceRow, styles.totalRow]}>
                <Text style={styles.totalLabel}>You pay</Text>
                <RupeeAmount value={plan.selling_price} style={styles.totalValue} decimals={2} />
              </View>
            </View>
          )}
          {saving > 0 || original > selling ? (
            <View style={styles.saveBox}>
              {original > selling ? (
                <View style={styles.priceRow}>
                  <Text style={styles.priceLabel}>Original price</Text>
                  <RupeeAmount
                    value={plan.original_price}
                    style={[styles.priceValue, styles.strike]}
                    decimals={2}
                  />
                </View>
              ) : null}
              {saving > 0 ? (
                <View style={styles.priceRow}>
                  <Text style={styles.priceLabel}>You save ({discount}%)</Text>
                  <RupeeAmount value={saving} style={[styles.priceValue, styles.green]} decimals={2} />
                </View>
              ) : null}
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          <View style={styles.footerPrice}>
            <View style={styles.footerPriceRow}>
              <RupeeAmount value={payable || plan.selling_price} style={styles.footerAmount} decimals={2} />
              {original > selling ? (
                <RupeeAmount
                  value={plan.original_price}
                  style={styles.footerOriginal}
                  decimals={false}
                />
              ) : null}
            </View>
            {saving > 0 ? (
              <Text style={styles.footerSave}>
                You save ₹{Math.round(saving).toLocaleString('en-IN')}
              </Text>
            ) : null}
          </View>
          <TouchableOpacity
            activeOpacity={0.88}
            disabled={processing}
            onPress={() => onCta(plan)}
            style={[styles.cta, { backgroundColor: theme.accent }, processing && styles.ctaBusy]}
          >
            {processing ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.ctaText} numberOfLines={1}>
                {getPlanCtaLabel(plan, owned)}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 8,
    zIndex: 2,
  },
  scrollView: {
    flexGrow: 0,
    flexShrink: 1,
  },
  topBar: {
    minHeight: 28,
    justifyContent: 'center',
    marginBottom: 8,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D5DEDA',
  },
  shareBtn: {
    position: 'absolute',
    right: 40,
    top: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    paddingBottom: 8,
  },
  head: {
    borderRadius: 18,
    padding: 14,
    paddingBottom: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 1,
  },
  headIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  category: {
    flex: 1,
    minWidth: 0,
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
    includeFontPadding: false,
  },
  ribbon: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: PLAN_GOLD,
  },
  ribbonText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 9.5,
    lineHeight: 12,
    color: '#3B2A06',
    letterSpacing: 0.6,
    includeFontPadding: false,
  },
  title: {
    fontFamily: Fonts.PoppinsBold,
    fontSize: 18,
    lineHeight: 24,
    color: '#FFFFFF',
    marginTop: 10,
    includeFontPadding: false,
    zIndex: 1,
  },
  headDuration: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 12,
    lineHeight: 16,
    color: PLAN_GOLD,
    marginTop: 2,
    includeFontPadding: false,
    zIndex: 1,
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
  desc: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 13,
    lineHeight: 19,
    color: '#4B5753',
    marginTop: 12,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#EEF2F0',
    borderRadius: 14,
    paddingVertical: 6,
  },
  fact: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  factText: {
    flex: 1,
    minWidth: 0,
  },
  factLabel: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 11,
    color: '#7A8683',
    includeFontPadding: false,
  },
  factValue: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 12.5,
    lineHeight: 17,
    color: '#1F2A27',
    includeFontPadding: false,
  },
  section: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 14,
    color: '#1F2A27',
    marginTop: 18,
    marginBottom: 8,
    includeFontPadding: false,
  },
  benefit: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 9,
  },
  check: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  benefitText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 13,
    lineHeight: 19,
    color: '#34403C',
  },
  saveBox: {
    marginTop: 8,
    gap: 8,
    paddingHorizontal: 4,
  },
  priceBox: {
    backgroundColor: '#F7FAF9',
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priceLabel: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 12.5,
    color: '#4B5753',
  },
  priceValue: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 13,
    color: '#1F2A27',
  },
  green: {
    color: '#15803D',
  },
  strike: {
    color: '#8A9591',
    textDecorationLine: 'line-through',
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: '#E4ECE8',
    paddingTop: 8,
  },
  totalLabel: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 13.5,
    color: '#1F2A27',
  },
  totalValue: {
    fontFamily: Fonts.PoppinsBold,
    fontSize: 15,
    color: '#1F2A27',
  },
  footer: {
    flexShrink: 0,
    zIndex: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#EEF2F0',
    paddingTop: 12,
    marginTop: 4,
    gap: 12,
  },
  footerPrice: {
    flex: 1,
    minWidth: 0,
  },
  footerPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  footerAmount: {
    fontFamily: Fonts.PoppinsBold,
    fontSize: 20,
    color: '#1F2A27',
    includeFontPadding: false,
  },
  footerOriginal: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 13,
    color: '#8A9591',
    textDecorationLine: 'line-through',
  },
  footerSave: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 11.5,
    color: '#15803D',
    includeFontPadding: false,
  },
  cta: {
    flexShrink: 0,
    minWidth: 120,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  ctaBusy: {
    opacity: 0.7,
  },
  ctaText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 14,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
});
