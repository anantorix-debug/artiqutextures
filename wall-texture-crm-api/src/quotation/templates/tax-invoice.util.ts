/** GST state codes (first two digits of a GSTIN). */
export const GST_STATES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
};

/** Both brands are registered in Tamil Nadu; used when a GSTIN isn't set yet. */
export const HOME_STATE = { code: '33', name: 'Tamil Nadu' };

export interface StateInfo {
  code: string;
  name: string;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
const STATE_BY_NAME = new Map<string, string>(
  Object.entries(GST_STATES).map(([code, name]) => [norm(name), code]),
);
STATE_BY_NAME.set('tn', '33');
STATE_BY_NAME.set('pondicherry', '34');
STATE_BY_NAME.set('orissa', '21');

const isGstin = (g?: string | null): g is string =>
  !!g && /^[0-9]{2}[A-Z0-9]{13}$/.test(g.trim().toUpperCase());

/** State from a GSTIN's first two digits, falling back to a free-text state name. */
export function resolveState(
  gstin?: string | null,
  stateName?: string | null,
): StateInfo | null {
  if (isGstin(gstin)) {
    const code = gstin.trim().slice(0, 2);
    if (GST_STATES[code]) return { code, name: GST_STATES[code] };
  }
  const code = stateName ? STATE_BY_NAME.get(norm(stateName)) : undefined;
  return code ? { code, name: GST_STATES[code] } : null;
}

/** PAN is characters 3–12 of a GSTIN. */
export function panFromGstin(gstin?: string | null): string | null {
  return isGstin(gstin) ? gstin.trim().toUpperCase().slice(2, 12) : null;
}

/** Indian financial year label (Apr–Mar), e.g. 16 Dec 2026 → "26-27", 10 Feb 2027 → "26-27". */
export function financialYearLabel(d: Date): string {
  const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  const yy = (n: number) => String(n % 100).padStart(2, '0');
  return `${yy(start)}-${yy(start + 1)}`;
}

/** TFT + 7 + "26-27" → "TFT007/26-27" (Tally style). */
export function formatInvoiceNumber(
  prefix: string,
  seq: number,
  fy: string,
): string {
  return `${prefix}${String(seq).padStart(3, '0')}/${fy}`;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export interface TaxSplit {
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  /** Total rounded to whole rupees, and the adjustment that got it there. */
  total: number;
  roundOff: number;
}

/** CGST+SGST (half the rate each) within the state, IGST across states; total rounded to the rupee. */
export function computeTax(
  taxableValue: number,
  gstRate: number,
  interState: boolean,
): TaxSplit {
  const taxable = round2(taxableValue);
  const half = round2((taxable * gstRate) / 2 / 100);
  const cgst = gstRate > 0 && !interState ? half : 0;
  const sgst = cgst;
  const igst =
    gstRate > 0 && interState ? round2((taxable * gstRate) / 100) : 0;
  const totalTax = round2(cgst + sgst + igst);
  const exact = round2(taxable + totalTax);
  const total = Math.round(exact);
  return {
    taxableValue: taxable,
    cgst,
    sgst,
    igst,
    totalTax,
    total,
    roundOff: round2(total - exact),
  };
}
