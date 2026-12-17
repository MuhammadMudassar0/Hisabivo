"use client";

import { useEffect, useRef, useState } from "react";
import { requestUuid } from "@/lib/ids";
import { recordDemoChange } from "@/lib/demo-recovery";
import { validateBusiness, validateCustomer, validateSale, validateSalePayment, validateStockPurchase, type Business, type BusinessInput, type Customer, type CustomerInput, type Sale, type SaleInput, type SalePayment, type SalePaymentInput, type StockPurchase, type StockPurchaseInput } from "@/lib/sales";
import { deleteSale, deleteSalePayment, deleteStockPurchase, fetchSales, saveBusiness, saveCustomer, saveSale, saveSalePayment, saveStockPurchase } from "@/lib/sales-store";

function message(error: unknown) {
  return error && typeof error === "object" && "message" in error ? String(error.message) : "Your business records could not be loaded. Please try again.";
}

export function useSales(userId: string, demo: boolean, readOnly = false, scopeKey = userId) {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [payments, setPayments] = useState<SalePayment[]>([]);
  const [purchases, setPurchases] = useState<StockPurchase[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [storageWarning, setStorageWarning] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const storageKey = `hisabivo.demo.sales.v1:${encodeURIComponent(scopeKey)}`;

  useEffect(() => {
    let active = true;
    setReady(false); setError(""); setBusinesses([]); setCustomers([]); setSales([]); setPayments([]); setPurchases([]); setStorageWarning("");
    if (demo) {
      try {
        const raw = window.localStorage.getItem(storageKey);
        const data = raw ? JSON.parse(raw) : { businesses: [], customers: [], sales: [], payments: [], purchases: [] };
        if (!Array.isArray(data.businesses) || !Array.isArray(data.customers) || !Array.isArray(data.sales) || !Array.isArray(data.payments) || !Array.isArray(data.purchases || [])) throw new Error("Invalid demo business data.");
        for (const business of data.businesses) { validateBusiness(business); if (typeof business.id !== "string" || typeof business.created_at !== "string") throw new Error("Invalid demo business."); }
        for (const customer of data.customers) { validateCustomer(customer); if (typeof customer.id !== "string" || typeof customer.created_at !== "string") throw new Error("Invalid demo customer."); }
        for (const sale of data.sales) { validateSale(sale); if (typeof sale.id !== "string" || typeof sale.created_at !== "string") throw new Error("Invalid demo sale."); }
        for (const payment of data.payments) {
          const sale = data.sales.find((row: Sale) => row.id === payment.sale_id);
          if (!sale || typeof payment.id !== "string" || typeof payment.created_at !== "string") throw new Error("Invalid demo payment.");
          validateSalePayment(payment, sale, data.payments.filter((row: SalePayment) => row.id !== payment.id));
        }
        for (const purchase of data.purchases || []) { validateStockPurchase(purchase); if (typeof purchase.id !== "string" || typeof purchase.created_at !== "string") throw new Error("Invalid demo stock purchase."); }
        setBusinesses(data.businesses); setCustomers(data.customers); setSales(data.sales); setPayments(data.payments); setPurchases(data.purchases || []); setReady(true);
      } catch {
        setError("Your browser’s saved business demo could not be opened. Clear the demo records in Settings to start again.");
      }
    } else {
      fetchSales(userId).then(data => {
        if (active) { setBusinesses(data.businesses); setCustomers(data.customers); setSales(data.sales); setPayments(data.payments); setPurchases(data.purchases); setReady(true); }
      }).catch(err => { if (active) setError(message(err)); });
    }
    return () => { active = false; };
  }, [userId, demo, attempt, storageKey]);

  useEffect(() => {
    if (!demo || !ready || storageWarning) return;
    try { window.localStorage.setItem(storageKey, JSON.stringify({ businesses, customers, sales, payments, purchases })); }
    catch { setStorageWarning("Your browser could not save business demo changes. They will last only for this visit."); }
  }, [businesses, customers, sales, payments, purchases, demo, ready, storageWarning, storageKey]);

  async function mutate(action: () => Promise<void>) {
    if (readOnly) throw new Error("This workspace is read-only.");
    if (!ready) throw new Error("Wait for your business records to load, or complete the business database setup.");
    if (lock.current) throw new Error("A record is being saved. Please wait a moment.");
    lock.current = true; setBusy(true);
    try { await action(); }
    finally { lock.current = false; setBusy(false); }
  }

  async function saveBusinessRecord(input: BusinessInput, id?: string) {
    validateBusiness(input);
    if (id && !businesses.some(business => business.id === id)) throw new Error("This business could not be found. Refresh and try again.");
    if (businesses.some(business => business.id !== id && business.name.trim().toLowerCase() === input.name.trim().toLowerCase())) throw new Error("Choose a different name; this workspace already has that business.");
    await mutate(async () => {
      const previous = id ? businesses.find(business => business.id === id) : undefined;
      const saved = demo ? { ...input, name: input.name.trim(), notes: input.notes.trim(), id: id || requestUuid(), created_at: previous?.created_at || new Date().toISOString() } : await saveBusiness(userId, input, id);
      if (demo) recordDemoChange("ledger_businesses", saved.id, id ? "updated" : "created", previous || null, saved);
      setBusinesses(rows => id ? rows.map(business => business.id === id ? saved : business) : [...rows, saved]);
    });
  }
  async function archiveBusiness(business: Business, archived: boolean) {
    await saveBusinessRecord({ name: business.name, notes: business.notes, archived }, business.id);
  }
  async function saveCustomerRecord(input: CustomerInput, id?: string) {
    validateCustomer(input);
    if (id && !customers.some(customer => customer.id === id)) throw new Error("This customer could not be found. Refresh and try again.");
    await mutate(async () => {
      const previous = id ? customers.find(customer => customer.id === id) : undefined;
      const saved = demo ? { ...input, name: input.name.trim(), phone: input.phone.trim(), notes: input.notes.trim(), id: id || requestUuid(), created_at: previous?.created_at || new Date().toISOString() } : await saveCustomer(userId, input, id);
      if (demo) recordDemoChange("ledger_customers", saved.id, id ? "updated" : "created", previous || null, saved);
      setCustomers(rows => id ? rows.map(customer => customer.id === id ? saved : customer) : [...rows, saved]);
    });
  }
  async function archiveCustomer(customer: Customer, archived: boolean) {
    await saveCustomerRecord({ business_id: customer.business_id, name: customer.name, phone: customer.phone, notes: customer.notes, archived }, customer.id);
  }
  async function saveSaleRecord(input: SaleInput, id?: string) {
    validateSale(input);
    const previous = id ? sales.find(sale => sale.id === id) : undefined;
    if (id && !previous) throw new Error("This sale could not be found. Refresh and try again.");
    await mutate(async () => {
      const saved = demo ? { ...input, items: input.items.map(item => ({ ...item, name: item.name.trim(), id: requestUuid() })), id: id || requestUuid(), created_at: previous?.created_at || new Date().toISOString() } : await saveSale(userId, input, id);
      if (demo) recordDemoChange("ledger_sales", saved.id, id ? "updated" : "created", previous || null, saved);
      setSales(rows => id ? rows.map(sale => sale.id === id ? saved : sale) : [...rows, saved]);
    });
  }
  async function removeSale(id: string) {
    await mutate(async () => {
      if (!demo) await deleteSale(userId, id);
      else { const row = sales.find(sale => sale.id === id); if (row) recordDemoChange("ledger_sales", id, "deleted", row, null); for (const payment of payments.filter(p => p.sale_id === id)) recordDemoChange("ledger_sale_payments", payment.id, "deleted", payment, null); }
      setSales(rows => rows.filter(sale => sale.id !== id));
      setPayments(rows => rows.filter(payment => payment.sale_id !== id));
    });
  }
  async function savePayment(input: SalePaymentInput) {
    const sale = sales.find(row => row.id === input.sale_id);
    if (!sale) throw new Error("This sale could not be found.");
    validateSalePayment(input, sale, payments);
    await mutate(async () => {
      const saved = demo ? { ...input, id: requestUuid(), created_at: new Date().toISOString() } : await saveSalePayment(userId, input);
      if (demo) recordDemoChange("ledger_sale_payments", saved.id, "created", null, saved);
      setPayments(rows => [...rows, saved]);
    });
  }
  async function removePayment(id: string) {
    await mutate(async () => {
      if (!demo) await deleteSalePayment(userId, id);
      else { const row = payments.find(p => p.id === id); if (row) recordDemoChange("ledger_sale_payments", id, "deleted", row, null); }
      setPayments(rows => rows.filter(payment => payment.id !== id));
    });
  }
  async function savePurchase(input: StockPurchaseInput) {
    validateStockPurchase(input);
    await mutate(async () => {
      const saved = demo ? { ...input, supplier: input.supplier.trim(), notes: input.notes.trim(), id: requestUuid(), created_at: new Date().toISOString() } : await saveStockPurchase(userId, input);
      if (demo) recordDemoChange("ledger_stock_purchases", saved.id, "created", null, saved);
      setPurchases(rows => [...rows, saved]);
    });
  }
  async function removePurchase(id: string) {
    await mutate(async () => {
      if (!demo) await deleteStockPurchase(userId, id);
      else { const row = purchases.find(p => p.id === id); if (row) recordDemoChange("ledger_stock_purchases", id, "deleted", row, null); }
      setPurchases(rows => rows.filter(purchase => purchase.id !== id));
    });
  }
  function clearDemo() {
    if (!demo || lock.current) return;
    setBusinesses([]); setCustomers([]); setSales([]); setPayments([]); setPurchases([]); setError(""); setReady(true);
    try { window.localStorage.removeItem(storageKey); setStorageWarning(""); }
    catch { setStorageWarning("Your browser could not clear saved business data. The records are cleared for this visit only."); }
  }
  return { businesses, customers, sales, payments, purchases, ready, loading: !ready && !error, error, storageWarning, busy,
    retry: () => { if (!lock.current) setAttempt(value => value + 1); },
    saveBusiness: saveBusinessRecord, archiveBusiness, saveCustomer: saveCustomerRecord, archiveCustomer,
    saveSale: saveSaleRecord, removeSale, savePayment, removePayment, savePurchase, removePurchase, clearDemo };
}
