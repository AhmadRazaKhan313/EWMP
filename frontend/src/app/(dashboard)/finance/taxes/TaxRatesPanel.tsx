"use client";

import { useState } from "react";
import { Percent, Plus } from "lucide-react";
import { Button, Card, EmptyState, Skeleton } from "@/components/atoms";
import { cn } from "@/utils/cn";
import {
  useAllTaxRates, useCreateTaxRate, useDeleteTaxRate, useUpdateTaxRate, type TaxRate,
} from "@/services/finance-taxrates.service";
import { Modal, inp } from "../sales/CustomerDialog";

const th = "px-3 py-2 text-left text-xs font-semibold text-[hsl(var(--foreground-muted))]";
const td = "px-3 py-2 text-sm";
const pct = (v: string) => `${parseFloat(v)}%`;

function RateDialog({ rate, rates, onClose }: { rate: TaxRate | null; rates: TaxRate[]; onClose: () => void }) {
  const create = useCreateTaxRate();
  const update = useUpdateTaxRate();
  const [name, setName] = useState(rate?.name ?? "");
  const [percent, setPercent] = useState(rate ? String(parseFloat(rate.percent)) : "");
  const n = Number(percent);
  const percentOk = percent.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 100;
  const dup = rates.some((r) => r.id !== rate?.id && r.name.trim().toLowerCase() === name.trim().toLowerCase());
  const ready = name.trim() !== "" && percentOk && !dup;
  const busy = create.isPending || update.isPending;

  function save() {
    const body = { name: name.trim(), percent: percent.trim() };
    if (rate) update.mutate({ id: rate.id, ...body }, { onSuccess: onClose });
    else create.mutate(body, { onSuccess: onClose });
  }

  return (
    <Modal title={rate ? "Edit tax rate" : "Add tax rate"} onClose={onClose} footer={<>
      <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
      <Button size="sm" disabled={!ready || busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button>
    </>}>
      <div>
        <label htmlFor="tr-name" className="mb-1 block text-xs font-medium">Name</label>
        <input id="tr-name" className={inp} value={name} maxLength={100} placeholder="e.g. GST 18%" onChange={(e) => setName(e.target.value)} />
        {dup && <p role="alert" className="mt-1 text-xs text-red-600">A tax rate with this name already exists.</p>}
      </div>
      <div>
        <label htmlFor="tr-percent" className="mb-1 block text-xs font-medium">Rate (%)</label>
        <input id="tr-percent" type="number" step="0.001" min="0" max="100" className={inp} value={percent} onChange={(e) => setPercent(e.target.value)} />
        {percent.trim() !== "" && !percentOk && <p role="alert" className="mt-1 text-xs text-red-600">Enter a rate between 0 and 100.</p>}
      </div>
      {rate && <p className="text-xs text-[hsl(var(--foreground-muted))]">Invoices and bills already sent keep the tax they were issued with. A new rate applies to documents you create from now on.</p>}
    </Modal>
  );
}

export function TaxRatesPanel({ canManage }: { canManage: boolean }) {
  const rates = useAllTaxRates();
  const update = useUpdateTaxRate();
  const remove = useDeleteTaxRate();
  const [editing, setEditing] = useState<TaxRate | "new" | null>(null);
  const [removing, setRemoving] = useState<TaxRate | null>(null);
  const list = rates.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-[hsl(var(--foreground-muted))]">
          Rates you can pick on invoices, quotes and bills. Switching a rate off hides it from those lists without touching old documents.
        </p>
        {canManage && <Button icon={<Plus size={15} />} onClick={() => setEditing("new")}>Add tax rate</Button>}
      </div>

      {rates.isLoading ? <Skeleton className="h-32" /> : rates.isError ? (
        <p role="alert" className="text-sm text-red-600">Could not load the tax rates.</p>
      ) : list.length === 0 ? (
        <EmptyState icon={Percent} title="No tax rates yet" description="Add your first rate, for example GST 18%, and it will show up when you create an invoice or bill." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full" aria-label="Tax rates">
            <thead><tr><th className={th}>Name</th><th className={cn(th, "text-right")}>Rate</th><th className={th}>Status</th><th className={th} /></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="border-t border-[hsl(var(--border))]">
                  <td className={td}>{r.name}</td>
                  <td className={cn(td, "text-right tabular-nums")}>{pct(r.percent)}</td>
                  <td className={td}>{r.is_active ? <span className="text-green-700">Active</span> : <span className="text-[hsl(var(--foreground-muted))]">Off</span>}</td>
                  <td className={td}>
                    {canManage && (
                      <div className="flex justify-end gap-1">
                        <Button variant="outline" size="sm" onClick={() => setEditing(r)}>Edit</Button>
                        <Button variant="outline" size="sm" disabled={update.isPending} onClick={() => update.mutate({ id: r.id, is_active: !r.is_active })}>
                          {r.is_active ? "Switch off" : "Switch on"}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setRemoving(r)}>Remove</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {editing && <RateDialog rate={editing === "new" ? null : editing} rates={list} onClose={() => setEditing(null)} />}
      {removing && (
        <Modal title="Remove this tax rate?" onClose={() => setRemoving(null)} footer={<>
          <Button variant="outline" size="sm" onClick={() => setRemoving(null)}>Cancel</Button>
          <Button size="sm" disabled={remove.isPending} onClick={() => remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })}>Remove</Button>
        </>}>
          <p className="text-sm"><strong>{removing.name}</strong> will disappear from the lists. Invoices and bills that already used it keep their tax. To hide it for now and keep it, use Switch off instead.</p>
        </Modal>
      )}
    </div>
  );
}
