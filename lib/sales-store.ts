import { supabase } from "./supabase";
import { validateBusiness, validateCustomer, validateSale, validateStockPurchase, type Business, type BusinessInput, type Customer, type CustomerInput, type Sale, type SaleInput, type SaleItem, type SalePayment, type SalePaymentInput, type StockPurchase, type StockPurchaseInput } from "./sales";

type TableName = "ledger_businesses" | "ledger_customers" | "ledger_sales" | "ledger_sale_items" | "ledger_sale_payments" | "ledger_stock_purchases";
async function allRows<T>(table: TableName, userId: string): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase().from(table).select("*").eq("user_id", userId).order("id").range(offset, offset + 999);
    if (error) throw error;
    rows.push(...(data as (T & { deleted_at?: string | null })[]).filter(row => !row.deleted_at));
    if (data.length < 1000) return rows;
  }
}
export async function fetchSales(userId: string): Promise<{ businesses: Business[]; customers: Customer[]; sales: Sale[]; payments: SalePayment[]; purchases: StockPurchase[] }> {
  const [businesses, customers, saleRows, items, payments, purchases] = await Promise.all([
    allRows<Business>("ledger_businesses", userId),
    allRows<Customer>("ledger_customers", userId),
    allRows<Omit<Sale, "items">>("ledger_sales", userId),
    allRows<SaleItem & { sale_id: string }>("ledger_sale_items", userId),
    allRows<SalePayment>("ledger_sale_payments", userId),
    allRows<StockPurchase>("ledger_stock_purchases", userId),
  ]);
  const itemsBySale = new Map<string, SaleItem[]>();
  for (const item of items) { const list = itemsBySale.get(item.sale_id) || []; list.push(item); itemsBySale.set(item.sale_id, list); }
  const sales: Sale[] = saleRows.map(row => ({ ...row, items: itemsBySale.get(row.id) || [] }));
  return { businesses, customers, sales, payments, purchases };
}
export async function saveBusiness(userId: string, input: BusinessInput, id?: string): Promise<Business> {
  validateBusiness(input);
  const values = { name: input.name.trim(), notes: input.notes.trim(), archived: input.archived };
  const query = id ? supabase().from("ledger_businesses").update(values).eq("id", id).eq("user_id", userId) : supabase().from("ledger_businesses").insert({ ...values, user_id: userId });
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data as Business;
}
export async function saveCustomer(userId: string, input: CustomerInput, id?: string): Promise<Customer> {
  validateCustomer(input);
  const values = { business_id: input.business_id, name: input.name.trim(), phone: input.phone.trim(), notes: input.notes.trim(), archived: input.archived };
  const query = id ? supabase().from("ledger_customers").update(values).eq("id", id).eq("user_id", userId) : supabase().from("ledger_customers").insert({ ...values, user_id: userId });
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data as Customer;
}
export async function saveSale(userId: string, input: SaleInput, id?: string): Promise<Sale> {
  validateSale(input);
  const { data, error } = await supabase().rpc("ledger_save_sale", {
    p_id: id || null, p_business: input.business_id, p_customer: input.customer_id, p_date: input.date,
    p_payment_method: input.payment_method, p_notes: input.notes.trim(),
    p_items: input.items.map(item => ({ name: item.name.trim(), quantity: item.quantity, cost_price_paisa: item.cost_price_paisa, sale_price_paisa: item.sale_price_paisa })),
  });
  if (error) throw error;
  return data as Sale;
}
export async function deleteSale(userId: string, id: string) {
  const { error } = await supabase().rpc("ledger_delete_sale", { p_id: id });
  if (error) throw error;
}
export async function saveSalePayment(userId: string, input: SalePaymentInput): Promise<SalePayment> {
  const { data, error } = await supabase().from("ledger_sale_payments").insert({ user_id: userId, sale_id: input.sale_id, account_id: input.account_id || null, amount_paisa: input.amount_paisa, date: input.date, payment_method: input.payment_method, notes: input.notes.trim() }).select().single();
  if (error) throw error;
  return data as SalePayment;
}
export async function deleteSalePayment(userId: string, id: string) {
  const { data, error } = await supabase().from("ledger_sale_payments").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("user_id", userId).select("id").single();
  if (error || !data) throw error || new Error("This payment could not be deleted. Refresh and try again.");
}
export async function saveStockPurchase(userId: string, input: StockPurchaseInput): Promise<StockPurchase> {
  validateStockPurchase(input);
  const { data, error } = await supabase().from("ledger_stock_purchases").insert({ user_id: userId, business_id: input.business_id, account_id: input.account_id || null, amount_paisa: input.amount_paisa, date: input.date, supplier: input.supplier.trim(), notes: input.notes.trim() }).select().single();
  if (error) throw error;
  return data as StockPurchase;
}
export async function deleteStockPurchase(userId: string, id: string) {
  const { data, error } = await supabase().from("ledger_stock_purchases").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("user_id", userId).select("id").single();
  if (error || !data) throw error || new Error("This stock purchase could not be deleted. Refresh and try again.");
}
