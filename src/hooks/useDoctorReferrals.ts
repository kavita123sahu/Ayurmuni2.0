import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { showSuccessToast } from '../config/Key';
import {
  actOnDoctorReferral,
  getDoctorReferral,
  getDoctorReferrals,
} from '../services/DoctorReferralService';
import {
  extractReferral,
  extractReferralList,
  needsReferralPayment,
  openReferralTarget,
  referralDietPlanId,
  referralMatchesAppointment,
  type DoctorReferral,
} from '../utils/doctorReferralUtils';

const normalizeLookupIds = (appointmentId?: string | string[]) => {
  const values = Array.isArray(appointmentId) ? appointmentId : [appointmentId];
  return Array.from(
    new Set(values.map(id => String(id || '').trim()).filter(Boolean)),
  );
};

export const useDoctorReferrals = (
  appointmentId?: string | string[],
  referralType: string = 'doctor',
  unscoped = false,
) => {
  const [referrals, setReferrals] = useState<DoctorReferral[]>([]);
  const [busyId, setBusyId] = useState('');
  const lookupKey = normalizeLookupIds(appointmentId).join('|');

  const fetchReferrals = useCallback(async () => {
    const lookupIds = lookupKey ? lookupKey.split('|') : [];
    const lookupId = lookupIds[0] || '';
    if (!lookupId && !unscoped) {
      setReferrals([]);
      return;
    }
    try {
      const response = await getDoctorReferrals({
        referral_type: referralType,
        page: 1,
        page_size: 50,
        ...(lookupId ? { appointment_id: lookupId } : {}),
      });
      const wantedType = String(referralType || 'doctor').trim().toLowerCase();
      const matchesType = (item: DoctorReferral) => {
        const type = String(item?.referral_type || '').trim().toLowerCase();
        if (!type) return true;
        if (wantedType === 'allopathy') return type === 'allopathy';
        if (wantedType === 'diet') return type === 'diet';
        return type !== 'diet' && type !== 'allopathy';
      };
      let rows = extractReferralList(response).filter(matchesType);
      if (lookupIds.length && rows.length === 0) {
        const fallback = await getDoctorReferrals({
          referral_type: referralType,
          page: 1,
          page_size: 100,
        });
        rows = extractReferralList(fallback).filter(
          item =>
            matchesType(item) && referralMatchesAppointment(item, lookupIds),
        );
      } else if (lookupIds.length > 1) {
        const matched = rows.filter(item =>
          referralMatchesAppointment(item, lookupIds),
        );
        if (matched.length) rows = matched;
      }
      setReferrals(rows);
    } catch {
      setReferrals([]);
    }
  }, [lookupKey, referralType, unscoped]);

  const openPayment = useCallback((navigation: any, referral: DoctorReferral) => {
    const bookedId = String(referral.booked_appointment_id || '').trim();
    if (!bookedId) {
      showSuccessToast('Appointment is not ready for payment yet.', 'error');
      return;
    }
    const doctor = referral.referred_doctor || {};
    const slot = referral.preferred_slot || {};
    navigation.navigate('RazorpayScreen', {
      retryAppointmentId: bookedId,
      doctorInfo: {
        ...doctor,
        doctor_id: doctor.id,
        doctor_name: doctor.full_name,
        doctor_image: doctor.profile_image,
        doctor_specialization: doctor.specializations,
      },
      doctorId: doctor.id,
      slotId: {
        id: slot.id,
        amount: slot.amount || doctor.consultation_fee,
        start_time: slot.start_time || referral.proposed_start_time,
      },
      date: slot.date || referral.proposed_date,
      selectedTime: slot.start_time || referral.proposed_start_time,
      concern: referral.reason,
      patientsList: {
        id: referral.patient_id,
        first_name: referral.patient_name,
        full_name: referral.patient_name,
      },
    });
  }, []);

  const confirmReferral = useCallback(
    async (navigation: any, referral: DoctorReferral) => {
      if (!referral?.id || busyId) return null;
      setBusyId(referral.id);
      try {
        const response = await actOnDoctorReferral(referral.id, 'confirm');
        if (!response?.success) {
          showSuccessToast(
            response?.message || 'Unable to confirm this referral.',
            'error',
          );
          return null;
        }
        let updated = extractReferral(response) || referral;
        try {
          const detailResponse = await getDoctorReferral(referral.id);
          updated = extractReferral(detailResponse) || updated;
        } catch {
          // Keep the action response if the single-referral fetch fails.
        }
        showSuccessToast(
          response?.message || 'Referral confirmed.',
          'success',
        );
        await fetchReferrals();
        const merged = { ...referral, ...updated };
        if (needsReferralPayment(merged) && merged.booked_appointment_id) {
          openPayment(navigation, merged);
          return merged;
        }
        if (
          String(merged.referral_type || referralType).toLowerCase() === 'diet'
        ) {
          openReferralTarget(navigation, merged);
          return merged;
        }
        const bookedId = String(
          merged.booked_appointment_id || referral.booked_appointment_id || '',
        ).trim();
        if (bookedId) {
          navigation.navigate('AppointmentDetails', {
            appointment_id: bookedId,
          });
        } else if (referralDietPlanId(merged)) {
          openReferralTarget(navigation, merged);
        }
        return merged;
      } catch {
        showSuccessToast('Unable to confirm this referral.', 'error');
        return null;
      } finally {
        setBusyId('');
      }
    },
    [busyId, fetchReferrals, openPayment, referralType],
  );

  const declineReferral = useCallback(
    (referral: DoctorReferral) =>
      new Promise<DoctorReferral | null>(resolve => {
        if (!referral?.id || busyId) {
          resolve(null);
          return;
        }
        let declining = false;
        let settled = false;
        const finish = (value: DoctorReferral | null) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };
        Alert.alert(
          'Decline referral',
          'Do you want to decline this referred appointment?',
          [
            { text: 'Keep', style: 'cancel', onPress: () => finish(null) },
            {
              text: 'Decline',
              style: 'destructive',
              onPress: async () => {
                declining = true;
                setBusyId(referral.id);
                try {
                  const response = await actOnDoctorReferral(
                    referral.id,
                    'decline',
                  );
                  if (!response?.success) {
                    showSuccessToast(
                      response?.message || 'Unable to decline this referral.',
                      'error',
                    );
                    finish(null);
                    return;
                  }
                  let updated =
                    extractReferral(response) || {
                      ...referral,
                      status: 'declined',
                    };
                  try {
                    const detailResponse = await getDoctorReferral(referral.id);
                    updated = extractReferral(detailResponse) || updated;
                  } catch {
                    // Keep the action response if the single-referral fetch fails.
                  }
                  showSuccessToast(
                    response?.message || 'Referral declined.',
                    'success',
                  );
                  await fetchReferrals();
                  finish({
                    ...referral,
                    ...updated,
                    status: updated.status || 'declined',
                  });
                } catch {
                  showSuccessToast('Unable to decline this referral.', 'error');
                  finish(null);
                } finally {
                  setBusyId('');
                }
              },
            },
          ],
          {
            cancelable: true,
            onDismiss: () => {
              if (!declining) finish(null);
            },
          },
        );
      }),
    [busyId, fetchReferrals],
  );

  return {
    referrals,
    busyId,
    fetchReferrals,
    confirmReferral,
    declineReferral,
    openPayment,
  };
};
