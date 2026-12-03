"use client";

import { useState } from "react";
import { Coins, Plus } from "lucide-react";
import { Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/atoms";
import { useAuthStore } from "@/store/auth.store";
import { useFinSummary } from "@/services/finance.service";
import { useExchangeRates, useSetRate } from "@/services/finance-rates.service";
import { Modal, inp } from "../sales/CustomerDialog";

const th = "px-3 py-2 text-left text-xs font-semibold text-[hsl(var(--foreground-muted))]";
const td = "px-3 py-2 text-sm";
const today = () => new Date().toISOString().slice(0, 10);

function RateDialog({ base, initial, onClose }: { base: string; initial?: { currency: string; rate: string }; onClose: () => void }) {
  const set = useSetRate();
  const [currency, setCurrency] = useState(initial?.currency ?? "");
  const [date, setDate] = useState(today());
  const [rate, setRate] = useState(initial?.rate ?? "");
  const cur = currency.trim().toUpperCase();
  const curOk = /^[A-Z]{3}$/.test(cur) && cur !== base.toUpperCase();
  const rateOk = /^\d*\.?\d+$/.test(rate.trim()) && parseFloat(rate) > 0;
  const ready = curOk && rateOk && date !== "";

  function save() {
    set.mutate({ currency: cur, on_date: date, rate: rate.trim() }, { onSuccess: onClose });
  }

  return (
    <Modal title="Add exchange rate" onClose={onClose} footer={<>
      <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
      <Button size="sm" disabled={!ready || set.isPending} onClick={save}>{set.isPending ? "Saving…" : "Save rate"}</Button>
    </>}>
      <div>
        <label htmlFor="fx-cur" className="mb-1 block text-xs font-medium">Currency</label>
        <input id="fx-cur" maxLength={3} className={inp} placeholder="e.g. PKR" value={currency} onChange={(e) => setCurrency(e.target.value)} />
        {cur === base.toUpperCase() && <p role="alert" className="mt-1 text-xs text-red-600">{base} is your base currency, it needs no rate.</p>}
      </div>
      <div>
        <label htmlFor="fx-date" className="mb-1 block text-xs font-medium">Applies from</label>
        <input id="fx-date" type="date" className={inp} value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <div>
        <label htmlFor="fx-rate" className="mb-1 block text-xs font-medium">Rate: how many {base} is 1 {cur || "unit"} worth?</label>
        <input id="fx-rate" inputMode="decimal" className={inp} placeholder="0.00357" value={rate} onChange={(e) => setRate(e.target.value)} />
        {rate.trim() !== "" && !rateOk && <p role="alert" className="mt-1 text-xs text-red-600">Type a number above 0, for example 0.00357.</p>}
        {rateOk && curOk && <p className="mt-1 text-xs text-[hsl(var(--foreground-muted))]">1 {cur} = {parseFloat(rate)} {base}</p>}
      </div>
    </Modal>
  );
}

export default function ExchangeRatesPage() {
  const canManage = useAuthStore((s) => s.hasPermission("finance.manage"));
  const base = useFinSummary().data?.currency ?? "USD";
  const rates = useExchangeRates();
  const [adding, setAdding] = useState(false);
  const list = [...(rates.data ?? [])].sort((a, b) => a.currency.localeCompare(b.currency) || b.on_date.localeCompare(a.on_date));

  return (
    <div className="space-y-6">
      <PageHeader title="Exchange rates" action={canManage ? <Button icon={<Plus size={15} />} onClick={() => setAdding(true)}>Add rate</Button> : undefined} />
      <p className="max-w-2xl text-sm text-[hsl(var(--foreground-muted))]">
        Your books are kept in <strong>{base}</strong>. When an invoice or bill is in another currency, the newest rate dated on or before the document date is used to convert it. Add a rate here once and leave the rate box blank on documents.
      </p>
      {rates.isLoading ? <Skeleton className="h-32" /> : rates.isError ? (
        <p role="alert" className="text-sm text-red-600">Could not load the exchange rates.</p>
      ) : list.length === 0 ? (
        <EmptyState icon={Coins} title="No exchange rates yet" description={`Add a rate such as 1 PKR = 0.00357 ${base} before you issue an invoice or bill in another currency.`} />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full" aria-label="Exchange rates">
            <thead><tr><th className={th}>Currency</th><th className={th}>From date</th><th className={th}>Rate</th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="border-t border-[hsl(var(--border))]">
                  <td className={td}>{r.currency}</td>
                  <td className={td}>{r.on_date}</td>
                  <td className={`${td} tabular-nums`}>1 {r.currency} = {parseFloat(r.rate)} {base}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {adding && <RateDialog base={base} onClose={() => setAdding(false)} />}
    </div>
  );
}
