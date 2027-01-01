import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts } from '../common/Fonts';
import { Colors } from '../common/Colors';
import TablerIcon from './TablerIcon';
import { formatRupee } from '../utils/currencyUtils';
import {
  type Coupon,
  calcCouponDiscount,
  couponOfferTitle,
  couponMatchesScope,
  couponCartBlockReason,
  couponNeedsCartMatch,
} from '../utils/couponUtils';
import { validateCoupon } from '../services/CouponServices';
import { showSuccessToast } from '../config/Key';
import CouponTicket from './CouponTicket';
import CouponOffersPanel from './CouponOffersPanel';
import CouponAppliedModal from './CouponAppliedModal';
import type { ApplyCouponResult } from '../hooks/useCheckoutCoupons';

type Props = {
  /** Full scoped list for View All (no min_amount filter). */
  coupons: Coupon[];
  /** Optional pre-filtered eligible list; if omitted, derived from coupons + cartAmount. */
  eligibleCoupons?: Coupon[];
  /** Cart / consultation fee — used to filter top-2 preview by min_amount. */
  cartAmount?: number;
  loading?: boolean;
  applied: Coupon | null;
  discount: number;
  /** Payable amount after the coupon is applied. */
  payable?: number;
  error?: string | null;
  /** product = order checkout, consultation = booking */
  checkoutScope?: 'product' | 'consultation';
  /** Shop cart line ids — used to check brand and category coupons. */
  cartItemIds?: string[];
  /** Strip outer card chrome when nested inside another section */
  embedded?: boolean;
  /** After a coupon is chosen, show only the applied card until Remove. */
  hidePickerWhenApplied?: boolean;
  onApply: (
    code: string,
  ) => boolean | Promise<boolean | ApplyCouponResult>;
  onRemove: () => void;
};

