import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PdfService } from '../shared/services/pdf.service';
import { CompanyProfileService } from '../settings/company-profile.service';
import { isSecondBrand } from './templates/quotation-templates';
import { bankDetailsFromProfile } from './templates/pdf-data.util';
import {
  buildTaxInvoiceDoc,
  TaxInvoiceLine,
  TaxInvoiceParty,
  TaxInvoicePdfData,
} from './templates/tax-invoice-pdf';
import {
  computeTax,
  financialYearLabel,
  formatInvoiceNumber,
  HOME_STATE,
  panFromGstin,
  resolveState,
  round2,
} from './templates/tax-invoice.util';
import { GenerateTaxInvoiceDto } from './dto/generate-tax-invoice.dto';
import {
  PartyAddress,
  parseParty,
  partyFromCustomer,
} from './templates/party.util';

const QUOTATION_INCLUDE = {
  customer: true,
  template: true,
  items: {
    where: { deletedAt: null },
    orderBy: { sortOrder: Prisma.SortOrder.asc },
  },
} satisfies Prisma.QuotationInclude;

/** GST rate used for a with-GST invoice when the quotation itself had GST switched off. */
const DEFAULT_GST_RATE = 18;
const UNIT = 'SQF';

const splitLines = (s?: string | null) =>
  (s ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/**
 * Final invoice generated from a quotation, laid out like a Tally "Tax Invoice". Separate
 * from Proforma Invoices: own numbering per brand per financial year (TFT001/26-27,
 * ART001/26-27), CGST/SGST split (IGST for another state), round-off to the rupee, and
 * everything printed is frozen in the snapshot.
 */
@Injectable()
export class TaxInvoiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pdfService: PdfService,
    private readonly companyProfile: CompanyProfileService,
  ) {}

  private async findQuotation(quotationId: string) {
    const quotation = await this.prisma.quotation.findFirst({
      where: { id: quotationId, deletedAt: null },
      include: QUOTATION_INCLUDE,
    });
    if (!quotation) throw new NotFoundException('Quotation not found');
    return quotation;
  }

  private async nextSeq(brand: string, financialYear: string) {
    // Deleted invoices keep their number — a tax invoice number must never be reused.
    const last = await this.prisma.taxInvoice.findFirst({
      where: { brand, financialYear },
      orderBy: { seq: 'desc' },
      select: { seq: true },
    });
    return (last?.seq ?? 0) + 1;
  }

  async generate(
    quotationId: string,
    dto: GenerateTaxInvoiceDto,
    userId?: string,
  ) {
    const quotation = await this.findQuotation(quotationId);
    const profile = await this.companyProfile.getProfile();
    const tft = isSecondBrand(quotation.template.code);
    const brand = tft ? 'TFT' : 'ARTIQU';
    const prefix = tft ? profile.tftInvoicePrefix : profile.invoicePrefix;

    const invoiceDate = dto.invoiceDate
      ? new Date(dto.invoiceDate)
      : new Date();
    const financialYear = financialYearLabel(invoiceDate);
    const withGst = dto.withGst ?? quotation.gstEnabled;
    const gstRate = withGst
      ? Number(quotation.gstPercentage) > 0
        ? Number(quotation.gstPercentage)
        : DEFAULT_GST_RATE
      : 0;

    // ---- Seller ----
    const sellerGstin =
      (tft ? profile.tftGstNumber : profile.gstNumber).trim() || null;
    const sellerState = resolveState(sellerGstin) ?? HOME_STATE;
    const sellerPhone = tft ? profile.tftPhone : profile.phone;
    const sellerEmail = tft ? profile.tftEmail : profile.email;

    // ---- Buyer (Bill to) & Consignee (Ship to) ----
    // Typed for this invoice → else the quotation's own Bill to / Ship to → else the customer.
    const toParty = (p: PartyAddress): TaxInvoiceParty => {
      const gstin = p.gstin?.trim().toUpperCase() || null;
      const state = resolveState(gstin, p.state) ?? sellerState;
      return {
        name: p.name.trim(),
        attention: p.attention?.trim()
          ? `Kind Attn: ${p.attention.trim()}`
          : null,
        addressLines: splitLines(p.address),
        contactLine: p.phone?.trim() ? `Ph: ${p.phone.trim()}` : null,
        gstin,
        stateName: state.name,
        stateCode: state.code,
      };
    };
    const billTo =
      parseParty(dto.billTo) ??
      parseParty(quotation.billTo) ??
      partyFromCustomer(quotation.customer);
    const shipTo = parseParty(dto.shipTo) ?? parseParty(quotation.shipTo);
    const buyer = toParty(billTo);
    const consignee = shipTo ? toParty(shipTo) : buyer;
    // Works on a building (SAC 9954): the place of supply is where the site is,
    // so the Ship to state decides CGST+SGST vs IGST.
    const interState = consignee.stateCode !== sellerState.code;

    // ---- Lines: items, then charges (charges are taxable too) ----
    const hsn = profile.hsnCode;
    const lines: TaxInvoiceLine[] = quotation.items.map((item, i) => {
      const sqft = Number(item.sqft);
      return {
        srNo: i + 1,
        title: item.productName,
        details: [
          item.measurement ?? '',
          ...splitLines(item.description),
        ].filter(Boolean),
        hsn,
        quantity: sqft > 0 ? sqft : null,
        unit: sqft > 0 ? UNIT : null,
        rate: sqft > 0 ? Number(item.rate) : null,
        amount: Number(item.amount),
      };
    });
    const itemLineCount = lines.length;
    const charges: [string, number][] = [
      ['Transportation Charges', Number(quotation.transportationCharges)],
      ['Installation Charges', Number(quotation.installationCharges)],
      ['Additional Charges', Number(quotation.additionalCharges)],
    ];
    for (const [title, amount] of charges) {
      if (amount > 0) {
        lines.push({
          srNo: lines.length + 1,
          title,
          details: [],
          hsn,
          quantity: null,
          unit: null,
          rate: null,
          amount,
        });
      }
    }

    const discountAmount = Number(quotation.discountAmount);
    const taxableValue = round2(
      lines.reduce((s, l) => s + l.amount, 0) - discountAmount,
    );
    const tax = computeTax(taxableValue, gstRate, interState);
    const totalQuantity = round2(
      lines.reduce((s, l) => s + (l.quantity ?? 0), 0),
    );

    const buildData = (invoiceNumber: string): TaxInvoicePdfData => ({
      title: withGst ? 'Tax Invoice' : 'Invoice',
      invoiceNumber,
      invoiceDate: invoiceDate.toISOString(),
      referenceNo: quotation.quotationNumber,
      referenceDate: quotation.quotationDate.toISOString(),
      destination: quotation.projectName,
      seller: {
        name: tft ? profile.tftName : profile.companyName,
        addressLines: splitLines(tft ? profile.tftAddress : profile.address),
        contactLine:
          [
            sellerPhone && `Ph: ${sellerPhone}`,
            sellerEmail && `E-Mail: ${sellerEmail}`,
          ]
            .filter(Boolean)
            .join(', ') || null,
        gstin: sellerGstin,
        stateName: sellerState.name,
        stateCode: sellerState.code,
        pan: panFromGstin(sellerGstin),
      },
      buyer,
      consignee,
      placeOfSupply: consignee.stateName,
      lines,
      itemLineCount,
      discountAmount,
      withGst,
      interState,
      gstRate,
      hsn,
      ...tax,
      totalQuantity,
      totalUnit: totalQuantity > 0 ? UNIT : null,
      bankDetails: bankDetailsFromProfile(profile),
    });

    // Two invoices generated at the same instant could pick the same number; the unique
    // index rejects the second, so take the next number and try again.
    for (let attempt = 0; ; attempt++) {
      const seq = await this.nextSeq(brand, financialYear);
      const invoiceNumber = formatInvoiceNumber(prefix, seq, financialYear);
      try {
        return await this.prisma.taxInvoice.create({
          data: {
            invoiceNumber,
            quotationId,
            brand,
            financialYear,
            seq,
            withGst,
            invoiceDate,
            totalAmount: tax.total,
            snapshot: buildData(
              invoiceNumber,
            ) as unknown as Prisma.InputJsonValue,
            createdById: userId,
            updatedById: userId,
          },
        });
      } catch (e) {
        const duplicate =
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002';
        if (!duplicate || attempt >= 4) throw e;
      }
    }
  }

  async listForQuotation(quotationId: string) {
    await this.findQuotation(quotationId);
    return this.prisma.taxInvoice.findMany({
      where: { quotationId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        invoiceNumber: true,
        quotationId: true,
        brand: true,
        financialYear: true,
        withGst: true,
        invoiceDate: true,
        totalAmount: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  private async findOne(id: string) {
    const invoice = await this.prisma.taxInvoice.findFirst({
      where: { id, deletedAt: null },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  async get(id: string) {
    return this.findOne(id);
  }

  async remove(id: string, userId?: string) {
    await this.findOne(id);
    await this.prisma.taxInvoice.update({
      where: { id },
      data: { deletedAt: new Date(), updatedById: userId },
    });
    return { message: 'Invoice deleted' };
  }

  async generatePdf(
    id: string,
  ): Promise<{ buffer: Buffer; invoiceNumber: string }> {
    const invoice = await this.findOne(id);
    const data = invoice.snapshot as unknown as TaxInvoicePdfData;
    const buffer = await this.pdfService.generateBuffer(
      buildTaxInvoiceDoc(data),
    );
    return { buffer, invoiceNumber: invoice.invoiceNumber };
  }
}
