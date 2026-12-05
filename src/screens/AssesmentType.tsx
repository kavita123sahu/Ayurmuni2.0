import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  BackHandler,
  StatusBar,
  ScrollView,
  Image,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import * as _ASSESS_SERVICE from '../services/AssesmentService';
import { Fonts } from '../common/Fonts';
import { Images } from '../common/Images';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { showSuccessToast } from '../config/Key';
import TablerIcon, { TablerIconName } from '../components/TablerIcon';
import PrakritiNoteModal from '../components/Questionnaire/PrakritiNoteModal';
import { markAsGuest } from '../services/guestAuth';
import { resetRootToHomeStack } from '../navigation/navigationUtils';

/** Same green theme as AccessMode / onboarding hero */
const GREEN = '#0D614E';
const GREEN_DEEP = '#0A4F40';
const GREEN_MID = '#0F6B58';
const CARD_GRADIENT: [string, string, string] = [GREEN_DEEP, GREEN, GREEN_MID];
const HERO_GRADIENT: [string, string, string] = [GREEN_DEEP, GREEN, GREEN_MID];

const ZERO_INSETS = { top: 0, left: 0, bottom: 0, right: 0 };

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

type CardProps = {
  title: string;
  subtitle: string;
  cta: string;
  meta: string;
  metaIcon?: TablerIconName;
  icon: TablerIconName;
  onPress: () => void;
  titleSize: number;
  titleLine: number;
  subSize: number;
  subLine: number;
};

const AssessmentCard = ({
  title,
  subtitle,
  cta,
  meta,
  metaIcon,
  icon,
  onPress,
  titleSize,
  titleLine,
  subSize,
  subLine,
}: CardProps) => (
  <TouchableOpacity activeOpacity={0.92} onPress={onPress} style={styles.cardWrap}>
    {/* View owns size — absolute gradient avoids iOS text/badge clipping */}
    <View style={styles.card}>
      <LinearGradient
        colors={CARD_GRADIENT}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      />
      <View style={styles.cardTop}>
        <View style={styles.iconBox}>
          <TablerIcon name={icon} size={20} color="#FFFFFF" />
        </View>
        <View style={styles.metaPill}>
          {metaIcon ? (
            <TablerIcon name={metaIcon} size={12} color="#FFFFFF" />
          ) : null}
          <Text
            style={[styles.metaPillText, metaIcon ? { marginLeft: 5 } : null]}
            numberOfLines={1}
          >
            {meta}
          </Text>
        </View>
      </View>

      <Text
        style={[styles.cardTitle, { fontSize: titleSize, lineHeight: titleLine }]}
      >
        {title}
      </Text>
      <Text
        style={[
          styles.cardSubtitle,
          { fontSize: subSize, lineHeight: subLine },
        ]}
      >
        {subtitle}
      </Text>

      <View style={styles.cardCtaRow}>
        <Text style={styles.cardCtaText}>{cta}</Text>
        <TablerIcon name="arrow-right" size={16} color="#FFFFFF" />
      </View>
    </View>
  </TouchableOpacity>
);

