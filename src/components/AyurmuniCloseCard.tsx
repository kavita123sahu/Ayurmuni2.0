import React from 'react';
import { Image, Platform, StyleSheet, Text, View, ViewStyle } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Colors } from '../common/Colors';
import { Fonts } from '../common/Fonts';
import { Images } from '../common/Images';
import TablerIcon from './TablerIcon';

const TRUST = [
  { key: 'doctors', label: 'Verified MD Ayurveda doctors', mark: 'Dr' as const },
  { key: 'medicines', label: 'Top authentic Ayurvedic medicines', mark: 'check' as const },
  { key: 'delivery', label: 'Delivered at your doorstep*', mark: 'home' as const },
];

type Props = {
  style?: ViewStyle;
};

/** Trust row plus the balance line. Used at the close of home, checkout, and product lists. */
const AyurmuniCloseCard = ({ style }: Props) => {
  return (
    <View style={[styles.wrap, style]} pointerEvents="none">
      <View style={styles.trustRow}>
        {TRUST.map(item => (
          <View key={item.key} style={styles.trustCard}>
            <View style={styles.trustIcon}>
              {item.mark === 'Dr' ? (
                <Text style={styles.drMark}>Dr</Text>
              ) : (
                <TablerIcon name={item.mark} size={16} color="#FFFFFF" strokeWidth={2.4} />
              )}
            </View>
            <Text style={styles.trustLabel}>{item.label}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.deliveryNote}>*Same-day delivery where available.</Text>

      {Platform.OS === 'ios' ? (
        <View style={styles.balanceShellIos}>
          <LinearGradient
            colors={['#0D614E', '#14937A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.balanceFillIos}
          />
          <View style={styles.balanceRowIos}>
            <View style={styles.copyIos}>
              <Text style={styles.kicker}>Ayurmuni</Text>
              <Text style={styles.headline}>
                Bringing balance{'\n'}back to your life
              </Text>
            </View>
            <View style={styles.logoPlateIos}>
              <Image
                source={Images.logoRound}
                style={styles.logoIos}
                resizeMode="contain"
              />
            </View>
          </View>
        </View>
      ) : (
        <LinearGradient
          colors={['#0D614E', '#14937A']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.balance}
        >
          <View style={styles.copy}>
            <Text style={styles.kicker}>Ayurmuni</Text>
            <Text style={styles.headline}>
              Bringing balance{'\n'}back to your life
            </Text>
          </View>
          <View style={styles.logoPlate}>
            <Image
              source={Images.logoRound}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>
        </LinearGradient>
      )}
    </View>
  );
};

export default React.memo(AyurmuniCloseCard);

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'stretch',
    gap: 12,
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  trustCard: {
    flex: 1,
    backgroundColor: '#F4F8F6',
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 12,
    alignItems: 'center',
  },
  trustIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.primaryColor,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  drMark: {
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 16,
    fontFamily: Fonts.PoppinsBold,
  },
  trustLabel: {
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
    color: '#1E293B',
    fontFamily: Fonts.PoppinsMedium,
  },
  deliveryNote: {
    marginTop: -4,
    fontSize: 11,
    lineHeight: 15,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsRegular,
  },
  balance: {
    borderRadius: 18,
    paddingVertical: 16,
    paddingLeft: 16,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  kicker: {
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.82)',
    fontFamily: Fonts.PoppinsSemiBold,
    marginBottom: 4,
  },
  headline: {
    fontSize: 20,
    lineHeight: 26,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsBold,
  },
  logoPlate: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primaryColor,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  logo: {
    width: 56,
    height: 56,
  },
  balanceShellIos: {
    alignSelf: 'stretch',
    width: '100%',
    borderRadius: 18,
    overflow: 'hidden',
  },
  balanceFillIos: {
    ...StyleSheet.absoluteFillObject,
  },
  balanceRowIos: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingLeft: 16,
    paddingRight: 14,
  },
  copyIos: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    paddingRight: 12,
  },
  logoPlateIos: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primaryColor,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  logoIos: {
    width: 44,
    height: 44,
  },
});
