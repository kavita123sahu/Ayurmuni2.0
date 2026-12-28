import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Colors } from '../common/Colors';
import { Fonts } from '../common/Fonts';
import TablerIcon from '../components/TablerIcon';
import DoctorAvatar from './DoctorAvatar';
import DietitianBadge from './DietitianBadge';
import FavouriteButton from './FavouriteButton';
import { requireAuth } from '../services/guestAuth';
import { ToggleFavDoctor } from '../services/ConsultServce';
import { showSuccessToast } from '../config/Key';
import {
  getDoctorFavoriteState,
  getDoctorId,
  getFavoriteStateFromToggleResponse,
  isDoctorVerified,
} from '../utils/doctorUtils';

type DoctorCardProps = {
  data: {
    id?: string | number;
    doctor_id?: string | number;
    name: string;
    speciality: string;
    exp: number;
    rating: number;
    image?: string;
    profile_image?: any;
    doctor_image?: string;
    available?: boolean;
    is_dietitian?: boolean;
    is_verified?: boolean;
    is_favorite?: boolean;
    is_favourite?: boolean;
  };

  showConsultBtn?: boolean;
  showChatBtn?: boolean;
  showFav?: boolean;

  onConsult?: () => void;
  onChat?: () => void;
  onFav?: (val: boolean) => void;
};

export default function DoctorCard({
  data,
  showConsultBtn = false,
  showChatBtn = false,
  showFav = true,
  onConsult,
  onChat,
  onFav,
}: DoctorCardProps) {
  const [fav, setFav] = useState(getDoctorFavoriteState(data));
  const doctorId = getDoctorId(data);
  const verified = isDoctorVerified(data);

  useEffect(() => {
    setFav(getDoctorFavoriteState(data));
  }, [data?.is_favorite, data?.is_favourite, data?.id, data?.doctor_id]);

  const handleFav = useCallback(async () => {
    if (doctorId) {
      if (!(await requireAuth('Please log in to save favourite doctors'))) {
        return;
      }
      const previous = fav;
      setFav(!previous);
      try {
        const response = await ToggleFavDoctor(doctorId, 'POST');
        if (!response?.success) {
          setFav(previous);
          showSuccessToast(
            response?.message || 'Failed to update favourite',
            'error',
          );
          return;
        }
        const next = getFavoriteStateFromToggleResponse(response);
        const resolved = next !== undefined ? next : !previous;
        setFav(resolved);
        onFav && onFav(resolved);
      } catch {
        setFav(previous);
        showSuccessToast('Failed to update favourite', 'error');
      }
      return;
    }
    setFav(!fav);
    onFav && onFav(!fav);
  }, [doctorId, fav, onFav]);

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <DoctorAvatar
          doctor={data}
          uri={data.image}
          name={data.name}
          size={60}
          // imageStyle={{ justifyContent: 'center', position: 'absolute', }}
          shape="rounded"
          borderRadius={12}
          emptyMode="icon"
        />
        <View
          style={{
            borderWidth: 4,
            borderColor: '#10B981',
            borderRadius: 20,
            position: 'absolute',
            bottom: 5,
            left: 50,
          }}
        />

        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.available}>Oct 24 • 10:00 AM</Text>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {data.name}
            </Text>
            {verified ? (
              <View style={styles.verifiedBadge}>
                <TablerIcon name="shield" size={10} color="#FFFFFF" />
                <Text style={styles.verifiedBadgeText}>Verified</Text>
              </View>
            ) : null}
          </View>
          <DietitianBadge doctor={data} />
          <Text style={styles.speciality} numberOfLines={1}>
            {data.speciality}
          </Text>

          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TablerIcon name="clock" size={15} color={'#10B981'} />
            <Text style={styles.meta}>
              {data.exp} Yrs • ⭐ {data.rating}
            </Text>
            <Text style={styles.meta1}>(978)</Text>
          </View>
        </View>

        {showFav && (
          <FavouriteButton
            isFavourite={fav}
            onPress={handleFav}
            size={20}
            style={styles.favBtn}
          />
        )}
      </View>

      {(showConsultBtn || showChatBtn) && (
        <View style={styles.bottom}>
          {showChatBtn && (
            <TouchableOpacity style={styles.chatBtn} onPress={onChat}>
              <Text>💬</Text>
            </TouchableOpacity>
          )}

          {showConsultBtn && (
            <TouchableOpacity style={styles.consultBtn} onPress={onConsult}>
              <Text style={styles.btnText}>Consult Now</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 25,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 12,
  },
  row: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  available: {
    color: '#0f6d5c',
    fontSize: 12,
    fontFamily: Fonts.PoppinsSemiBold,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  name: {
    flexShrink: 1,
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 16,
    marginBottom: -5,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.primaryColor,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    flexShrink: 0,
  },
  verifiedBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    lineHeight: 12,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  favBtn: {
    alignSelf: 'flex-start',
    padding: 4,
  },
  speciality: {
    fontSize: 12,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
  },
  meta: {
    fontSize: 12,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  meta1: {
    fontSize: 10,
    color: Colors.subTextColor,
    fontFamily: Fonts.PoppinsMedium,
    marginTop: 4,
  },
  bottom: {
    flexDirection: 'row',
    marginTop: 12,
    gap: 10,
  },
  chatBtn: {
    backgroundColor: '#eef3f1',
    padding: 12,
    borderRadius: 10,
  },
  consultBtn: {
    flex: 1,
    backgroundColor: '#0f6d5c',
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnText: {
    color: '#fff',
    fontWeight: '600',
  },
});