const AssessmentType = (props: any) => {
  const insets = useSafeAreaInsets();
  const { width: SW } = useWindowDimensions();
  const sidePad = Platform.OS === 'ios' ? 20 : 16;
  const { form = 'all' } = props?.route?.params || {};
  const showMedical = form === 'medical' || form === 'all';
  const showPrakriti = form === 'prakriti' || form === 'all';
  const [prakritiNoteVisible, setPrakritiNoteVisible] = useState(false);

  const typography = useMemo(() => {
    const scale = clamp(SW / 375, 0.92, 1.08);
    return {
      heroTitle: Math.round(26 * scale),
      heroTitleLine: Math.round(34 * scale),
      heroSub: Math.round(14 * scale),
      heroSubLine: Math.round(21 * scale),
      cardTitle: Math.round(18 * scale),
      cardTitleLine: Math.round(24 * scale),
      cardSub: Math.round(13 * scale),
      cardSubLine: Math.round(19 * scale),
      why: Math.round(12 * scale),
      whyLine: Math.round(18 * scale),
      skip: Math.round(14 * scale),
    };
  }, [SW]);

  const handleBackPress = () => {
    if (props.navigation?.canGoBack?.()) {
      props.navigation.goBack();
      return true;
    }
    // No stack history — return to AccessMode rather than killing the app.
    props.navigation?.navigate?.('AccessMode');
    return true;
  };

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleBackPress,
    );
    return () => subscription.remove();
  }, [props.navigation]);

  const handleSkip = async () => {
    try {
      const response: any = await _ASSESS_SERVICE.SkipAssesment({
        is_skipped: true,
      });

      if (!response?.success) {
        showSuccessToast(response?.message || 'Something went wrong', 'error');
        return;
      }

      await markAsGuest();
      resetRootToHomeStack(props.navigation, 'TabStack', { screen: 'Home' });
    } catch {
      showSuccessToast('Network Error', 'error');
    }
  };

  const startPrakriti = () => {
    setPrakritiNoteVisible(false);
    props.navigation.navigate('PatientFAQ', {
      allowBack: true,
      noteSeen: true,
      allowIncompleteProfile: true,
    });
  };

  return (
    <View style={styles.root}>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />
      <View style={styles.heroBg}>
        <LinearGradient
          colors={HERO_GRADIENT}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
          pointerEvents="none"
        />
        {/* Decorative leaf — same motif as design mock */}
        <Image
          source={Images.leaf1}
          style={styles.heroLeaf}
          resizeMode="contain"
        />
        <Image
          source={Images.leaf2}
          style={styles.heroLeafAlt}
          resizeMode="contain"
        />

        <SafeAreaView edges={['top']} style={styles.heroSafe}>
          <View style={[styles.hero, { paddingHorizontal: sidePad }]}>
            <View style={styles.stepRow}>
              <View style={styles.stepPill}>
                <Text style={styles.stepPillText}>Step 2 of 2</Text>
              </View>
              <TouchableOpacity onPress={handleSkip} hitSlop={10}>
                <Text style={styles.skipLink}>Skip</Text>
              </TouchableOpacity>
            </View>

            <Text
              style={[
                styles.heroTitle,
                {
                  fontSize: typography.heroTitle,
                  lineHeight: typography.heroTitleLine,
                },
              ]}
            >
              Discover what your{'\n'}body needs
            </Text>
            <Text
              style={[
                styles.heroSubtitle,
                {
                  fontSize: typography.heroSub,
                  lineHeight: typography.heroSubLine,
                },
              ]}
            >
              Two quick assessments for care that's truly yours.
            </Text>
          </View>
        </SafeAreaView>
      </View>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={[
            styles.sheetContent,
            {
              paddingHorizontal: sidePad,
              paddingBottom: Math.max(insets.bottom, 16) + 12,
            },
          ]}
          showsVerticalScrollIndicator={false}
          bounces={false}
          automaticallyAdjustContentInsets={false}
          automaticallyAdjustsScrollIndicatorInsets={false}
          contentInsetAdjustmentBehavior="never"
          contentInset={ZERO_INSETS}
          scrollIndicatorInsets={ZERO_INSETS}
        >
          {showPrakriti && (
            <AssessmentCard
              title="What's your natural body type?"
              subtitle="Discover the patterns you were born with."
              cta="Find my Prakriti"
              meta="~5 min"
              icon="chart-pie"
              onPress={() => setPrakritiNoteVisible(true)}
              titleSize={typography.cardTitle}
              titleLine={typography.cardTitleLine}
              subSize={typography.cardSub}
              subLine={typography.cardSubLine}
            />
          )}

          {showMedical && (
            <AssessmentCard
              title="What has changed in your body?"
              subtitle="See how your health and lifestyle affect you today."
              cta="Check my current state"
              meta="Secure"
              metaIcon="lock"
              icon="stethoscope"
              onPress={() => props.navigation.navigate('MedicalHistory')}
              titleSize={typography.cardTitle}
              titleLine={typography.cardTitleLine}
              subSize={typography.cardSub}
              subLine={typography.cardSubLine}
            />
          )}

          <View style={styles.whyBox}>
            <View style={styles.whyIcon}>
              <TablerIcon name="alert-circle" size={18} color={GREEN} />
            </View>
            <Text
              style={[
                styles.whyText,
                {
                  fontSize: typography.why,
                  lineHeight: typography.whyLine,
                },
              ]}
            >
              <Text style={styles.whyBold}>Why complete both? </Text>
              Your natural type + current state help us personalize your care.
            </Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.skipBtn}
            onPress={handleSkip}
          >
            <Text style={[styles.skipBtnText, { fontSize: typography.skip }]}>
              Skip for now · Browse home
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      <PrakritiNoteModal
        visible={prakritiNoteVisible}
        onClose={() => setPrakritiNoteVisible(false)}
        onBegin={startPrakriti}
      />
    </View>
  );
};

