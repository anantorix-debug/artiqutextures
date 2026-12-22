/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access -- pdfmake nodes are untyped (PdfNode = any), as in pdf-kit.ts */
import { amountInWords, PdfNode, qty } from './pdf-kit';
import { QuotationPdfBankDetails } from './quotation-pdf.types';

/**
 * Tally-style "Tax Invoice" / "Invoice" — a plain bordered grid (no brand artwork), the
 * same layout for both brands; only the seller block changes. Every value here is frozen
 * into TaxInvoice.snapshot at generation time, so dates are ISO strings.
 */
export interface TaxInvoiceParty {
  name: string;
  /** Extra line under the name, e.g. the contact person when billing a company. */
  attention?: string | null;
  addressLines: string[];
  contactLine?: string | null;
  gstin?: string | null;
  stateName: string;
  stateCode: string;
}

export interface TaxInvoiceLine {
  srNo: number;
  title: string;
  /** Italic lines under the title (measurement, description). */
  details: string[];
  hsn: string;
  /** null for flat-fee lines (charges) — no quantity/rate/unit printed. */
  quantity: number | null;
  unit: string | null;
  rate: number | null;
  amount: number;
}

export interface TaxInvoicePdfData {
  title: 'Tax Invoice' | 'Invoice';
  invoiceNumber: string;
  invoiceDate: string;
  referenceNo: string;
  referenceDate: string;
  destination?: string | null;

  seller: TaxInvoiceParty & { pan?: string | null };
  buyer: TaxInvoiceParty;
  /** Ship to (work site). Absent in older snapshots → same as buyer. */
  consignee?: TaxInvoiceParty;
  placeOfSupply: string;

  /** Item lines, then (after any discount) charge lines. */
  lines: TaxInvoiceLine[];
  /** Number of leading `lines` that are items — the discount row sits after them. */
  itemLineCount: number;
  discountAmount: number;

  withGst: boolean;
  interState: boolean;
  gstRate: number;
  hsn: string;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  roundOff: number;
  total: number;
  totalQuantity: number;
  totalUnit: string | null;

  bankDetails?: QuotationPdfBankDetails | null;
}

const LINE = '#000000';
const inr = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const amt = (n: number) => inr.format(Number.isFinite(n) ? n : 0);
const signed = (n: number) => (n < 0 ? `(-)${amt(-n)}` : amt(n));
const pct = (n: number) => `${qty(n)}%`;
const words = (n: number) => amountInWords(n).replace(/^Rupees /, 'INR ');

/** "16-Dec-26", the Tally date format. */
function shortDate(iso: string): string {
  const d = new Date(iso);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleString('en-GB', { month: 'short' });
  return `${day}-${mon}-${String(d.getFullYear() % 100).padStart(2, '0')}`;
}

function labelled(label: string, value?: string | null, bold = true): PdfNode {
  return {
    stack: [
      { text: label, fontSize: 7.5 },
      { text: value || ' ', bold, fontSize: 9 },
    ],
    margin: [2, 1, 2, 2],
  };
}

function partyBlock(
  heading: string | null,
  p: TaxInvoiceParty,
  extra: PdfNode[] = [],
): PdfNode {
  const row = (k: string, v: string) => ({
    columns: [
      { text: k, width: 62 },
      { text: `: ${v}`, width: '*' },
    ],
    fontSize: 8.5,
  });
  return {
    stack: [
      heading ? { text: heading, fontSize: 7.5 } : null,
      { text: p.name, bold: true, fontSize: heading ? 9.5 : 10.5 },
      p.attention ? { text: p.attention, fontSize: 8.5 } : null,
      ...p.addressLines.map((l) => ({ text: l, fontSize: 8.5 })),
      p.contactLine ? { text: p.contactLine, fontSize: 8.5 } : null,
      p.gstin ? row('GSTIN/UIN', p.gstin) : null,
      row('State Name', `${p.stateName}, Code : ${p.stateCode}`),
      ...extra,
    ].filter(Boolean),
    margin: [2, 1, 2, 3],
  };
}

