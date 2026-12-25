import { PDFDocument, StandardFonts, rgb } from './pdfLibBridge';
import type { PdfPage, PdfFont, PdfImage } from './pdfLibBridge';
import { sanitizePdfText } from './pdfTextUtils';
import {
  DOCUMENT_COLUMNS,
  INVOICE_COLUMNS,
  INVOICE_WIDTHS,
} from '../documents/documentHtml';
import { INVOICE_LOGO_PNG_BASE64 } from '../documents/invoiceLogo';

export const PAGE_W = 595.28;
export const PAGE_H = 841.89;
const MARGIN = 28;
const PAD = 6;
const BORDER = rgb(0, 0, 0);
const MIN_Y = MARGIN + 24;

export type PdfAddressBlock = {
  title: string;
  lines: string[];
};

export type PdfMetaField = {
  label: string;
  value: string;
};

export type PdfLineItem = {
  sno: number;
  description: string;
  qty?: string | number;
  rate?: string | number;
  taxableValue?: string | number;
  tax?: string | number;
  total?: string | number;
  directions?: string;
  [key: string]: any;
};

export type PdfTextSection = {
  title: string;
  lines: string[];
  bullet?: boolean;
};

export type PdfDocumentColumn = {
  key: string;
  label: string;
  width?: number;
  numeric?: boolean;
};

export type StructuredDocumentPdfInput = {
  variant?: string;
  brand?: string;
  documentHeading?: string;
  from: PdfAddressBlock;
  billTo: PdfAddressBlock;
  shipTo?: PdfAddressBlock | null;
  leftMetaTitle?: string;
  leftMeta: PdfMetaField[];
  rightMeta: PdfMetaField[];
  lineItems: PdfLineItem[];
  totals: PdfMetaField[];
  taxBreakdown?: { type?: string; rate?: string; amount?: string }[];
  grandTotal?: string;
  amountDue?: string;
  sections?: PdfTextSection[];
  declaration?: string[];
  footerNote?: string;
  signatoryFor?: string;
  showSignature?: boolean;
  hideDeclaration?: boolean;
  reverseCharge?: string;
  columns?: PdfDocumentColumn[];
  hideTotals?: boolean;
  afterTotals?: { label?: string; values?: any[] }[];
};

const fmt = (value: string | number | undefined | null) => {
  if (value == null || value === '') return '-';
  return sanitizePdfText(String(value));
};

/** Preserve newlines while wrapping long tokens to the column width. */
const wrapLines = (
  text: string,
  font: PdfFont,
  size: number,
  maxWidth: number,
): string[] => {
  const paragraphs = sanitizePdfText(text || '-').split(/\r?\n/);
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      if (paragraph === '' && paragraphs.length > 1) lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length ? lines : ['-'];
};

const drawBorderBox = (
  page: PdfPage,
  x: number,
  y: number,
  w: number,
  h: number,
) => {
  page.drawRectangle({
    x,
    y,
    width: w,
    height: h,
    borderColor: BORDER,
    borderWidth: 0.8,
  });
};

const drawWrappedBlock = (
  page: PdfPage,
  font: PdfFont,
  bold: PdfFont,
  x: number,
  topY: number,
  width: number,
  block: PdfAddressBlock,
  invoice: boolean,
  titleSize = 10,
  bodySize = 9,
  lineHeight = 11,
) => {
  let y = topY - PAD - titleSize;
  const rawTitle = String(block.title || '').trim();
  const title = invoice
    ? /^from$/i.test(rawTitle)
      ? 'Sender:'
      : rawTitle.endsWith(':')
        ? rawTitle
        : `${rawTitle}:`
    : rawTitle;
  page.drawText(sanitizePdfText(title), {
    x: x + PAD,
    y,
    size: titleSize,
    font: bold,
  });
  y -= lineHeight;

  block.lines.filter(Boolean).forEach((line, lineIndex) => {
    const wrapped = wrapLines(line, font, bodySize, width - PAD * 2);
    wrapped.forEach(row => {
      page.drawText(row, {
        x: x + PAD,
        y,
        size: bodySize,
        font: lineIndex === 0 ? bold : font,
      });
      y -= lineHeight;
    });
  });

  return y;
};

