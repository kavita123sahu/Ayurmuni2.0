import {
  getMedicineDiscountPercent,
  getMedicineGstPercent,
  getPrescriptionConsultationFee,
  getPrescriptionPaidTotal,
  getPrescriptionPaymentLines,
  splitInclusiveGst,
} from '../../src/utils/prescriptionPricing';

const consultation = {
  appointment: {
    payment: {
      status: 'success',
      amount: 1178.82,
      gst_percent: 18,
      platform_fee_percent: 0,
      summary: {
        consultation_fee: 999,
        coupon_discount: 0,
        platform_fee: 0,
        gst: 179.82,
        total_payable_amount: 1178.82,
      },
    },
  },
};

describe('prescription medicine pricing', () => {
  it('reads GST from the product tax class', () => {
    expect(
      getMedicineGstPercent({
        gst_tax_class: { code: 'GST_5', percent: 5 },
      }),
    ).toBe(5);
  });

  it('keeps the API discount percent', () => {
    expect(getMedicineDiscountPercent({ discount: 12.53 }, 399, 349)).toBe(12.53);
    expect(getMedicineDiscountPercent({}, 1399, 1)).toBe(99.93);
  });

  it('splits GST-inclusive selling totals', () => {
    expect(splitInclusiveGst(10, 5)).toEqual({ taxable: 9.52, tax: 0.48 });
    expect(splitInclusiveGst(949, 5)).toEqual({ taxable: 903.81, tax: 45.19 });
  });
});

describe('prescription consultation payment', () => {
  it('shows consultation fee, GST, and total paid from the API summary', () => {
    expect(getPrescriptionConsultationFee(consultation)).toBe(999);
    expect(getPrescriptionPaidTotal(consultation)).toBe(1178.82);
    expect(getPrescriptionPaymentLines(consultation)).toEqual([
      { label: 'Consultation fee', value: '999.00', emphasize: false },
      { label: 'GST (18%)', value: '179.82', emphasize: false },
      { label: 'Total paid', value: '1178.82', emphasize: true },
    ]);
  });
});