function headerGrid(d: TaxInvoicePdfData): PdfNode {
  const seller: PdfNode = {
    ...partyBlock(null, d.seller),
    rowSpan: 3,
  };
  const consignee: PdfNode = {
    ...partyBlock('Consignee (Ship to)', d.consignee ?? d.buyer),
    rowSpan: 2,
  };
  const buyer: PdfNode = {
    ...partyBlock('Buyer (Bill to)', d.buyer, [
      {
        columns: [
          { text: 'Place of Supply', width: 62 },
          { text: `: ${d.placeOfSupply}`, width: '*' },
        ],
        fontSize: 8.5,
      },
    ]),
    rowSpan: 2,
  };
  return {
    table: {
      widths: ['*', 120, 120],
      body: [
        [
          seller,
          labelled('Invoice No.', d.invoiceNumber),
          labelled('Dated', shortDate(d.invoiceDate)),
        ],
        [{}, labelled('Delivery Note'), labelled('Mode/Terms of Payment')],
        [
          {},
          labelled(
            'Reference No. & Date.',
            `${d.referenceNo} dt. ${shortDate(d.referenceDate)}`,
            false,
          ),
          labelled('Other References'),
        ],
        [consignee, labelled("Buyer's Order No."), labelled('Dated')],
        [{}, labelled('Dispatch Doc No.'), labelled('Delivery Note Date')],
        [
          buyer,
          labelled('Dispatched through'),
          labelled('Destination', d.destination, false),
        ],
        [{}, { ...labelled('Terms of Delivery'), colSpan: 2 }, {}],
      ],
    },
    layout: thinLines,
  };
}

const thinLines = {
  hLineWidth: () => 0.6,
  vLineWidth: () => 0.6,
  hLineColor: () => LINE,
  vLineColor: () => LINE,
  paddingLeft: () => 3,
  paddingRight: () => 3,
  paddingTop: () => 2,
  paddingBottom: () => 2,
};

function itemsTable(d: TaxInvoicePdfData): PdfNode {
  const AMOUNT_COL = 7;
  const cell = (text: string, o: Record<string, unknown> = {}) => ({
    text,
    fontSize: 8.5,
    ...o,
  });
  const blank = () => cell('');
  const rightLabel = (text: string, o: Record<string, unknown> = {}) =>
    cell(text, { alignment: 'right', bold: true, italics: true, ...o });

  const head = [
    'Sl\nNo.',
    'Description of Goods',
    'HSN/SAC',
    'Quantity',
    'Rate',
    'per',
    'Disc. %',
    'Amount',
  ].map((t) => cell(t, { alignment: 'center', fontSize: 8 }));
  const body: PdfNode[][] = [head];

  const lineRow = (l: TaxInvoiceLine) => [
    cell(String(l.srNo), { alignment: 'center' }),
    {
      stack: [
        { text: l.title, bold: true, fontSize: 9 },
        ...l.details.map((t) => ({
          text: t,
          italics: true,
          fontSize: 7.5,
          margin: [10, 0, 0, 0],
        })),
      ],
      margin: [0, 0, 0, 4],
    },
    cell(l.hsn),
    cell(
      l.quantity != null ? `${amt(l.quantity)} ${l.unit ?? ''}`.trim() : '',
      { bold: true, alignment: 'right' },
    ),
    cell(l.rate != null ? amt(l.rate) : '', { alignment: 'right' }),
    cell(l.unit ?? ''),
    blank(),
    cell(amt(l.amount), { bold: true, alignment: 'right' }),
  ];

  d.lines.slice(0, d.itemLineCount).forEach((l) => body.push(lineRow(l)));
  if (d.discountAmount > 0) {
    body.push([
      blank(),
      rightLabel('Less :  DISCOUNT'),
      blank(),
      blank(),
      blank(),
      blank(),
      blank(),
      cell(signed(-d.discountAmount), { bold: true, alignment: 'right' }),
    ]);
  }
  d.lines.slice(d.itemLineCount).forEach((l) => body.push(lineRow(l)));

  // Breathing room before the totals, as Tally pads the item area.
  body.push([
    blank(),
    { text: ' ', margin: [0, 14, 0, 0] },
    blank(),
    blank(),
    blank(),
    blank(),
    blank(),
    blank(),
  ]);

  const subtotalRow = body.length;
  body.push([
    blank(),
    blank(),
    blank(),
    blank(),
    blank(),
    blank(),
    blank(),
    cell(amt(d.taxableValue), { alignment: 'right' }),
  ]);

  if (d.withGst) {
    const taxRow = (label: string, value: number) =>
      body.push([
        blank(),
        rightLabel(label),
        blank(),
        blank(),
        cell(pct(d.interState ? d.gstRate : d.gstRate / 2), {
          alignment: 'right',
        }),
        blank(),
        blank(),
        cell(amt(value), { bold: true, alignment: 'right' }),
      ]);
    if (d.interState) {
      taxRow('OUTPUT IGST', d.igst);
    } else {
      taxRow('OUTPUT CGST', d.cgst);
      taxRow('OUTPUT SGST', d.sgst);
    }
  }
  if (d.roundOff !== 0) {
    body.push([
      blank(),
      {
        columns: [
          {
            text: d.roundOff < 0 ? 'Less :' : 'Add :',
            italics: true,
            width: 40,
          },
          { text: 'ROUND OFF', bold: true, italics: true, alignment: 'right' },
        ],
        fontSize: 8.5,
      },
      blank(),
      blank(),
      blank(),
      blank(),
      blank(),
      cell(signed(d.roundOff), { bold: true, alignment: 'right' }),
    ]);
  }

  const totalRow = body.length;
  body.push([
    blank(),
    cell('Total', { alignment: 'right' }),
    blank(),
    cell(d.totalUnit ? `${amt(d.totalQuantity)} ${d.totalUnit}` : '', {
      bold: true,
      alignment: 'right',
    }),
    blank(),
    blank(),
    blank(),
    cell(`₹ ${amt(d.total)}`, { bold: true, fontSize: 11, alignment: 'right' }),
  ]);

  // Borders: verticals everywhere; horizontals only around the header, above the subtotal
  // (amount column) and around the Total row — the same frame Tally prints.
  const last = body.length - 1;
  const top = (r: number, c: number) =>
    r <= 1 || r === totalRow || (r === subtotalRow && c === AMOUNT_COL);
  const bottom = (r: number, c: number) =>
    r === 0 ||
    r === last ||
    r === totalRow - 1 ||
    (r === subtotalRow - 1 && c === AMOUNT_COL);
  body.forEach((row, r) =>
    row.forEach((c: PdfNode, ci: number) => {
      c.border = [true, top(r, ci), true, bottom(r, ci)];
    }),
  );

  return {
    table: { headerRows: 1, widths: [18, '*', 42, 64, 44, 24, 30, 74], body },
    layout: { ...thinLines, hLineWidth: () => 0.6 },
  };
}

