jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock('../../src/config/thirdParty', () => ({
  ThirdParty: {
    cashfree: {
      appId: 'test',
      appSecret: '',
      environment: 'SANDBOX',
      allowedPaymentMethods: '',
    },
  },
  getCashfreeCredentials: () => ({
    appId: 'test',
    appSecret: '',
    environment: 'SANDBOX',
  }),
}));

import {
  classifyCashfreeCheckoutOutcome,
  isCashfreePaymentVerified,
} from '../../src/services/CashfreeService';

describe('Cashfree unpaid checkout outcomes', () => {
  it('treats a paid order as paid', () => {
    expect(
      classifyCashfreeCheckoutOutcome(
        { order_status: 'PAID' },
        [{ payment_status: 'SUCCESS' }],
      ),
    ).toBe('paid');
  });

  it('does not treat pending as paid', () => {
    expect(
      classifyCashfreeCheckoutOutcome(
        { order_status: 'ACTIVE' },
        [{ payment_status: 'PENDING' }],
      ),
    ).toBe('pending');
  });

  it('does not treat user dropped as paid', () => {
    expect(
      classifyCashfreeCheckoutOutcome(
        { order_status: 'ACTIVE' },
        [{ payment_status: 'USER_DROPPED' }],
      ),
    ).toBe('dropped');
  });

  it('does not treat failed as paid', () => {
    expect(
      classifyCashfreeCheckoutOutcome(
        { order_status: 'ACTIVE' },
        [{ payment_status: 'FAILED' }],
      ),
    ).toBe('failed');
  });

  it('rejects verify responses that are still pending', () => {
    expect(
      isCashfreePaymentVerified({
        success: true,
        data: { payment_status: 'pending' },
      }),
    ).toBe(false);
  });
});
