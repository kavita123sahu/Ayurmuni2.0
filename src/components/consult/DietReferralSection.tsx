import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import DoctorAvatar from '../DoctorAvatar';
import TablerIcon, { TablerIconName } from '../TablerIcon';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';
import {
  canConfirmReferral,
  doctorReferralName,
  needsReferralPayment,
  referralAppointmentId,
  referralDietPlanId,
  referralDietPlanName,
  referralScheduleLabel,
  referralStatusKey,
  referralStatusLabel,
  type DoctorReferral,
} from '../../utils/doctorReferralUtils';
import { resolveDietImage } from '../../utils/dietPlanUtils';

type Props = {
  referrals: DoctorReferral[];
  currentAppointmentId?: string;
  busyId?: string;
  hideHeader?: boolean;
  compact?: boolean;
  onOpenDiet: (referral: DoctorReferral) => void;
  onConfirm: (referral: DoctorReferral) => void;
  onDecline: (referral: DoctorReferral) => void;
  onPay?: (referral: DoctorReferral) => void;
};

const THEME = Colors.primaryColor;

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const statusTone = (status?: string | null) => {
  const key = referralStatusKey(status);
  if (key === 'booked' || key === 'confirmed' || key === 'active') {
    return { bg: '#ECFDF5', fg: '#047857', icon: 'circle-check' as TablerIconName };
  }
  if (key === 'awaiting_payment' || key === 'pending_patient_confirmation') {
    return { bg: '#FFFBEB', fg: '#B45309', icon: 'clock' as TablerIconName };
  }
  if (key === 'declined' || key === 'cancelled') {
    return { bg: '#FEF2F2', fg: '#B91C1C', icon: 'circle-x' as TablerIconName };
  }
  return { bg: '#F1F5F9', fg: '#475569', icon: 'salad-filled' as TablerIconName };
};

