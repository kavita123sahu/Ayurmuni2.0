/** Gateway code shown when the user leaves the payment sheet. */
export const readablePaymentMessage = (text: string): string => {
  const trimmed = String(text || '').trim();
  const token = trimmed.replace(/[\s-]+/g, '_').toUpperCase();
  if (token === 'PAYMENT_CANCELLED' || token === 'PAYMENT_CANCELED') {
    return 'Payment not completed';
  }
  return trimmed;
};

/** Gateway / API error text. Prefers `msg`, then message and description. */
export const paymentErrorText = (error: any): string => {
  const sources = [error, error?.raw, error?.error, error?.raw?.error];
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue;
    const text = readablePaymentMessage(
      String(
        source.msg ||
          source.message ||
          source.description ||
          source.error_description ||
          '',
      ),
    );
    if (text) return text;
  }
  if (typeof error === 'string') return readablePaymentMessage(error);
  return '';
};
