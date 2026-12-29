import { readInvoiceCode } from '../../src/documents/invoiceCode';
import { buildOrderSummaryRows } from '../../src/documents/orderFees';
import { buildOrderInvoiceDocument, orderItemName } from '../../src/documents/orderInvoice';
import { buildDietInvoiceDocument } from '../../src/documents/dietInvoice';
import { buildReceiptDocument } from '../../src/documents/documentData';
import { buildPlanReceiptDocument } from '../../src/documents/planReceipt';
import { renderDocumentHtml } from '../../src/documents/documentHtml';
import { resolveDocumentAccess } from '../../src/payment/documentAccess';

describe('invoice code', () => {
  it('returns empty when API did not send a code', () => {
    expect(readInvoiceCode({})).toBe('');
    expect(readInvoiceCode({ payment_id: 'pay_1', id: 'x' })).toBe('');
  });

  it('reads nested invoice_code', () => {
    expect(readInvoiceCode({ purchase: { invoice_code: 'INV-9' } })).toBe('INV-9');
  });
});

describe('product invoice', () => {
  it('prints product name and 6-column tax layout', () => {
    const item = {
      quantity: 1,
      selling_price: 1199,
      unicommerce_gst_class: { tax_percentage: 5 },
      variant: { variant_title: 'Ashwagandha Capsules' },
    };
    expect(orderItemName(item, 0)).toBe('Ashwagandha Capsules');
    const doc = buildOrderInvoiceDocument({
      id: '10',
      order_code: 'ORD-20261112-000010',
      created_at: '2026-11-12T10:00:00.000Z',
      invoice_date: '2026-11-23T10:00:00.000Z',
      invoice_code: 'INS0050',
      total_amount: 1199,
      order_status: 'delivered',
      payment_status: 'success',
      customer_name: 'Mohit Beniwal',
      items: [item],
    });
    expect(doc.lineItems?.[0].description).toBe('Ashwagandha Capsules');
    expect(doc.lineItems?.[0].total).toBe('1141.90');
    expect(doc.totals?.map(row => row.value)).toEqual(['1', '', '1141.90', '1141.90']);
    expect(doc.taxBreakdown).toEqual([{ type: 'IGST', rate: '5%', amount: '57.10' }]);
    expect(doc.grandTotal).toBe('1199.00');
    expect(doc.documentHeading).toBe('INVOICE');
    expect(doc.leftMeta?.some(m => m.label === 'Invoice Code' && m.value === 'INS0050')).toBe(
      true,
    );

    const html = renderDocumentHtml(doc, 'Invoice');
    expect(html).toContain('Amount (INR)');
    expect(html).toContain('Sender:');
    expect(html).toContain('Tax Breakdown');
    expect(html).toContain('This is a computer generated Invoice');
    expect(html).not.toContain('IGST (INR)');
  });

  it('prints the checkout delivery address in Ship To', () => {
    const doc = buildOrderInvoiceDocument({
      order_code: 'ORD-1',
      created_at: '2026-11-12',
      total_amount: 100,
      payment_status: 'paid',
      customer_name: 'Occous',
      billing_address: {
        address_line_1: 'Old billing street',
        city: 'Gurugram',
        state: 'Haryana',
        zipcode: '122001',
      },
      delivery_address: {
        name: 'Kavita',
        address_line_1: 'House 12',
        address_line_2: 'Sector 45',
        city: 'Gurugram',
        state: 'Haryana',
        zipcode: '122003',
        phone_number: '9999999999',
      },
      items: [{ product_name: 'Triphala', quantity: 1, selling_price: 100 }],
    });
    const ship = (doc.shipTo?.lines || []).join(' ');
    expect(ship).toContain('Kavita');
    expect(ship).toContain('House 12');
    expect(ship).toContain('Sector 45');
    expect(ship).toContain('122003');
    expect(ship).not.toContain('Old billing street');
  });

  it('prints every charge from the order amount breakup', () => {
    const doc = buildOrderInvoiceDocument({
      order_code: 'ORD-1-20261229-000002',
      created_at: '2026-12-29',
      payment_status: 'success',
      total_amount: '438.00',
      total_discount: '0.00',
      shipping_charges: '40.00',
      amount_breakup: {
        items_total: 358,
        subtotal: 358,
        discount: 0,
        delivery_charges: 40,
        cod_charges: 0,
        gst_amount: 0,
        platform_fee: 40,
        other_charges: 0,
        additional_charges: 0,
        total_amount: 438,
        lines: [
          { key: 'items_subtotal', label: 'Items subtotal', effect: 'add', amount: 358 },
          { key: 'platform_fee', label: 'Platform fee', effect: 'add', amount: 40 },
          { key: 'product_gst', label: 'Product GST', effect: 'add', amount: 0 },
          { key: 'delivery_charges', label: 'Delivery charges', effect: 'add', amount: 40 },
        ],
      },
      items: [{ quantity: 2, selling_price: '179.00', variant: { variant_title: 'Manjan' } }],
    });
    expect(doc.lineItems?.map(row => [row.description, row.total])).toEqual([
      ['Manjan', '358.00'],
      ['Platform fee', '40.00'],
      ['Delivery charges', '40.00'],
    ]);
    expect(doc.totals?.[3].value).toBe('438.00');
    expect(doc.grandTotal).toBe('438.00');
  });

  it('prints coupon discount and GST from the order amount breakup', () => {
    const doc = buildOrderInvoiceDocument({
      order_code: 'ORD-2',
      created_at: '2026-12-29',
      coupon_code: 'SAVE50',
      total_amount: 317.5,
      amount_breakup: {
        items_total: 300,
        discount: 50,
        platform_fee: 40,
        gst_amount: 12.5,
        other_charges: 15,
        additional_charges: 15,
        total_amount: 317.5,
        lines: [
          { key: 'items_subtotal', label: 'Items subtotal', effect: 'add', amount: 300 },
          { key: 'coupon_discount', label: 'Coupon discount', effect: 'subtract', amount: 50 },
          { key: 'platform_fee', label: 'Platform fee', effect: 'add', amount: 40 },
          { key: 'product_gst', label: 'Product GST', effect: 'add', amount: 12.5 },
        ],
      },
      items: [{ product_name: 'Triphala', quantity: 1, selling_price: 300 }],
    });
    expect(doc.lineItems?.map(row => [row.description, row.total])).toEqual([
      ['Triphala', '300.00'],
      ['Coupon discount (SAVE50)', '-50.00'],
      ['Platform fee', '40.00'],
      ['Other charges', '15.00'],
      ['Delivery', 'Free'],
    ]);
    expect(doc.taxBreakdown?.[0].amount).toBe('12.50');
    expect(doc.grandTotal).toBe('317.50');
  });

  it('shows platform fee in order details and invoice after a full coupon', () => {
    const order = {
      order_code: 'ORD-1-20261229-000005',
      created_at: '2026-12-29',
      total_amount: '40.00',
      total_discount: '599.00',
      coupon_code: 'AYU1226',
      shipping_charges: '0.00',
      amount_breakup: {
        items_total: 599,
        subtotal: 0,
        discount: 599,
        delivery_charges: 0,
        gst_amount: 0,
        platform_fee: 40,
        total_amount: 40,
        lines: [
          { key: 'items_subtotal', label: 'Items subtotal', effect: 'add', amount: 599 },
          { key: 'coupon_discount', label: 'Coupon discount', effect: 'subtract', amount: 599 },
          { key: 'platform_fee', label: 'Platform fee', effect: 'add', amount: 40 },
          { key: 'product_gst', label: 'Product GST', effect: 'add', amount: 0 },
          { key: 'delivery_charges', label: 'Delivery charges', effect: 'add', amount: 0 },
        ],
      },
      items: [{ product_name: 'Gulkand', quantity: 1, selling_price: '599.00', total_price: '0.00' }],
    };
    expect(buildOrderSummaryRows(order, value => value.toFixed(2))).toEqual([
      { label: 'Items subtotal', value: '599.00' },
      { label: 'Coupon discount (AYU1226)', value: '- 599.00' },
      { label: 'Platform fee', value: '40.00' },
      { label: 'Delivery charges', value: 'Free' },
    ]);
    const doc = buildOrderInvoiceDocument(order);
    expect(doc.lineItems?.map(row => [row.description, row.total])).toEqual([
      ['Gulkand', '599.00'],
      ['Coupon discount (AYU1226)', '-599.00'],
      ['Platform fee', '40.00'],
      ['Delivery charges', 'Free'],
    ]);
    expect(doc.grandTotal).toBe('40.00');
    const billed = buildOrderInvoiceDocument({
      ...order,
      user: { first_name: 'Kavita', last_name: 'Sahu' },
    });
    expect(billed.billTo?.lines?.[0]).toBe('Kavita Sahu');
  });

  it('omits Invoice Code when API did not send one', () => {
    const doc = buildOrderInvoiceDocument({
      order_code: 'ORD-1',
      created_at: '2026-11-12',
      total_amount: 100,
      payment_status: 'paid',
      items: [{ product_name: 'Triphala', quantity: 1, selling_price: 100 }],
    });
    expect(doc.leftMeta?.some(m => m.label === 'Invoice Code')).toBe(false);
  });
});

