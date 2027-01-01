import { calculateOrderFees, parseFeeQuoteConfig } from '../../src/utils/feeQuote';
import { mapOrderToListItem } from '../../src/utils/orderUtils';
import {
  buildFreeOrderVerifyBody,
  isFreeGatewayOrderId,
  isFreePrepaidOrder,
  isPaymentAlreadyVerified,
  orderPayableAmount,
  orderPaymentStatusLabel,
} from '../../src/utils/orderPayload';

const quoteFromSummary = (summary: Record<string, unknown>, couponCode = '') => {
  const parsed = parseFeeQuoteConfig(
    {
      summary,
      coupon_code: couponCode,
      configurations: { gst: { flat: 0, percent: 0 } },
    },
    999,
    { ignoreConsultationFee: true },
  );
  if (!parsed) throw new Error('fee quote did not parse');
  parsed.quotedCouponCode = couponCode;
  return parsed;
};

describe('order fee quote', () => {
  it('shows the coupon discount and ₹0 when a 100% coupon covers the order', () => {
    const fees = calculateOrderFees({
      quote: quoteFromSummary(
        {
          item_total: 999,
          coupon_discount: 999,
          items_after_discount: 0,
          total_payable_amount: 0,
          delivery_amount: 0,
          platform_fee: 0,
          product_gst: 0,
        },
        'FULL100',
      ),
      couponCode: 'FULL100',
      includeCod: false,
    });

    expect(fees.discount).toBe(999);
    expect(fees.total).toBe(0);
  });

  it('keeps the remaining payable when the coupon is only a partial discount', () => {
    const fees = calculateOrderFees({
      quote: quoteFromSummary(
        {
          item_total: 999,
          coupon_discount: 200,
          items_after_discount: 799,
          total_payable_amount: 799,
          delivery_amount: 0,
          platform_fee: 0,
          product_gst: 0,
        },
        'SAVE200',
      ),
      couponCode: 'SAVE200',
      includeCod: false,
    });

    expect(fees.discount).toBe(200);
    expect(fees.total).toBe(799);
  });

  it('uses the quote total when no coupon is applied', () => {
    const fees = calculateOrderFees({
      quote: quoteFromSummary({
        item_total: 999,
        items_after_discount: 999,
        total_payable_amount: 999,
        delivery_amount: 0,
        platform_fee: 0,
        product_gst: 0,
      }),
      includeCod: false,
    });

    expect(fees.discount).toBe(0);
    expect(fees.total).toBe(999);
  });

  it('restores the original payable amount as soon as the coupon is removed', () => {
    const fees = calculateOrderFees({
      quote: quoteFromSummary(
        {
          item_total: 999,
          coupon_discount: 200,
          items_after_discount: 799,
          total_payable_amount: 799,
          delivery_amount: 0,
          platform_fee: 0,
          product_gst: 0,
        },
        'SAVE200',
      ),
      localDiscount: 0,
      includeCod: false,
    });

    expect(fees.discount).toBe(0);
    expect(fees.total).toBe(999);
  });
});

describe('free and paid order placement', () => {
  it('does not open a gateway when payment_required is false', () => {
    expect(
      isFreePrepaidOrder({
        success: true,
        data: { payment_required: false, confirmed: true, appointment_id: 'no' },
      }),
    ).toBe(true);
    expect(
      isFreePrepaidOrder({
        success: true,
        data: { payment_required: true, confirmed: false, gateway_order_id: 'order_123' },
      }),
    ).toBe(false);
  });

  it('verifies a free_ gateway id without treating it as Cashfree or Razorpay', () => {
    expect(isFreeGatewayOrderId('free_8f3a')).toBe(true);
    expect(isFreeGatewayOrderId('order_123')).toBe(false);
    expect(
      isFreePrepaidOrder({
        data: { payment_required: true, gateway_order_id: 'free_8f3a' },
      }),
    ).toBe(true);

    expect(
      buildFreeOrderVerifyBody({
        payment_id: 'pay_1',
        gateway_order_id: 'free_8f3a',
        payment_session_id: 'session_should_not_be_sent',
      }),
    ).toEqual({
      payment_id: 'pay_1',
      gateway_order_id: 'free_8f3a',
      gateway_payment_id: 'free_8f3a',
    });
  });

  it('treats Payment already verified as a successful free-order verify', () => {
    expect(
      isPaymentAlreadyVerified({
        success: true,
        message: 'Payment already verified.',
      }),
    ).toBe(true);
  });
});

describe('order confirmation and history amounts', () => {
  it('shows ₹0 and Paid for a confirmed free order', () => {
    const order = {
      id: 'ord_1',
      order_code: 'AM100',
      order_status: 'confirmed',
      payment_required: false,
      confirmed: true,
      payment_status: 'paid',
      gateway_order_id: 'free_8f3a',
      prepaid_amount: 0,
      total_amount: 0,
      total_discount: 999,
      created_at: '2026-12-10T10:00:00Z',
      items: [{ product_name: 'Ashwagandha', variant: {} }],
    };

    expect(orderPayableAmount(order)).toBe(0);
    expect(orderPaymentStatusLabel(order)).toBe('Paid');
    expect(mapOrderToListItem(order).amount).toBe('0');
  });

  it('keeps the remaining amount for a partial coupon and the full amount with no coupon', () => {
    expect(
      orderPayableAmount({
        payment_type: 'prepaid',
        payment_required: true,
        total_payable_amount: 799,
        total_amount: 799,
        total_discount: 200,
      }),
    ).toBe(799);
    expect(
      orderPayableAmount({
        payment_type: 'prepaid',
        payment_required: true,
        total_amount: 999,
      }),
    ).toBe(999);
    expect(orderPaymentStatusLabel({ payment_status: 'pending', payment_required: true })).toBe(
      'pending',
    );
  });
});
