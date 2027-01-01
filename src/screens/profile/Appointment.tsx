import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
} from 'react-native';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useFocusEffect } from '@react-navigation/native';
import { Colors } from '../../common/Colors';
import { Fonts } from '../../common/Fonts';
import Header from '../../components/Header';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ConsultationHistoryFilters,
  useAppointmentHistory,
} from '../../hooks/useConsultData';
import EmptyState from '../../components/EmptyState';
import RenderAppoint from '../../components/RenderAppoint';
import { AppointmentSkeletonList } from '../../simmerScreen/ShimmerHook';
import RescheduleModal from '../../components/RescheduleModal';
import CancelAppointmentModal from '../../components/CancelAppointModal';
import { showSuccessToast } from '../../config/Key';
import { handleAppointmentAction } from '../../hooks/AppointmentData';
import {
  canOfferReschedule,
  isCancelRefundEligible,
  normalizeAppointmentListItem,
  resolveAppointmentDateTime,
} from '../../utils/appointmentUtils';
import SegmentTabs from '../../components/SegmentTabs';
import { getDoctorReferrals } from '../../services/DoctorReferralService';
import {
  extractReferralList,
  mergeConsultationReferrals,
  type DoctorReferral,
} from '../../utils/doctorReferralUtils';

const APPOINTMENT_TABS = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'today', label: 'Today' },
  { key: 'past', label: 'Past' },
] as const;

const UPCOMING_ONLY_TABS = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'today', label: 'Today' },
] as const;

const PERIOD_FILTERS = [
  { key: 'all', label: 'All time' },
  { key: 'last_30_days', label: 'Last 30 days' },
  { key: 'last_6_months', label: 'Last 6 months' },
  { key: 'custom', label: 'Custom dates' },
] as const;

const STATUS_FILTERS = [
  { key: 'all', label: 'Any status' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'missed', label: 'Missed' },
  { key: 'rescheduled', label: 'Rescheduled' },
  // { key: 'cancellation_requested', label: 'Cancellation requested' },
] as const;

const UPCOMING_STATUS_FILTERS = STATUS_FILTERS.filter(
  item => item.key === 'confirmed' || item.key === 'rescheduled' || item.key === 'all',
);

const PAST_STATUS_FILTERS = STATUS_FILTERS.filter(
  item => item.key !== 'confirmed' && item.key !== 'rescheduled' && item.key !== 'all',
);

const toApiDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatChipDate = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const parseApiDate = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return new Date();
  return new Date(year, month - 1, day);
};

type Chip = { key: string; label: string };

const FilterChips = ({
  items,
  activeKey,
  onChange,
}: {
  items: readonly Chip[] | Chip[];
  activeKey: string;
  onChange: (key: string) => void;
}) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    contentContainerStyle={styles.chipRow}
  >
    {items.map(item => {
      const active = activeKey === item.key;
      return (
        <TouchableOpacity
          key={item.key}
          style={[styles.chip, active && styles.chipActive]}
          onPress={() => onChange(item.key)}
          activeOpacity={0.85}
        >
          <Text style={[styles.chipText, active && styles.chipTextActive]}>
            {item.label}
          </Text>
        </TouchableOpacity>
      );
    })}
  </ScrollView>
);

/**
 * My Appointments.
 * Timeframe, period, custom dates, and status match consultation-history.
 * Home "View all" hides the Past tab.
 */
