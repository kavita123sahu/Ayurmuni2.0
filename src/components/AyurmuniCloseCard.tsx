import React from 'react';
import { Image, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Colors } from '../common/Colors';
import { Fonts } from '../common/Fonts';
import { Images } from '../common/Images';

type TrustMark = 'doctor' | 'medicine' | 'delivery' | 'price';

const TRUST: { key: string; label: string; mark: TrustMark }[] = [
  { key: 'doctors', label: 'Verified MD Ayurveda doctors', mark: 'doctor' },
  { key: 'medicines', label: 'Top authentic Ayurvedic medicines', mark: 'medicine' },
  { key: 'delivery', label: 'Delivered at your doorstep', mark: 'delivery' },
  // { key: 'Trust', label: 'Price Information', mark: 'price' },
];

/** Colored icons on the trust tiles. */
const TrustGlyph = ({ mark }: { mark: TrustMark }) => {
  if (mark === 'doctor') {
    return (
      <Svg width={34} height={34} viewBox="0 0 34 34">
        <Rect x="5" y="3" width="24" height="28" rx="5" fill="#1F8A4C" />
        <Path
          d="M11.2 17.4 15 21.2 23.2 12.6"
          stroke="#FFFFFF"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    );
  }
  if (mark === 'medicine') {
    return (
      <Svg width={34} height={34} viewBox="0 0 34 34">
        <Path
          d="M17 3.2 28.5 8.2v8.4c0 7.2-4.6 11.6-11.5 14.2C10.1 28.2 5.5 23.8 5.5 16.6V8.2L17 3.2Z"
          fill="#2F6BFF"
        />
        <Path
          d="M12.2 16.8 15.4 20l6.8-7.2"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    );
  }
  if (mark === 'delivery') {
    return (
      <Svg width={34} height={34} viewBox="0 0 34 34">
        <Path d="M6 13.2 17 7l11 6.2V27H6V13.2Z" fill="#F97316" />
        <Path d="M6 13.2 17 19.2 28 13.2" stroke="#FFF7ED" strokeWidth="1.6" fill="none" />
        <Path d="M17 19.2V27" stroke="#FFF7ED" strokeWidth="1.6" />
      </Svg>
    );
  }
  return (
    <Svg width={34} height={34} viewBox="0 0 34 34">
      <Circle cx="17" cy="17" r="12" fill="#3B82F6" />
      <Path
        d="M17 9.2v15.6M13.4 12.6c.7-1.2 2-1.8 3.6-1.8 2.1 0 3.4 1.1 3.4 2.6 0 1.4-1 2.2-2.9 2.7l-1.5.4c-1.9.5-2.9 1.3-2.9 2.7 0 1.5 1.3 2.6 3.4 2.6 1.6 0 2.9-.6 3.6-1.8"
        stroke="#FFFFFF"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
};

const BalanceMark = () => (
  <Svg width={148} height={120} viewBox="0 0 148 120" style={styles.mark}>
    <Path
      d="M8 96c18-22 34-28 52-18 10 6 18 6 28-2 14-12 30-10 48 6v28H8V96Z"
      fill="#E5F3EC"
    />
    <Path
      d="M28 88c12-16 24-18 36-8 8 6 14 6 22-2 12-12 26-8 38 8"
      stroke="#B7D9C8"
      strokeWidth="3"
      fill="none"
      strokeLinecap="round"
    />
    <Path
      d="M96 34c8 2 14 10 14 18-8 1-16-2-20-8 2-6 4-10 6-10Z"
      fill="#8FCBB0"
    />
    <Circle cx="118" cy="22" r="8" fill="#F3D7A1" />
  </Svg>
);

type Props = {
  style?: ViewStyle;
  /** tiles = home trust row. balance = “Bringing balance” on Products and Medicines. */
  variant?: 'tiles' | 'balance';
};

/** Home shows the verified tiles. Products and Medicines show the balance line. */
const AyurmuniCloseCard = ({ style, variant = 'balance' }: Props) => {
  if (variant === 'tiles') {
    return (
      <View style={[styles.wrap, style]} pointerEvents="none">
        <View style={styles.trustRow}>
          {TRUST.map(item => (
            <View key={item.key} style={styles.trustCard}>
              <TrustGlyph mark={item.mark} />
              <Text style={styles.trustLabel}>{item.label}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.deliveryNote}>*Same-day delivery where available.</Text>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, style]} pointerEvents="none">
      <View style={styles.balance}>
        <BalanceMark />
        <Text style={styles.headline}>
          <Text style={styles.headlineDeep}>Bringing balance{'\n'}</Text>
          <Text style={styles.headlineMid}>back to{'\n'}</Text>
          <Text style={styles.headlineWarm}>your life</Text>
        </Text>
        <View style={styles.logoPill}>
          <Image source={Images.FinalLogo} style={styles.logo} resizeMode="contain" />
        </View>
      </View>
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
    backgroundColor: '#F4F6F8',
    borderRadius: 14,
    paddingHorizontal: 6,
    paddingTop: 12,
    paddingBottom: 10,
    alignItems: 'center',
    gap: 8,
  },
  trustLabel: {
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
    color: '#3D4A54',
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
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E6EEEA',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
    overflow: 'hidden',
    minHeight: 168,
  },
  mark: {
    position: 'absolute',
    right: -6,
    bottom: 8,
  },
  headline: {
    fontSize: 26,
    lineHeight: 32,
    fontFamily: Fonts.PoppinsBold,
    maxWidth: '78%',
  },
  headlineDeep: {
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsBold,
    fontSize: 26,
    lineHeight: 32,
  },
  headlineMid: {
    color: '#1F8A70',
    fontFamily: Fonts.PoppinsBold,
    fontSize: 26,
    lineHeight: 32,
  },
  headlineWarm: {
    color: '#C46A2A',
    fontFamily: Fonts.PoppinsBold,
    fontSize: 26,
    lineHeight: 32,
  },
  logoPill: {
    marginTop: 16,
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E4EAE7',
    padding: 4,
  },
  logo: {
    width: 36,
    height: 36,
  },
});
