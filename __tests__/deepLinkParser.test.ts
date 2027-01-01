import { parseDeepLink } from '../src/navigation/deepLinkParser';

describe('parseDeepLink', () => {
  it('maps live website order, product, and appointment URLs', () => {
    expect(parseDeepLink('https://ayurmuni.com/profile/orders/789')).toMatchObject({
      ok: true,
      target: { screen: 'OrderDetailsScreen', params: { order_id: '789' } },
    });
    expect(parseDeepLink('https://www.ayurmuni.com/products/456')).toMatchObject({
      ok: true,
      target: { screen: 'ProductDetails', params: { varientID: '456' } },
    });
    expect(
      parseDeepLink('https://ayurmuni.com/profile/appointments/123'),
    ).toMatchObject({
      ok: true,
      target: { screen: 'AppointmentDetails', params: { appointment_id: '123' } },
    });
  });

  it('maps short notification aliases used in WhatsApp examples', () => {
    expect(parseDeepLink('https://ayurmuni.com/order/789').ok).toBe(true);
    expect(parseDeepLink('https://ayurmuni.com/product/456')).toMatchObject({
      ok: true,
      target: { screen: 'ProductDetails', params: { varientID: '456' } },
    });
    expect(parseDeepLink('https://ayurmuni.com/appointment/123')).toMatchObject({
      ok: true,
      target: { screen: 'AppointmentDetails' },
    });
    expect(parseDeepLink('https://www.ayurmuni.com/appointment/apt-123')).toMatchObject({
      ok: true,
      target: { screen: 'AppointmentDetails', params: { appointment_id: 'apt-123' } },
    });
    expect(parseDeepLink('https://ayurmuni.com/doctor/consultation/123')).toMatchObject({
      ok: true,
      target: { screen: 'AppointmentDetails', params: { appointment_id: '123' } },
    });
  });

  it('preserves variant query params', () => {
    expect(
      parseDeepLink('https://ayurmuni.com/products/99?variant_id=456'),
    ).toMatchObject({
      ok: true,
      target: { screen: 'ProductDetails', params: { varientID: '456' } },
    });
  });

  it('rejects invalid ids and unknown hosts', () => {
    expect(parseDeepLink('https://ayurmuni.com/order/../etc')).toMatchObject({
      ok: false,
      reason: 'invalid',
    });
    expect(parseDeepLink('https://evil.example/order/1')).toMatchObject({
      ok: false,
      reason: 'unsupported',
    });
    expect(parseDeepLink('https://ayurmuni.com/this-page-does-not-exist')).toMatchObject({
      ok: false,
      reason: 'unknown',
    });
  });

  it('accepts the existing iOS custom scheme', () => {
    expect(parseDeepLink('com.ayurmuniecosystem://product/456')).toMatchObject({
      ok: true,
      target: { screen: 'ProductDetails', params: { varientID: '456' } },
    });
  });

  it('maps doctor, diet, yoga, and care plan share URLs', () => {
    expect(parseDeepLink('https://www.ayurmuni.com/doctors/doc-1')).toMatchObject({
      ok: true,
      target: { screen: 'DoctorProfile', params: { doctorData: { id: 'doc-1' } } },
    });
    expect(parseDeepLink('https://www.ayurmuni.com/diet/plan-9')).toMatchObject({
      ok: true,
      target: { screen: 'DietPlanDetail', params: { planId: 'plan-9' } },
    });
    expect(parseDeepLink('https://www.ayurmuni.com/yoga/session-3')).toMatchObject({
      ok: true,
      target: { screen: 'YogaSession', params: { sessionId: 'session-3' } },
    });
    expect(parseDeepLink('https://www.ayurmuni.com/packages/pkg-2')).toMatchObject({
      ok: true,
      target: { screen: 'PackagesScreen', params: { packageId: 'pkg-2', planId: 'pkg-2' } },
    });
    expect(parseDeepLink('https://www.ayurmuni.com/packages?id=pkg-2')).toMatchObject({
      ok: true,
      target: { screen: 'PackagesScreen', params: { packageId: 'pkg-2' } },
    });
  });
});
