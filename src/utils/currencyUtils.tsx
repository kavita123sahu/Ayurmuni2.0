import React from 'react';
import {
  Text,
  TextStyle,
  StyleProp,
  StyleSheet,
} from 'react-native';
import { Fonts } from '../common/Fonts';

export const RUPEE_SYMBOL = '₹';

export type RupeeFormatOptions = {
  fallback?: string;
  /** Decimal places. Default: round to integer (Flipkart-style product prices). */
  decimals?: number | false;
};

/** Format numeric amount only (no symbol). */
export const formatAmountOnly = (
  value?: string | number | null,
  opts?: RupeeFormatOptions,
): string | null => {
  if (value == null || value === '') {
    return null;
  }

  const n = Number(value);
  if (!Number.isFinite(n)) {
    const raw = String(value)
      .trim()
      .replace(/^₹\s?/, '')
      .replace(/^Rs\.?\s?/i, '');
    return raw || null;
  }

  const formatGrouped = (digits: number) => {
    try {
      if (opts?.decimals === false || opts?.decimals == null) {
        return Math.round(n).toLocaleString('en-IN');
      }
      return n.toLocaleString('en-IN', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
    } catch {
      const rounded =
        opts?.decimals === false || opts?.decimals == null
          ? Math.round(n)
          : Number(n.toFixed(digits));
      return String(rounded);
    }
  };

  if (opts?.decimals === false || opts?.decimals == null) {
    return formatGrouped(0);
  }

  const places = typeof opts.decimals === 'number' ? opts.decimals : 2;
  return formatGrouped(places);
};

/** Format as ₹ + amount with no space (Flipkart-style). */
export const formatRupee = (
  value?: string | number | null,
  opts?: RupeeFormatOptions,
): string => {
  const amount = formatAmountOnly(value, opts);
  if (amount == null) {
    return opts?.fallback ?? '—';
  }
  return `${RUPEE_SYMBOL}${amount}`;
};

/**
 * Round product discount % for display (11.00 → 11).
 * Matches ProductCard badge style everywhere.
 */
export const roundDiscountPercent = (
  value?: string | number | null,
): number => {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n);
};

/** e.g. "11% OFF" or "11% off" — empty string when no discount. */
export const formatDiscountOff = (
  value?: string | number | null,
  style: 'OFF' | 'off' = 'OFF',
): string => {
  const pct = roundDiscountPercent(value);
  return pct > 0 ? `${pct}% ${style}` : '';
};

type RupeeAmountProps = {
  value?: string | number | null;
  style?: StyleProp<TextStyle>;
  symbolStyle?: StyleProp<TextStyle>;
  /** Kept for call-site compatibility; the rupee now uses the amount font size. */
  iconSize?: number;
  iconColor?: string;
  /** When false, renders amount digits only. */
  showIcon?: boolean;
  fallback?: string;
  decimals?: number | false;
  /** Optional prefix such as "MRP " or "You save " */
  prefix?: string;
};

/**
 * Poppins `₹` + amount in one text run so the symbol shares the digit baseline.
 */
export const RupeeAmount = ({
  value,
  style,
  symbolStyle: _symbolStyle,
  iconSize: _iconSize,
  iconColor,
  showIcon = true,
  fallback = '—',
  decimals,
  prefix,
}: RupeeAmountProps) => {
  const amount = formatAmountOnly(value, { decimals });
  const flat = StyleSheet.flatten(style) || {};
  const fontSize = Number(flat.fontSize ?? 14);
  const lineHeight = Number(flat.lineHeight) || Math.round(fontSize * 1.25);
  const colorStyle = iconColor ? { color: iconColor } : null;

  if (amount == null) {
    return (
      <Text
        style={[styles.amount, style, colorStyle, { lineHeight }]}
        allowFontScaling={false}
      >
        {fallback}
      </Text>
    );
  }

  const label = `${prefix ?? ''}${showIcon ? RUPEE_SYMBOL : ''}${amount}`;

  return (
    <Text
      style={[styles.amount, style, colorStyle, { lineHeight }]}
      numberOfLines={1}
      allowFontScaling={false}
    >
      {label}
    </Text>
  );
};

/** Alias for RupeeAmount — same Flipkart-style inline display. */
export const RupeeText = RupeeAmount;

const styles = StyleSheet.create({
  amount: {
    flexShrink: 1,
    includeFontPadding: false,
    letterSpacing: 0,
    fontFamily: Fonts.PoppinsMedium,
    textAlignVertical: 'center',
  },
});