export default AssessmentType;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F4F7F6',
  },
  heroBg: {
    paddingBottom: 28,
    overflow: 'hidden',
    backgroundColor: GREEN_DEEP,
  },
  heroLeaf: {
    position: 'absolute',
    right: -28,
    top: 36,
    width: 190,
    height: 190,
    opacity: 0.22,
    tintColor: '#FFFFFF',
  },
  heroLeafAlt: {
    position: 'absolute',
    right: 8,
    top: 88,
    width: 120,
    height: 120,
    opacity: 0.14,
    tintColor: '#FFFFFF',
  },
  heroSafe: {
    backgroundColor: 'transparent',
  },
  hero: {
    paddingTop: 8,
    paddingBottom: 8,
    zIndex: 1,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  stepPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  stepPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: Fonts.PoppinsSemiBold,
    letterSpacing: 0.2,
  },
  skipLink: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 14,
    fontFamily: Fonts.PoppinsMedium,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
    alignSelf: 'stretch',
  },
  heroSubtitle: {
    alignSelf: 'stretch',
    marginTop: 8,
    color: 'rgba(255,255,255,0.86)',
    fontFamily: Fonts.PoppinsRegular,
  },
  sheet: {
    flex: 1,
    marginTop: -18,
    backgroundColor: '#F4F7F6',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    ...Platform.select({
      ios: {
        shadowColor: '#0A4F40',
        shadowOpacity: 0.12,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: -4 },
      },
      android: { elevation: 6 },
    }),
  },
  sheetContent: {
    paddingTop: 22,
  },
  cardWrap: {
    alignSelf: 'stretch',
    width: '100%',
    minWidth: 0,
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 14,
  },
  card: {
    alignSelf: 'stretch',
    width: '100%',
    minWidth: 0,
    padding: 16,
    backgroundColor: GREEN_DEEP,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    minWidth: 0,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
    flexShrink: 0,
    marginRight: 8,
  },
  metaPill: {
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  metaPillText: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 11,
    lineHeight: 14,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  cardTitle: {
    alignSelf: 'stretch',
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  cardSubtitle: {
    alignSelf: 'stretch',
    marginTop: 6,
    color: 'rgba(255,255,255,0.86)',
    fontFamily: Fonts.PoppinsRegular,
  },
  cardCtaRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardCtaText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: Fonts.PoppinsSemiBold,
    marginRight: 6,
  },
  whyBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D7E5E0',
    marginBottom: 14,
  },
  whyIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E8F5F1',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginRight: 12,
  },
  whyText: {
    flex: 1,
    minWidth: 0,
    color: '#475569',
    fontFamily: Fonts.PoppinsRegular,
  },
  whyBold: {
    color: GREEN,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  skipBtn: {
    marginTop: 2,
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: GREEN,
  },
  skipBtnText: {
    color: GREEN,
    fontFamily: Fonts.PoppinsSemiBold,
  },
});
