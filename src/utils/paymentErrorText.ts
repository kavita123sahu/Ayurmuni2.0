/** Gateway / API error text. Prefers `msg`, then message and description. */
export const paymentErrorText = (error: any): string => {
  const sources = [error, error?.raw, error?.error, error?.raw?.error];
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue;
    const text = String(
      source.msg ||
        source.message ||
        source.description ||
        source.error_description ||
        '',
    ).trim();
    if (text) return text;
  }
  if (typeof error === 'string') return error.trim();
  return '';
};
