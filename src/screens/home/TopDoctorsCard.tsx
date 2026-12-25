import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import DoctorListCard from '../../components/DoctorListCard';
import FavouriteButton from '../../components/FavouriteButton';
import { DOCTOR_GRID } from '../../constants/doctorGridLayout';
import { showSuccessToast } from '../../config/Key';
import { requireAuth } from '../../services/guestAuth';
import { notifyMeDoctor, ToggleFavDoctor } from '../../services/ConsultServce';
import {
  formatConsultationFeeLabel,
  getDoctorFavoriteState,
  getDoctorId,
  getDoctorNotifyState,
  getFavoriteStateFromToggleResponse,
  getNotifyStateFromNotifyResponse,
  isDietitian,
  isDoctorVerified,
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
  is_favorite?: boolean;
  is_favourite?: boolean;
  is_verified?: boolean;
  is_notify?: boolean;
  is_notified?: boolean;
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

const TopDoctorGridCard = ({
  item,
  navigation,
}: {
  item: Doctor;
  navigation: any;
}) => {
  const [isWishlisted, setIsWishlisted] = useState(getDoctorFavoriteState(item));
  const [isNotified, setIsNotified] = useState(getDoctorNotifyState(item));
  const [notifyBusy, setNotifyBusy] = useState(false);
  const doctorId = getDoctorId(item);
  const feeLabel = formatConsultationFeeLabel(item);
  const rating = Number(item?.average_rating ?? item?.ranking_score ?? 0);
  const ratingLabel = Number.isFinite(rating) ? rating.toFixed(1) : '0.0';
  const dietitian = isDietitian(item);
  const speciality =
    formatCardSpecializations(item, dietitian) ||
    (dietitian ? 'Diet & Nutrition' : 'Ayurveda Specialist');
  const available = item?.has_availability === true;

  useEffect(() => {
    setIsWishlisted(getDoctorFavoriteState(item));
  }, [item?.is_favorite, item?.is_favourite, item?.id]);

  useEffect(() => {
    setIsNotified(getDoctorNotifyState(item));
  }, [item?.is_notify, item?.is_notified, item?.id]);

  const openDoctorProfile = useCallback(() => {
    navigation?.navigate?.('DoctorProfile', { doctorData: item });
  }, [item, navigation]);

  const handleWishlist = useCallback(async () => {
    if (!doctorId) {
      showSuccessToast('Doctor unavailable', 'error');
      return;
    }
    if (!(await requireAuth('Please log in to save favourite doctors'))) {
      return;
    }

    const previous = isWishlisted;
    setIsWishlisted(!previous);

    try {
      const response = await ToggleFavDoctor(doctorId, 'POST');
      if (!response?.success) {
        setIsWishlisted(previous);
        showSuccessToast(
          response?.message || 'Failed to update favourite',
          'error',
        );
        return;
      }
      const next = getFavoriteStateFromToggleResponse(response);
      if (next !== undefined) {
        setIsWishlisted(next);
      }
    } catch {
      setIsWishlisted(previous);
      showSuccessToast('Failed to update favourite', 'error');
    }
  }, [doctorId, isWishlisted]);

  const handleNotifyMe = useCallback(async () => {
    if (!doctorId || notifyBusy) return;
    if (!(await requireAuth('Please login to get notified when this doctor is available'))) {
      return;
    }
    const previous = isNotified;
    setNotifyBusy(true);
    try {
      const response: any = await notifyMeDoctor(doctorId);
      if (response?.success === false) {
        showSuccessToast(
          response?.message || 'Unable to update notify request',
          'error',
        );
        return;
      }
      const next = getNotifyStateFromNotifyResponse(response);
      const resolved = next === undefined ? !previous : next;
      setIsNotified(resolved);
      showSuccessToast(
        response?.message ||
          (resolved
            ? 'We will notify you when this doctor is available'
            : 'Notify request removed'),
        'success',
      );
    } catch {
      showSuccessToast('Unable to update notify request', 'error');
    } finally {
      setNotifyBusy(false);
    }
  }, [doctorId, isNotified, notifyBusy]);

  return (
    <DoctorListCard
      variant="grid"
      name={item.full_name || item.name || (dietitian ? 'Dietitian' : 'Doctor')}
      speciality={speciality}
      isDietitian={dietitian}
      verified={isDoctorVerified(item)}
      ratingLabel={ratingLabel}
      reviews={item?.total_reviews}
      experience={item?.experience_years || item?.experience || '0'}
      feeLabel={feeLabel}
      imageUri={resolveImageUri(item)}
      available={available}
      onPress={openDoctorProfile}
      consultLabel={
        available ? 'Consult Now' : isNotified ? 'Notified' : 'Notify me'
      }
      onConsultPress={() => {
        if (available) {
          openDoctorProfile();
          return;
        }
        handleNotifyMe();
      }}
      topRight={
        <FavouriteButton
          isFavourite={isWishlisted}
          onPress={handleWishlist}
          size={16}
        />
      }
    />
  );
};

const TopDoctorsCard = ({
  data = [],
  navigation,
  limit,
}: Props) => {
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
      {list.map((item, index) => (
        <View key={String(item?.id ?? `top-doc-${index}`)} style={styles.cell}>
          <TopDoctorGridCard
            item={item}
            navigation={navigation}
          />
        </View>
      ))}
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
