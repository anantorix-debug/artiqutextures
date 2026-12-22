"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { taxInvoiceService, type GenerateTaxInvoiceInput } from "@/services/tax-invoice.service";
import { getErrorMessage } from "@/lib/api-client";
import { downloadBlob, printBlob } from "@/lib/download";

export function useTaxInvoices(quotationId: string | undefined) {
  return useQuery({
    queryKey: ["tax-invoices", quotationId],
    queryFn: () => taxInvoiceService.listForQuotation(quotationId as string),
    enabled: !!quotationId,
  });
}

export function useTaxInvoiceMutations(quotationId: string) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["tax-invoices", quotationId] });

  const generate = useMutation({
    mutationFn: (input: GenerateTaxInvoiceInput) => taxInvoiceService.generate(quotationId, input),
    onSuccess: (data) => {
      invalidate();
      toast.success(`Generated ${data.withGst ? "Tax Invoice" : "Invoice"} ${data.invoiceNumber}`);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => taxInvoiceService.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success("Invoice deleted");
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const download = useMutation({
    mutationFn: async ({ id, invoiceNumber }: { id: string; invoiceNumber: string }) => {
      const blob = await taxInvoiceService.getPdfBlob(id);
      downloadBlob(blob, `${invoiceNumber.replace(/[^A-Za-z0-9-]/g, "_")}.pdf`);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const print = useMutation({
    mutationFn: async (id: string) => printBlob(await taxInvoiceService.getPdfBlob(id)),
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  return { generate, remove, download, print };
}