const estimateBlockHeight = (
  font: PdfFont,
  width: number,
  block: PdfAddressBlock,
  bodySize = 9,
  lineHeight = 11,
) => {
  let lines = 1;
  for (const line of block.lines.filter(Boolean)) {
    lines += wrapLines(line, font, bodySize, width - PAD * 2).length;
  }
  return PAD * 2 + 10 + lines * lineHeight + 4;
};

const drawMetaColumn = (
  page: PdfPage,
  font: PdfFont,
  bold: PdfFont,
  x: number,
  topY: number,
  width: number,
  fields: PdfMetaField[],
  heading = '',
) => {
  let y = topY - PAD - 9;
  if (heading) {
    page.drawText(sanitizePdfText(heading), {
      x: x + PAD,
      y,
      size: 9,
      font: bold,
    });
    y -= 13;
  }
  for (const field of fields) {
    page.drawText(sanitizePdfText(`${field.label}: `), {
      x: x + PAD,
      y,
      size: 9,
      font: bold,
    });
    const labelW = bold.widthOfTextAtSize(`${field.label}: `, 9);
    const valueLines = wrapLines(
      field.value,
      font,
      9,
      width - PAD * 2 - labelW,
    );
    valueLines.forEach((row, index) => {
      page.drawText(row, {
        x: x + PAD + (index === 0 ? labelW : 0),
        y: y - index * 11,
        size: 9,
        font,
      });
    });
    y -= Math.max(1, valueLines.length) * 11 + 2;
  }
};

type PdfLayoutContext = {
  pdfDoc: Awaited<ReturnType<typeof PDFDocument.create>>;
  page: PdfPage;
  font: PdfFont;
  bold: PdfFont;
  cursorY: number;
  contentW: number;
};

const loadInvoiceLogo = async (
  pdfDoc: Awaited<ReturnType<typeof PDFDocument.create>>,
): Promise<PdfImage | null> => {
  try {
    return await pdfDoc.embedPng(INVOICE_LOGO_PNG_BASE64);
  } catch {
    return null;
  }
};

const ensureSpace = (ctx: PdfLayoutContext, needed: number) => {
  if (ctx.cursorY - needed >= MIN_Y) return;
  ctx.page = ctx.pdfDoc.addPage([PAGE_W, PAGE_H]);
  ctx.cursorY = PAGE_H - MARGIN;
};

const drawSectionBlock = (ctx: PdfLayoutContext, section: PdfTextSection) => {
  const { font, bold, contentW } = ctx;
  const bodySize = 8;
  const lineHeight = 10;
  const maxTextW = contentW - PAD * 4;
  const title = sanitizePdfText(section.title);

  const bodyLines: string[] = [];
  section.lines.filter(Boolean).forEach(line => {
    const prefix = section.bullet ? '- ' : '';
    wrapLines(`${prefix}${line}`, font, bodySize, maxTextW).forEach(row => {
      bodyLines.push(row);
    });
  });
  if (!bodyLines.length) return;

  let lineIndex = 0;
  let isFirstChunk = true;

  while (lineIndex < bodyLines.length) {
    const titleSpace = isFirstChunk ? 22 : 8;
    const availableH = ctx.cursorY - MIN_Y - titleSpace - PAD;
    if (availableH < lineHeight) {
      ctx.page = ctx.pdfDoc.addPage([PAGE_W, PAGE_H]);
      ctx.cursorY = PAGE_H - MARGIN;
      continue;
    }

    const maxLinesThisPage = Math.max(
      1,
      Math.floor((availableH - PAD) / lineHeight),
    );
    const chunkLines = bodyLines.slice(
      lineIndex,
      lineIndex + maxLinesThisPage,
    );
    const blockH = titleSpace + chunkLines.length * lineHeight + PAD;

    ensureSpace(ctx, blockH + 8);

    const topY = ctx.cursorY;
    drawBorderBox(ctx.page, MARGIN, topY - blockH, contentW, blockH);

    if (isFirstChunk) {
      ctx.page.drawText(title, {
        x: MARGIN + PAD,
        y: topY - 14,
        size: 9,
        font: bold,
      });
      isFirstChunk = false;
    }

    let y = topY - titleSpace;
    chunkLines.forEach(row => {
      ctx.page.drawText(row, {
        x: MARGIN + PAD,
        y,
        size: bodySize,
        font,
      });
      y -= lineHeight;
    });

    ctx.cursorY -= blockH + 8;
    lineIndex += chunkLines.length;
  }
};

