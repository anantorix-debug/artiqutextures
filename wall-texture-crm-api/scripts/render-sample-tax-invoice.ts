/**
 * Dev check: renders a Tax Invoice from fixed sample data (no DB) so the layout can be
 * eyeballed. Usage: npx ts-node scripts/render-sample-tax-invoice.ts <out.pdf> [igst|nogst]
 */
import { writeFileSync } from 'fs';
import { PdfService } from '../src/shared/services/pdf.service';
import {
  buildTaxInvoiceDoc,
  TaxInvoicePdfData,
} from '../src/quotation/templates/tax-invoice-pdf';
import {
  computeTax,
  panFromGstin,
} from '../src/quotation/templates/tax-invoice.util';

const mode = process.argv[3] ?? 'gst';
const withGst = mode !== 'nogst';
const interState = mode === 'igst';
const gstin = '33ABCDE1234F1Z5';

const lines = [
  {
    srNo: 1,
    title: 'Royal Play Dune Customise Finish',
    details: [
      'Interior walls',
      'Base Coat Texture + Top Coat Texture Design',
      'Pattern - M319 Glazed Plume, Colour 8300',
    ],
    hsn: '9954',
    quantity: 727,
    unit: 'SQF',
    rate: 180,
    amount: 130860,
  },
  {
    srNo: 2,
    title: 'Water Proofing Base Wall Primer',
    details: ['One Coat'],
    hsn: '9954',
    quantity: 727,
    unit: 'SQF',
    rate: 10,
    amount: 7270,
  },
];
const tax = computeTax(138130, withGst ? 18 : 0, interState);

const data: TaxInvoicePdfData = {
  title: withGst ? 'Tax Invoice' : 'Invoice',
  invoiceNumber: 'TFT001/26-27',
  invoiceDate: new Date('2026-12-16').toISOString(),
  referenceNo: 'QT-2026-0042',
  referenceDate: new Date('2026-12-01').toISOString(),
  destination: 'Saligramam Residence',
  seller: {
    name: 'Time For Texture',
    addressLines: ['No.66/2, Kamaraj Nagar, Omalur, Salem-636455'],
    contactLine: 'Ph: 98765 43210',
    gstin,
    stateName: 'Tamil Nadu',
    stateCode: '33',
    pan: panFromGstin(gstin),
  },
  buyer: {
    name: 'Sample Interiors',
    attention: 'Kind Attn: R. Kumar',
    addressLines: [
      'No.19/7A, Sample Street,',
      'Saligramam',
      'Chennai - 600093',
    ],
    contactLine: 'Ph: 90000 00000',
    gstin: interState ? '29ABCDE1234F1Z5' : '33BCDEF2345G1Z6',
    stateName: interState ? 'Karnataka' : 'Tamil Nadu',
    stateCode: interState ? '29' : '33',
  },
  placeOfSupply: interState ? 'Karnataka' : 'Tamil Nadu',
  lines,
  itemLineCount: 2,
  discountAmount: 0,
  withGst,
  interState,
  gstRate: withGst ? 18 : 0,
  hsn: '9954',
  ...tax,
  totalQuantity: 1454,
  totalUnit: 'SQF',
  bankDetails: {
    accountName: 'Time For Texture',
    accountNumber: '123456789012',
    ifsc: 'SBIN0000001',
    bankName: 'State Bank of India',
    branch: 'Omalur',
    upiId: null,
  },
};

new PdfService().generateBuffer(buildTaxInvoiceDoc(data)).then((buf) => {
  writeFileSync(process.argv[2], buf);
  console.log('wrote', process.argv[2], tax);
});