function wordsBlock(d: TaxInvoicePdfData): PdfNode {
  return {
    table: {
      widths: ['*'],
      body: [
        [
          {
            stack: [
              {
                columns: [
                  { text: 'Amount Chargeable (in words)', fontSize: 7.5 },
                  {
                    text: 'E. & O.E',
                    italics: true,
                    fontSize: 7.5,
                    alignment: 'right',
                  },
                ],
              },
              {
                text: words(d.total),
                bold: true,
                fontSize: 9.5,
                margin: [0, 1, 0, 2],
              },
            ],
          },
        ],
      ],
    },
    layout: thinLines,
  };
}

function hsnSummary(d: TaxInvoicePdfData): PdfNode {
  const c = (text: string, o: Record<string, unknown> = {}) => ({
    text,
    fontSize: 8,
    ...o,
  });
  const r = (text: string, o: Record<string, unknown> = {}) =>
    c(text, { alignment: 'right', ...o });
  const h = (text: string, o: Record<string, unknown> = {}) =>
    c(text, { alignment: 'center', ...o });

  if (d.interState) {
    return {
      table: {
        widths: ['*', 80, 40, 75, 80],
        body: [
          [
            h('HSN/SAC', { rowSpan: 2 }),
            h('Taxable\nValue', { rowSpan: 2 }),
            h('IGST', { colSpan: 2 }),
            {},
            h('Total\nTax Amount', { rowSpan: 2 }),
          ],
          [{}, {}, h('Rate'), h('Amount'), {}],
          [
            c(d.hsn),
            r(amt(d.taxableValue)),
            r(pct(d.gstRate)),
            r(amt(d.igst)),
            r(amt(d.totalTax)),
          ],
          [
            r('Total', { bold: true }),
            r(amt(d.taxableValue), { bold: true }),
            c(''),
            r(amt(d.igst), { bold: true }),
            r(amt(d.totalTax), { bold: true }),
          ],
        ],
      },
      layout: thinLines,
    };
  }
  const half = pct(d.gstRate / 2);
  return {
    table: {
      widths: ['*', 70, 30, 62, 30, 62, 72],
      body: [
        [
          h('HSN/SAC', { rowSpan: 2 }),
          h('Taxable\nValue', { rowSpan: 2 }),
          h('CGST', { colSpan: 2 }),
          {},
          h('SGST/UTGST', { colSpan: 2 }),
          {},
          h('Total\nTax Amount', { rowSpan: 2 }),
        ],
        [{}, {}, h('Rate'), h('Amount'), h('Rate'), h('Amount'), {}],
        [
          c(d.hsn),
          r(amt(d.taxableValue)),
          r(half),
          r(amt(d.cgst)),
          r(half),
          r(amt(d.sgst)),
          r(amt(d.totalTax)),
        ],
        [
          r('Total', { bold: true }),
          r(amt(d.taxableValue), { bold: true }),
          c(''),
          r(amt(d.cgst), { bold: true }),
          c(''),
          r(amt(d.sgst), { bold: true }),
          r(amt(d.totalTax), { bold: true }),
        ],
      ],
    },
    layout: thinLines,
  };
}