const CouponApplyCard = ({
  coupons,
  eligibleCoupons,
  cartAmount = 0,
  loading,
  applied,
  discount,
  payable,
  error,
  checkoutScope,
  cartItemIds,
  embedded,
  hidePickerWhenApplied,
  onApply,
  onRemove,
}: Props) => {
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [blockedReasons, setBlockedReasons] = useState<Record<string, string>>({});
  const [checkingCodes, setCheckingCodes] = useState<string[]>([]);
  const [applying, setApplying] = useState(false);
  const [success, setSuccess] = useState<{
    code: string;
    discount: number;
    title?: string;
  } | null>(null);

  /** View All — every admin coupon matching applies_to for this checkout. */
  const scopedCoupons = useMemo(() => {
    if (!checkoutScope) return coupons;
    return coupons.filter(item => couponMatchesScope(item, checkoutScope));
  }, [coupons, checkoutScope]);

  const cartIdsKey = (cartItemIds || []).join(',');

  useEffect(() => {
    if (!sheetOpen || checkoutScope !== 'product') {
      setCheckingCodes([]);
      return;
    }
    const ids = cartIdsKey.split(',').map(id => id.trim()).filter(Boolean);
    const targets = scopedCoupons.filter(
      item =>
        couponNeedsCartMatch(item) &&
        !couponCartBlockReason(item, cartAmount),
    );
    if (!ids.length || !targets.length) {
      setCheckingCodes([]);
      return;
    }

    let cancelled = false;
    setCheckingCodes(targets.map(item => item.code));
    const queue = [...targets];

    const worker = async () => {
      while (queue.length && !cancelled) {
        const item = queue.shift();
        if (!item) return;
        const result = await validateCoupon({
          coupon_code: item.code,
          amount: cartAmount,
          applies_to: 'order',
          scope: 'product',
          cart_item_ids: ids,
        });
        if (cancelled) return;
        setCheckingCodes(prev => prev.filter(code => code !== item.code));
        setBlockedReasons(prev => {
          const next = { ...prev };
          if (result.ok) {
            delete next[item.code];
          } else {
            next[item.code] =
              result.error || 'This coupon can’t be used on this order';
          }
          return next;
        });
      }
    };

    Promise.all([worker(), worker(), worker()]).catch(() => {
      if (!cancelled) setCheckingCodes([]);
    });

    return () => {
      cancelled = true;
    };
  }, [sheetOpen, checkoutScope, cartAmount, cartIdsKey, scopedCoupons]);

  /** Top 2 — only coupons that pass min_amount for current cart / fee. */
  const preview = useMemo(() => {
    const eligible =
      eligibleCoupons != null
        ? eligibleCoupons.filter(item =>
          checkoutScope ? couponMatchesScope(item, checkoutScope) : true,
        )
        : scopedCoupons.filter(
          item => calcCouponDiscount(item, cartAmount).ok,
        );
    // Prefer other valid offers when one is already applied
    const ordered = applied
      ? [
        ...eligible.filter(
          c => c.code.toUpperCase() !== applied.code.toUpperCase(),
        ),
        ...eligible.filter(
          c => c.code.toUpperCase() === applied.code.toUpperCase(),
        ),
      ]
      : eligible;
    return ordered.slice(0, 2);
  }, [eligibleCoupons, scopedCoupons, cartAmount, checkoutScope, applied]);

  const submit = async (raw?: string) => {
    Keyboard.dismiss();
    const next = String(raw ?? code).trim().toUpperCase();
    if (!next) {
      showSuccessToast('Enter a coupon code', 'error');
      return;
    }
    if (applying) return;
    setApplying(true);
    try {
      const result = await onApply(next);
      const ok =
        result === true ||
        (typeof result === 'object' && result != null && result.ok);
      if (ok) {
        const saved =
          typeof result === 'object' && result != null
            ? Number(result.discount) || discount
            : discount;
        const title =
          typeof result === 'object' && result?.coupon
            ? couponOfferTitle(result.coupon)
            : scopedCoupons.find(c => c.code === next)
              ? couponOfferTitle(
                scopedCoupons.find(c => c.code === next) as Coupon,
              )
              : next;
        setCode('');
        setSheetOpen(false);
        setSuccess({ code: next, discount: saved, title });
      } else if (typeof result === 'object' && result?.error) {
        setBlockedReasons(prev => ({ ...prev, [next]: result.error as string }));
        showSuccessToast(result.error, 'error');
      }
    } finally {
      setApplying(false);
    }
  };

  const handleRemove = () => {
    setSuccess(null);
    onRemove();
  };

  useEffect(() => {
    if (!applied) setSuccess(null);
  }, [applied]);

  const pasteCode = async () => {
    try {
      const text = await Clipboard.getString();
      const next = String(text || '').trim().toUpperCase();
      if (!next) {
        showSuccessToast('Clipboard is empty', 'error');
        return;
      }
      setCode(next);
    } catch {
      showSuccessToast('Could not paste code', 'error');
    }
  };

  const copyCode = async (value: string) => {
    try {
      await Clipboard.setString(value);
      showSuccessToast('Code copied', 'success');
    } catch {
      showSuccessToast('Could not copy code', 'error');
    }
  };

  const compactPreview = embedded ? preview.slice(0, 1) : preview;
  const payLabel =
    payable != null && Number.isFinite(Number(payable))
      ? formatRupee(Number(payable), { decimals: Number(payable) % 1 === 0 ? 0 : 2 })
      : '';

  const appliedModal = (
      <CouponAppliedModal
        visible={!!success}
        code={success?.code}
        discount={success?.discount}
        payable={payable}
        title={success?.title}
        onClose={() => setSuccess(null)}
      />
  );

  if (hidePickerWhenApplied && applied) {
    return (
      <>
        <View style={embedded ? styles.embedded : styles.card}>
          <View style={styles.appliedBanner}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.appliedBannerCode} numberOfLines={1}>
                {applied.code} applied
              </Text>
              <Text style={styles.appliedBannerSave} numberOfLines={2}>
                {formatRupee(discount)} off
                {payLabel ? ` · You pay just ${payLabel}` : ''}
              </Text>
            </View>
            <TouchableOpacity onPress={handleRemove} hitSlop={8}>
              <Text style={styles.appliedBannerRemove}>Remove</Text>
            </TouchableOpacity>
          </View>
        </View>
        {appliedModal}
      </>
    );
  }

  return (
    <View style={embedded ? styles.embedded : styles.card}>
      <View style={[styles.headRow, embedded && styles.headRowTight]}>
        <View style={styles.headLeft}>
          {!embedded ? (
            <View style={styles.headIcon}>
              <TablerIcon name="receipt" size={16} color={Colors.primaryColor} />
            </View>
          ) : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.headTitle, embedded && styles.headTitleSm]}>
              {embedded ? 'Coupon' : 'Apply coupon'}
            </Text>
            {!embedded ? (
              <Text style={styles.headSub}>
                {checkoutScope === 'consultation'
                  ? scopedCoupons.length
                    ? `${scopedCoupons.length} consult offer${scopedCoupons.length > 1 ? 's' : ''}`
                    : 'No consultation coupons available'
                  : scopedCoupons.length
                    ? `${scopedCoupons.length} order offer${scopedCoupons.length > 1 ? 's' : ''}`
                    : 'Enter a code or browse offers'}
              </Text>
            ) : null}
          </View>
        </View>
        <TouchableOpacity
          onPress={() => setSheetOpen(true)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.viewAllBtn}
        >
          <Text style={[styles.viewAll, embedded && styles.viewAllSm]}>
            View All
          </Text>
        </TouchableOpacity>
      </View>

      {applied ? (
        <View style={[styles.appliedRow, embedded && styles.appliedRowSm]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.appliedCode, embedded && styles.appliedCodeSm]}>
              {applied.code}
            </Text>
            <Text
              style={[styles.appliedSave, embedded && styles.appliedSaveSm]}
              numberOfLines={1}
            >
              You save {formatRupee(discount)}
              {Number(payable) > 0
                ? ` · Payable ${formatRupee(payable, { decimals: 2 })}`
                : ''}
            </Text>
          </View>
          <TouchableOpacity onPress={handleRemove}>
            <Text style={[styles.remove, embedded && styles.removeSm]}>
              Remove
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={styles.inputRow}>
            <TextInput
              value={code}
              onChangeText={text => setCode(text.toUpperCase())}
              placeholder="Enter code"
              placeholderTextColor="#94A3B8"
              autoCapitalize="characters"
              autoCorrect={false}
              style={[styles.input, embedded && styles.inputSm]}
              returnKeyType="done"
              onSubmitEditing={() => submit()}
            />
            <TouchableOpacity
              style={[styles.applyBtn, embedded && styles.applyBtnSm]}
              onPress={() => submit()}
              disabled={applying}
            >
              {applying ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text
                  style={[styles.applyText, embedded && styles.applyTextSm]}
                  numberOfLines={1}
                >
                  Apply
                </Text>
              )}
            </TouchableOpacity>
          </View>
          {!!error && (
            <Text style={[styles.error, embedded && styles.errorSm]}>
              {error}
            </Text>
          )}
        </>
      )}

      {/* Preview offers — 1 when embedded, 2 otherwise */}
      {compactPreview.length ? (
        <View style={[styles.previewList, embedded && styles.previewListSm]}>
          {compactPreview.map(item => (
            <CouponTicket
              key={item.id}
              coupon={item}
              onApply={submit}
              onCopy={copyCode}
              notchColor="#F4F7F6"
              compact={embedded}
              applied={
                !!applied &&
                applied.code.toUpperCase() === item.code.toUpperCase()
              }
            />
          ))}
        </View>
      ) : null}

      <Modal
        visible={sheetOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setSheetOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.sheetDismiss}
            activeOpacity={1}
            onPress={() => setSheetOpen(false)}
          />
          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 12) },
            ]}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHead}>
              <View style={styles.sheetHeadCopy}>
                <Text style={styles.sheetTitle}>
                  {checkoutScope === 'consultation'
                    ? 'Consultation coupons'
                    : checkoutScope === 'product'
                      ? 'Order coupons'
                      : 'Coupons'}
                </Text>
                <Text style={styles.sheetSub} numberOfLines={2}>
                  {checkoutScope === 'consultation'
                    ? 'Admin offers for consultations (and both)'
                    : checkoutScope === 'product'
                      ? 'Offers for you'
                      : 'Available offers'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSheetOpen(false)}
                hitSlop={8}
                style={styles.sheetClose}
              >
                <TablerIcon name="x" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <CouponOffersPanel
              coupons={scopedCoupons}
              loading={loading}
              appliedCode={applied?.code}
              applying={applying}
              error={error}
              checkoutScope={checkoutScope}
              cartAmount={cartAmount}
              blockedReasons={blockedReasons}
              checkingCodes={checkingCodes}
              onApply={submit}
              notchColor="#F1F5F3"
              contentContainerStyle={{
                paddingBottom: Math.max(insets.bottom, 12) + 24,
              }}
            />
          </View>
        </View>
      </Modal>

      {appliedModal}
    </View>
  );
};

