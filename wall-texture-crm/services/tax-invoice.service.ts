import { apiClient } from "@/lib/api-client";
import type { ApiSuccessResponse } from "@/types/api";
import type { PartyAddress, TaxInvoice } from "@/types/entities";

export interface GenerateTaxInvoiceInput {
  withGst: boolean;
  /** YYYY-MM-DD */
  invoiceDate: string;
  billTo?: PartyAddress;
  /** Omit when the site is the same as Bill to. */
  shipTo?: PartyAddress;
}

export const taxInvoiceService = {
  async generate(quotationId: string, input: GenerateTaxInvoiceInput) {
    const res = await apiClient.post<ApiSuccessResponse<TaxInvoice>>(
      `/quotations/${quotationId}/tax-invoices`,
      input,
    );
    return res.data.data;
  },

  async listForQuotation(quotationId: string) {
    const res = await apiClient.get<ApiSuccessResponse<TaxInvoice[]>>(
      `/quotations/${quotationId}/tax-invoices`,
    );
    return res.data.data;
  },

  async remove(id: string) {
    const res = await apiClient.delete<ApiSuccessResponse<{ message: string }>>(
      `/tax-invoices/${id}`,
    );
    return res.data.data;
  },

  async getPdfBlob(id: string) {
    const res = await apiClient.get(`/tax-invoices/${id}/pdf`, {
      responseType: "blob",
    });
    return res.data as Blob;
  },
};
