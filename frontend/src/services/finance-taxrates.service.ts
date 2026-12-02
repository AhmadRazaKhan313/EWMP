import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import apiClient from "./api-client";
import { apiErrorMessage } from "./payroll.service";
import { salesKeys, type TaxRate } from "./finance-sales.service";

export type { TaxRate };
const key = ["finance", "tax-rates", "all"] as const;

/** Every rate, switched-off ones included (the invoice and bill dropdowns only show active ones). */
export const useAllTaxRates = () => useQuery({
  queryKey: key, queryFn: async () => (await apiClient.get<{ items: TaxRate[] }>("/finance/tax-rates")).data.items,
});

function mut<TVars>(fn: (v: TVars) => Promise<unknown>, ok: string, fail: string) {
  return () => {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: fn,
      onSuccess: () => {
        toast.success(ok);
        void qc.invalidateQueries({ queryKey: key });
        void qc.invalidateQueries({ queryKey: salesKeys.taxes() }); // the dropdowns on invoices, quotes and bills
        void qc.invalidateQueries({ queryKey: ["finance", "taxes"] }); // the tax report
      },
      onError: (e: unknown) => toast.error(apiErrorMessage(e, fail)),
    });
  };
}

export const useCreateTaxRate = mut((v: { name: string; percent: string }) => apiClient.post("/finance/tax-rates", v), "Tax rate added", "Could not add the tax rate");
export const useUpdateTaxRate = mut((v: { id: string; name?: string; percent?: string; is_active?: boolean }) => {
  const { id, ...body } = v;
  return apiClient.patch(`/finance/tax-rates/${id}`, body);
}, "Tax rate updated", "Could not update the tax rate");
export const useDeleteTaxRate = mut((id: string) => apiClient.delete(`/finance/tax-rates/${id}`), "Tax rate removed", "Could not remove the tax rate");
