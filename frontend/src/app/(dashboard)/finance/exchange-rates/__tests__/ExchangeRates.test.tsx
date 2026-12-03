/**
 * Exchange rates page: list, add-rate validation + payload, permission gating.
 *
 * Run:  cd frontend && npm test -- ExchangeRates
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { getMock, putMock } = vi.hoisted(() => ({ getMock: vi.fn(), putMock: vi.fn() }));
vi.mock("@/services/api-client", () => ({ default: { get: getMock, put: putMock } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { useAuthStore } from "@/store/auth.store";
import Page from "../page";

const RATES = [
  { id: "1", currency: "PKR", on_date: "2026-11-01", rate: "0.00357000" },
  { id: "2", currency: "EUR", on_date: "2026-10-01", rate: "1.08" },
];

function wire(items = RATES) {
  getMock.mockImplementation(async (url: string) => {
    if (url === "/finance/exchange-rates") return { data: { items } };
    if (url.includes("summary")) return { data: { currency: "USD" } };
    return { data: {} };
  });
  putMock.mockResolvedValue({ data: {} });
}
function setPerms(perms: string[]) {
  useAuthStore.setState({ hasPermission: (p: string) => perms.includes(p) } as never);
}
const renderPage = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Exchange rates page", () => {
  beforeEach(() => { vi.clearAllMocks(); wire(); setPerms(["finance.view", "finance.manage"]); });

  it("lists saved rates in plain words", async () => {
    renderPage();
    expect(await screen.findByText("1 PKR = 0.00357 USD")).toBeInTheDocument();
    expect(screen.getByText("1 EUR = 1.08 USD")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    wire([]);
    renderPage();
    expect(await screen.findByText("No exchange rates yet")).toBeInTheDocument();
  });

  it("hides Add rate without finance.manage", async () => {
    setPerms(["finance.view"]);
    renderPage();
    await screen.findByText("1 PKR = 0.00357 USD");
    expect(screen.queryByRole("button", { name: /add rate/i })).toBeNull();
  });

  it("blocks bad input and saves a valid rate", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: /add rate/i }));
    const save = screen.getByRole("button", { name: "Save rate" });
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText("Currency"), "pkr");
    await user.type(screen.getByLabelText(/^Rate/), "USD");
    expect(screen.getByRole("alert")).toHaveTextContent(/number above 0/i);
    expect(save).toBeDisabled();
    await user.clear(screen.getByLabelText(/^Rate/));
    await user.type(screen.getByLabelText(/^Rate/), "0.0036");
    expect(save).toBeEnabled();
    await user.click(save);
    await waitFor(() => expect(putMock).toHaveBeenCalledWith("/finance/exchange-rates", expect.objectContaining({ currency: "PKR", rate: "0.0036" })));
  });

  it("rejects the base currency", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: /add rate/i }));
    await user.type(screen.getByLabelText("Currency"), "usd");
    await user.type(screen.getByLabelText(/^Rate/), "1");
    expect(screen.getByRole("alert")).toHaveTextContent(/base currency/i);
    expect(screen.getByRole("button", { name: "Save rate" })).toBeDisabled();
  });
});
