/**
 * Compatibility re-exports for prescription / legacy PDF builders.
 * Invoice sellers and party blocks live in documents/documentData.
 */
export {
  INVOICE_SELLER_FALLBACK,
  mergeWithInvoiceSellerDefaults,
  buildWellnessFromBlock,
  buildBillToBlock,
  buildShipToBlock,
  type AddressBlock as PdfAddressBlock,
} from '../documents/documentData';
