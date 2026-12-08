/** 2500 → "2.5 L", 2000 → "2 L". Keeps a half litre instead of dropping to a whole litre. */
export const formatWaterAmountLabel = (ml: number): string => {
  const liters = Math.round(((Number(ml) || 0) / 1000) * 10) / 10;
  if (!Number.isFinite(liters) || liters <= 0) return '0 L';
  return Number.isInteger(liters) ? `${liters} L` : `${liters.toFixed(1)} L`;
};

/** Label for one row of glasses, using the ml those glasses add up to. */
export const waterLiterRowLabel = (
  lastGlassIndex: number,
  glassMl: number = 250,
): string => formatWaterAmountLabel((lastGlassIndex + 1) * glassMl);