function footerBlock(d: TaxInvoicePdfData): PdfNode {
  const top: PdfNode[] = [];
  if (d.withGst) {
    top.push({
      columns: [
        {
          text: 'Tax Amount (in words) :',
          fontSize: 7.5,
          width: 90,
          margin: [0, 1, 0, 0],
        },
        { text: words(d.totalTax), bold: true, fontSize: 9 },
      ],
      margin: [0, 0, 0, 3],
    });
  }
  if (d.seller.pan) {
    top.push({
      columns: [
        { text: "Company's PAN", fontSize: 8, width: 90 },
        { text: `: ${d.seller.pan}`, bold: true, fontSize: 8.5 },
      ],
    });
  }

  const b = d.bankDetails;
  const bankRow = (k: string, v?: string | null) =>
    v
      ? {
          columns: [
            { text: k, width: 78, fontSize: 8 },
            { text: `: ${v}`, bold: true, fontSize: 8.5 },
          ],
        }
      : null;
  const bank: PdfNode[] = b
    ? [
        { text: "Company's Bank Details", fontSize: 8, margin: [0, 0, 0, 1] },
        bankRow("A/c Holder's Name", b.accountName),
        bankRow('Bank Name', b.bankName),
        bankRow('A/c No.', b.accountNumber),
        bankRow(
          'Branch & IFS Code',
          [b.branch, b.ifsc].filter(Boolean).join(' & '),
        ),
        bankRow('UPI ID', b.upiId),
      ].filter(Boolean)
    : [];

  return {
    table: {
      widths: ['50%', '50%'],
      body: [
        [
          {
            stack: [
              ...top,
              {
                text: 'Declaration',
                fontSize: 8,
                decoration: 'underline',
                margin: [0, top.length ? 8 : 0, 0, 1],
              },
              {
                text: 'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.',
                fontSize: 8,
              },
            ],
            border: [true, true, false, true],
          },
          {
            stack: [
              ...bank,
              {
                text: `for ${d.seller.name}`,
                bold: true,
                fontSize: 9,
                alignment: 'right',
                margin: [0, bank.length ? 8 : 0, 0, 30],
              },
              { text: 'Authorised Signatory', fontSize: 8, alignment: 'right' },
            ],
            border: [true, true, true, true],
          },
        ],
      ],
    },
    layout: thinLines,
  };
}

export function buildTaxInvoiceDoc(
  d: TaxInvoicePdfData,
): Record<string, unknown> {
  return {
    pageSize: 'A4',
    pageMargins: [28, 28, 28, 36],
    defaultStyle: { font: 'Roboto', fontSize: 8.5, color: '#000000' },
    info: { title: `${d.title} ${d.invoiceNumber}`, author: d.seller.name },
    // In the footer (not the content) so it can never spill onto a page of its own.
    footer: (page: number, pages: number) => ({
      stack: [
        page === pages
          ? { text: 'This is a Computer Generated Invoice', fontSize: 8 }
          : null,
        pages > 1 ? { text: `Page ${page} of ${pages}`, fontSize: 7.5 } : null,
      ].filter(Boolean),
      alignment: 'center',
      margin: [0, 6, 0, 0],
    }),
    content: [
      {
        text: d.title,
        alignment: 'center',
        bold: true,
        fontSize: 12,
        margin: [0, 0, 0, 3],
      },
      headerGrid(d),
      itemsTable(d),
      wordsBlock(d),
      d.withGst ? hsnSummary(d) : null,
      footerBlock(d),
    ].filter(Boolean),
  };
}
