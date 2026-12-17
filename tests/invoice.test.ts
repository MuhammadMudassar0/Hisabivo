import test from "node:test";
import assert from "node:assert/strict";
import { buildInvoiceMessage, normalizeWhatsappPhone, whatsappShareUrl } from "../lib/invoice";
import { money } from "../lib/ledger";
import type { Business, Customer, Sale, SalePayment } from "../lib/sales";

const business: Business = { id: "biz", name: "Al-Noor Traders", notes: "", archived: false, created_at: "2026-11-01T00:00:00Z" };
const customer: Customer = { id: "cust", business_id: "biz", name: "Ali Khan", phone: "0300-1234567", notes: "", archived: false, created_at: "2026-11-01T00:00:00Z" };
const sale: Sale = { id: "sale1", business_id: "biz", customer_id: "cust", date: "2026-11-05", payment_method: "Cash", notes: "", created_at: "2026-11-05T00:00:00Z", items: [{ id: "i1", name: "Rice", quantity: 2, cost_price_paisa: 8000, sale_price_paisa: 10000 }] };
const payment = (amount: number): SalePayment => ({ id: "p1", sale_id: "sale1", amount_paisa: amount, date: "2026-11-06", payment_method: "Cash", notes: "", created_at: "2026-11-06T00:00:00Z" });

test("Pakistani phone numbers in local, country-code and plus forms normalize to the same WhatsApp digits", () => {
  assert.equal(normalizeWhatsappPhone("0300-1234567"), "923001234567");
  assert.equal(normalizeWhatsappPhone("+92 300 1234567"), "923001234567");
  assert.equal(normalizeWhatsappPhone("0092-300-1234567"), "923001234567");
  assert.equal(normalizeWhatsappPhone("923001234567"), "923001234567");
  assert.equal(normalizeWhatsappPhone(""), null);
  assert.equal(normalizeWhatsappPhone("123"), null);
});
test("the WhatsApp share link carries the normalized number and an encoded invoice message", () => {
  const url = whatsappShareUrl(customer.phone, "Total: Rs 200");
  assert.ok(url);
  assert.ok(url!.startsWith("https://wa.me/923001234567?text="));
  assert.ok(url!.includes(encodeURIComponent("Total: Rs 200")));
  assert.equal(whatsappShareUrl("", "text"), null);
});
test("the invoice message shows only charged prices, never cost or profit", () => {
  const message = buildInvoiceMessage(sale, business, customer, []);
  assert.ok(message.includes("Rice x2"));
  assert.ok(message.includes("Rs 200"));
  assert.ok(!message.includes(money(8000))); // the per-unit cost price (Rs 80) never appears
  assert.ok(!message.includes(money(4000))); // nor the Rs 40 profit
  assert.ok(message.includes("Amount due"));
  const settled = buildInvoiceMessage(sale, business, customer, [payment(20000)]);
  assert.ok(settled.includes("Paid in full"));
});
