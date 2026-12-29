import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';
import AppHeader from '../../components/AppHeader';
import TablerIcon, { TablerIconName } from '../../components/TablerIcon';
import { RupeeAmount } from '../../utils/currencyUtils';
import { formatClockTime } from '../../utils/appointmentUtils';
import { useMyPackages } from '../../hooks/usePackagePlans';
import { useDebounce } from '../../hooks/useDebaunce';
import {
  getPackagePlanById,
  isPlanExpired,
  type MyPlan,
  type MyPlanBenefit,
  type MyPlanShiftedConsumable,
} from '../../services/PackageServices';
import { SCREEN_PADDING_H } from '../../constants/layout';
import { resolveDocumentAccess } from '../../payment/documentAccess';
import { buildPlanReceiptDocument } from '../../documents/planReceipt';
import { createDocumentPdfBytes } from '../../documents/createInvoicePdf';
import { downloadPdfToDevice } from '../../utils/fileDownloadUtils';
import { user_profile } from '../../services/ProfileServices';
import { showSuccessToast } from '../../config/Key';

const GOLD = '#E8C27A';

const STATUS_TABS = [
  { label: 'All', value: '' },
  { label: 'Active', value: 'active' },
  { label: 'Pending', value: 'pending' },
  { label: 'Expired', value: 'expired' },
];

const PLAN_STATUS: Record<string, { label: string; dot: string; gradient: string[] }> = {
  active: { label: 'Active', dot: '#4ADE80', gradient: ['#0A4A3C', '#0D614E', '#178A6E'] },
  pending: { label: 'Pending', dot: '#FBBF24', gradient: ['#5B3A0A', '#8A5A12', '#B7791F'] },
  expired: { label: 'Expired', dot: '#CBD5E1', gradient: ['#374151', '#4B5563', '#6B7280'] },
  cancelled: { label: 'Cancelled', dot: '#FCA5A5', gradient: ['#5F1D1D', '#7F2626', '#9B3434'] },
};

const humanize = (value: string) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ') : '';

