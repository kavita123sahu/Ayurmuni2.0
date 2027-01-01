import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AppHeader from '../../components/AppHeader';
import DietReferralSection from '../../components/consult/DietReferralSection';
import DoctorReferralSection from '../../components/consult/DoctorReferralSection';
import { Colors } from '../../common/Colors';
import { Fonts } from '../../common/Fonts';
import { useDoctorReferrals } from '../../hooks/useDoctorReferrals';
import { getDoctorReferrals } from '../../services/DoctorReferralService';
import { requireAuth } from '../../services/guestAuth';
import {
  extractReferralList,
  openReferralTarget,
  type DoctorReferral,
} from '../../utils/doctorReferralUtils';
import { showSuccessToast } from '../../config/Key';

const TABS = [
  { id: 'diet', label: 'Diet' },
  { id: 'doctor', label: 'Doctor' },
  { id: 'allopathy', label: 'Allopathy' },
] as const;

type TabId = (typeof TABS)[number]['id'];

const PAGE_SIZE = 20;

export default function ReferralsScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabId>('diet');
  const [items, setItems] = useState<DoctorReferral[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const {
    busyId,
    confirmReferral,
    declineReferral,
    openPayment,
  } = useDoctorReferrals(undefined, tab, true);

  const load = useCallback(
    async (
      mode: 'initial' | 'refresh' | 'more' | 'silent' = 'initial',
      nextPage = 1,
    ) => {
      if (!(await requireAuth('Please log in to view referrals'))) return;
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      if (mode === 'more') setLoadingMore(true);
      try {
        const response = await getDoctorReferrals({
          referral_type: tab,
          page: nextPage,
          page_size: PAGE_SIZE,
        });
        const rows = extractReferralList(response);
        setItems(prev => (mode === 'more' ? [...prev, ...rows] : rows));
        setPage(nextPage);
        setHasMore(Boolean(response?.data?.next) || rows.length >= PAGE_SIZE);
      } catch {
        if (mode !== 'more') setItems([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [tab],
  );

  useFocusEffect(
    useCallback(() => {
      load('initial', 1);
    }, [load]),
  );

  const emptyCopy = useMemo(() => {
    if (tab === 'diet') return ['No diet referrals yet', 'Diet plans referred by your doctor will appear here.'];
    if (tab === 'allopathy') {
      return ['No allopathy referrals yet', 'Allopathy referrals will appear here.'];
    }
    return ['No doctor referrals yet', 'Doctor referrals will appear here.'];
  }, [tab]);

  const openDoctorReferral = (appointmentId: string) => {
    navigation.navigate('AppointmentDetails', { appointment_id: appointmentId });
  };

  const openDietReferral = (referral: DoctorReferral) => {
    if (!openReferralTarget(navigation, referral)) {
      showSuccessToast('Referral details unavailable', 'error');
    }
  };

  const refreshAfterAction = async (updated?: DoctorReferral | null) => {
    if (updated?.id) {
      setItems(prev =>
        prev.map(item =>
          item.id === updated.id ? { ...item, ...updated } : item,
        ),
      );
    }
    await load('silent', 1);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <AppHeader
        title="Referrals"
        leftIconName="arrow-left"
        onLeftPress={() => navigation.goBack()}
      />

      <View style={styles.tabs}>
        {TABS.map(item => {
          const active = item.id === tab;
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.85}
              onPress={() => setTab(item.id)}
              style={[styles.tab, active && styles.tabActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={Colors.primaryColor} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={item => item.id}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: insets.bottom + 24 },
            !items.length && styles.listEmpty,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load('refresh', 1)}
              tintColor={Colors.primaryColor}
              colors={[Colors.primaryColor]}
            />
          }
          onEndReached={() => {
            if (!hasMore || loadingMore || loading) return;
            load('more', page + 1);
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{emptyCopy[0]}</Text>
              <Text style={styles.emptySub}>{emptyCopy[1]}</Text>
            </View>
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                style={{ marginVertical: 12 }}
                color={Colors.primaryColor}
              />
            ) : null
          }
          renderItem={({ item }) =>
            tab === 'diet' ? (
              <DietReferralSection
                referrals={[item]}
                hideHeader
                compact
                busyId={busyId}
                onOpenDiet={openDietReferral}
                onConfirm={async referral => {
                  const updated = await confirmReferral(navigation, referral);
                  if (updated) await refreshAfterAction(updated);
                }}
                onDecline={async referral => {
                  const updated = await declineReferral(referral);
                  if (updated) await refreshAfterAction(updated);
                }}
                onPay={referral => openPayment(navigation, referral)}
              />
            ) : (
              <DoctorReferralSection
                referrals={[item]}
                hideHeader
                compact
                title={tab === 'allopathy' ? 'Allopathy referral' : 'Doctor referral'}
                busyId={busyId}
                onOpenAppointment={openDoctorReferral}
                onConfirm={async referral => {
                  const updated = await confirmReferral(navigation, referral);
                  if (updated) await refreshAfterAction(updated);
                }}
                onDecline={async referral => {
                  const updated = await declineReferral(referral);
                  if (updated) await refreshAfterAction(updated);
                }}
                onPay={referral => openPayment(navigation, referral)}
              />
            )
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F4F7F6',
  },
  tabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D7EBE3',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  tabActive: {
    backgroundColor: Colors.primaryColor,
    borderColor: Colors.primaryColor,
  },
  tabText: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
    textAlign: 'center',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  listEmpty: {
    flexGrow: 1,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    paddingHorizontal: 24,
    paddingTop: 48,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    lineHeight: 22,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    textAlign: 'center',
  },
  emptySub: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
    textAlign: 'center',
  },
});
