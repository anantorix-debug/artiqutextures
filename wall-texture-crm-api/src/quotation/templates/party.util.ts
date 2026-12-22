import { Prisma } from '@prisma/client';
import { QuotationPdfData } from './quotation-pdf.types';

/** Bill to / Ship to block — the shape stored in Quotation.billTo / shipTo (JSON). */
export interface PartyAddress {
  name: string;
  attention?: string | null;
  address?: string | null;
  phone?: string | null;
  gstin?: string | null;
  state?: string | null;
}

interface CustomerLike {
  customerName: string;
  companyName: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pinCode: string | null;
  gstNumber: string | null;
}

const str = (v: unknown) =>
  typeof v === 'string' && v.trim() ? v.trim() : null;

/** A stored JSON value → PartyAddress, or null when absent/blank (→ fall back to the customer). */
export function parseParty(value: unknown): PartyAddress | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const name = str(v.name);
  if (!name) return null;
  return {
    name,
    attention: str(v.attention),
    address: str(v.address),
    phone: str(v.phone),
    gstin: str(v.gstin)?.toUpperCase() ?? null,
    state: str(v.state),
  };
}

/** For a Prisma write: a PartyAddress to store, DbNull to clear, undefined to leave as is. */
export function partyToJson(
  value: PartyAddress | null | undefined,
): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (value === undefined) return undefined;
  const p = parseParty(value);
  return p ? (p as unknown as Prisma.InputJsonValue) : Prisma.DbNull;
}

/** The customer record as a Bill to block (company as the name, the person as attention). */
export function partyFromCustomer(c: CustomerLike): PartyAddress {
  return {
    name: c.companyName || c.customerName,
    attention: c.companyName ? c.customerName : null,
    address:
      [c.address ?? '', [c.city, c.pinCode].filter(Boolean).join(' - ')]
        .filter((l) => l.trim())
        .join('\n') || null,
    phone: c.phone,
    gstin: c.gstNumber,
    state: c.state,
  };
}

/** Printable lines for a Ship to block on the quotation PDF. */
function siteLines(p: PartyAddress): string[] {
  return [
    p.name,
    p.attention ? `Kind Attn: ${p.attention}` : null,
    ...(p.address ?? '').split(/\r?\n/),
    p.state,
    p.phone ? `Phone: ${p.phone}` : null,
    p.gstin ? `GSTIN: ${p.gstin}` : null,
  ].filter((l): l is string => !!l && l.trim().length > 0);
}

type CustomerPdfFields = Pick<
  QuotationPdfData,
  | 'customerName'
  | 'companyName'
  | 'phone'
  | 'email'
  | 'address'
  | 'city'
  | 'state'
  | 'pinCode'
  | 'gstNumber'
  | 'shipToLines'
>;

/**
 * The "Quoted to" block of a Quotation / Proforma Invoice PDF: the quotation's own Bill to
 * when set, otherwise the customer record — plus the Ship to (site) lines when set.
 */
export function customerPdfFields(q: {
  customer: CustomerLike;
  billTo: unknown;
  shipTo: unknown;
}): CustomerPdfFields {
  const billTo = parseParty(q.billTo);
  const shipTo = parseParty(q.shipTo);
  const c = q.customer;
  const base: CustomerPdfFields = billTo
    ? {
        customerName: billTo.attention || billTo.name,
        companyName: billTo.attention ? billTo.name : null,
        phone: billTo.phone || c.phone,
        email: c.email,
        address: billTo.address,
        city: null,
        state: billTo.state,
        pinCode: null,
        gstNumber: billTo.gstin,
      }
    : {
        customerName: c.customerName,
        companyName: c.companyName,
        phone: c.phone,
        email: c.email,
        address: c.address,
        city: c.city,
        state: c.state,
        pinCode: c.pinCode,
        gstNumber: c.gstNumber,
      };
  return { ...base, shipToLines: shipTo ? siteLines(shipTo) : null };
}
