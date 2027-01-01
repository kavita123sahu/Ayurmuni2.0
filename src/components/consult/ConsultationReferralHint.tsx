import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';
import {
  getConsultationReferralHints,
} from '../../utils/doctorReferralUtils';

const textPad = Platform.OS === 'android' ? { includeFontPadding: false } : null;

const ConsultationReferralHint = ({ item }: { item: any }) => {
  const hints = getConsultationReferralHints(item);
  if (!hints.length) return null;

  return (
    <View style={styles.wrap}>
      {hints.map(hint => (
        <View key={hint.id} style={styles.row}>
          <View style={styles.copy}>
            <Text style={styles.eyebrow} numberOfLines={1}>
              {hint.eyebrow}
            </Text>
            <Text style={styles.name} numberOfLines={1}>
              {hint.name}
            </Text>
          </View>
          {!!hint.status && (
            <Text style={styles.status} numberOfLines={1}>
              {hint.status}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    marginTop: 8,
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F4FBF8',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D7EBE3',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 11,
    lineHeight: 14,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
    ...textPad,
  },
  name: {
    marginTop: 1,
    fontSize: 13,
    lineHeight: 18,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsMedium,
    ...textPad,
  },
  status: {
    flexShrink: 0,
    maxWidth: '42%',
    fontSize: 11,
    lineHeight: 14,
    color: '#047857',
    fontFamily: Fonts.PoppinsSemiBold,
    textAlign: 'right',
    ...textPad,
  },
});

export default ConsultationReferralHint;