const AppointmentScreen = (props: any) => {
  const insets = useSafeAreaInsets();
  const mode = props?.route?.params?.mode;
  const upcomingOnly = mode === 'upcoming';

  const [activeTab, setActiveTab] = useState<'upcoming' | 'today' | 'past'>(
    'upcoming',
  );
  const [statusFilter, setStatusFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState<
    'all' | 'last_30_days' | 'last_6_months' | 'custom'
  >('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [datePicker, setDatePicker] = useState<null | 'from' | 'to'>(null);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<any>(null);

  const timeframe =
    upcomingOnly && activeTab === 'past' ? 'upcoming' : activeTab;

  const handleTabChange = useCallback((tab: 'upcoming' | 'today' | 'past') => {
    setActiveTab(tab);
    if (tab === 'past') {
      setStatusFilter(current =>
        current === 'confirmed' || current === 'reschedule' ? 'all' : current,
      );
      return;
    }
    setPeriodFilter('all');
    setFromDate('');
    setToDate('');
    setDatePicker(null);
    setStatusFilter(current =>
      current === 'confirmed' || current === 'rescheduled' ? current : 'all',
    );
  }, []);

  const showTimeFilter = timeframe === 'past';
  const visibleStatusFilters =
    timeframe === 'past' ? PAST_STATUS_FILTERS : UPCOMING_STATUS_FILTERS;

  const apiFilters = useMemo(() => {
    const filters: ConsultationHistoryFilters = { timeframe };
    const statusAllowed =
      timeframe === 'past'
        ? statusFilter !== 'confirmed' && statusFilter !== 'rescheduled'
        : statusFilter === 'confirmed' || statusFilter === 'rescheduled';

    if (timeframe === 'past') {
      if (periodFilter === 'custom') {
        if (fromDate && toDate) {
          filters.from_date = fromDate <= toDate ? fromDate : toDate;
          filters.to_date = fromDate <= toDate ? toDate : fromDate;
        } else {
          filters.rangePending = true;
        }
      } else {
        filters.period = periodFilter;
      }
    }

    if (statusFilter !== 'all' && statusAllowed) {
      filters.status = statusFilter;
    }

    return filters;
  }, [timeframe, periodFilter, fromDate, toDate, statusFilter]);

  const {
    AppointData,
    refreshUpcoming,
    loading,
    loadMore,
    hasMore,
    loadingMore,
    refreshing,
  } = useAppointmentHistory(apiFilters);

  const normalizedData = useMemo(() => {
    if (loading && (!AppointData || AppointData.length === 0)) return [];
    return (AppointData ?? []).map((item: any) =>
      normalizeAppointmentListItem(item),
    );
  }, [AppointData, loading]);

  const [listReferrals, setListReferrals] = useState<DoctorReferral[]>([]);

  const loadListReferrals = useCallback(async () => {
    try {
      const [doctorRes, allopathyRes] = await Promise.all([
        getDoctorReferrals({
          referral_type: 'doctor',
          page: 1,
          page_size: 50,
        }),
        getDoctorReferrals({
          referral_type: 'allopathy',
          page: 1,
          page_size: 50,
        }),
      ]);
      const keepType = (rows: DoctorReferral[], wanted: string) =>
        rows.filter(item => {
          const type = String(item?.referral_type || '').trim().toLowerCase();
          return !type || type === wanted;
        });
      setListReferrals([
        ...keepType(extractReferralList(doctorRes), 'doctor'),
        ...keepType(extractReferralList(allopathyRes), 'allopathy'),
      ]);
    } catch {
      setListReferrals([]);
    }
  }, []);

  const refreshAppointments = useCallback(() => {
    refreshUpcoming?.();
    loadListReferrals();
  }, [refreshUpcoming, loadListReferrals]);

  const appointmentData = useMemo(
    () =>
      normalizedData.map((item: any) => {
        const referrals = mergeConsultationReferrals(item, listReferrals);
        if (!referrals.length) return item;
        return {
          ...item,
          referrals,
          rawData: {
            ...(item.rawData || {}),
            referrals,
          },
        };
      }),
    [normalizedData, listReferrals],
  );
  const rangePending = !!apiFilters.rangePending;

  const listData = loading ? [{ id: 'appointment-skeleton' }] : appointmentData;

  const handleEndReached = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    loadMore();
  }, [loading, loadingMore, hasMore, loadMore]);

  const openReschedule = useCallback((item: any) => {
    const normalized = normalizeAppointmentListItem(item);
    if (
      !canOfferReschedule(
        normalized?.status,
        normalized?.date,
        normalized?.time,
        { ...item, ...normalized },
      )
    ) {
      showSuccessToast(
        'This appointment was already rescheduled once. You can only cancel it.',
        'error',
      );
      return;
    }
    setSelectedAppointment({ ...item, ...normalized });
    setShowRescheduleModal(true);
  }, []);

  const openCancel = useCallback((item: any) => {
    const normalized = normalizeAppointmentListItem(item);
    setSelectedAppointment({ ...item, ...normalized });
    setShowCancelModal(true);
  }, []);

  const handleReschedule = useCallback(
    async (
      appointmentId: string,
      payload: {
        action?: string;
        availability: string | number;
        reschedule_reason?: string;
        cancellation_reason?: string;
        cancellation_reason_detail?: string;
      },
    ) => {
      const action = payload.action || 'reschedule';
      let payloadSend: any = { action };

      switch (action) {
        case 'reschedule':
          payloadSend.availability = String(payload.availability);
          payloadSend.reschedule_reason = payload.reschedule_reason;
          break;
        case 'confirm_reschedule':
          payloadSend.availability = String(payload.availability);
          break;
        case 'cancel':
          payloadSend.cancellation_reason = payload.cancellation_reason;
          if (payload.cancellation_reason_detail) {
            payloadSend.cancellation_reason_detail =
              payload.cancellation_reason_detail;
          }
          break;
      }

      const res = await handleAppointmentAction({
        appointmentId,
        payload: payloadSend,
      });

      if (res?.success) {
        refreshUpcoming?.();
        setShowRescheduleModal(false);
        setSelectedAppointment(null);
        showSuccessToast(res.message, 'success');
        return;
      }
      setShowRescheduleModal(false);
      setSelectedAppointment(null);
      showSuccessToast(
        res?.message || 'You cannot reschedule multiple times',
        'error',
      );
    },
    [refreshUpcoming],
  );

  const handleCancel = useCallback(
    async (
      appointmentId: string,
      payload: {
        action: string;
        cancellation_reason: string;
        cancellation_reason_detail?: string;
      },
    ) => {
      try {
        const res = await handleAppointmentAction({
          appointmentId,
          payload: {
            action: 'cancel',
            cancellation_reason: payload.cancellation_reason,
            ...(payload.cancellation_reason_detail
              ? {
                cancellation_reason_detail:
                  payload.cancellation_reason_detail,
              }
              : {}),
          },
        });
        if (res?.success) {
          setShowCancelModal(false);
          setSelectedAppointment(null);
          refreshUpcoming?.();
          showSuccessToast(res?.message, 'success');
          return;
        }
        showSuccessToast(res?.message || 'Something went wrong', 'error');
      } catch (error: any) {
        showSuccessToast(
          error?.message || 'Something went wrong while cancelling',
          'error',
        );
      }
    },
    [refreshUpcoming],
  );

  useFocusEffect(
    useCallback(() => {
      refreshUpcoming?.();
      loadListReferrals();
    }, [refreshUpcoming, loadListReferrals]),
  );

  const keyExtractor = useCallback(
    (item: any, index: number) =>
      loading ? item.id : item.consultation_id || String(index),
    [loading],
  );

  const renderItem = useCallback(
    ({ item }: { item: any }) =>
      loading ? (
        <AppointmentSkeletonList />
      ) : (
        <RenderAppoint
          item={item}
          navigation={props.navigation}
          isHorizontal={false}
          onReschedule={() => openReschedule(item)}
          onCancel={() => openCancel(item)}
        />
      ),
    [loading, props.navigation, openReschedule, openCancel],
  );

  const ListEmpty = useMemo(() => {
    if (loading || appointmentData.length > 0) return null;
    return (
      <EmptyState
        iconName="calendar"
        title={
          rangePending
            ? 'Choose a date range'
            : timeframe === 'today'
              ? 'No appointments today'
              : timeframe === 'past'
                ? 'No past appointments'
                : 'No upcoming appointments'
        }
        subtitle={
          rangePending
            ? 'Select a start date and an end date to see those visits.'
            : timeframe === 'past'
              ? 'Completed and earlier visits will appear here.'
              : 'Book a doctor to schedule your next consultation.'
        }
      />
    );
  }, [loading, appointmentData.length, rangePending, timeframe]);

  const handleBookNew = useCallback(() => {
    props?.navigation.navigate('AllDoctors');
  }, [props?.navigation]);

  const resultLabel = loading
    ? 'Loading…'
    : `${appointmentData.length} ${appointmentData.length === 1 ? 'appointment' : 'appointments'
    }`;

  const selectedCancelSchedule = useMemo(() => {
    if (!selectedAppointment) {
      return { date: undefined as string | undefined, time: undefined as string | undefined };
    }
    const resolved = resolveAppointmentDateTime(selectedAppointment);
    return {
      date: resolved.date || selectedAppointment?.date,
      time: resolved.time || selectedAppointment?.time,
    };
  }, [selectedAppointment]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.topChrome}>
        <Header
          title={upcomingOnly ? 'Upcoming' : 'My Appointments'}
          subtitle={
            upcomingOnly ? 'Your next consultations' : 'Manage your visits'
          }
          onBack={() => props?.navigation.goBack()}
          rightIconName="plus"
          onRightPress={handleBookNew}
          onRefreshPress={refreshAppointments}
          refreshing={refreshing}
        />

        <SegmentTabs
          tabs={upcomingOnly ? [...UPCOMING_ONLY_TABS] : [...APPOINTMENT_TABS]}
          activeKey={timeframe}
          onChange={key =>
            handleTabChange(key as 'upcoming' | 'today' | 'past')
          }
          variant="underline"
          style={styles.tabs}
        />
      </View>

      <View style={styles.filtersBlock}>
        {showTimeFilter ? (
          <>
            <FilterChips
              items={PERIOD_FILTERS}
              activeKey={periodFilter}
              onChange={key =>
                setPeriodFilter(
                  key as 'all' | 'last_30_days' | 'last_6_months' | 'custom',
                )
              }
            />
            {periodFilter === 'custom' ? (
              <View style={styles.dateRow}>
                <TouchableOpacity
                  style={[styles.dateBtn, !!fromDate && styles.chipActive]}
                  onPress={() => setDatePicker('from')}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.chipText, !!fromDate && styles.chipTextActive]}>
                    {fromDate ? formatChipDate(fromDate) : 'Start date'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.dateBtn, !!toDate && styles.chipActive]}
                  onPress={() => setDatePicker('to')}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.chipText, !!toDate && styles.chipTextActive]}>
                    {toDate ? formatChipDate(toDate) : 'End date'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        ) : null}
        <FilterChips
          items={visibleStatusFilters}
          activeKey={statusFilter}
          onChange={key =>
            setStatusFilter(current => (current === key ? 'all' : key))
          }
        />
        {!loading ? (
          <Text style={styles.resultLabel}>{resultLabel}</Text>
        ) : null}
      </View>

      <FlatList
        data={listData}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        removeClippedSubviews={false}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        updateCellsBatchingPeriod={30}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.listContent,
          {
            // Keep last appointment card fully visible above home indicator
            paddingBottom: Math.max(insets.bottom, 12) + 28,
          },
        ]}
        ListEmptyComponent={ListEmpty}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshAppointments}
            colors={[Colors.primaryColor]}
            tintColor={Colors.primaryColor}
          />
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={styles.footerLoader}>
              <ActivityIndicator size="small" color={Colors.primaryColor} />
            </View>
          ) : null
        }
      />

      <RescheduleModal
        visible={showRescheduleModal && !!selectedAppointment}
        appointment={selectedAppointment}
        onClose={() => {
          setShowRescheduleModal(false);
          setSelectedAppointment(null);
        }}
        isRescheduleRequest={
          String(selectedAppointment?.status || '').toLowerCase() ===
          'reschedule'
        }
        onSubmit={payload => {
          const appointmentId =
            selectedAppointment?.appointment_id ||
            selectedAppointment?.consultation_id;
          if (!appointmentId) return;
          handleReschedule(appointmentId, {
            ...payload,
            action: (payload as any)?.action || 'reschedule',
          });
        }}
      />

      <CancelAppointmentModal
        visible={showCancelModal}
        onClose={() => {
          setShowCancelModal(false);
          setSelectedAppointment(null);
        }}
        appointmentDate={selectedCancelSchedule.date}
        appointmentTime={selectedCancelSchedule.time}
        refundEligible={isCancelRefundEligible(
          selectedCancelSchedule.date,
          selectedCancelSchedule.time,
        )}
        onSubmit={(payload: any) => {
          const appointmentId =
            selectedAppointment?.appointment_id ||
            selectedAppointment?.consultation_id;
          if (!appointmentId) {
            showSuccessToast('Appointment ID is missing', 'error');
            return;
          }
          void handleCancel(String(appointmentId), payload);
        }}
      />

      {datePicker ? (
        <DateTimePicker
          value={parseApiDate(datePicker === 'to' ? toDate || fromDate : fromDate)}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(event: DateTimePickerEvent, date?: Date) => {
            if (Platform.OS === 'android') {
              setDatePicker(null);
              if (event.type !== 'set' || !date) return;
            } else if (!date) {
              return;
            }
            const value = toApiDate(date);
            if (datePicker === 'from') setFromDate(value);
            else setToDate(value);
            if (Platform.OS === 'ios') setDatePicker(null);
          }}
        />
      ) : null}

      {/* Activate-patient modal is not used. Cancel continues for the customer directly.
      <CommonModal
        visible={showActivatePatientModal}
        title="Activate Patient"
        subtitle={
          selectedAppointment?.patientName
            ? `${selectedAppointment.patientName} is not the active profile. Activate this patient to cancel the appointment.`
            : 'This appointment belongs to an inactive patient profile. Activate that patient to cancel the appointment.'
        }
        icon="👤"
        cancelText="Not now"
        confirmText="Activate & continue"
        loading={activatingPatient}
        stackButtons
        onClose={() => {
          if (activatingPatient) return;
          setShowActivatePatientModal(false);
          setSelectedAppointment(null);
        }}
        onConfirm={confirmActivatePatientThenCancel}
      />
      */}
    </SafeAreaView>
  );
};

export default AppointmentScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  topChrome: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E8EEF0',
  },
  tabs: {
    marginTop: 0,
    marginBottom: 0,
    marginHorizontal: 0,
    borderWidth: 0,
    borderRadius: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#EEF2F6',
  },
  filtersBlock: {
    paddingTop: 8,
    paddingBottom: 2,
    gap: 6,
  },
  chipRow: {
    paddingHorizontal: 16,
    gap: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5EBE8',
  },
  chipActive: {
    backgroundColor: Colors.onfillColor,
    borderColor: Colors.primaryColor,
  },
  chipText: {
    fontSize: 12,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
  chipTextActive: {
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  dateRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
  },
  dateBtn: {
    flex: 1,
    minHeight: 34,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5EBE8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  resultLabel: {
    marginTop: 2,
    paddingHorizontal: 16,
    fontSize: 11,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    flexGrow: 1,
  },
  footerLoader: {
    paddingVertical: 16,
  },
});
