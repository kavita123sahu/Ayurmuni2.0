import { inflateSync } from 'zlib';
import { buildPrescriptionPdfFromData } from '../../src/utils/prescriptionPdfBuilder';

jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
jest.mock('../../src/services/DoctorReferralService', () => ({
  getDoctorReferrals: jest.fn(async () => ({ data: { results: [] } })),
}));
jest.mock('../../src/services/ConsultServce', () => ({
  getAppointmentDetail: jest.fn(async () => ({ success: true, data: {} })),
}));

const decodePdfHex = (value: string) =>
  value.replace(/<([0-9A-Fa-f]+)>/g, (_full, hex: string) =>
    Buffer.from(hex, 'hex').toString('latin1'),
  );

const pdfText = (bytes: Uint8Array) => {
  const raw = Buffer.from(bytes);
  const chunks = [raw.toString('latin1')];
  const source = raw.toString('latin1');
  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamPattern.exec(source))) {
    try {
      chunks.push(inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1'));
    } catch {
      // Skip streams that are not flate-compressed text.
    }
  }
  return decodePdfHex(chunks.join('\n'));
};

describe('prescription invoice pdf referral text', () => {
  it('prints referring and referred doctor names in the generated pdf', async () => {
    const bytes = await buildPrescriptionPdfFromData({
      doctor: { doctor_name: 'Dr. Kavinder Bhaoo' },
      patient: { patient_name: 'Patient' },
      appointment: { appointment_id: 'a1', appointment_date: '2026-12-29' },
      prescription: { id: 'p1', items: [] },
      referrals: [
        {
          id: 'r1',
          referral_type: 'doctor',
          referring_doctor: { full_name: 'Dr. Doctor Ref Ref' },
          referred_doctor: { full_name: 'Dr. Kavinder Bhaoo' },
        },
      ],
    });
    const text = pdfText(bytes);
    expect(text).toContain('Referred By');
    expect(text).toContain('Dr. Doctor Ref Ref');
    expect(text).toContain('Referred To');
    expect(text).toContain('Dr. Kavinder Bhaoo');
    expect(text).not.toContain('Referring Doctor');
    expect(text).toContain('Consultation No');
    expect(text).toContain('CON-');
  });
});
