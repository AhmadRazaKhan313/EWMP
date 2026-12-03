/**
 * New invoice in a foreign currency: Save is held back until a rate is typed or saved, with a clear reason.
 *
 * Run:  cd frontend && npm test -- InvoiceRate
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { getMock, postMock } = vi.hoisted(() => ({ getMock: vi.fn(), postMock: vi.fn() }));
vi.mock("@/services/api-client", () => ({ default: { get: getMock, post: postMock } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { InvoiceDialog } from "../InvoiceDialog";

let rates: Array<{ id: string; currency: string; on_date: string; rate: string }> = [];

beforeEach(() => {
  vi.clearAllMocks();
  rates = [];
  getMock.mockImplementation(async (url: string) => {
    if (url === "/finance/customers") return { data: { items: [{ id: "c1", name: "Acme", currency: null, payment_terms_days: 14, is_active: true }] } };
    if (url === "/finance/tax-rates") return { data: { items: [] } };
    if (url === "/finance/exchange-rates") return { data: { items: rates } };
    return { data: { items: [] } };
  });
  postMock.mockResolvedValue({ data: {} });
});

async function fill(user: ReturnType<typeof userEvent.setup>, currency: string) {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><InvoiceDialog baseCurrency="USD" onClose={() => undefined} /></QueryClientProvider>);
  await screen.findByRole("option", { name: "Acme" });
  await user.selectOptions(screen.getByLabelText("Customer"), "c1");
  await user.type(screen.getByLabelText("Description 1"), "Work");
  await user.type(screen.getByLabelText("Price 1"), "100");
  await user.type(screen.getByLabelText("Currency"), currency);
}

describe("Invoice exchange rate guard", () => {
  it("disables Save and explains when no rate exists", async () => {
    const user = userEvent.setup();
    await fill(user, "PKR");
    expect(await screen.findByText(/No saved rate for PKR/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save & send" })).toBeDisabled();
  });

  it("enables Save once a rate is typed", async () => {
    const user = userEvent.setup();
    await fill(user, "PKR");
    await user.type(screen.getByLabelText(/Exchange rate/), "0.0036");
    expect(screen.getByRole("button", { name: "Save & send" })).toBeEnabled();
  });

  it("uses a saved rate and says so", async () => {
    rates = [{ id: "1", currency: "PKR", on_date: "2000-01-01", rate: "0.00357" }];
    const user = userEvent.setup();
    await fill(user, "PKR");
    expect(await screen.findByText(/Saved rate: 1 PKR = 0.00357 USD/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save & send" })).toBeEnabled();
  });

  it("flags a non-numeric rate", async () => {
    const user = userEvent.setup();
    await fill(user, "PKR");
    await user.type(screen.getByLabelText(/Exchange rate/), "USD");
    expect(screen.getByRole("alert")).toHaveTextContent(/Type a number/);
    expect(screen.getByRole("button", { name: "Save & send" })).toBeDisabled();
  });

  it("needs no rate in the base currency", async () => {
    const user = userEvent.setup();
    await fill(user, "usd");
    expect(screen.getByRole("button", { name: "Save & send" })).toBeEnabled();
  });
});
