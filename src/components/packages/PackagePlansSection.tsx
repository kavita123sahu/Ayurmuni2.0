import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import SectionHeader from '../SectionHeader';
import PackagePlanRailCard, { RAIL_CARD_HEIGHT } from './PackagePlanRailCard';
import PackagePlanDetailSheet from './PackagePlanDetailSheet';
import { Fonts } from '../../common/Fonts';
import { useIsFocused } from '@react-navigation/native';
import { usePackagePlans } from '../../hooks/usePackagePlans';
import { usePackagePurchase } from '../../hooks/usePackagePurchase';
import { useActivePlans } from '../../hooks/useActivePlans';
import PlanTransferConfirmModal from './PlanTransferConfirmModal';
import PackagePaymentGatewaySheet from './PackagePaymentGatewaySheet';
import type { PackagePlan } from '../../services/PackageServices';
import { PLAN_GOLD, isCarePlan } from './packageUi';

const PREVIEW_LIMIT = 8;
const GAP = 10;
const SWEEP_MS = 1400;
const PAUSE_MS = 2600;
const GLIDE_W = 70;
const BAND_PAD = 10;
const ZERO_INSETS = { top: 0, left: 0, bottom: 0, right: 0 };

type Props = {
  /** Stack navigator (Home passes `getParent()`) */
  navigation: any;
  home?: boolean;
  title?: string;
};

const PackagePlansSection = ({ navigation, home = false, title = 'Care Plans' }: Props) => {
  const { width: screenWidth } = useWindowDimensions();
  const isFocused = useIsFocused();
  const { plans, loading } = usePackagePlans();
  const {
    startPlan,
    processingId,
    transferPrompt,
    confirmTransfer,
    cancelTransfer,
    payPlan,
    confirmGatewayPay,
    cancelGatewayPay,
  } = usePackagePurchase(navigation);
  const { ownsPackage } = useActivePlans();
  const [selected, setSelected] = useState<PackagePlan | null>(null);

  const sweep = useRef(new Animated.Value(0)).current;
  const hasPlans = plans.length > 0;

  useEffect(() => {
    if (loading || !hasPlans || !isFocused) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: SWEEP_MS,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(PAUSE_MS),
        Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [loading, hasPlans, isFocused, sweep]);

  const [railWidth, setRailWidth] = useState(0);
  const available = railWidth > 0 ? railWidth : Math.max(screenWidth - 48, 240);
  // iOS: slightly narrower for a cleaner peek of the next card.
  const widthRatio = Platform.OS === 'ios' ? 0.9 : 0.82;
  const cardWidth = Math.round(
    Math.min(Math.max(available * widthRatio, Platform.OS === 'ios' ? 168 : 176), 280),
  );

  const openList = useCallback(() => navigation.navigate('PackagesScreen'), [navigation]);
  const onCta = useCallback(
    (plan: PackagePlan) => {
      setSelected(null);
      startPlan(plan);
    },
    [startPlan],
  );

  if (!loading && !hasPlans) return null;

  const preview = [...plans]
    .sort((a, b) => Number(isCarePlan(b)) - Number(isCarePlan(a)))
    .slice(0, PREVIEW_LIMIT);

  const glideX = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-GLIDE_W, screenWidth],
  });
  const pulseScale = sweep.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.9, 1],
  });
  const pulseOpacity = sweep.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.5, 0, 0.5],
  });

  return (
    <View>
      <SectionHeader home={home} title={title} actionText="View All" onPress={openList} />
      <View
        style={styles.band}
        onLayout={event => {
          const next = Math.round(event.nativeEvent.layout.width - BAND_PAD * 2);
          if (next > 0 && next !== railWidth) setRailWidth(next);
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.glide, { transform: [{ translateX: glideX }] }]}
        />
        <View style={styles.tagline}>
          <View style={styles.pulseWrap}>
            <Animated.View
              style={[
                styles.pulseRing,
                { opacity: pulseOpacity, transform: [{ scale: pulseScale }] },
              ]}
            />
            <View style={styles.pulseDot} />
          </View>
          <Text style={styles.taglineText} numberOfLines={1} allowFontScaling={false}>
            Save more with guided Ayurvedic care plans
          </Text>
        </View>

        {loading ? (
          <View style={[styles.rail, styles.row]}>
            {[0, 1].map(key => (
              <View key={key} style={[styles.skeleton, { width: cardWidth }]} />
            ))}
          </View>
        ) : (
          /*
            Use GH ScrollView (not nested FlatList). On iOS/Fabric, nested
            FlatList inherits the home list bottom inset and clips Buy now.
          */
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={cardWidth + GAP}
            disableIntervalMomentum
            bounces={false}
            alwaysBounceHorizontal={false}
            nestedScrollEnabled
            automaticallyAdjustContentInsets={false}
            contentInsetAdjustmentBehavior="never"
            contentInset={ZERO_INSETS}
            scrollIndicatorInsets={ZERO_INSETS}
            style={styles.rail}
            contentContainerStyle={styles.railContent}
          >
            {preview.map((item, index) => (
              <View
                key={item.id}
                style={index < preview.length - 1 ? styles.cardSlot : undefined}
              >
                <PackagePlanRailCard
                  plan={item}
                  width={cardWidth}
                  onPress={setSelected}
                  shine={sweep}
                  owned={ownsPackage(item.id)}
                />
              </View>
            ))}
          </ScrollView>
        )}
      </View>

      <PackagePlanDetailSheet
        plan={selected}
        processing={!!selected && processingId === selected.id}
        owned={!!selected && ownsPackage(selected.id)}
        onClose={() => setSelected(null)}
        onCta={onCta}
      />

      <PlanTransferConfirmModal
        prompt={transferPrompt}
        onYes={confirmTransfer}
        onNo={cancelTransfer}
      />

      <PackagePaymentGatewaySheet
        visible={!!payPlan}
        plan={payPlan}
        processing={!!payPlan && processingId === payPlan.id}
        onClose={cancelGatewayPay}
        onConfirm={confirmGatewayPay}
      />
    </View>
  );
};

export default PackagePlansSection;

const styles = StyleSheet.create({
  band: {
    backgroundColor: '#F2F8F5',
    borderRadius: 18,
    paddingTop: BAND_PAD,
    paddingBottom: Platform.OS === 'ios' ? 16 : BAND_PAD,
    marginBottom: Platform.OS === 'ios' ? 6 : 0,
    paddingHorizontal: BAND_PAD,
    borderWidth: 1,
    borderColor: '#E1EEE8',
    overflow: 'hidden',
  },
  glide: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: GLIDE_W,
    height: 2,
    borderRadius: 1,
    backgroundColor: PLAN_GOLD,
  },
  tagline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  pulseWrap: {
    width: 12,
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#0D614E',
  },
  pulseDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#0D614E',
  },
  taglineText: {
    flex: 1,
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 12,
    lineHeight: 16,
    color: '#0D614E',
  },
  /** Explicit height stops iOS nested-scroll under-measure / CTA clip. */
  rail: {
    height: RAIL_CARD_HEIGHT,
    width: '100%',
    flexGrow: 0,
  },
  railContent: {
    alignItems: 'center',
    height: RAIL_CARD_HEIGHT,
  },
  cardSlot: {
    marginRight: GAP,
  },
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  skeleton: {
    height: RAIL_CARD_HEIGHT,
    borderRadius: 16,
    backgroundColor: '#E4EEE9',
  },
});
