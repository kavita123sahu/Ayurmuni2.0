import React, { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import DoctorListCard from '../../components/DoctorListCard';
import { DOCTOR_GRID } from '../../constants/doctorGridLayout';
import { showSuccessToast } from '../../config/Key';
import { requireAuth } from '../../services/guestAuth';
import { notifyMeDoctor } from '../../services/ConsultServce';
import {
  formatConsultationFeeLabel,
  getDoctorId,
  isDietitian,
  resolveDoctorSpecializationLabels,
} from '../../utils/doctorUtils';

export const getDoctorSpecializationLabels = (doctor: any): string[] => {
  const fromUtils = resolveDoctorSpecializationLabels(doctor);
  if (fromUtils.length) return fromUtils;

  const extras = [
    doctor?.specialization_name,
    doctor?.speciality,
    doctor?.specialty,
    doctor?.designation,
    doctor?.qualification,
  ];
  const out: string[] = [];
  const seen = new Set<string>();
  extras.forEach(value => {
    if (value == null || value === '') return;
    String(value)
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .forEach(label => {
        const key = label.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        out.push(label);
      });
  });
  return out;
};

/** First two specializations for card line 2 (skip Dietitian — shown as badge). */
const formatCardSpecializations = (doctor: any, dietitian: boolean) => {
  const labels = getDoctorSpecializationLabels(doctor).filter(label => {
    const key = label.toLowerCase();
    if (dietitian && (key === 'dietitian' || key === 'dietitian ')) {
      return false;
    }
    return true;
  });
  return labels.slice(0, 2).join(' · ');
};

interface Doctor {
  id: string;
  average_rating?: string;
  full_name: string;
  health_diseases?: any[];
  experience: string;
  name: string;
  total_reviews: string;
  total_patients?: string | number;
  patients_display?: string | number;
  ranking_score: string;
  experience_years: string;
  profile_image: any;
  has_availability?: boolean;
  first_name?: string;
  consultation_fee?: string | number;
  doctor_specialization?: any;
  specialization?: any;
  specializations?: any;
  specialization_name?: string;
  designation?: string;
  qualification?: string;
}

type Props = {
  data?: Doctor[];
  navigation: any;
  layout?: 'grid' | 'horizontal';
  limit?: number;
};

const resolveImageUri = (item: Doctor): string => {
  if (typeof item?.profile_image === 'string') return item.profile_image.trim();
  if (item?.profile_image?.url) return String(item.profile_image.url).trim();
  return '';
};

const TopDoctorsCard = ({
  data = [],
  navigation,
  limit,
}: Props) => {
  const [notifyBusyId, setNotifyBusyId] = useState('');

  const openDoctorProfile = useCallback(
    (item: Doctor) => {
      navigation?.navigate?.('DoctorProfile', { doctorData: item });
    },
    [navigation],
  );

  const handleNotifyMe = useCallback(async (item: Doctor) => {
    const doctorId = getDoctorId(item);
    if (!doctorId || notifyBusyId) return;
    if (!(await requireAuth('Please login to get notified when this doctor is available'))) {
      return;
    }
    setNotifyBusyId(doctorId);
    try {
      const response: any = await notifyMeDoctor(doctorId);
      if (response?.success === false) {
        showSuccessToast(
          response?.message || 'Unable to save notify request',
          'error',
        );
        return;
      }
      showSuccessToast(
        response?.message ||
          'We will notify you when this doctor is available',
        'success',
      );
    } catch {
      showSuccessToast('Unable to save notify request', 'error');
    } finally {
      setNotifyBusyId('');
    }
  }, [notifyBusyId]);

  const list = useMemo(() => {
    const source = Array.isArray(data) ? data : [];
    if (typeof limit === 'number' && limit > 0) {
      return source.slice(0, limit);
    }
    return source;
  }, [data, limit]);

  if (!list.length) {
    return null;
  }

  return (
    <View style={styles.grid}>
      {list.map((item, index) => {
        const feeLabel = formatConsultationFeeLabel(item);
        const rating = Number(item?.average_rating ?? item?.ranking_score ?? 0);

        const ratingLabel = Number.isFinite(rating) ? rating.toFixed(1) : '0.0';
        const dietitian = isDietitian(item);
        const speciality =
          formatCardSpecializations(item, dietitian) ||
          (dietitian ? 'Diet & Nutrition' : 'Ayurveda Specialist');
        const available = item?.has_availability === true;
        const cardProps = {
          name: item.full_name || item.name || (dietitian ? 'Dietitian' : 'Doctor'),
          speciality,
          isDietitian: dietitian,
          ratingLabel,
          reviews: item?.total_reviews,
          totalPatients:
            item?.patients_display ??
            item?.total_patients ??
            item?.total_reviews,
          experience: item?.experience_years || item?.experience || '0',
          feeLabel,
          imageUri: resolveImageUri(item),
          available,
          onPress: () => openDoctorProfile(item),
        };

        return (
          <View key={String(item?.id ?? `top-doc-${index}`)} style={styles.cell}>
            <DoctorListCard
              variant="grid"
              {...cardProps}
              consultLabel={available ? 'Consult Now' : 'Notify me'}
              onConsultPress={() => {
                if (available) {
                  openDoctorProfile(item);
                  return;
                }
                void handleNotifyMe(item);
              }}
            />
          </View>
        );
      })}
    </View>
  );
};

export default React.memo(TopDoctorsCard);

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'stretch',
    rowGap: DOCTOR_GRID.gap,
  },
  cell: {
    width: '48.5%',
    maxWidth: '48.5%',
    minWidth: 0,
    flexShrink: 1,
    alignSelf: 'stretch',
  },
});