const DietReferralSection = ({
  referrals,
  currentAppointmentId,
  busyId,
  hideHeader = false,
  compact = false,
  onOpenDiet,
  onConfirm,
  onDecline,
  onPay,
}: Props) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpanded = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  if (!referrals.length) return null;

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      {hideHeader || compact ? null : (
      <View style={styles.headerRow}>
        <LinearGradient
          colors={['#0D614E', '#14937A']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.headerIcon}
        >
          <TablerIcon name="salad-filled" size={16} color="#FFFFFF" />
        </LinearGradient>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Diet referral</Text>
          <Text style={styles.headerSub}>
            {referrals.length === 1
              ? 'A dietitian visit is linked to this consultation'
              : `${referrals.length} dietitian visits are linked here`}
          </Text>
        </View>
      </View>
      )}

      {referrals.map(referral => {
        const tone = statusTone(referral.status);
        const schedule = referralScheduleLabel(referral);
        const busy = busyId === referral.id;
        const planId = referralDietPlanId(referral);
        const currentId = String(currentAppointmentId || '').trim();
        const bookedId = String(referral.booked_appointment_id || '').trim();
        const viewingBooked = Boolean(currentId && bookedId && currentId === bookedId);
        const dietItem =
          referral.diet_plan || referral.referred_diet || referral.diet || {};
        const cover = resolveDietImage({
          ...dietItem,
          name: referralDietPlanName(referral),
        });
        const dietitian = viewingBooked
          ? referral.referring_doctor
          : referral.referred_doctor || referral.referring_doctor;
        const doctor = referral.referring_doctor;
        const title = planId
          ? referralDietPlanName(referral)
          : doctorReferralName(dietitian);
        const eyebrow = viewingBooked
          ? 'Referred by'
          : planId
            ? 'Referred diet'
            : 'Referred to dietitian';
        const linkLabel = planId
          ? 'View diet details'
          : viewingBooked
            ? 'View referring appointment'
            : 'View diet appointment';
        const canOpen = Boolean(
          planId ||
            (referralAppointmentId(referral) &&
              referralAppointmentId(referral) !== currentId),
        );

        const expanded = Boolean(expandedIds[referral.id]);
        const referringName = doctorReferralName(referral.referring_doctor);
        const referredName = doctorReferralName(
          referral.referred_doctor || dietitian,
        );

        if (compact) {
          return (
            <View key={referral.id} style={styles.compactCard}>
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => toggleExpanded(referral.id)}
                style={styles.compactHeader}
              >
                {planId ? (
                  <View style={styles.compactThumb}>
                    {cover ? (
                      <Image source={cover} style={styles.dietImage} />
                    ) : (
                      <TablerIcon name="salad-filled" size={18} color={THEME} />
                    )}
                  </View>
                ) : (
                  <DoctorAvatar
                    uri={dietitian?.profile_image}
                    doctor={dietitian}
                    name={doctorReferralName(dietitian)}
                    size={42}
                    shape="circle"
                  />
                )}
                <View style={styles.compactBody}>
                  <View style={styles.compactTop}>
                    <Text style={styles.compactEyebrow} numberOfLines={1}>
                      {eyebrow}
                    </Text>
                    <View style={[styles.compactPill, { backgroundColor: tone.bg }]}>
                      <Text style={[styles.compactStatus, { color: tone.fg }]}>
                        {referralStatusLabel(referral.status)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.compactName} numberOfLines={1}>
                    {title}
                  </Text>
                  <Text style={styles.compactMeta} numberOfLines={1}>
                    {[referringName !== 'Doctor' ? `By ${referringName}` : '', schedule]
                      .filter(Boolean)
                      .join(' · ') || 'Diet referral'}
                  </Text>
                </View>
                <TablerIcon
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={THEME}
                />
              </TouchableOpacity>

              {!expanded && canConfirmReferral(referral) ? (
                <View style={styles.compactActions}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={busy}
                    onPress={() => onDecline(referral)}
                    style={styles.compactDecline}
                  >
                    <Text style={styles.declineText}>Decline</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={busy}
                    onPress={() => onConfirm(referral)}
                    style={styles.compactConfirm}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.confirmText}>Confirm</Text>
                    )}
                  </TouchableOpacity>
                </View>
              ) : null}

              {!expanded && needsReferralPayment(referral) && onPay ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={busy}
                  onPress={() => onPay(referral)}
                  style={styles.compactPay}
                >
                  <Text style={styles.confirmText}>Pay to confirm</Text>
                </TouchableOpacity>
              ) : null}

              {expanded ? (
                <View style={styles.compactDetails}>
                  <View style={styles.detailBlock}>
                    <Text style={styles.detailLabel}>Referred by</Text>
                    <View style={styles.detailDoctor}>
                      <DoctorAvatar
                        uri={referral.referring_doctor?.profile_image}
                        doctor={referral.referring_doctor}
                        name={referringName}
                        size={28}
                        shape="circle"
                      />
                      <View style={styles.detailCopy}>
                        <Text style={styles.detailValue}>{referringName}</Text>
                        {!!referral.referring_doctor?.qualification && (
                          <Text style={styles.detailMeta}>
                            {referral.referring_doctor.qualification}
                          </Text>
                        )}
                      </View>
                    </View>
                  </View>

                  <View style={styles.detailBlock}>
                    <Text style={styles.detailLabel}>
                      {planId ? 'Referred diet' : 'Referred to'}
                    </Text>
                    <View style={styles.detailDoctor}>
                      {planId ? (
                        <View style={styles.compactThumb}>
                          {cover ? (
                            <Image source={cover} style={styles.dietImage} />
                          ) : (
                            <TablerIcon name="salad-filled" size={16} color={THEME} />
                          )}
                        </View>
                      ) : (
                        <DoctorAvatar
                          uri={dietitian?.profile_image}
                          doctor={dietitian}
                          name={referredName}
                          size={28}
                          shape="circle"
                        />
                      )}
                      <View style={styles.detailCopy}>
                        <Text style={styles.detailValue}>
                          {planId ? referralDietPlanName(referral) : referredName}
                        </Text>
                        {!!dietitian?.qualification && !planId && (
                          <Text style={styles.detailMeta}>
                            {[dietitian.qualification, dietitian.city]
                              .filter(Boolean)
                              .join(' · ')}
                          </Text>
                        )}
                      </View>
                    </View>
                  </View>

                  {!!referral.reason && (
                    <View style={styles.infoRow}>
                      <View style={styles.infoIcon}>
                        <TablerIcon name="notes" size={14} color={THEME} />
                      </View>
                      <Text style={styles.infoText}>{referral.reason}</Text>
                    </View>
                  )}
                  {!!referral.additional_notes && (
                    <View style={styles.infoRow}>
                      <View style={styles.infoIcon}>
                        <TablerIcon name="notes" size={14} color={THEME} />
                      </View>
                      <Text style={styles.infoText}>{referral.additional_notes}</Text>
                    </View>
                  )}
                  {!!schedule && (
                    <View style={styles.infoRow}>
                      <View style={[styles.infoIcon, styles.infoIconAccent]}>
                        <TablerIcon name="calendar" size={14} color={THEME} />
                      </View>
                      <Text style={[styles.infoText, styles.infoTextAccent]}>
                        {schedule}
                      </Text>
                    </View>
                  )}

                  {canConfirmReferral(referral) ? (
                    <View style={styles.compactActions}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        disabled={busy}
                        onPress={() => onDecline(referral)}
                        style={styles.compactDecline}
                      >
                        <Text style={styles.declineText}>Decline</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        disabled={busy}
                        onPress={() => onConfirm(referral)}
                        style={styles.compactConfirm}
                      >
                        {busy ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={styles.confirmText}>Confirm</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  {needsReferralPayment(referral) && onPay ? (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      disabled={busy}
                      onPress={() => onPay(referral)}
                      style={styles.compactPay}
                    >
                      <Text style={styles.confirmText}>Pay to confirm</Text>
                    </TouchableOpacity>
                  ) : null}

                  {canOpen ? (
                    <TouchableOpacity
                      activeOpacity={0.88}
                      onPress={() => onOpenDiet(referral)}
                      style={styles.compactLink}
                    >
                      <Text style={styles.compactLinkText}>{linkLabel}</Text>
                      <TablerIcon name="chevron-right" size={16} color={THEME} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        }

        return (
          <View key={referral.id} style={styles.cardShadow}>
            <View style={styles.card}>
              <LinearGradient
                colors={['#E8F8F2', '#FFFFFF']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.cardBanner}
              >
                <View style={styles.bannerLeft}>
                  <TablerIcon name="salad-filled" size={14} color={THEME} />
                  <Text style={styles.eyebrow}>{eyebrow}</Text>
                </View>
                <View style={[styles.pill, { backgroundColor: tone.bg }]}>
                  <TablerIcon name={tone.icon} size={12} color={tone.fg} />
                  <Text style={[styles.pillText, { color: tone.fg }]}>
                    {referralStatusLabel(referral.status)}
                  </Text>
                </View>
              </LinearGradient>

              <TouchableOpacity
                activeOpacity={canOpen ? 0.88 : 1}
                disabled={!canOpen}
                onPress={() => onOpenDiet(referral)}
                style={styles.cardBody}
              >
                <View style={styles.dietRow}>
                  {planId ? (
                    <View style={styles.dietThumb}>
                      {cover ? (
                        <Image source={cover} style={styles.dietImage} />
                      ) : (
                        <TablerIcon name="salad-filled" size={22} color={THEME} />
                      )}
                    </View>
                  ) : (
                    <DoctorAvatar
                      uri={dietitian?.profile_image}
                      doctor={dietitian}
                      name={doctorReferralName(dietitian)}
                      size={56}
                      shape="circle"
                    />
                  )}
                  <View style={styles.body}>
                    <Text style={styles.name}>{title}</Text>
                    {!!dietitian?.qualification && !planId && (
                      <Text style={styles.referredByText}>
                        {dietitian.qualification}
                        {dietitian.city ? ` · ${dietitian.city}` : ''}
                      </Text>
                    )}
                    {!!doctor && !viewingBooked && (
                      <View style={styles.referredBy}>
                        <DoctorAvatar
                          uri={doctor.profile_image}
                          doctor={doctor}
                          name={doctorReferralName(doctor)}
                          size={22}
                          shape="circle"
                        />
                        <Text style={styles.referredByText}>
                          Referred by {doctorReferralName(doctor)}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                {!!referral.reason && (
                  <View style={styles.infoRow}>
                    <View style={styles.infoIcon}>
                      <TablerIcon name="notes" size={14} color={THEME} />
                    </View>
                    <Text style={styles.infoText}>{referral.reason}</Text>
                  </View>
                )}
                {!!schedule && (
                  <View style={styles.infoRow}>
                    <View style={[styles.infoIcon, styles.infoIconAccent]}>
                      <TablerIcon name="calendar" size={14} color={THEME} />
                    </View>
                    <Text style={[styles.infoText, styles.infoTextAccent]}>
                      {schedule}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              {canConfirmReferral(referral) ? (
                <View style={styles.actions}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={busy}
                    onPress={() => onDecline(referral)}
                    style={[styles.actionBtn, styles.declineBtn]}
                  >
                    <TablerIcon name="x" size={15} color="#B91C1C" />
                    <Text style={styles.declineText}>Decline</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={busy}
                    onPress={() => onConfirm(referral)}
                    style={[styles.actionBtn, styles.confirmBtn]}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <TablerIcon name="check" size={15} color="#FFFFFF" />
                        <Text style={styles.confirmText}>Confirm</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              ) : null}

              {needsReferralPayment(referral) && onPay ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={busy}
                  onPress={() => onPay(referral)}
                  style={styles.payBtn}
                >
                  <TablerIcon name="cash" size={16} color="#FFFFFF" />
                  <Text style={styles.payText}>Pay to confirm diet</Text>
                </TouchableOpacity>
              ) : null}

              {canOpen ? (
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => onOpenDiet(referral)}
                style={styles.linkBtn}
              >
                <View style={styles.linkIcon}>
                  <TablerIcon name="salad-filled" size={15} color={THEME} />
                </View>
                <Text style={styles.linkText}>{linkLabel}</Text>
                <TablerIcon name="chevron-right" size={16} color={THEME} />
              </TouchableOpacity>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const textPad = Platform.OS === 'android' ? { includeFontPadding: false } : null;

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 12,
    alignSelf: 'stretch',
  },
  wrapCompact: {
    marginBottom: 4,
  },
  compactCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CDE8DE',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#0D614E',
        shadowOpacity: 0.08,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 2 },
    }),
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  compactThumb: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#EAF8F4',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  compactBody: {
    flex: 1,
    minWidth: 0,
  },
  compactPill: {
    flexShrink: 0,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  compactDetails: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E6F3EE',
  },
  detailBlock: {
    marginBottom: 10,
  },
  detailLabel: {
    fontSize: 11,
    lineHeight: 15,
    color: '#64748B',
    fontFamily: Fonts.PoppinsSemiBold,
    marginBottom: 6,
    ...textPad,
  },
  detailDoctor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailCopy: {
    flex: 1,
    minWidth: 0,
  },
  detailValue: {
    fontSize: 13,
    lineHeight: 18,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  detailMeta: {
    marginTop: 1,
    fontSize: 12,
    lineHeight: 16,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
    ...textPad,
  },
  compactLink: {
    marginTop: 10,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: '#F4FBF8',
    borderWidth: 1,
    borderColor: '#CDE8DE',
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactLinkText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 18,
    color: THEME,
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  compactTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  compactEyebrow: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: 15,
    color: THEME,
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  compactStatus: {
    flexShrink: 0,
    fontSize: 11,
    lineHeight: 15,
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  compactName: {
    marginTop: 1,
    fontSize: 14,
    lineHeight: 19,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  compactMeta: {
    marginTop: 1,
    fontSize: 12,
    lineHeight: 16,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
    ...textPad,
  },
  compactDate: {
    marginTop: 1,
    fontSize: 12,
    lineHeight: 16,
    color: THEME,
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  compactActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  compactDecline: {
    flex: 1,
    minHeight: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F1C0C0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactConfirm: {
    flex: 1,
    minHeight: 32,
    borderRadius: 8,
    backgroundColor: THEME,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactPay: {
    marginTop: 8,
    minHeight: 32,
    borderRadius: 8,
    backgroundColor: THEME,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 16,
    lineHeight: 22,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  headerSub: {
    marginTop: 1,
    fontSize: 12,
    lineHeight: 17,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
    ...textPad,
  },
  cardShadow: {
    marginBottom: 12,
    alignSelf: 'stretch',
    borderRadius: 18,
    ...Platform.select({
      ios: {
        shadowColor: '#0D614E',
        shadowOpacity: 0.1,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 3 },
    }),
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CDE8DE',
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  cardBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexWrap: 'wrap',
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  eyebrow: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
    color: THEME,
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexShrink: 1,
    maxWidth: '100%',
  },
  pillText: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: 15,
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  cardBody: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 4,
  },
  dietRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  dietThumb: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#EAF8F4',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  dietImage: {
    width: '100%',
    height: '100%',
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 16,
    lineHeight: 22,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  referredBy: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  referredByText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 17,
    color: THEME,
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  infoIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#EAF8F4',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  infoIconAccent: {
    backgroundColor: '#DDF3EB',
  },
  infoText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 19,
    color: '#334155',
    fontFamily: Fonts.PoppinsMedium,
    ...textPad,
  },
  infoTextAccent: {
    color: THEME,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  actionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    gap: 6,
  },
  declineBtn: {
    borderWidth: 1,
    borderColor: '#F1C0C0',
    backgroundColor: '#FFFFFF',
  },
  confirmBtn: {
    backgroundColor: THEME,
  },
  declineText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#B91C1C',
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  confirmText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  payBtn: {
    marginHorizontal: 12,
    marginTop: 10,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: THEME,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  payText: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
    textAlign: 'center',
    ...textPad,
  },
  linkBtn: {
    marginHorizontal: 12,
    marginTop: 10,
    marginBottom: 12,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: '#F4FBF8',
    borderWidth: 1,
    borderColor: '#CDE8DE',
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  linkIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  linkText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 18,
    color: THEME,
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
});

export default DietReferralSection;
