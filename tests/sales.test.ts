import test from "node:test";
import assert from "node:assert/strict";
import {
  businessStockInvested, businessStockSummary, businessSummary, customerBalance, itemCost, itemProfit, itemTotal, saleCost, salePaid, saleProfit, saleRemaining, saleStatus, saleTotal,
  validateBusiness, validateCustomer, validateSale, validateSaleItem, validateSalePayment, validateStockPurchase,
  type Sale, type SaleItem, type SaleItemInput, type SalePayment, type StockPurchase, type StockPurchaseInput,
} from "../lib/sales";

const item = (name: string, quantity: number, cost: number, price: number): SaleItem => ({ id: name, name, quantity, cost_price_paisa: cost, sale_price_paisa: price });
const sale = (id: string, items: SaleItem[], date = "2026-11-01"): Sale => ({ id, business_id: "biz", customer_id: "cust", date, payment_method: "Cash", notes: "", created_at: `${date}T12:00:00Z`, items });
const payment = (id: string, saleId: string, amount_paisa: number, date = "2026-11-10"): SalePayment => ({ id, sale_id: saleId, amount_paisa, date, payment_method: "Cash", notes: "", created_at: `${date}T12:00:00Z` });

test("item and sale totals compute revenue, cost and profit for multiple line items", () => {
  const items = [item("Rice", 2, 8000, 10000), item("Oil", 1, 15000, 18000)];
  assert.equal(itemTotal(items[0]), 20000); assert.equal(itemCost(items[0]), 16000); assert.equal(itemProfit(items[0]), 4000);
  assert.equal(saleTotal(items), 38000); assert.equal(saleCost(items), 31000); assert.equal(saleProfit(items), 7000);
});
test("sale items reject bad names, quantities and negative prices", () => {
  validateSaleItem({ name: "Rice", quantity: 1, cost_price_paisa: 0, sale_price_paisa: 100 });
  const bad: Partial<SaleItemInput>[] = [{ name: " " }, { name: "a".repeat(101) }, { quantity: 0 }, { quantity: -1 }, { quantity: 1.5 }, { cost_price_paisa: -1 }, { sale_price_paisa: -1 }];
  for (const invalid of bad) assert.throws(() => validateSaleItem({ name: "Rice", quantity: 1, cost_price_paisa: 100, sale_price_paisa: 200, ...invalid }));
});
test("a sale needs at least one item and a positive total", () => {
  const base = { business_id: "biz", customer_id: "cust", date: "2026-11-01", payment_method: "Cash" as const, notes: "" };
  validateSale({ ...base, items: [item("Rice", 1, 0, 100)] });
  assert.throws(() => validateSale({ ...base, items: [] }), /between 1 and/);
  assert.throws(() => validateSale({ ...base, items: [item("Free", 1, 0, 0)] }), /greater than zero/);
  assert.throws(() => validateSale({ ...base, business_id: "", items: [item("Rice", 1, 0, 100)] }), /business/);
  assert.throws(() => validateSale({ ...base, customer_id: "", items: [item("Rice", 1, 0, 100)] }), /customer/);
});
test("partial and full payments move a sale from open to settled, across several items", () => {
  const record = sale("s1", [item("Rice", 2, 8000, 10000), item("Oil", 1, 15000, 18000)]);
  assert.equal(saleTotal(record.items), 38000);
  const payments = [payment("p1", "s1", 20000)];
  assert.equal(salePaid("s1", payments), 20000);
  assert.equal(saleRemaining(record, payments), 18000);
  assert.equal(saleStatus(record, payments), "open");
  const settled = [...payments, payment("p2", "s1", 18000, "2026-11-15")];
  assert.equal(saleRemaining(record, settled), 0);
  assert.equal(saleStatus(record, settled), "settled");
});
test("payments cannot precede the sale, exceed the remaining amount, or target another sale", () => {
  const record = sale("s1", [item("Rice", 1, 0, 10000)]);
  const paid = [payment("p1", "s1", 9999)];
  validateSalePayment(payment("new", "s1", 1), record, paid);
  assert.throws(() => validateSalePayment(payment("new", "s1", 2), record, paid), /more than/);
  assert.throws(() => validateSalePayment(payment("new", "s1", 1, "2026-10-31"), record, paid), /before/);
  assert.throws(() => validateSalePayment(payment("new", "other", 1), record, paid), /correct sale/);
});
test("business and customer names are validated and summaries aggregate across sales", () => {
  validateBusiness({ name: "Al-Noor Traders", notes: "", archived: false });
  assert.throws(() => validateBusiness({ name: " ", notes: "", archived: false }));
  assert.throws(() => validateBusiness({ name: "a".repeat(101), notes: "", archived: false }));
  validateCustomer({ business_id: "biz", name: "Ali", phone: "", notes: "", archived: false });
  assert.throws(() => validateCustomer({ business_id: "", name: "Ali", phone: "", notes: "", archived: false }));

  const sales = [sale("s1", [item("Rice", 2, 8000, 10000)]), sale("s2", [item("Oil", 1, 15000, 18000)])];
  const payments = [payment("p1", "s1", 20000)];
  const summary = businessSummary("biz", sales, payments);
  assert.equal(summary.revenue, 38000); assert.equal(summary.cost, 31000); assert.equal(summary.profit, 7000);
  assert.equal(summary.outstanding, 18000); assert.equal(summary.count, 2);
  assert.equal(customerBalance("cust", sales, payments), 18000);
});
test("a deleted sale and a deleted payment are excluded from balances and summaries", () => {
  const record = sale("s1", [item("Rice", 1, 0, 10000)]);
  const deletedSale = { ...record, deleted_at: "2026-11-20" };
  assert.equal(businessSummary("biz", [deletedSale], []).count, 0);
  const deletedPayment = { ...payment("p1", "s1", 5000), deleted_at: "2026-11-11" };
  assert.equal(salePaid("s1", [deletedPayment]), 0);
  assert.equal(saleRemaining(record, [deletedPayment]), 10000);
});
test("stock purchases reject bad businesses, dates, amounts and overlong text", () => {
  const base: StockPurchaseInput = { business_id: "biz", account_id: null, date: "2026-11-01", amount_paisa: 50000, supplier: "Karachi Wholesale", notes: "" };
  validateStockPurchase(base);
  assert.throws(() => validateStockPurchase({ ...base, business_id: "" }), /business/);
  assert.throws(() => validateStockPurchase({ ...base, date: "not-a-date" }), /valid date/);
  assert.throws(() => validateStockPurchase({ ...base, amount_paisa: 0 }), /positive amount/);
  assert.throws(() => validateStockPurchase({ ...base, amount_paisa: -1 }), /positive amount/);
  assert.throws(() => validateStockPurchase({ ...base, supplier: "a".repeat(101) }), /Supplier/);
  assert.throws(() => validateStockPurchase({ ...base, notes: "a".repeat(501) }), /Notes/);
});
test("invested capital is totalled per business and a deleted purchase is excluded", () => {
  const purchase = (id: string, businessId: string, amount: number, deleted = false): StockPurchase => ({ id, business_id: businessId, account_id: null, date: "2026-11-02", amount_paisa: amount, supplier: "", notes: "", created_at: "2026-11-02T00:00:00Z", deleted_at: deleted ? "2026-11-05" : null });
  const purchases = [purchase("sp1", "biz", 30000), purchase("sp2", "biz", 20000), purchase("sp3", "other-biz", 99999), purchase("sp4", "biz", 10000, true)];
  assert.equal(businessStockInvested("biz", purchases), 50000);
  assert.equal(businessStockInvested("other-biz", purchases), 99999);
});
test("business stock summary combines sales profit with invested capital and estimates unsold stock", () => {
  const sales = [sale("s1", [item("Rice", 2, 8000, 10000)])];
  const purchase = (id: string, amount: number): StockPurchase => ({ id, business_id: "biz", account_id: null, date: "2026-11-02", amount_paisa: amount, supplier: "", notes: "", created_at: "2026-11-02T00:00:00Z" });
  const summary = businessStockSummary("biz", sales, [], [purchase("sp1", 50000)]);
  assert.equal(summary.revenue, 20000); assert.equal(summary.cost, 16000); assert.equal(summary.profit, 4000);
  assert.equal(summary.invested, 50000); assert.equal(summary.unsold, 34000);
  const overSold = businessStockSummary("biz", sales, [], [purchase("sp1", 10000)]);
  assert.equal(overSold.unsold, 0);
});
