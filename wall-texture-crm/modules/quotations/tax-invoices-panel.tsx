"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye, Plus, Printer, ReceiptText, Trash2 } from "lucide-react";
import { PdfViewer } from "@/components/shared/pdf-viewer";
import { taxInvoiceService } from "@/services/tax-invoice.service";
import { getErrorMessage } from "@/lib/api-client";
import type { PartyAddress, Quotation, TaxInvoice } from "@/types/entities";
import { cleanParty, emptyParty, PartyAddressFields, partyFromCustomer, siteFrom } from "@/components/shared/party-address-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatCurrency, formatDate, toInputDate } from "@/lib/format";
import { useTaxInvoiceMutations, useTaxInvoices } from "@/hooks/use-tax-invoices";

/**
 * Final invoices for a quotation, laid out like a Tally invoice. With GST → "Tax Invoice"
 * (CGST + SGST, or IGST for another state); without → plain "Invoice". Separate from
 * Proforma Invoices, numbered per brand per financial year (e.g. TFT001/26-27).
 */
export function TaxInvoicesPanel({ quotation }: { quotation: Quotation }) {
  const quotationId = quotation.id;
  const { data: invoices, isLoading } = useTaxInvoices(quotationId);
  const { generate, remove, download, print } = useTaxInvoiceMutations(quotationId);
  const [open, setOpen] = useState(false);
  const [withGst, setWithGst] = useState(quotation.gstEnabled);
  const [invoiceDate, setInvoiceDate] = useState("");
  const [billTo, setBillTo] = useState<PartyAddress>(emptyParty());
  const [sameShipTo, setSameShipTo] = useState(true);
  const [shipTo, setShipTo] = useState<PartyAddress>(emptyParty());
  const [partyErrors, setPartyErrors] = useState({ billTo: false, shipTo: false });
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<TaxInvoice | null>(null);

  // Pre-filled from the quotation's own Bill to / Ship to, else the customer record.
  function openDialog() {
    const bill = quotation.billTo ?? partyFromCustomer(quotation.customer);
    setWithGst(quotation.gstEnabled);
    setInvoiceDate(toInputDate(new Date()));
    setBillTo({ ...emptyParty(), ...bill });
    setSameShipTo(!quotation.shipTo);
    setShipTo(quotation.shipTo ? { ...emptyParty(), ...quotation.shipTo } : siteFrom(bill));
    setPartyErrors({ billTo: false, shipTo: false });
    setOpen(true);
  }

  function onGenerate() {
    const errors = { billTo: !billTo.name.trim(), shipTo: !sameShipTo && !shipTo.name.trim() };
    setPartyErrors(errors);
    if (errors.billTo || errors.shipTo) return;
    generate.mutate(
      {
        withGst,
        invoiceDate,
        billTo: cleanParty(billTo),
        shipTo: sameShipTo ? undefined : cleanParty(shipTo),
      },
      { onSuccess: () => setOpen(false) },
    );
  }

  return (
    <Card className="shadow-sm">
      <CardHeader className="!flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <ReceiptText className="h-4 w-4" /> Tax Invoices
        </CardTitle>
        <Button size="sm" onClick={openDialog}>
          <Plus className="h-3.5 w-3.5" /> Generate
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !invoices || invoices.length === 0 ? (
          <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">
            No invoices yet. With GST it prints as a “Tax Invoice” with CGST/SGST; without GST as a plain “Invoice”.
          </p>
        ) : (
          <ul className="divide-y">
            {invoices.map((inv) => (
              <li key={inv.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 truncate text-sm font-medium">
                    <button type="button" className="hover:underline" onClick={() => setPreviewing(inv)}>
                      {inv.invoiceNumber}
                    </button>
                    <Badge variant={inv.withGst ? "default" : "secondary"}>{inv.withGst ? "GST" : "No GST"}</Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(inv.invoiceDate)} · {formatCurrency(inv.totalAmount)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button size="icon-xs" variant="ghost" aria-label="Preview" onClick={() => setPreviewing(inv)}>
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="Download"
                    disabled={download.isPending}
                    onClick={() => download.mutate({ id: inv.id, invoiceNumber: inv.invoiceNumber })}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon-xs" variant="ghost" aria-label="Print" disabled={print.isPending} onClick={() => print.mutate(inv.id)}>
                    <Printer className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon-xs" variant="ghost" className="text-destructive" aria-label="Delete" onClick={() => setToDelete(inv.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Generate invoice</DialogTitle>
            <DialogDescription>
              Items, customer and totals are copied from this quotation now; later edits to the quotation won’t change it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
              <div>
                <Label>Include GST</Label>
                <p className="text-xs text-muted-foreground">
                  {withGst
                    ? "Heading “Tax Invoice” — CGST + SGST (IGST if the customer is in another state)."
                    : "Heading “Invoice” — no tax lines."}
                </p>
              </div>
              <Switch checked={withGst} onCheckedChange={(v) => setWithGst(!!v)} />
            </div>
            <div className="space-y-1.5">
              <Label>Invoice date</Label>
              <Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
              <p className="text-xs text-muted-foreground">Decides the financial year in the number, e.g. …/26-27.</p>
            </div>
            <div className="space-y-3 rounded-lg border p-3">
              <p className="text-sm font-medium">Buyer (Bill to)</p>
              <PartyAddressFields idPrefix="inv-bill-to" value={billTo} onChange={setBillTo} nameError={partyErrors.billTo} />
            </div>
            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">Consignee (Ship to)</p>
                  <p className="text-xs text-muted-foreground">
                    {sameShipTo ? "Same as Bill to." : "The work site — its state is the GST place of supply."}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  Same as Bill to
                  <Switch checked={sameShipTo} onCheckedChange={(v) => setSameShipTo(!!v)} />
                </div>
              </div>
              {!sameShipTo && (
                <PartyAddressFields idPrefix="inv-ship-to" value={shipTo} onChange={setShipTo} nameError={partyErrors.shipTo} />
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Changes here apply to this invoice only. To change them for the quotation too, edit the quotation.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!invoiceDate || generate.isPending} onClick={onGenerate}>
              {generate.isPending ? "Generating…" : withGst ? "Generate Tax Invoice" : "Generate Invoice"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TaxInvoicePreviewDialog
        invoice={previewing}
        onClose={() => setPreviewing(null)}
        onDownload={(inv) => download.mutate({ id: inv.id, invoiceNumber: inv.invoiceNumber })}
        onPrint={(inv) => print.mutate(inv.id)}
        busy={download.isPending || print.isPending}
      />

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this invoice?"
        description="Its number will not be reused."
        destructive
        confirmLabel="Delete"
        onConfirm={() => {
          if (toDelete) remove.mutate(toDelete);
          setToDelete(null);
        }}
      />
    </Card>
  );
}

/** The server PDF rendered page-by-page — identical to what Download and Print deliver. */
function TaxInvoicePreviewDialog({
  invoice,
  onClose,
  onDownload,
  onPrint,
  busy,
}: {
  invoice: TaxInvoice | null;
  onClose: () => void;
  onDownload: (inv: TaxInvoice) => void;
  onPrint: (inv: TaxInvoice) => void;
  busy: boolean;
}) {
  const pdf = useQuery({
    queryKey: ["tax-invoice-pdf", invoice?.id],
    queryFn: () => taxInvoiceService.getPdfBlob(invoice!.id),
    enabled: !!invoice,
    staleTime: Infinity, // the invoice is a frozen snapshot — its PDF never changes
  });

  return (
    <Dialog open={!!invoice} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-3 sm:max-w-3xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-2">
            {invoice?.withGst ? "Tax Invoice" : "Invoice"} {invoice?.invoiceNumber}
          </DialogTitle>
          {invoice && (
            <DialogDescription>
              {formatDate(invoice.invoiceDate)} · {formatCurrency(invoice.totalAmount)}
            </DialogDescription>
          )}
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg bg-muted/50 p-2 sm:p-4">
          {pdf.isError ? (
            <div className="py-16 text-center text-sm text-destructive">{getErrorMessage(pdf.error)}</div>
          ) : (
            <PdfViewer blob={pdf.data} loadingLabel="Rendering invoice…" />
          )}
        </div>
        {invoice && (
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => onPrint(invoice)}>
              <Printer className="h-4 w-4" /> Print
            </Button>
            <Button disabled={busy} onClick={() => onDownload(invoice)}>
              <Download className="h-4 w-4" /> Download PDF
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
