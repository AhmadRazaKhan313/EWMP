import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import apiClient from "./api-client";
import { apiErrorMessage } from "./payroll.service";

export interface ExchangeRate { id: string; currency: string; on_date: string; rate: string }
const key = ["finance", "exchange-rates"] as const;

export const useExchangeRates = () => useQuery({
  queryKey: key, queryFn: async () => (await apiClient.get<{ items: ExchangeRate[] }>("/finance/exchange-rates")).data.items,
});

/** The rate the server would use: the newest one for this currency dated on or before `date`. */
export function rateOn(rates: ExchangeRate[] | undefined, currency: string, date: string): ExchangeRate | null {
  const cur = currency.toUpperCase();
  let best: ExchangeRate | null = null;
  for (const r of rates ?? []) {
    if (r.currency.toUpperCase() === cur && r.on_date <= date && (!best || r.on_date > best.on_date)) best = r;
  }
  return best;
}

export function useSetRate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { currency: string; on_date: string; rate: string }) => apiClient.put("/finance/exchange-rates", v).then((r) => r.data),
    onSuccess: () => { toast.success("Exchange rate saved"); void qc.invalidateQueries({ queryKey: key }); },
    onError: (e: unknown) => toast.error(apiErrorMessage(e, "Could not save the exchange rate")),
  });
}
