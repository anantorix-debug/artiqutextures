"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Customer, PartyAddress } from "@/types/entities";

const STATES = [
  "Tamil Nadu", "Puducherry", "Kerala", "Karnataka", "Andhra Pradesh", "Telangana", "Maharashtra", "Goa",
  "Gujarat", "Delhi", "Rajasthan", "Uttar Pradesh", "Madhya Pradesh", "West Bengal", "Odisha", "Bihar",
  "Jharkhand", "Chhattisgarh", "Punjab", "Haryana", "Himachal Pradesh", "Uttarakhand", "Jammu & Kashmir",
  "Ladakh", "Chandigarh", "Assam", "Sikkim", "Meghalaya", "Tripura", "Manipur", "Mizoram", "Nagaland",
  "Arunachal Pradesh", "Andaman & Nicobar Islands", "Lakshadweep", "Dadra & Nagar Haveli and Daman & Diu",
];

export const emptyParty = (): PartyAddress => ({ name: "", attention: "", address: "", phone: "", gstin: "", state: "" });

/** The customer record as a Bill to block (company as the name, the person as contact). */
export function partyFromCustomer(c?: Customer | null): PartyAddress {
  if (!c) return emptyParty();
  return {
    name: c.companyName || c.customerName,
    attention: c.companyName ? c.customerName : "",
    address: [c.address ?? "", [c.city, c.pinCode].filter(Boolean).join(" - ")].filter((l) => l.trim()).join("\n"),
    phone: c.phone ?? "",
    gstin: c.gstNumber ?? "",
    state: c.state ?? "",
  };
}

/**
 * Starting point for a Ship to (site) block: keeps who to contact, clears where. The buyer's
 * GSTIN is deliberately not copied — it would override the site state typed in afterwards.
 */
export const siteFrom = (p: PartyAddress): PartyAddress => ({
  ...emptyParty(),
  name: p.name,
  attention: p.attention ?? "",
  phone: p.phone ?? "",
});

/** Trimmed copy for sending; blank optional fields dropped. */
export function cleanParty(p: PartyAddress): PartyAddress {
  const t = (v?: string | null) => (v ?? "").trim() || undefined;
  return {
    name: p.name.trim(),
    attention: t(p.attention),
    address: t(p.address),
    phone: t(p.phone),
    gstin: t(p.gstin)?.toUpperCase(),
    state: t(p.state),
  };
}

/** Name, contact, address, phone, GSTIN, state — one Bill to / Ship to block. */
export function PartyAddressFields({
  value,
  onChange,
  idPrefix,
  nameError,
}: {
  value: PartyAddress;
  onChange: (next: PartyAddress) => void;
  idPrefix: string;
  nameError?: boolean;
}) {
  const set = (k: keyof PartyAddress, v: string) => onChange({ ...value, [k]: v });
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor={id("name")}>Name / company</Label>
        <Input id={id("name")} value={value.name} aria-invalid={nameError || undefined} onChange={(e) => set("name", e.target.value)} />
        {nameError && <p className="text-xs text-destructive">Name is required</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={id("attention")}>Contact person <span className="text-muted-foreground">(optional)</span></Label>
        <Input id={id("attention")} value={value.attention ?? ""} onChange={(e) => set("attention", e.target.value)} />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor={id("address")}>Address</Label>
        <Textarea id={id("address")} rows={3} placeholder={"Door no, street\nArea\nCity - PIN"} value={value.address ?? ""} onChange={(e) => set("address", e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={id("phone")}>Phone <span className="text-muted-foreground">(optional)</span></Label>
        <Input id={id("phone")} value={value.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={id("gstin")}>GSTIN <span className="text-muted-foreground">(optional)</span></Label>
        <Input id={id("gstin")} maxLength={15} value={value.gstin ?? ""} onChange={(e) => set("gstin", e.target.value.toUpperCase())} />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor={id("state")}>State</Label>
        <Input id={id("state")} list={id("states")} placeholder="Tamil Nadu" value={value.state ?? ""} onChange={(e) => set("state", e.target.value)} />
        <datalist id={id("states")}>
          {STATES.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <p className="text-xs text-muted-foreground">Read from the GSTIN when one is given.</p>
      </div>
    </div>
  );
}
