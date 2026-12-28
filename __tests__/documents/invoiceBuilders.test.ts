import { readInvoiceCode } from '../../src/documents/invoiceCode';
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

  it('prints the logged-in user name in Ship To when the address has no recipient', () => {
    const doc = buildOrderInvoiceDocument({
      order_code: 'ORD-2',
      created_at: '2026-11-12',
      total_amount: 100,
      payment_status: 'paid',
      user: { first_name: 'Kavita', last_name: 'Sahu' },
      delivery_address: {
        address_type: 'home',
        name: 'Home',
        address_line_1: 'House 12',
        city: 'Gurugram',
        state: 'Haryana',
        zipcode: '122003',
        phone_number: '9999999999',
      },
      items: [{ product_name: 'Triphala', quantity: 1, selling_price: 100 }],
    });
    const ship = (doc.shipTo?.lines || []).join(' ');
    expect(doc.shipTo?.lines?.[0]).toBe('Kavita Sahu');
    expect(ship).toContain('Kavita Sahu');
    expect(ship).toContain('House 12');
    expect(ship).not.toMatch(/\bHome\b/);
    const html = renderDocumentHtml(doc, 'Invoice');
    expect(html).toContain('doc-brand__logo');
    expect(html).toContain('AyurMuni');
    expect(html).toContain('INVOICE');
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
