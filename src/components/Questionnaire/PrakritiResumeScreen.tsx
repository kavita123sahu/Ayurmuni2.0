import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';
import TablerIcon from '../TablerIcon';

type Props = {
  answered: number;
  total: number;
  onContinue: () => void;
  onStartOver: () => void;
  onBack: () => void;
};

const PrakritiResumeScreen = ({
  answered,
  total,
  onContinue,
  onStartOver,
  onBack,
}: Props) => {
  const safeTotal = Math.max(total, 1);
  const safeAnswered = Math.min(Math.max(answered, 0), safeTotal);
  const percent = Math.round((safeAnswered / safeTotal) * 100);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.backBtn} hitSlop={8}>
          <TablerIcon name="arrow-left" size={18} color="#0F172A" />
        </Pressable>
        <Text style={styles.title}>Prakriti Analysis</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.welcome}>Welcome back!</Text>
        <Text style={styles.progressCopy}>
          You answered {safeAnswered} of {safeTotal} questions.
        </Text>
        <View style={styles.track}>
          <View style={[styles.trackFill, { width: `${percent}%` }]} />
        </View>
        <Pressable style={styles.continueBtn} onPress={onContinue}>
          <Text style={styles.continueText}>Continue where you left off</Text>
        </Pressable>
        <Pressable onPress={onStartOver} hitSlop={8}>
          <Text style={styles.startOver}>Start over</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
};

export default PrakritiResumeScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F7F6F2',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  card: {
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E7E5E0',
  },
  welcome: {
    fontSize: 18,
    lineHeight: 24,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  progressCopy: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
  track: {
    marginTop: 14,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#E6EBE8',
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: Colors.primaryColor,
  },
  continueBtn: {
    marginTop: 16,
    backgroundColor: Colors.primaryColor,
    borderRadius: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  continueText: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 20,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  startOver: {
    marginTop: 12,
    textAlign: 'center',
    color: Colors.primaryColor,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
});