const percentWidthsToPoints = (weights: number[], contentW: number) => {
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  return weights.map(w => (contentW * w) / sum);
};

export async function createStructuredDocumentPdf(
  input: StructuredDocumentPdfInput,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const contentW = PAGE_W - MARGIN * 2;
  const invoice = input.variant === 'invoice';

  const ctx: PdfLayoutContext = {
    pdfDoc,
    page: pdfDoc.addPage([PAGE_W, PAGE_H]),
    font,
    bold,
    cursorY: PAGE_H - MARGIN,
    contentW,
  };

  const brand = String(input.brand || (invoice ? 'AyurMuni' : '')).trim();
  const heading = String(
    input.documentHeading || (invoice ? 'INVOICE' : ''),
  ).trim();

  if (invoice && (brand || heading)) {
    const logo = await loadInvoiceLogo(pdfDoc);
    if (logo) {
      const logoH = 44;
      const logoW = 44;
      const brandSize = 16;
      const brandText = brand ? sanitizePdfText(brand) : '';
      const brandWidth = brandText ? bold.widthOfTextAtSize(brandText, brandSize) : 0;
      const gap = brandText ? 8 : 0;
      const rowW = logoW + gap + brandWidth;
      const rowX = MARGIN + Math.max(0, (contentW - rowW) / 2);
      ctx.page.drawImage(logo, {
        x: rowX,
        y: ctx.cursorY - logoH,
        width: logoW,
        height: logoH,
      });
      if (brandText) {
        ctx.page.drawText(brandText, {
          x: rowX + logoW + gap,
          y: ctx.cursorY - logoH / 2 - brandSize / 2 + 1,
          size: brandSize,
          font: bold,
        });
      }
      ctx.cursorY -= logoH + 6;
    } else if (brand) {
      const brandSize = 14;
      const brandText = sanitizePdfText(brand);
      const brandWidth = bold.widthOfTextAtSize(brandText, brandSize);
      ctx.page.drawText(brandText, {
        x: MARGIN + Math.max(0, (contentW - brandWidth) / 2),
        y: ctx.cursorY - brandSize,
        size: brandSize,
        font: bold,
      });
      ctx.cursorY -= brandSize + 6;
    }
    if (heading) {
      const headSize = 11;
      const headText = sanitizePdfText(heading);
      const headWidth = bold.widthOfTextAtSize(headText, headSize);
      ctx.page.drawText(headText, {
        x: MARGIN + Math.max(0, (contentW - headWidth) / 2),
        y: ctx.cursorY - headSize,
        size: headSize,
        font: bold,
      });
      ctx.cursorY -= headSize + 10;
    }
  } else if (heading) {
    ctx.page.drawText(sanitizePdfText(heading), {
      x: MARGIN,
      y: ctx.cursorY - 14,
      size: 12,
      font: bold,
    });
    ctx.cursorY -= 24;
  }

  const parties = [input.from, input.billTo, input.shipTo].filter(
    block =>
      block &&
      (String(block.title || '').trim() ||
        (block.lines || []).some(l => String(l).trim())),
  ) as PdfAddressBlock[];

  if (parties.length) {
    const colW = contentW / parties.length;
    const heights = parties.map(block =>
      estimateBlockHeight(font, colW, block),
    );
    const topH = Math.max(72, ...heights);
    const topY = ctx.cursorY;

    parties.forEach((block, index) => {
      const x = MARGIN + index * colW;
      drawBorderBox(ctx.page, x, topY - topH, colW, topH);
      drawWrappedBlock(
        ctx.page,
        font,
        bold,
        x,
        topY,
        colW,
        block,
        invoice,
      );
    });
    ctx.cursorY -= topH;
  }

  const leftMeta = input.leftMeta || [];
  const rightMeta = input.rightMeta || [];
  const metaH = Math.max(
    56,
    20 +
      (invoice ? 14 : 0) +
      Math.max(leftMeta.length, rightMeta.length) * 14,
  );
  drawBorderBox(ctx.page, MARGIN, ctx.cursorY - metaH, contentW / 2, metaH);
  drawBorderBox(
    ctx.page,
    MARGIN + contentW / 2,
    ctx.cursorY - metaH,
    contentW / 2,
    metaH,
  );
  drawMetaColumn(
    ctx.page,
    font,
    bold,
    MARGIN,
    ctx.cursorY,
    contentW / 2,
    leftMeta,
    invoice ? input.leftMetaTitle || 'Invoice Details-' : '',
  );
  drawMetaColumn(
    ctx.page,
    font,
    bold,
    MARGIN + contentW / 2,
    ctx.cursorY,
    contentW / 2,
    rightMeta,
  );
  ctx.cursorY -= metaH;

  const customColumns =
    Array.isArray(input.columns) && input.columns.length
      ? input.columns
      : null;
  const columnLabels = customColumns
    ? customColumns.map(c => c.label)
    : invoice
      ? INVOICE_COLUMNS
      : DOCUMENT_COLUMNS;
  const weightSource = customColumns
    ? customColumns.map(
        c => c.width || Math.floor(100 / customColumns.length),
      )
    : invoice
      ? INVOICE_WIDTHS
      : [6, 31, 7, 10, 16, 14, 16];
  const colWidths = percentWidthsToPoints(weightSource, contentW);
  const headerH = 22;
  const rowH = 20;

  const cellValues = (item: PdfLineItem) =>
    customColumns
      ? customColumns.map(column => item[column.key])
      : invoice
        ? [
            item.sno,
            item.description,
            item.qty,
            item.rate,
            item.taxableValue,
            item.total,
          ]
        : [
            item.sno,
            item.description,
            item.qty,
            item.rate,
            item.taxableValue,
            item.tax,
            item.total,
          ];

  let tableX = MARGIN;
  drawBorderBox(ctx.page, MARGIN, ctx.cursorY - headerH, contentW, headerH);
  columnLabels.forEach((header, index) => {
    ctx.page.drawText(sanitizePdfText(header), {
      x: tableX + PAD,
      y: ctx.cursorY - headerH + 6,
      size: 7,
      font: bold,
    });
    if (index < columnLabels.length - 1) {
      tableX += colWidths[index];
      ctx.page.drawLine({
        start: { x: tableX, y: ctx.cursorY - headerH },
        end: { x: tableX, y: ctx.cursorY },
        thickness: 0.6,
        color: BORDER,
      });
    }
  });
  ctx.cursorY -= headerH;

  const items = input.lineItems?.length
    ? input.lineItems
    : [
        {
          sno: 1,
          description: '-',
          qty: '-',
          rate: '-',
          taxableValue: '-',
          tax: '-',
          total: '-',
        },
      ];

  for (const item of items) {
    const values = cellValues(item);
    const descIndex = customColumns
      ? Math.max(
          0,
          customColumns.findIndex(c => c.key === 'description'),
        )
      : 1;
    const descLines = wrapLines(
      fmt(values[descIndex]),
      font,
      8,
      colWidths[descIndex] - PAD * 2,
    );
    const itemRowH = Math.max(rowH, 8 + descLines.length * 10);

    ensureSpace(ctx, itemRowH + 4);
    drawBorderBox(ctx.page, MARGIN, ctx.cursorY - itemRowH, contentW, itemRowH);

    let cellX = MARGIN;
    values.forEach((value, index) => {
      if (index === descIndex) {
        let descY = ctx.cursorY - 12;
        descLines.forEach(line => {
          ctx.page.drawText(line, {
            x: cellX + PAD,
            y: descY,
            size: 8,
            font,
          });
          descY -= 10;
        });
      } else {
        ctx.page.drawText(fmt(value as any), {
          x: cellX + PAD,
          y: ctx.cursorY - itemRowH + 6,
          size: 8,
          font,
        });
      }

      if (index < values.length - 1) {
        cellX += colWidths[index];
        ctx.page.drawLine({
          start: { x: cellX, y: ctx.cursorY - itemRowH },
          end: { x: cellX, y: ctx.cursorY },
          thickness: 0.6,
          color: BORDER,
        });
      }
    });
    ctx.cursorY -= itemRowH;
  }

  if (!input.hideTotals) {
    const totalRowH = 22;
    ensureSpace(ctx, totalRowH + 10);
    drawBorderBox(
      ctx.page,
      MARGIN,
      ctx.cursorY - totalRowH,
      contentW,
      totalRowH,
    );

    let cellX = MARGIN;
    colWidths.forEach((width, index) => {
      if (index > 0) {
        ctx.page.drawLine({
          start: { x: cellX, y: ctx.cursorY - totalRowH },
          end: { x: cellX, y: ctx.cursorY },
          thickness: 0.6,
          color: BORDER,
        });
      }

      if (index === 1) {
        ctx.page.drawText(invoice ? 'Total:' : 'Total', {
          x: cellX + PAD,
          y: ctx.cursorY - totalRowH + 7,
          size: 9,
          font: bold,
        });
      } else if (index >= 2) {
        const value = input.totals[index - 2]?.value ?? '-';
        ctx.page.drawText(String(value), {
          x: cellX + PAD,
          y: ctx.cursorY - totalRowH + 7,
          size: 8,
          font: bold,
        });
      }

      cellX += width;
    });
    ctx.cursorY -= totalRowH + 10;
  }

  if (invoice && Array.isArray(input.taxBreakdown) && input.taxBreakdown.length) {
    ensureSpace(ctx, 70);
    ctx.page.drawText('Tax Breakdown', {
      x: MARGIN,
      y: ctx.cursorY - 10,
      size: 9,
      font: bold,
    });
    ctx.cursorY -= 14;

    const taxWidths = [contentW * 0.4, contentW * 0.3, contentW * 0.3];
    const taxHeads = ['Tax Type', 'Tax Rate', 'Tax Amount'];
    const drawTaxRow = (values: string[], boldRow = false) => {
      const height = 20;
      drawBorderBox(ctx.page, MARGIN, ctx.cursorY - height, contentW, height);
      let x = MARGIN;
      values.forEach((value, index) => {
        if (index > 0) {
          ctx.page.drawLine({
            start: { x, y: ctx.cursorY - height },
            end: { x, y: ctx.cursorY },
            thickness: 0.6,
            color: BORDER,
          });
        }
        ctx.page.drawText(sanitizePdfText(value), {
          x: x + PAD,
          y: ctx.cursorY - height + 6,
          size: 8,
          font: boldRow ? bold : font,
        });
        x += taxWidths[index];
      });
      ctx.cursorY -= height;
    };
    drawTaxRow(taxHeads, true);
    input.taxBreakdown.forEach(row =>
      drawTaxRow(
        [row?.type || 'IGST', row?.rate || '-', row?.amount || '0.00'],
        false,
      ),
    );
    ctx.cursorY -= 8;
  }

  if (invoice && input.grandTotal != null && input.grandTotal !== '') {
    const grandH = 22;
    ensureSpace(ctx, grandH + 10);
    ctx.cursorY -= 6;
    const rowBottom = ctx.cursorY - grandH;
    drawBorderBox(ctx.page, MARGIN, rowBottom, contentW, grandH);
    const lastColW = colWidths[colWidths.length - 1] || contentW * 0.19;
    const amountX = PAGE_W - MARGIN - lastColW;
    ctx.page.drawLine({
      start: { x: amountX, y: rowBottom },
      end: { x: amountX, y: ctx.cursorY },
      thickness: 0.6,
      color: BORDER,
    });
    ctx.page.drawText('Grand Total', {
      x: MARGIN + PAD,
      y: rowBottom + 7,
      size: 10,
      font: bold,
    });
    const grandValue = fmt(input.grandTotal);
    const grandValueW = bold.widthOfTextAtSize(grandValue, 10);
    ctx.page.drawText(grandValue, {
      x: PAGE_W - MARGIN - PAD - grandValueW,
      y: rowBottom + 7,
      size: 10,
      font: bold,
    });
    ctx.cursorY -= grandH + 8;
  }

  if (invoice && input.amountDue != null && String(input.amountDue) !== '') {
    ensureSpace(ctx, 20);
    const dueLabel = 'Amount due';
    const dueValue = fmt(input.amountDue);
    ctx.page.drawText(dueLabel, {
      x: MARGIN + PAD,
      y: ctx.cursorY - 12,
      size: 9,
      font: bold,
    });
    const dueValueW = bold.widthOfTextAtSize(dueValue, 9);
    ctx.page.drawText(dueValue, {
      x: PAGE_W - MARGIN - PAD - dueValueW,
      y: ctx.cursorY - 12,
      size: 9,
      font: bold,
    });
    ctx.cursorY -= 18;
  }

  input.sections?.forEach(section => {
    if (section.lines?.length) drawSectionBlock(ctx, section);
  });

  if (invoice) {
    ensureSpace(ctx, 32);
    const eoe = 'E. & OE.';
    const eoeW = font.widthOfTextAtSize(eoe, 8);
    ctx.page.drawText(eoe, {
      x: PAGE_W - MARGIN - eoeW,
      y: ctx.cursorY - 10,
      size: 8,
      font,
    });
    ctx.cursorY -= 14;
    const reverse = `Tax Payable on reverse charge basis: ${fmt(
      input.reverseCharge || 'No',
    )}`;
    const reverseW = font.widthOfTextAtSize(reverse, 8);
    ctx.page.drawText(reverse, {
      x: PAGE_W - MARGIN - reverseW,
      y: ctx.cursorY - 10,
      size: 8,
      font,
    });
    ctx.cursorY -= 14;
  }

  const declaration = input.hideDeclaration
    ? []
    : input.declaration ??
      [
        '1. This is a computer-generated document and does not require a physical signature.',
        '2. For support, contact Ayurmuni customer care through the mobile app.',
      ];
  const signatory = input.signatoryFor?.trim();
  const showSign = Boolean(input.showSignature && signatory);

  if (declaration.length || showSign) {
    const closeH = 78;
    ensureSpace(ctx, closeH + 10);

    if (invoice && declaration.length && showSign) {
      const leftW = contentW * 0.62;
      const rightW = contentW - leftW;
      drawBorderBox(ctx.page, MARGIN, ctx.cursorY - closeH, leftW, closeH);
      drawBorderBox(
        ctx.page,
        MARGIN + leftW,
        ctx.cursorY - closeH,
        rightW,
        closeH,
      );
      ctx.page.drawText('Declaration-', {
        x: MARGIN + PAD,
        y: ctx.cursorY - 14,
        size: 9,
        font: bold,
      });
      let declY = ctx.cursorY - 26;
      declaration.forEach(line => {
        wrapLines(line, font, 8, leftW - PAD * 2).forEach(row => {
          ctx.page.drawText(row, {
            x: MARGIN + PAD,
            y: declY,
            size: 8,
            font,
          });
          declY -= 10;
        });
      });
      ctx.page.drawText(`For ${sanitizePdfText(signatory!)}`, {
        x: MARGIN + leftW + PAD,
        y: ctx.cursorY - 14,
        size: 9,
        font: bold,
      });
      ctx.page.drawText('Authorized Signatory', {
        x: MARGIN + leftW + PAD,
        y: ctx.cursorY - closeH + 12,
        size: 8,
        font,
      });
    } else {
      if (declaration.length) {
        drawBorderBox(
          ctx.page,
          MARGIN,
          ctx.cursorY - closeH,
          contentW,
          closeH,
        );
        ctx.page.drawText('Declaration-', {
          x: MARGIN + PAD,
          y: ctx.cursorY - 14,
          size: 9,
          font: bold,
        });
        let declY = ctx.cursorY - 26;
        declaration.forEach(line => {
          wrapLines(line, font, 8, contentW - PAD * 2).forEach(row => {
            ctx.page.drawText(row, {
              x: MARGIN + PAD,
              y: declY,
              size: 8,
              font,
            });
            declY -= 10;
          });
        });
      }
      if (showSign) {
        const sigW = contentW * 0.42;
        drawBorderBox(
          ctx.page,
          MARGIN + contentW - sigW,
          ctx.cursorY - closeH,
          sigW,
          closeH,
        );
        ctx.page.drawText(`For ${sanitizePdfText(signatory!)}`, {
          x: MARGIN + contentW - sigW + PAD,
          y: ctx.cursorY - 14,
          size: 9,
          font: bold,
        });
        ctx.page.drawText('Authorized Signatory', {
          x: MARGIN + contentW - sigW + PAD,
          y: ctx.cursorY - closeH + 12,
          size: 8,
          font,
        });
      }
    }
    ctx.cursorY -= closeH + 10;
  }

  ensureSpace(ctx, 24);
  const footer =
    input.footerNote ||
    (invoice
      ? 'This is a computer generated Invoice'
      : 'This is a computer generated document.');
  drawBorderBox(ctx.page, MARGIN, ctx.cursorY - 22, contentW, 22);
  const footerText = sanitizePdfText(footer);
  const footerW = font.widthOfTextAtSize(footerText, 8);
  ctx.page.drawText(footerText, {
    x: MARGIN + Math.max(0, (contentW - footerW) / 2),
    y: ctx.cursorY - 14,
    size: 8,
    font,
  });

  return pdfDoc.save();
}
