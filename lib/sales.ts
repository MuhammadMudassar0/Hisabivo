import { paymentMethods, validDate, type PaymentMethod } from "./ledger";

export type Business = { id: string; user_id?: string; name: string; notes: string; archived: boolean; created_at: string };
export type BusinessInput = Omit<Business, "id" | "user_id" | "created_at">;

export type Customer = { id: string; user_id?: string; business_id: string; name: string; phone: string; notes: string; archived: boolean; created_at: string };
export type CustomerInput = Omit<Customer, "id" | "user_id" | "created_at">;

export type SaleItem = { id: string; name: string; quantity: number; cost_price_paisa: number; sale_price_paisa: number };
export type SaleItemInput = Omit<SaleItem, "id">;

export type Sale = { id: string; user_id?: string; deleted_at?: string | null; business_id: string; customer_id: string; date: string; payment_method: PaymentMethod; notes: string; created_at: string; items: SaleItem[] };
export type SaleInput = { business_id: string; customer_id: string; date: string; payment_method: PaymentMethod; notes: string; items: SaleItemInput[] };

export type SalePayment = { id: string; user_id?: string; deleted_at?: string | null; sale_id: string; account_id?: string | null; amount_paisa: number; date: string; payment_method: PaymentMethod; notes: string; created_at: string };
export type SalePaymentInput = Omit<SalePayment, "id" | "user_id" | "created_at" | "deleted_at">;

export type StockPurchase = { id: string; user_id?: string; deleted_at?: string | null; business_id: string; account_id?: string | null; date: string; amount_paisa: number; supplier: string; notes: string; created_at: string };
export type StockPurchaseInput = Omit<StockPurchase, "id" | "user_id" | "created_at" | "deleted_at">;

const maxPaisa = 99_999_999_999;
const maxQuantity = 1_000_000;
export const maxSaleItems = 100;

