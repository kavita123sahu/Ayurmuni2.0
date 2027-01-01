import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import DoctorAvatar from '../DoctorAvatar';
import TablerIcon from '../TablerIcon';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';
import {
  doctorReferralName,
  type DoctorReferral,
} from '../../utils/doctorReferralUtils';

const THEME = Colors.primaryColor;
const textPad = Platform.OS === 'android' ? { includeFontPadding: false } : null;

const ReferredByDietCard = ({
  referral,
}: {
  referral?: DoctorReferral | null;
}) => {
  const doctor = referral?.referring_doctor;
  if (!referral || !doctor) return null;

  return (
    <View style={styles.card}>
      <View style={styles.iconWrap}>
        <TablerIcon name="stethoscope" size={16} color={THEME} />
      </View>
      <DoctorAvatar
        uri={doctor.profile_image}
        doctor={doctor}
        name={doctorReferralName(doctor)}
        size={42}
        shape="circle"
      />
      <View style={styles.copy}>
        <Text style={styles.eyebrow}>Referred by</Text>
        <Text style={styles.name}>{doctorReferralName(doctor)}</Text>
        {!!referral.reason && (
          <Text style={styles.reason}>{referral.reason}</Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CDE8DE',
    backgroundColor: '#F4FBF8',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconWrap: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 6,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 11,
    lineHeight: 15,
    color: THEME,
    fontFamily: Fonts.PoppinsSemiBold,
    textTransform: 'uppercase',
    ...textPad,
  },
  name: {
    marginTop: 2,
    fontSize: 15,
    lineHeight: 21,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  reason: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: '#475569',
    fontFamily: Fonts.PoppinsMedium,
    ...textPad,
  },
});

export default ReferredByDietCard;