const formatDate = (value: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatTime = (value: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return formatClockTime(date);
};

/** Calendar-day remaining from backend `expires_at` (avoids Math.ceil → 91 for a 90-day plan). */
const daysLeft = (expiresAt: string | null) => {
  if (!expiresAt) return null;
  const end = new Date(expiresAt);
  if (Number.isNaN(end.getTime())) return null;
  const today = new Date();
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();
  const startOfEnd = new Date(
    end.getFullYear(),
    end.getMonth(),
    end.getDate(),
  ).getTime();
  const diff = Math.round((startOfEnd - startOfToday) / 86400000);
  return diff <= 0 ? 0 : diff;
};

const benefitIcon = (label: string): TablerIconName => {
  const key = label.toLowerCase();
  if (key.includes('consult') || key.includes('doctor')) return 'stethoscope';
  if (key.includes('diet') || key.includes('nutri')) return 'salad-filled';
  if (key.includes('yoga') || key.includes('exercise')) return 'barbell-filled';
  if (key.includes('prakriti') || key.includes('assessment')) return 'clipboard-list';
  if (key.includes('lab') || key.includes('test')) return 'flask';
  return 'leaf';
};

function BenefitRow({ benefit, isLast }: { benefit: MyPlanBenefit; isLast: boolean }) {
  const total = benefit.quantity_total;
  const remaining = benefit.quantity_remaining;
  const hasQuantity = total != null && total > 0;
  const used = hasQuantity ? Math.max(0, total! - (remaining ?? 0)) : 0;
  const progress = hasQuantity
    ? Math.max(0, Math.min(1, (remaining ?? 0) / total!))
    : 1;
  const exhausted = hasQuantity && (remaining ?? 0) <= 0;
  const status = String(benefit.status || '').toLowerCase();
  const statusLabel =
    status === 'available'
      ? exhausted
        ? 'Used up'
        : 'Available'
      : humanize(benefit.status) || 'Included';

  return (
    <View style={[styles.benefit, !isLast && styles.benefitDivider]}>
      <View style={[styles.benefitIcon, exhausted && styles.benefitIconExhausted]}>
        <TablerIcon
          name={benefitIcon(benefit.label)}
          size={17}
          color={exhausted ? '#9CA3AF' : Colors.primaryColor}
        />
      </View>
      <View style={styles.benefitBody}>
        <View style={styles.benefitTop}>
          <Text
            style={[styles.benefitLabel, exhausted && styles.benefitLabelMuted]}
            numberOfLines={2}
          >
            {benefit.label}
          </Text>
          <View
            style={[
              styles.benefitPill,
              {
                backgroundColor: exhausted ? '#F3F4F6' : '#E8F4EF',
              },
            ]}
          >
            <Text
              style={[
                styles.benefitPillText,
                { color: exhausted ? '#6B7280' : Colors.primaryColor },
              ]}
              numberOfLines={1}
            >
              {hasQuantity
                ? exhausted
                  ? `Used ${used}/${total}`
                  : `${remaining} of ${total} left`
                : statusLabel}
            </Text>
          </View>
        </View>
        {hasQuantity ? (
          <>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${progress * 100}%` }, exhausted && styles.fillExhausted]} />
            </View>
            <Text style={styles.benefitMeta}>
              {exhausted
                ? `All ${total} credit${total === 1 ? '' : 's'} used`
                : `${used} used · ${remaining} remaining`}
            </Text>
          </>
        ) : (
          <Text style={styles.benefitMeta}>{statusLabel}</Text>
        )}
      </View>
    </View>
  );
}

function ShiftedRow({
  item,
  isLast,
  fromPlanName,
}: {
  item: MyPlanShiftedConsumable;
  isLast: boolean;
  fromPlanName: string;
}) {
  const total = item.quantity_total ?? 0;
  const remaining = item.quantity_remaining ?? 0;
  const hasQuantity = total > 0;
  const shiftedOn = formatDate(item.valid_from);
  const validTill = formatDate(item.valid_until);
  const originalTill = formatDate(item.original_valid_until);
  const exhausted = hasQuantity && remaining <= 0;
  const fromLabel =
    fromPlanName ||
    (item.shifted_from_purchase ? `Plan #${item.shifted_from_purchase.slice(0, 8).toUpperCase()}` : '');

  return (
    <View style={[styles.benefit, !isLast && styles.benefitDivider]}>
      <View style={[styles.benefitIcon, styles.shiftedIcon]}>
        <TablerIcon name={benefitIcon(item.label)} size={17} color="#6D28D9" />
      </View>
      <View style={styles.benefitBody}>
        <View style={styles.benefitTop}>
          <Text style={styles.benefitLabel} numberOfLines={2}>
            {item.label}
          </Text>
          <View style={styles.shiftedPill}>
            <TablerIcon name="refresh" size={10} color="#6D28D9" />
            <Text style={styles.shiftedPillText}>{humanize(item.status) || 'Shifted'}</Text>
          </View>
        </View>
        {fromLabel ? (
          <Text style={styles.shiftedFrom} numberOfLines={1}>
            From {fromLabel}
          </Text>
        ) : null}
        <View style={styles.shiftedMetaRow}>
          {shiftedOn ? (
            <View style={styles.shiftedMeta}>
              <TablerIcon name="calendar" size={11} color="#7A8683" />
              <Text style={styles.shiftedMetaText}>Shifted on {shiftedOn}</Text>
            </View>
          ) : null}
          {hasQuantity ? (
            <View style={styles.shiftedMeta}>
              <TablerIcon name={exhausted ? 'circle-check' : 'clock'} size={11} color="#7A8683" />
              <Text style={styles.shiftedMetaText}>
                {exhausted ? `Used ${total}/${total}` : `${remaining} of ${total} left`}
              </Text>
            </View>
          ) : null}
        </View>
        {validTill || originalTill ? (
          <Text style={styles.shiftedValidity}>
            {validTill ? `Valid till ${validTill}` : 'No expiry'}
            {originalTill && originalTill !== validTill ? `  ·  Originally till ${originalTill}` : ''}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function MyPlanCard({
  plan,
  highlighted,
  planNames,
  onBuyAgain,
  onDownloadInvoice,
  invoiceBusy,
}: {
  plan: MyPlan;
  highlighted: boolean;
  /** purchase id → plan name, to show where a shifted benefit came from. */
  planNames: Record<string, string>;
  onBuyAgain?: (plan: MyPlan) => void;
  onDownloadInvoice?: (plan: MyPlan) => void;
  invoiceBusy?: boolean;
}) {
  const expired = isPlanExpired(plan);
  const statusKey = expired ? 'expired' : plan.status;
  const status = PLAN_STATUS[statusKey] ?? {
    label: humanize(plan.status),
    dot: '#CBD5E1',
    gradient: ['#374151', '#4B5563', '#6B7280'],
  };
  const shifted = (plan.shifted_consumables ?? []).filter(s => !!s?.label);
  const pending = plan.status === 'pending';
  const autopay = !!plan.billing_mode && plan.billing_mode !== 'one_time';
  const paid = Number(plan.paid_price) || 0;
  const original = Number(plan.original_price) || 0;
  const amount = paid > 0 ? plan.paid_price : plan.original_price;
  const saved = paid > 0 && original > paid ? original - paid : 0;
  const remainingDays = daysLeft(plan.expires_at);
  const startDate = formatDate(plan.starts_at);
  const startTime = formatTime(plan.starts_at);
  const expiryDate = formatDate(plan.expires_at);
  const expiryTime = formatTime(plan.expires_at);
  const benefits = (plan.benefits ?? []).filter(b => !!b?.label);
  const creditBenefits = benefits.filter(
    b => b.quantity_total != null && b.quantity_total > 0,
  );
  const creditsRemaining = creditBenefits.reduce(
    (sum, b) => sum + Math.max(0, b.quantity_remaining ?? 0),
    0,
  );
  const creditsTotal = creditBenefits.reduce(
    (sum, b) => sum + Math.max(0, b.quantity_total ?? 0),
    0,
  );
  const consultBenefit = creditBenefits.find(b =>
    /consult/i.test(String(b.label || '')),
  );
  const showTimeline = !!startDate || !!expiryDate;
  const showValidity = !!expiryDate && remainingDays !== null && plan.status === 'active' && !expired;
  const documentAccess = resolveDocumentAccess(plan, {
    kind: 'plan',
    amount: Number(plan.paid_price ?? plan.original_price ?? 0),
  });

  return (
    <View style={[styles.card, highlighted && styles.cardHighlighted]}>
      {/* View sizes hero — absolute gradient avoids iOS clip/overlap */}
      <View style={[styles.hero, { backgroundColor: status.gradient[0] }]}>
        <LinearGradient
          colors={status.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
          pointerEvents="none"
        />
        <View style={[styles.orb, styles.orbLarge]} pointerEvents="none" />
        <View style={[styles.orb, styles.orbSmall]} pointerEvents="none" />

        <View style={styles.heroTop}>
          <View style={styles.brandRow}>
            <TablerIcon name="certificate" size={14} color={GOLD} />
            <Text style={styles.brand} numberOfLines={1}>
              AYURMUNI CARE PLAN
            </Text>
          </View>
          <View style={styles.statusPill}>
            <View style={[styles.statusDot, { backgroundColor: status.dot }]} />
            <Text style={styles.statusText} numberOfLines={1}>
              {status.label}
            </Text>
          </View>
        </View>

        <Text style={styles.planName}>{plan.name}</Text>

        <View style={styles.heroBottom}>
          <View style={styles.heroPriceBlock}>
            <Text style={styles.heroLabel}>
              {pending ? 'Plan amount' : 'Amount paid'}
            </Text>
            <View style={styles.priceRow}>
              <RupeeAmount
                value={amount}
                style={styles.heroPrice}
                iconColor="#FFFFFF"
                decimals={false}
              />
              {plan.currency ? (
                <Text style={styles.currency}>{plan.currency}</Text>
              ) : null}
            </View>
            {saved > 0 ? (
              <Text style={styles.saved}>
                Saved ₹{Math.round(saved).toLocaleString('en-IN')} on ₹
                {Math.round(original).toLocaleString('en-IN')}
              </Text>
            ) : null}
          </View>
          <View style={styles.heroStats}>
            {creditsTotal > 0 ? (
              <View style={styles.validityBox}>
                <Text style={styles.validityValue}>{creditsRemaining}</Text>
                <Text style={styles.validityLabel}>
                  credit{creditsRemaining === 1 ? '' : 's'} left
                </Text>
                {consultBenefit?.quantity_total != null ? (
                  <Text style={styles.validitySub}>
                    {Math.max(
                      0,
                      (consultBenefit.quantity_total ?? 0) -
                        (consultBenefit.quantity_remaining ?? 0),
                    )}
                    /{consultBenefit.quantity_total} used
                  </Text>
                ) : (
                  <Text style={styles.validitySub}>of {creditsTotal} total</Text>
                )}
              </View>
            ) : null}
            {showValidity ? (
              <View style={styles.validityBox}>
                <Text style={styles.validityValue}>{remainingDays}</Text>
                <Text style={styles.validityLabel}>
                  day{remainingDays === 1 ? '' : 's'} left
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={styles.goldLine} pointerEvents="none" />
      </View>

      <View style={styles.body}>
        {pending ? (
          <View style={styles.pendingNote}>
            <TablerIcon name="clock" size={14} color="#B45309" />
            <Text style={styles.pendingText}>
              Payment confirmation pending. Your plan activates once it's confirmed.
            </Text>
          </View>
        ) : null}

        {expired ? (
          <View style={styles.expiredNote}>
            <TablerIcon name="alert-circle" size={14} color="#B91C1C" />
            <Text style={styles.expiredText}>
              {expiryDate ? `This plan expired on ${expiryDate}.` : 'This plan has expired.'} Its benefits can
              no longer be used.
            </Text>
          </View>
        ) : null}

        {showTimeline ? (
          <View style={styles.timeline}>
            {startDate ? (
              <View style={styles.timeCell}>
                <View style={styles.timeHead}>
                  <View style={[styles.timeDot, { backgroundColor: Colors.primaryColor }]} />
                  <Text style={styles.timeLabel}>Started</Text>
                </View>
                <Text style={styles.timeValue}>{startDate}</Text>
                {startTime ? <Text style={styles.timeSub}>{startTime}</Text> : null}
              </View>
            ) : null}
            {startDate && expiryDate ? <View style={styles.timeConnector} /> : null}
            {expiryDate ? (
              <View style={[styles.timeCell, startDate ? styles.timeCellEnd : null]}>
                <View style={styles.timeHead}>
                  <View style={[styles.timeDot, { backgroundColor: GOLD }]} />
                  <Text style={styles.timeLabel}>{expired ? 'Expired on' : 'Valid till'}</Text>
                </View>
                <Text style={styles.timeValue}>{expiryDate}</Text>
                {expiryTime ? <Text style={styles.timeSub}>{expiryTime}</Text> : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {plan.billing_mode || plan.cancel_at_period_end ? (
        <View style={styles.chips}>
          {plan.billing_mode ? (
            <View style={styles.chip}>
              <TablerIcon name={autopay ? 'refresh' : 'credit-card'} size={12} color="#44524D" />
              <Text style={styles.chipText}>{autopay ? 'Autopay' : 'One-time payment'}</Text>
            </View>
          ) : null}
          {autopay && plan.autopay_status ? (
            <View style={styles.chip}>
              <TablerIcon name="bolt" size={12} color="#44524D" />
              <Text style={styles.chipText}>Autopay {humanize(plan.autopay_status)}</Text>
            </View>
          ) : null}
          {plan.cancel_at_period_end ? (
            <View style={[styles.chip, styles.chipWarn]}>
              <TablerIcon name="alert-circle" size={12} color="#B45309" />
              <Text style={[styles.chipText, { color: '#B45309' }]}>Ends at period end</Text>
            </View>
          ) : null}
        </View>
        ) : null}

        {benefits.length > 0 ? (
          <View>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Your benefits</Text>
              {creditsTotal > 0 ? (
                <Text style={styles.sectionMeta}>
                  {creditsRemaining} of {creditsTotal} credits left
                </Text>
              ) : null}
            </View>
            <View style={styles.benefits}>
              {benefits.map((benefit, index) => (
                <BenefitRow
                  key={`${plan.id}-${index}`}
                  benefit={benefit}
                  isLast={index === benefits.length - 1}
                />
              ))}
            </View>
          </View>
        ) : null}

        {shifted.length > 0 ? (
          <View>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Shifted benefits</Text>
              <Text style={[styles.sectionMeta, styles.shiftedCount]}>{shifted.length} shifted</Text>
            </View>
            <View style={[styles.benefits, styles.shiftedList]}>
              {shifted.map((item, index) => (
                <ShiftedRow
                  key={item.id || `${plan.id}-shifted-${index}`}
                  item={item}
                  isLast={index === shifted.length - 1}
                  fromPlanName={item.shifted_from_purchase ? planNames[item.shifted_from_purchase] ?? '' : ''}
                />
              ))}
            </View>
          </View>
        ) : null}

        {documentAccess.showInvoice && onDownloadInvoice || (onBuyAgain && plan.package_id) ? (
          <View style={styles.planActionRow}>
            {documentAccess.showInvoice && onDownloadInvoice ? (
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.planActionBtn}
                disabled={invoiceBusy}
                onPress={() => onDownloadInvoice(plan)}
              >
                {invoiceBusy ? (
                  <ActivityIndicator size="small" color={Colors.primaryColor} />
                ) : (
                  <TablerIcon name="receipt" size={14} color={Colors.primaryColor} />
                )}
                <Text style={styles.planActionText} numberOfLines={1}>
                  Download invoice
                </Text>
              </TouchableOpacity>
            ) : null}

            {onBuyAgain && plan.package_id ? (
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.planActionBtn}
                onPress={() => onBuyAgain(plan)}
              >
                <TablerIcon name="refresh" size={14} color={Colors.primaryColor} />
                <Text style={styles.planActionText} numberOfLines={1}>
                  Buy again
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.planId}>Plan ID · {plan.id.slice(0, 8).toUpperCase()}</Text>
      </View>
    </View>
  );
}

export default function MyPlansScreen(props: any) {
  const { navigation, route } = props;
  const insets = useSafeAreaInsets();
  const highlightId: string | undefined = route?.params?.highlightId;

  const [status, setStatus] = useState('');
  const [searchText, setSearchText] = useState('');
  const search = useDebounce(searchText.trim(), 400);

  const { purchases, loading, loadingMore, refreshing, error, loadMore, refresh } =
    useMyPackages({ status, search });
  const [invoicePlanId, setInvoicePlanId] = useState<string | null>(null);

  const planNames = useMemo(() => {
    const map: Record<string, string> = {};
    purchases.forEach(p => {
      if (p.id) map[p.id] = p.name;
    });
    return map;
  }, [purchases]);

  const handleDownloadInvoice = async (plan: MyPlan) => {
    if (!plan?.id || invoicePlanId) return;
    setInvoicePlanId(plan.id);
    try {
      const [profileRes, catalog]: any[] = await Promise.all([
        user_profile().catch(() => null),
        getPackagePlanById(String(plan.package_id || '')).catch(() => null),
      ]);
      const pdfBytes = await createDocumentPdfBytes(
        buildPlanReceiptDocument({
          plan,
          profile: profileRes?.data ?? profileRes,
          catalog: catalog || undefined,
        }),
      );
      const stem = String(plan.name || plan.id).replace(/[^a-zA-Z0-9._-]/g, '_');
      await downloadPdfToDevice({
        fileName: `CarePlan_Invoice_${stem}.pdf`,
        pdfBytes,
      });
    } catch (error: any) {
      showSuccessToast(error?.message || 'Could not download the invoice.', 'error');
    } finally {
      setInvoicePlanId(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right','bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <AppHeader title="My Plans" onLeftPress={() => navigation.goBack()} />

      <View style={styles.filters}>
        <View style={styles.searchBox}>
          <TablerIcon name="search" size={16} color="#8A9591" />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search your plans"
            placeholderTextColor="#9AA5A1"
            style={styles.searchInput}
            returnKeyType="search"
          />
          {searchText ? (
            <TouchableOpacity onPress={() => setSearchText('')} hitSlop={8}>
              <TablerIcon name="x" size={16} color="#8A9591" />
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={styles.tabs}>
          {STATUS_TABS.map(tab => {
            const active = tab.value === status;
            return (
              <TouchableOpacity
                key={tab.label}
                activeOpacity={0.85}
                onPress={() => setStatus(tab.value)}
                style={[styles.tab, active && styles.tabActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <FlatList
        data={loading ? [] : purchases}
        keyExtractor={item => item.id}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: insets.bottom + 24 },
        ]}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => (
          <MyPlanCard
            plan={item}
            highlighted={item.id === highlightId}
            planNames={planNames}
            onBuyAgain={plan =>
              navigation.navigate('PackagesScreen', { planId: plan.package_id })
            }
            onDownloadInvoice={handleDownloadInvoice}
            invoiceBusy={invoicePlanId === item.id}
          />
        )}
        onEndReachedThreshold={0.4}
        onEndReached={loadMore}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            colors={[Colors.primaryColor]}
            tintColor={Colors.primaryColor}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={Colors.primaryColor} />
            </View>
          ) : (
            <View style={styles.center}>
              <View style={styles.emptyIcon}>
                <TablerIcon name="certificate" size={34} color={Colors.primaryColor} />
              </View>
              <Text style={styles.emptyTitle}>
                {error ? 'Could not load your plans' : 'No plans yet'}
              </Text>
              <Text style={styles.emptySub}>
                {error ? 'Pull down to try again.' : 'Care plans you buy will show up here.'}
              </Text>
              {!error ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.exploreBtn}
                  onPress={() => navigation.navigate('PackagesScreen')}
                >
                  <Text style={styles.exploreText}>Explore care plans</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.footerLoader} color={Colors.primaryColor} />
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F4F7F6',
  },
  filters: {
    paddingHorizontal: SCREEN_PADDING_H,
    paddingTop: 8,
    paddingBottom: 6,
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDE8E3',
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 13,
    color: '#1F2A27',
    paddingVertical: 0,
  },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE8E3',
  },
  tabActive: {
    backgroundColor: Colors.primaryColor,
    borderColor: Colors.primaryColor,
  },
  tabText: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 12,
    color: '#44524D',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  listContent: {
    paddingHorizontal: SCREEN_PADDING_H,
    paddingTop: 10,
  },
  separator: {
    height: 16,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: '#0A3D31',
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  cardHighlighted: {
    borderWidth: 2,
    borderColor: GOLD,
  },
  hero: {
    padding: 16,
    paddingBottom: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  orb: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  orbLarge: {
    width: 180,
    height: 180,
    top: -70,
    right: -50,
  },
  orbSmall: {
    width: 90,
    height: 90,
    bottom: -30,
    right: 70,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    zIndex: 1,
  },
  brandRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brand: {
    flexShrink: 1,
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 10,
    letterSpacing: 1.4,
    color: GOLD,
  },
  statusPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  planName: {
    fontFamily: Fonts.PoppinsBold,
    fontSize: 19,
    lineHeight: 26,
    color: '#FFFFFF',
    marginTop: 12,
    zIndex: 1,
  },
  heroBottom: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 14,
    zIndex: 1,
  },
  heroPriceBlock: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 120,
  },
  heroLabel: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.72)',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: 6,
  },
  heroPrice: {
    fontFamily: Fonts.PoppinsBold,
    fontSize: 26,
    color: '#FFFFFF',
  },
  currency: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.72)',
    marginBottom: 6,
  },
  saved: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 11,
    color: GOLD,
    marginTop: 2,
  },
  validityBox: {
    alignItems: 'center',
    minWidth: 76,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(232,194,122,0.55)',
    backgroundColor: 'rgba(0,0,0,0.12)',
  },
  validityValue: {
    fontFamily: Fonts.PoppinsBold,
    fontSize: 20,
    lineHeight: 24,
    color: GOLD,
  },
  validityLabel: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 10,
    color: 'rgba(255,255,255,0.85)',
  },
  validitySub: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 9,
    lineHeight: 12,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
    textAlign: 'center',
  },
  heroStats: {
    flexDirection: 'row',
    alignItems: 'stretch',
    flexShrink: 0,
    gap: 8,
  },
  benefitIconExhausted: {
    backgroundColor: '#F3F4F6',
  },
  benefitLabelMuted: {
    color: '#6B7280',
  },
  fillExhausted: {
    backgroundColor: '#D1D5DB',
  },
  goldLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: GOLD,
    opacity: 0.85,
  },

  body: {
    padding: 14,
    gap: 12,
  },
  pendingNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFF7EB',
    borderRadius: 12,
    padding: 10,
  },
  pendingText: {
    flex: 1,
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 11.5,
    lineHeight: 16,
    color: '#92400E',
  },
  timeline: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7FAF9',
    borderRadius: 14,
    padding: 12,
  },
  timeCell: {
    flex: 1,
  },
  timeCellEnd: {
    alignItems: 'flex-end',
  },
  timeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  timeLabel: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 11,
    color: '#7A8683',
  },
  timeValue: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 13.5,
    color: '#1F2A27',
    marginTop: 3,
  },
  timeSub: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 11,
    color: '#8A9591',
  },
  timeConnector: {
    width: 40,
    height: 1,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#B9C9C2',
    marginHorizontal: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: '#F1F5F3',
  },
  chipWarn: {
    backgroundColor: '#FFF4E5',
  },
  chipText: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 11,
    color: '#44524D',
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  sectionTitle: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 14.5,
    color: '#1F2A27',
  },
  sectionMeta: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 11.5,
    color: Colors.primaryColor,
  },
  benefits: {
    borderWidth: 1,
    borderColor: '#EAF0ED',
    borderRadius: 16,
    paddingHorizontal: 12,
  },
  benefit: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
  },
  benefitDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F0',
  },
  benefitIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#E8F4EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitBody: {
    flex: 1,
    minWidth: 0,
  },
  benefitTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    alignSelf: 'stretch',
  },
  benefitLabel: {
    flex: 1,
    minWidth: 0,
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: '#1F2A27',
  },
  benefitPill: {
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    maxWidth: '46%',
  },
  benefitPillText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 10,
  },
  track: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#E6EEEA',
    marginTop: 8,
    overflow: 'hidden',
  },
  fill: {
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.primaryColor,
  },
  benefitMeta: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 11.5,
    color: '#6B7874',
    marginTop: 4,
  },
  flex1: {
    flex: 1,
  },
  expiredNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FDF2F2',
    borderRadius: 12,
    padding: 10,
  },
  expiredText: {
    flex: 1,
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 11.5,
    lineHeight: 16,
    color: '#991B1B',
  },
  shiftedList: {
    borderColor: '#E9E3FB',
    backgroundColor: '#FBFAFF',
  },
  shiftedCount: {
    color: '#6D28D9',
  },
  shiftedIcon: {
    backgroundColor: '#EFEAFE',
  },
  shiftedPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: '#EFEAFE',
  },
  shiftedPillText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 10,
    color: '#6D28D9',
  },
  shiftedFrom: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 11.5,
    color: '#44524D',
    marginTop: 2,
  },
  shiftedMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 12,
    rowGap: 2,
    marginTop: 4,
  },
  shiftedMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shiftedMetaText: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 11,
    color: '#7A8683',
  },
  shiftedValidity: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 10.5,
    color: '#8A9591',
    marginTop: 2,
  },
  planActionRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  planActionBtn: {
    flexGrow: 1,
    flexBasis: 0,
    maxWidth: '48.5%',
    minWidth: 0,
    height: 42,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.primaryColor,
    backgroundColor: '#EAF8F4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
  },
  planActionText: {
    flexShrink: 1,
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 12,
    color: Colors.primaryColor,
  },
  planId: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 10.5,
    letterSpacing: 0.6,
    color: '#9AA5A1',
    textAlign: 'center',
    marginTop: 12,
  },

  center: {
    alignItems: 'center',
    paddingVertical: 60,
    gap: 6,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E8F4EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 15,
    color: '#1F2A27',
    marginTop: 8,
  },
  emptySub: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 12,
    color: '#6B7874',
  },
  exploreBtn: {
    marginTop: 12,
    backgroundColor: Colors.primaryColor,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  exploreText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  footerLoader: {
    marginVertical: 18,
  },
});
