/**
 * Tax rates tab: list, add, edit, switch off/on, remove, validation, permission gating.
 *
 * Run:  cd frontend && npm test -- TaxRates
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { getMock, postMock, patchMock, delMock } = vi.hoisted(() => ({ getMock: vi.fn(), postMock: vi.fn(), patchMock: vi.fn(), delMock: vi.fn() }));
vi.mock("@/services/api-client", () => ({ default: { get: getMock, post: postMock, patch: patchMock, delete: delMock, put: vi.fn() } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { useAuthStore } from "@/store/auth.store";
import TaxesPage from "../page";

const RATES = [
  { id: "r1", name: "GST 18%", percent: "18.000", kind: "sales", account_id: null, is_active: true },
  { id: "r2", name: "Old 5%", percent: "5.000", kind: "sales", account_id: null, is_active: false },
];
let LIST: unknown;

function wire() {
  getMock.mockImplementation(async (url: string) => {
    if (url === "/finance/tax-rates") return { data: { items: LIST } };
    if (url === "/finance/reports/taxes") return { data: { date_from: "", date_to: "", currency: "PKR", sales: { rows: [], taxable: "0.00", tax: "0.00" }, purchases: { rows: [], taxable: "0.00", tax: "0.00" }, net_tax_payable: "0.00" } };
    throw new Error(`unexpected GET ${url}`);
  });
  for (const m of [postMock, patchMock, delMock]) m.mockResolvedValue({ data: {} });
}
function setPerms(perms: string[]) { useAuthStore.setState({ hasPermission: (p: string) => perms.includes(p) } as never); }
async function openRates() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><TaxesPage /></QueryClientProvider>);
  await userEvent.click(await screen.findByRole("tab", { name: "Tax rates" }).catch(() => screen.findByText("Tax rates")));
}

beforeEach(() => {
  vi.clearAllMocks();
  LIST = RATES;
  wire();
  setPerms(["finance.view", "finance.manage"]);
});

describe("Tax rates", () => {
  it("lists every rate with its status, including switched-off ones", async () => {
    await openRates();
    const table = await screen.findByRole("table", { name: "Tax rates" });
    expect(within(table).getByText("GST 18%")).toBeInTheDocument();
    expect(within(table).getByText("18%")).toBeInTheDocument();
    expect(within(table).getByText("Active")).toBeInTheDocument();
    expect(within(table).getByText("Old 5%")).toBeInTheDocument();
    expect(within(table).getByText("Off")).toBeInTheDocument();
  });

  it("adds a rate", async () => {
    await openRates();
    await userEvent.click(await screen.findByRole("button", { name: /Add tax rate/ }));
    const dlg = await screen.findByRole("dialog", { name: "Add tax rate" });
    const save = within(dlg).getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    await userEvent.type(within(dlg).getByLabelText("Name"), "  Sales tax 16%  ");
    await userEvent.type(within(dlg).getByLabelText("Rate (%)"), "16");
    await userEvent.click(save);
    await waitFor(() => expect(postMock).toHaveBeenCalledWith("/finance/tax-rates", { name: "Sales tax 16%", percent: "16" }));
  });

  it("refuses a duplicate name and a rate outside 0-100", async () => {
    await openRates();
    await userEvent.click(await screen.findByRole("button", { name: /Add tax rate/ }));
    const dlg = await screen.findByRole("dialog", { name: "Add tax rate" });
    await userEvent.type(within(dlg).getByLabelText("Name"), "gst 18%");
    await userEvent.type(within(dlg).getByLabelText("Rate (%)"), "150");
    expect(within(dlg).getByText(/already exists/)).toBeInTheDocument();
    expect(within(dlg).getByText(/between 0 and 100/)).toBeInTheDocument();
    expect(within(dlg).getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("edits a rate, keeping its own name allowed", async () => {
    await openRates();
    const row = (await screen.findByText("GST 18%")).closest("tr")!;
    await userEvent.click(within(row).getByRole("button", { name: "Edit" }));
    const dlg = await screen.findByRole("dialog", { name: "Edit tax rate" });
    expect((within(dlg).getByLabelText("Rate (%)") as HTMLInputElement).value).toBe("18");
    const pctInput = within(dlg).getByLabelText("Rate (%)");
    await userEvent.clear(pctInput);
    await userEvent.type(pctInput, "17.5");
    await userEvent.click(within(dlg).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledWith("/finance/tax-rates/r1", { name: "GST 18%", percent: "17.5" }));
  });

  it("switches a rate off and another on", async () => {
    await openRates();
    const on = (await screen.findByText("GST 18%")).closest("tr")!;
    await userEvent.click(within(on).getByRole("button", { name: "Switch off" }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledWith("/finance/tax-rates/r1", { is_active: false }));
    const off = screen.getByText("Old 5%").closest("tr")!;
    await userEvent.click(within(off).getByRole("button", { name: "Switch on" }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledWith("/finance/tax-rates/r2", { is_active: true }));
  });

  it("asks before removing", async () => {
    await openRates();
    const row = (await screen.findByText("Old 5%")).closest("tr")!;
    await userEvent.click(within(row).getByRole("button", { name: "Remove" }));
    expect(delMock).not.toHaveBeenCalled();
    const dlg = await screen.findByRole("dialog", { name: "Remove this tax rate?" });
    await userEvent.click(within(dlg).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(delMock).toHaveBeenCalledWith("/finance/tax-rates/r2"));
  });

  it("an empty list explains what to do", async () => {
    LIST = [];
    wire();
    await openRates();
    expect(await screen.findByText("No tax rates yet")).toBeInTheDocument();
  });

  it("without finance.manage the list is read-only", async () => {
    setPerms(["finance.view"]);
    await openRates();
    await screen.findByText("GST 18%");
    expect(screen.queryByRole("button", { name: /Add tax rate/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
  });
});
