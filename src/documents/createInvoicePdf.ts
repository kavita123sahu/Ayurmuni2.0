import {
  createStructuredDocumentPdf,
  type StructuredDocumentPdfInput,
} from '../utils/documentPdfLayout';
import type { StructuredDocumentInput } from './documentData';

/** Convert invoice builder output into the pdf-lib structured document input. */
export const toPdfInput = (
  input: StructuredDocumentInput,
): StructuredDocumentPdfInput => ({
  variant: input.variant,
  brand: input.brand,
  documentHeading: input.documentHeading,
  from: input.from,
  billTo: input.billTo,
  shipTo: input.shipTo,
  leftMetaTitle: input.leftMetaTitle,
  leftMeta: input.leftMeta || [],
  rightMeta: input.rightMeta || [],
  lineItems: (input.lineItems || []).map(item => ({
    sno: Number(item.sno) || 0,
    description: String(item.description ?? ''),
    qty: item.qty,
    rate: item.rate,
    taxableValue: item.taxableValue,
    tax: item.tax,
    total: item.total,
    directions: item.directions,
  })),
  totals: input.totals || [],
  taxBreakdown: input.taxBreakdown,
  grandTotal: input.grandTotal,
  amountDue: input.amountDue,
  sections: input.sections,
  declaration: input.declaration,
  signatoryFor: input.signatoryFor,
  showSignature: input.showSignature,
  hideDeclaration: input.hideDeclaration,
  reverseCharge: input.reverseCharge,
  footerNote: input.footerNote,
  columns: input.columns,
  hideTotals: input.hideTotals,
  afterTotals: input.afterTotals,
});

export async function createDocumentPdfBytes(
  input: StructuredDocumentInput,
): Promise<Uint8Array> {
  return createStructuredDocumentPdf(toPdfInput(input));
}