describe('diet invoice', () => {
  it('keeps GST out of goods amount and uses API payable total', () => {
    const doc = buildDietInvoiceDocument({
      quote: {
        fees: {
          selling_price: 500,
          gst_amount: 90,
          gst_percent: 18,
          platform_fee: 0,
          total_payable_amount: 590,
        },
        summary: {
          lines: [
            { key: 'selling_price', label: 'Diet plan price', amount: 500, effect: 'add' },
            { key: 'gst', label: 'GST', amount: 90, effect: 'add' },
          ],
          total_payable_amount: 590,
        },
        total_payable_amount: 590,
      },
      plan: { name: 'Kapha Reset', started_at: '2026-11-01' },
    });
    expect(doc.lineItems?.every(row => !/gst/i.test(String(row.description)))).toBe(true);
    expect(doc.taxBreakdown?.[0]).toMatchObject({ type: 'IGST', rate: '18%', amount: '90.00' });
    expect(doc.grandTotal).toBe('590.00');
    expect(doc.hideDeclaration).toBeUndefined();
    expect(doc.showSignature).toBe(true);
  });
});

describe('consultation invoice', () => {
  it('prints consultation summary fee, coupon, GST, and payable amount', () => {
    const doc = buildReceiptDocument({
      consultation_id: 'e4317dbb-fbd9-4506-bdbb-02156f64d1ab',
      info: { doctor_name: 'Dr Test' },
      patient: { patient_name: 'Rohana Singh' },
      appointment: {
        payment: {
          status: 'success',
          consultation_fee: 999,
          coupon_code: 'ORDER002',
          coupon_discount: 499.5,
          gst_percent: 18,
          gst_amount: 89.91,
          platform_fee: 0,
          total_payable_amount: 589.41,
          summary: {
            consultation_fee: 999,
            coupon_discount: 499.5,
            taxable_consultation_fee: 499.5,
            platform_fee: 0,
            gst: 89.91,
            total_payable_amount: 589.41,
            coupon_code: 'ORDER002',
            lines: [
              { key: 'consultation_fee', label: 'Consultation fee', effect: 'add', amount: 999 },
              { key: 'coupon_discount', label: 'Coupon discount', effect: 'subtract', amount: 499.5, coupon_code: 'ORDER002' },
              { key: 'platform_fee', label: 'Platform fee', effect: 'add', amount: 0 },
              { key: 'gst', label: 'GST', effect: 'add', amount: 89.91 },
            ],
          },
        },
      },
    });
    expect(doc.lineItems?.map(row => row.description)).toEqual([
      'Online Consultation',
      'Coupon discount (ORDER002)',
    ]);
    expect(doc.lineItems?.[0].total).toBe('999.00');
    expect(doc.lineItems?.[1].total).toBe('-499.50');
    expect(doc.taxBreakdown?.[0]).toMatchObject({ type: 'IGST', rate: '18%', amount: '89.91' });
    expect(doc.grandTotal).toBe('589.41');
  });

  it('uses Amount due 0.00 for package visits without zeroing grand total', () => {
    const doc = buildReceiptDocument({
      consultation_id: 'c1',
      consultation_fees: 500,
      funded_by_package: true,
      payment_method: 'package',
      payment: {
        summary: {
          lines: [
            { key: 'consultation_fee', label: 'Consultation fee', amount: 500, effect: 'add' },
            { key: 'gst', label: 'GST', amount: 0, effect: 'add' },
          ],
        },
        fees: { gst_percent: 18, gst_amount: 0, consultation_fee: 500 },
      },
      info: { doctor_name: 'Dr Test' },
      patient: { name: 'Amit' },
      paid_at: '2026-11-23T10:00:00.000Z',
    });
    expect(doc.documentHeading).toBe('INVOICE');
    expect(doc.shipTo).toBeNull();
    expect(doc.hideDeclaration).toBe(true);
    expect(doc.showSignature).toBe(false);
    expect(doc.amountDue).toBe('0.00');
    expect(Number(doc.grandTotal)).toBeGreaterThan(0);
    expect(doc.lineItems?.[0].description).toBe('Online Consultation');
    expect(doc.leftMeta?.some(m => m.label === 'Invoice Code')).toBe(false);
  });
});