export function validateBusiness(input: BusinessInput) {
  if (typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 100) throw new Error("Enter a business name with 1–100 characters.");
  if (typeof input.notes !== "string" || input.notes.length > 500) throw new Error("Notes must be 500 characters or fewer.");
  if (typeof input.archived !== "boolean") throw new Error("Choose a valid business status.");
}
export function validateCustomer(input: CustomerInput) {
  if (typeof input.business_id !== "string" || !input.business_id) throw new Error("Choose a business for this customer.");
  if (typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 100) throw new Error("Enter a customer name with 1–100 characters.");
  if (typeof input.phone !== "string" || input.phone.length > 30) throw new Error("Enter a phone number with 30 characters or fewer.");
  if (typeof input.notes !== "string" || input.notes.length > 500) throw new Error("Notes must be 500 characters or fewer.");
  if (typeof input.archived !== "boolean") throw new Error("Choose a valid customer status.");
}
export function validateSaleItem(item: SaleItemInput) {
  if (typeof item.name !== "string" || !item.name.trim() || item.name.trim().length > 100) throw new Error("Enter an item name with 1–100 characters.");
  if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0 || item.quantity > maxQuantity) throw new Error("Enter a quantity of at least 1.");
  if (!Number.isSafeInteger(item.cost_price_paisa) || item.cost_price_paisa < 0 || item.cost_price_paisa > maxPaisa) throw new Error("Enter a valid cost price.");
  if (!Number.isSafeInteger(item.sale_price_paisa) || item.sale_price_paisa < 0 || item.sale_price_paisa > maxPaisa) throw new Error("Enter a valid sale price.");
}
export function itemTotal(item: { quantity: number; sale_price_paisa: number }) { return item.quantity * item.sale_price_paisa; }
export function itemCost(item: { quantity: number; cost_price_paisa: number }) { return item.quantity * item.cost_price_paisa; }
export function itemProfit(item: { quantity: number; cost_price_paisa: number; sale_price_paisa: number }) { return itemTotal(item) - itemCost(item); }
export function saleTotal(items: { quantity: number; sale_price_paisa: number }[]) { return items.reduce((sum, item) => sum + itemTotal(item), 0); }
export function saleCost(items: { quantity: number; cost_price_paisa: number }[]) { return items.reduce((sum, item) => sum + itemCost(item), 0); }
export function saleProfit(items: { quantity: number; cost_price_paisa: number; sale_price_paisa: number }[]) { return saleTotal(items) - saleCost(items); }
export function validateSale(input: SaleInput) {
  if (typeof input.business_id !== "string" || !input.business_id) throw new Error("Choose a business for this sale.");
  if (typeof input.customer_id !== "string" || !input.customer_id) throw new Error("Choose a customer for this sale.");
  if (!validDate(input.date)) throw new Error("Choose a valid date from 1900 onward.");
  if (!paymentMethods.includes(input.payment_method)) throw new Error("Choose a payment method.");
  if (typeof input.notes !== "string" || input.notes.length > 500) throw new Error("Notes must be 500 characters or fewer.");
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > maxSaleItems) throw new Error(`Add between 1 and ${maxSaleItems} items.`);
  input.items.forEach(validateSaleItem);
  const total = saleTotal(input.items);
  if (total <= 0) throw new Error("The sale total must be greater than zero.");
  if (total > maxPaisa) throw new Error("The sale total is too large.");
}
export function salePaid(saleId: string, payments: SalePayment[]) {
  return payments.filter(p => p.sale_id === saleId && !p.deleted_at).reduce((sum, p) => sum + p.amount_paisa, 0);
}
export function saleRemaining(sale: Sale, payments: SalePayment[]) {
  return Math.max(0, saleTotal(sale.items) - salePaid(sale.id, payments));
}
export function validateSalePayment(input: SalePaymentInput, sale: Sale, payments: SalePayment[]) {
  if (!Number.isSafeInteger(input.amount_paisa) || input.amount_paisa <= 0 || input.amount_paisa > maxPaisa) throw new Error("Enter a positive amount up to Rs 999,999,999.99.");
  if (!validDate(input.date)) throw new Error("Choose a valid date from 1900 onward.");
  if (!paymentMethods.includes(input.payment_method)) throw new Error("Choose a payment method.");
  if (typeof input.notes !== "string" || input.notes.length > 500) throw new Error("Notes must be 500 characters or fewer.");
  if (!input.sale_id || input.sale_id !== sale.id) throw new Error("Choose the correct sale for this payment.");
  if (input.date < sale.date) throw new Error("A payment cannot be dated before the sale.");
  if (input.amount_paisa > saleRemaining(sale, payments)) throw new Error("This payment is more than the remaining amount owed.");
}
export function saleStatus(sale: Sale, payments: SalePayment[]): "settled" | "open" {
  return saleRemaining(sale, payments) === 0 ? "settled" : "open";
}
export function customerBalance(customerId: string, sales: Sale[], payments: SalePayment[]) {
  return sales.filter(sale => !sale.deleted_at && sale.customer_id === customerId).reduce((sum, sale) => sum + saleRemaining(sale, payments), 0);
}
export function businessSummary(businessId: string, sales: Sale[], payments: SalePayment[]) {
  const active = sales.filter(sale => !sale.deleted_at && sale.business_id === businessId);
  return active.reduce((summary, sale) => {
    summary.revenue += saleTotal(sale.items);
    summary.cost += saleCost(sale.items);
    summary.profit += saleProfit(sale.items);
    summary.outstanding += saleRemaining(sale, payments);
    return summary;
  }, { revenue: 0, cost: 0, profit: 0, outstanding: 0, count: active.length });
}
export function newSaleItem(): SaleItemInput { return { name: "", quantity: 1, cost_price_paisa: 0, sale_price_paisa: 0 }; }

export function validateStockPurchase(input: StockPurchaseInput) {
  if (typeof input.business_id !== "string" || !input.business_id) throw new Error("Choose a business for this stock purchase.");
  if (!validDate(input.date)) throw new Error("Choose a valid date from 1900 onward.");
  if (!Number.isSafeInteger(input.amount_paisa) || input.amount_paisa <= 0 || input.amount_paisa > maxPaisa) throw new Error("Enter a positive amount up to Rs 999,999,999.99.");
  if (typeof input.supplier !== "string" || input.supplier.length > 100) throw new Error("Supplier must be 100 characters or fewer.");
  if (typeof input.notes !== "string" || input.notes.length > 500) throw new Error("Notes must be 500 characters or fewer.");
}
/** Cash actually paid out for stock, regardless of how much of it has sold yet. */
export function businessStockInvested(businessId: string, purchases: StockPurchase[]) {
  return purchases.filter(p => !p.deleted_at && p.business_id === businessId).reduce((sum, p) => sum + p.amount_paisa, 0);
}
/** Invested capital alongside revenue/cost/profit from sales, plus a rough estimate of unsold stock (invested minus cost of goods already sold). */
export function businessStockSummary(businessId: string, sales: Sale[], payments: SalePayment[], purchases: StockPurchase[]) {
  const summary = businessSummary(businessId, sales, payments);
  const invested = businessStockInvested(businessId, purchases);
  return { ...summary, invested, unsold: Math.max(0, invested - summary.cost) };
}
