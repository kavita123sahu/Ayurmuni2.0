import React, { useMemo } from 'react';
import { View, Text, Image, StyleSheet, useWindowDimensions } from 'react-native';
import { Fonts } from '../common/Fonts';
import { Colors } from '../common/Colors';

/** Tight-cropped promo — black keyed out. */
const BANNER = require('../assets/images/ayurmuniBrandBannerTransparent.png');
/** Match actual asset pixels — locks layout height (no letterbox gap). */
const BANNER_ASPECT = 960 / 756;

const HOME_TAGLINE = 'Ayurveda made simple, personal and trusted';

type Props = {
  compact?: boolean;
  tagline?: string;
  /** Home ending banner: headline, then the brand art. */
  showcase?: boolean;
};

/**
 * Brand art + tagline — exact height from aspect ratio (no top/bottom stretch space).
 */
const AyurmuniBrandShade = ({
  compact = false,
  tagline,
  showcase = false,
}: Props) => {
  const { width: screenW } = useWindowDimensions();
  const line = showcase
    ? tagline || HOME_TAGLINE
    : tagline || 'Your Complete Personalised Ayurvedic Ecosystem..';

  const { artW, artH } = useMemo(() => {
    const w = Math.min(screenW * (compact ? 0.78 : 0.82), 300);
    return { artW: w, artH: Math.round(w / BANNER_ASPECT) };
  }, [screenW, compact]);

  if (showcase) {
    return (
      <View style={styles.showcase} pointerEvents="none" collapsable={false}>
        <View style={styles.story}>
          {line ? <Text style={styles.headline}>{line}</Text> : null}
          <Image
            source={BANNER}
            style={{ width: artW, height: artH }}
            resizeMode="contain"
            fadeDuration={0}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap} pointerEvents="none" collapsable={false}>
      <Image
        source={BANNER}
        style={{ width: artW, height: artH }}
        resizeMode="contain"
        fadeDuration={0}
      />
      {line ? (
        <Text style={[styles.tagline, compact && styles.taglineCompact]}>
          {line}
        </Text>
      ) : null}
    </View>
  );
};

export default React.memo(AyurmuniBrandShade);

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    backgroundColor: 'transparent',
    marginTop: 4,
    marginBottom: 0,
    paddingTop: 5,
    paddingBottom: 0,
  },
  tagline: {
    marginTop: 5,
    marginBottom: 0,
    fontSize: 12,
    lineHeight: 16,
    color: '#4B635A',
    fontFamily: Fonts.PoppinsMedium,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  taglineCompact: {
    fontSize: 11,
    lineHeight: 15,
  },
  showcase: {
    width: '100%',
    marginTop: 14,
  },
  story: {
    backgroundColor: '#F3F8F5',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E3EFEA',
    paddingTop: 14,
    paddingHorizontal: 12,
    paddingBottom: 8,
    alignItems: 'center',
  },
  headline: {
    alignSelf: 'stretch',
    marginBottom: 8,
    paddingHorizontal: 6,
    fontSize: 22,
    lineHeight: 28,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsBold,
  },
});
