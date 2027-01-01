import { createStructuredDocumentPdf } from '../../src/utils/documentPdfLayout';
import { buildPrescriptionPdfFromData } from '../../src/utils/prescriptionPdfBuilder';
import { getPrescriptionPaymentLines } from '../../src/utils/prescriptionPricing';

jest.mock('react-native-toast-message', () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock('../../src/utils/documentPdfLayout', () => ({
  createStructuredDocumentPdf: jest.fn(async () => new Uint8Array()),
}));
jest.mock('../../src/services/DoctorReferralService', () => ({
  getDoctorReferrals: jest.fn(async () => ({ data: { results: [] } })),
}));
jest.mock('../../src/services/ConsultServce', () => ({
  getAppointmentDetail: jest.fn(async () => ({ success: true, data: {} })),
}));

const payment = {
  status: 'success',
  amount: 629.41,
  gst_percent: 18,
  coupon_code: 'ORDER002',
  summary: {
    consultation_fee: 999,
    coupon_discount: 499.5,
    platform_fee: 40,
    gst: 89.91,
    total_payable_amount: 629.41,
    lines: [
      { key: 'consultation_fee', label: 'Consultation fee', effect: 'add', amount: 999 },
      { key: 'coupon_discount', label: 'Coupon discount', effect: 'subtract', amount: 499.5 },
      { key: 'platform_fee', label: 'Platform fee', effect: 'add', amount: 40 },
      { key: 'gst', label: 'GST', effect: 'add', amount: 89.91 },
    ],
  },
};

describe('prescription invoice summary', () => {
  it('shows the prescribed package plan and the full payment summary', async () => {
    await buildPrescriptionPdfFromData({
      payment,
      doctor: { doctor_name: 'Dr Test' },
      patient: { patient_name: 'Patient' },
      appointment: { appointment_id: 'a1', appointment_date: '2026-12-29' },
      prescription: {
        id: 'p1',
        items: [],
        prescribe_package: [
          {
            id: 'k1',
            name: 'Wellness Journey',
            category_name: 'Long-Term',
            original_price: '7499.00',
            selling_price: '6999.00',
            validity_days: 45,
            catalog_fees: {
              selling_price: '6999.00',
              gst_percent: '18.00',
              gst_amount: '1259.82',
              platform_fee: '40.00',
              total_payable_amount: '8298.82',
            },
          },
        ],
      },
    });
    const input = (createStructuredDocumentPdf as jest.Mock).mock.calls[0][0];
    expect(input.lineItems[0].description).toContain('Package Plan: Wellness Journey');
    expect(input.lineItems[0]).toMatchObject({ rate: '6999.00', tax: '1259.82', total: '8258.82' });
    expect(input.lineItems[1]).toMatchObject({ description: 'Platform fee (Wellness Journey)', total: '40.00' });
    expect(input.totals.find((row: any) => row.label === 'Grand Total').value).toBe('8298.82');

    const section = (title: string) => input.sections.find((s: any) => s.title === title).lines.join('\n');
    expect(section('Recommended Care Plans')).toBe(
      'Wellness Journey · Long-Term · ₹6,999.00 · 45 days validity',
    );
    expect(section('Package Plan Price Summary')).toContain('Platform fee: ₹40.00');
    expect(section('Package Plan Price Summary')).toContain('GST (18%): ₹1,259.82');
    expect(section('Payment Breakdown')).toContain('Coupon (ORDER002): - ₹499.50');
    expect(section('Payment Breakdown')).toContain('Platform fee: ₹40.00');
  });

  it('shows referring and referred doctor names on the prescription', async () => {
    await buildPrescriptionPdfFromData({
      doctor: { doctor_name: 'Dr. Kavinder Bhaoo' },
      patient: { patient_name: 'Patient' },
      appointment: { appointment_id: 'a1', appointment_date: '2026-12-29' },
      prescription: { id: 'p1', items: [] },
      referrals: [
        {
          id: 'r1',
          referral_type: 'doctor',
          referring_doctor: {
            full_name: 'Dr. Doctor Ref Ref',
            qualification: 'MD Ayurveda',
            city: 'Jaipur',
          },
          referred_doctor: {
            full_name: 'Dr. Kavinder Bhaoo',
            qualification: 'BAMS',
            city: 'Delhi',
          },
        },
      ],
    });
    const calls = (createStructuredDocumentPdf as jest.Mock).mock.calls;
    const input = calls[calls.length - 1][0];
    const referral = input.sections.find((s: any) => s.title === 'Referral').lines.join('\n');
    expect(referral).toContain('Referred By: Dr. Doctor Ref Ref');
    expect(referral).toContain('MD Ayurveda · Jaipur');
    expect(referral).toContain('Referred To: Dr. Kavinder Bhaoo');
    expect(referral).toContain('BAMS · Delhi');
    expect(referral).not.toContain('Referring Doctor');
    expect(input.leftMeta.map((row: any) => row.label)).not.toContain('Referring Doctor');
    expect(input.rightMeta.map((row: any) => row.label)).not.toContain('Referred To');
    expect(input.sections.find((s: any) => s.title === 'Prescribing Physician').lines.join('\n')).not.toContain('Referred By');
  });

  it('shows allopathy referring and referred doctor names on the prescription', async () => {
    await buildPrescriptionPdfFromData({
      doctor: { doctor_name: 'Dr. Kavinder Bhaoo' },
      patient: { patient_name: 'Patient' },
      appointment: { appointment_id: 'a1', appointment_date: '2026-12-29' },
      prescription: { id: 'p1', items: [] },
      referrals: [
        {
          id: 'r2',
          referral_type: 'allopathy',
          referring_doctor: { full_name: 'Dr. Allopathy Ref' },
          referred_doctor: { full_name: 'Dr. Kavinder Bhaoo' },
        },
      ],
    });
    const calls = (createStructuredDocumentPdf as jest.Mock).mock.calls;
    const input = calls[calls.length - 1][0];
    const referral = input.sections.find((s: any) => s.title === 'Referral').lines.join('\n');
    expect(referral).toContain('Allopathy referral');
    expect(referral).toContain('Referred By: Dr. Allopathy Ref');
    expect(referral).toContain('Referred To: Dr. Kavinder Bhaoo');
    expect(referral).not.toContain('Referring Doctor');
  });

  it('shows allopathy specialty when referred doctor is missing', async () => {
    await buildPrescriptionPdfFromData({
      doctor: { doctor_name: 'Dr. Kavinder Bhaoo' },
      patient: { patient_name: 'Patient' },
      appointment: { appointment_id: 'a1', appointment_date: '2026-12-29' },
      prescription: { id: 'p1', items: [] },
      allopathy_referrals: [
        {
          id: 'r3',
          referral_type: 'allopathy',
          referring_doctor: {
            full_name: 'Dr. Kavinder Bhaoo',
            qualification: 'MD',
          },
          referred_doctor: null,
          specialty_name: 'General Physician',
          reason: 'Needs physician review',
        },
      ],
    });
    const calls = (createStructuredDocumentPdf as jest.Mock).mock.calls;
    const input = calls[calls.length - 1][0];
    const referral = input.sections.find((s: any) => s.title === 'Referral').lines.join('\n');
    expect(referral).toContain('Allopathy referral');
    expect(referral).toContain('Referred By: Dr. Kavinder Bhaoo');
    expect(referral).toContain('MD');
    expect(referral).toContain('Referred To: General Physician');
    expect(referral).toContain('Reason: Needs physician review');
  });

  it('fills Consultation No from appointment id when consultation id is missing', async () => {
    await buildPrescriptionPdfFromData({
      doctor: { doctor_name: 'Dr Test' },
      patient: { patient_name: 'Patient' },
      appointment: {
        appointment_id: '94b6715d-557a-4cbe-8e7f-4f0d01154146',
        appointment_date: '2026-12-29',
      },
      prescription: { id: 'p1', items: [] },
    });
    const calls = (createStructuredDocumentPdf as jest.Mock).mock.calls;
    const input = calls[calls.length - 1][0];
    expect(input.rightMeta.find((row: any) => row.label === 'Consultation No').value).toBe('CON-54146');
  });

  it('adds convenience fee and package credit from the summary', () => {
    const lines = getPrescriptionPaymentLines({
      payment: {
        amount: 410,
        summary: {
          consultation_fee: 500,
          package_credit: 100,
          convenience: 10,
          gst: 0,
          total_payable_amount: 410,
        },
      },
    });
    expect(lines.map(line => [line.label, line.value])).toEqual([
      ['Consultation fee', '500.00'],
      ['Package credit', '-100.00'],
      ['Convenience fee', '10.00'],
      ['Total paid', '410.00'],
    ]);
  });
});
