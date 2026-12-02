import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '../common/Colors';
import { Fonts } from '../common/Fonts';
import TablerIcon from './TablerIcon';
import { formatRupee } from '../utils/currencyUtils';
import {
  buildOrderRefundProgress,
  type RefundProgressStep,
} from '../utils/orderDetailUtils';

type Props = {
  order: any;
};

const stepIcon = (step: RefundProgressStep) => {
  if (step.state === 'failed') {
    return { name: 'x' as const, bg: '#DC2626', color: '#FFFFFF' };
  }
  return { name: 'check' as const, bg: Colors.primaryColor, color: '#FFFFFF' };
};

const RefundProgressCard: React.FC<Props> = ({ order }) => {
  const progress = useMemo(() => buildOrderRefundProgress(order), [order]);

  if (!progress) return null;

  const { amount, steps } = progress;
  const amountLabel =
    amount != null
      ? formatRupee(amount, { decimals: amount % 1 === 0 ? 0 : 2 })
      : null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.headerIcon}>
            <TablerIcon name="refresh" size={16} color={Colors.primaryColor} />
          </View>
          <Text style={styles.title}>Refund</Text>
        </View>
        {amountLabel ? <Text style={styles.amount}>{amountLabel}</Text> : null}
      </View>

      {steps.length > 0 ? (
        <View style={styles.timeline}>
          {steps.map((step, index) => {
            const icon = stepIcon(step);
            const isLast = index === steps.length - 1;
            const lineDone = step.state === 'done' || step.state === 'current';

            return (
              <View key={`${step.status}-${step.createdAt}-${index}`} style={styles.row}>
                <View style={styles.left}>
                  <View style={[styles.dot, { backgroundColor: icon.bg }]}>
                    <TablerIcon name={icon.name} size={10} color={icon.color} />
                  </View>
                  {!isLast ? (
                    <View
                      style={[styles.line, lineDone && styles.lineDone]}
                    />
                  ) : null}
                </View>

                <View style={[styles.body, isLast && styles.bodyLast]}>
                  <Text
                    style={[
                      styles.stepTitle,
                      step.state === 'failed' && styles.stepTitleFailed,
                    ]}
                    numberOfLines={2}
                  >
                    {step.title}
                  </Text>
                  {step.formattedAt ? (
                    <Text style={styles.stepTime}>{step.formattedAt}</Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
};

export default React.memo(RefundProgressCard);

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E8EEF0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#E8F6F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  title: {
    fontSize: 15,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  amount: {
    fontSize: 15,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  timeline: {
    marginTop: 12,
  },
  row: {
    flexDirection: 'row',
    minHeight: 48,
  },
  left: {
    width: 28,
    alignItems: 'center',
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  line: {
    width: 2,
    flex: 1,
    backgroundColor: '#D8EBE4',
    marginTop: 3,
    marginBottom: -1,
  },
  lineDone: {
    backgroundColor: Colors.primaryColor,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingLeft: 10,
    paddingBottom: 14,
    gap: 10,
  },
  bodyLast: {
    paddingBottom: 2,
  },
  stepTitle: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    lineHeight: 18,
  },
  stepTitleFailed: {
    color: '#DC2626',
  },
  stepTime: {
    fontSize: 11,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
    textAlign: 'right',
    maxWidth: '46%',
  },
});