describe('care plan invoice', () => {
  it('puts GST only in tax breakdown', () => {
    const doc = buildPlanReceiptDocument({
      plan: {
        name: '90 Day Care',
        paid_price: 999,
        paid_at: '2026-11-20',
        fees: { selling_price: 999, gst_amount: 152.39, gst_percent: 18, platform_fee: 0 },
      },
    });
    expect(doc.documentHeading).toBe('INVOICE');
    expect(doc.shipTo).toBeNull();
    expect(doc.hideDeclaration).toBe(true);
    expect(doc.showSignature).toBe(false);
    expect(doc.lineItems?.every(row => !/gst/i.test(String(row.description)))).toBe(true);
    expect(doc.taxBreakdown?.[0].type).toBe('IGST');
    expect(doc.grandTotal).toBe('999.00');
  });

  it('uses catalog fees when they match the paid price', () => {
    const doc = buildPlanReceiptDocument({
      plan: { name: 'testing', original_price: '200.00', paid_price: '127.61' },
      catalog: {
        fees: {
          selling_price: '99.67',
          gst_percent: '18.00',
          gst_amount: '17.94',
          platform_fee: '10.00',
          total_payable_amount: '127.61',
        },
      },
    });
    expect(doc.lineItems?.map(row => [row.description, row.total])).toEqual([
      ['testing', '200.00'],
      ['Discount', '-100.33'],
      ['Platform fee', '10.00'],
    ]);
    expect(doc.totals?.[2].value).toBe('109.67');
    expect(doc.taxBreakdown?.[0]).toMatchObject({ rate: '18%', amount: '17.94' });
    expect(doc.grandTotal).toBe('127.61');
  });

  it('ignores catalog fees that do not match the paid price', () => {
    const doc = buildPlanReceiptDocument({
      plan: { name: 'Wellness', paid_price: '6999.00' },
      catalog: {
        fees: { selling_price: '6999.00', gst_amount: '1259.82', total_payable_amount: '8258.82' },
      },
    });
    expect(doc.lineItems?.[0].total).toBe('6999.00');
    expect(doc.taxBreakdown).toEqual([]);
    expect(doc.grandTotal).toBe('6999.00');
  });
});

describe('document access', () => {
  it('shows invoice for paid orders and hides for pending', () => {
    expect(
      resolveDocumentAccess(
        { payment_status: 'paid', total_amount: 100 },
        { kind: 'order' },
      ).showInvoice,
    ).toBe(true);
    expect(
      resolveDocumentAccess(
        { payment_status: 'pending', total_amount: 100 },
        { kind: 'order' },
      ).showInvoice,
    ).toBe(false);
  });

  it('does not invent receipt downloads without URL', () => {
    const access = resolveDocumentAccess(
      {
        payment_status: 'paid',
        payments: [{ id: 'p1', status: 'paid', amount: 100 }],
      },
      { kind: 'consultation' },
    );
    expect(access.receiptDownloads).toEqual([]);
  });
});