export default CouponApplyCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    padding: 14,
    marginBottom: 0,
  },
  embedded: {
    backgroundColor: 'transparent',
    padding: 0,
    marginBottom: 0,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  headRowTight: {
    marginBottom: 8,
  },
  headLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#E8F3EF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headTitle: {
    fontSize: 14,
    lineHeight: 20,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  headTitleSm: {
    fontSize: 13,
    lineHeight: 18,
  },
  headSub: {
    marginTop: 1,
    fontSize: 11,
    lineHeight: 15,
    color: '#64748B',
    fontFamily: Fonts.PoppinsRegular,
    includeFontPadding: false,
  },
  viewAllBtn: {
    flexShrink: 0,
  },
  viewAll: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  viewAllSm: {
    fontSize: 12,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    backgroundColor: '#F8FAFC',
  },
  inputSm: {
    minHeight: 40,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
  },
  pasteBtn: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D7E8E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pasteText: {
    fontSize: 12,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  applyBtn: {
    flexShrink: 0,
    height: 44,
    minWidth: 64,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: Colors.primaryColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnSm: {
    height: 40,
    minWidth: 56,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  applyText: {
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  applyTextSm: {
    fontSize: 12,
  },
  error: {
    marginTop: 8,
    fontSize: 12,
    color: '#B91C1C',
    fontFamily: Fonts.PoppinsMedium,
  },
  errorSm: {
    marginTop: 4,
    fontSize: 11,
  },
  previewList: {
    marginTop: 10,
    gap: 8,
  },
  previewListSm: {
    marginTop: 6,
    gap: 6,
  },
  appliedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EAF8F4',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  appliedRowSm: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  appliedCode: {
    fontSize: 14,
    lineHeight: 19,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  appliedCodeSm: {
    fontSize: 12,
  },
  appliedSave: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
  appliedSaveSm: {
    fontSize: 10,
  },
  remove: {
    flexShrink: 0,
    fontSize: 12,
    color: '#B91C1C',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  removeSm: {
    fontSize: 11,
  },
  appliedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  appliedBannerCode: {
    fontSize: 15,
    lineHeight: 20,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  appliedBannerSave: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
  appliedBannerRemove: {
    flexShrink: 0,
    fontSize: 13,
    color: '#DC2626',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.4)',
    justifyContent: 'flex-end',
  },
  sheetDismiss: {
    flex: 1,
  },
  sheet: {
    height: '88%',
    backgroundColor: '#F1F5F3',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D5DEDA',
    marginBottom: 10,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  sheetHeadCopy: {
    flex: 1,
    minWidth: 0,
  },
  sheetClose: {
    flexShrink: 0,
    paddingTop: 2,
  },
  sheetTitle: {
    fontSize: 18,
    lineHeight: 24,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  sheetSub: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    color: '#64748B',
    fontFamily: Fonts.PoppinsRegular,
    includeFontPadding: false,
  },
});
