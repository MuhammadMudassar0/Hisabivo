"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { Briefcase, Building2, Check, CheckCheck, CircleHelp, Download, FileDown, LoaderCircle, MessageCircle, Package, Pencil, Plus, RefreshCw, Trash2, Users } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Select } from "./entry-dialog";
import AccountSelect from "./account-select";
import type { Account } from "@/lib/accounts";
import { dateLabel, money, paymentMethods, today, type PaymentMethod } from "@/lib/ledger";
import { parsePkrAmount } from "@/lib/amount";
import {
  businessStockSummary, customerBalance, itemProfit, itemTotal, saleCost, salePaid, saleProfit, saleRemaining, saleStatus, saleTotal,
  validateBusiness, validateCustomer, validateSale, validateSaleItem, validateSalePayment, validateStockPurchase, maxSaleItems,
  type Business, type BusinessInput, type Customer, type CustomerInput, type Sale, type SaleInput, type SaleItemInput, type SalePayment, type SalePaymentInput, type StockPurchase, type StockPurchaseInput,
} from "@/lib/sales";
import { downloadInvoicePdf, normalizeWhatsappPhone, sharePdfOnWhatsapp } from "@/lib/invoice";
import "@/app/sales.css";

const errorText = (err: unknown) => err instanceof Error ? err.message : err && typeof err === "object" && "message" in err ? String(err.message) : "We couldn’t save that change. Please try again.";
const safeAmount = (value: string) => { try { return parsePkrAmount(value, { allowZero: true, allowEmpty: true }); } catch { return 0; } };

type Props = {
  accounts: Account[];
  businesses: Business[];
  customers: Customer[];
  sales: Sale[];
  payments: SalePayment[];
  purchases: StockPurchase[];
  loading: boolean;
  error: string;
  canWrite: boolean;
  onRetry: () => void;
  onSaveBusiness: (input: BusinessInput, id?: string) => Promise<void>;
  onArchiveBusiness: (business: Business, archived: boolean) => Promise<void>;
  onSaveCustomer: (input: CustomerInput, id?: string) => Promise<void>;
  onArchiveCustomer: (customer: Customer, archived: boolean) => Promise<void>;
  onSaveSale: (input: SaleInput, id?: string) => Promise<void>;
  onDeleteSale: (id: string) => Promise<void>;
  onSavePayment: (input: SalePaymentInput) => Promise<void>;
  onDeletePayment: (id: string) => Promise<void>;
  onSavePurchase: (input: StockPurchaseInput) => Promise<void>;
  onDeletePurchase: (id: string) => Promise<void>;
};

export default function SalesWorkspace({ accounts, businesses, customers, sales, payments, purchases, loading, error, canWrite, onRetry, onSaveBusiness, onArchiveBusiness, onSaveCustomer, onArchiveCustomer, onSaveSale, onDeleteSale, onSavePayment, onDeletePayment, onSavePurchase, onDeletePurchase }: Props) {
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [customerFilter, setCustomerFilter] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [businessEditor, setBusinessEditor] = useState<{ business?: Business } | null>(null);
  const [customerEditor, setCustomerEditor] = useState<{ customer?: Customer } | null>(null);
  const [saleEditor, setSaleEditor] = useState<{ sale?: Sale } | null>(null);
  const [saleDetailId, setSaleDetailId] = useState<string | null>(null);
  const [purchaseEditor, setPurchaseEditor] = useState(false);
  const [deletingPurchaseId, setDeletingPurchaseId] = useState<string | null>(null);
  const missingSchema = /PGRST205|42P01|ledger_businesses|ledger_sales|ledger_customers|ledger_stock_purchases|schema cache|does not exist/i.test(error);

  const activeBusinessId = businessId && businesses.some(b => b.id === businessId) ? businessId : businesses.find(b => !b.archived)?.id || businesses[0]?.id || null;
  const business = businesses.find(b => b.id === activeBusinessId);
  const businessCustomers = customers.filter(c => c.business_id === activeBusinessId);
  const businessSales = sales.filter(s => !s.deleted_at && s.business_id === activeBusinessId).filter(s => !customerFilter || s.customer_id === customerFilter).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
  const businessPurchases = purchases.filter(p => !p.deleted_at && p.business_id === activeBusinessId).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
  const summary = useMemo(() => activeBusinessId ? businessStockSummary(activeBusinessId, sales, payments, purchases) : { revenue: 0, cost: 0, profit: 0, outstanding: 0, count: 0, invested: 0, unsold: 0 }, [activeBusinessId, sales, payments, purchases]);
  const saleDetail = sales.find(s => s.id === saleDetailId);

  return <section className="bz-workspace" aria-label="Business, customers and sales">
    <div className="bz-intro"><div><span className="bz-intro-icon"><Briefcase size={24} strokeWidth={1.6} /></span><div><h2>Your businesses, customers and sales.</h2><p>Register a business, add customers, and record every sale with its cost and profit.</p></div></div><div className="bz-intro-actions"><Button variant="outline" disabled={!canWrite} onClick={() => setBusinessEditor({})}><Plus />Register business</Button>{business && <Button disabled={!canWrite} onClick={() => setSaleEditor({})}><Plus />Record sale</Button>}</div></div>
    {notice && <div className="bz-notice" role="status"><Check size={17} /><span>{notice}</span><button type="button" onClick={() => setNotice("")}>Dismiss</button></div>}
    {error && <div className="bz-error" role="alert"><CircleHelp size={22} /><div><h3>{missingSchema ? "A quick setup is needed for your businesses." : "We couldn’t load your business records."}</h3><p>{missingSchema ? "Run the business setup script once in your Supabase SQL Editor, then try again. Your other records stay in place." : "Your existing records haven’t changed. Check your connection and try again."}</p><div className="bz-error-actions">{missingSchema && <a href="/setup-sales.sql" download><FileDown size={15} />Download business setup</a>}<Button size="sm" variant="outline" onClick={onRetry} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} />Try again</Button></div><details><summary>Connection details</summary><p>{error}</p></details></div></div>}

    {loading ? <div className="bz-empty" role="status"><LoaderCircle size={28} className="animate-spin" /><h3>Gathering your business records</h3><p>Your businesses, customers and sales will appear here.</p></div> : businesses.length === 0 ? !error && <div className="bz-empty"><span className="bz-empty-icon"><Building2 size={28} strokeWidth={1.5} /></span><h3>Register your first business</h3><p>Give it a name, then add customers and start recording sales with cost and profit tracked automatically.</p><Button disabled={!canWrite} onClick={() => setBusinessEditor({})}><Plus />Register business</Button></div> : <>
      <div className="bz-business-row">{businesses.map(b => <button type="button" key={b.id} className={`bz-business-pill${b.id === activeBusinessId ? " active" : ""}${b.archived ? " archived" : ""}`} onClick={() => { setBusinessId(b.id); setCustomerFilter(null); }}>{b.name}{b.archived ? " · archived" : ""}</button>)}
        {business && <div className="bz-business-manage"><Button variant="outline" size="sm" disabled={!canWrite} onClick={() => setBusinessEditor({ business })}><Pencil size={14} />Edit</Button><Button variant="ghost" size="sm" disabled={!canWrite} onClick={() => onArchiveBusiness(business, !business.archived).then(() => setNotice(business.archived ? "Business restored." : "Business archived."))}>{business.archived ? "Restore" : "Archive"}</Button></div>}</div>

      {business && <>
        <div className="bz-summary-grid"><div className="bz-summary"><span>Revenue</span><strong>{money(summary.revenue)}</strong></div><div className="bz-summary"><span>Cost of goods sold</span><strong>{money(summary.cost)}</strong></div><div className="bz-summary profit"><span>Profit</span><strong>{money(summary.profit)}</strong></div><div className="bz-summary outstanding"><span>Owed by customers</span><strong>{money(summary.outstanding)}</strong></div><div className="bz-summary invested"><span>Invested in stock</span><strong>{money(summary.invested)}</strong></div><div className="bz-summary"><span>Unsold stock (est.)</span><strong>{money(summary.unsold)}</strong></div></div>

        <section className="bz-section"><div className="bz-section-head"><div><h3>Customers</h3><p>{businessCustomers.length} {businessCustomers.length === 1 ? "customer" : "customers"} for {business.name}</p></div><Button variant="outline" size="sm" disabled={!canWrite} onClick={() => setCustomerEditor({})}><Plus />Add customer</Button></div>
          {businessCustomers.length ? <div className="bz-customer-grid">
            <button type="button" className={`bz-customer-card${!customerFilter ? " active" : ""}`} onClick={() => setCustomerFilter(null)}><strong>All customers</strong><span>{businessSales.length === sales.filter(s => !s.deleted_at && s.business_id === activeBusinessId).length ? "Showing every sale" : "Clear filter"}</span></button>
            {businessCustomers.map(customer => { const owed = customerBalance(customer.id, sales, payments); return <button type="button" key={customer.id} className={`bz-customer-card${customerFilter === customer.id ? " active" : ""}${customer.archived ? " archived" : ""}`} onClick={() => setCustomerFilter(customer.id)}><strong>{customer.name}</strong><span>{customer.phone || "No phone on file"}</span>{owed > 0 && <span className="bz-owe">Owes {money(owed)}</span>}</button>; })}
          </div> : <div className="bz-empty"><span className="bz-empty-icon"><Users size={24} strokeWidth={1.5} /></span><h3>No customers yet</h3><p>Add a customer before recording a sale for {business.name}.</p></div>}
        </section>

        <section className="bz-section"><div className="bz-section-head"><div><h3>Sales</h3><p>{businessSales.length} {businessSales.length === 1 ? "sale" : "sales"}{customerFilter ? ` for ${businessCustomers.find(c => c.id === customerFilter)?.name || "this customer"}` : ""}</p></div><Button size="sm" disabled={!canWrite || businessCustomers.length === 0} onClick={() => setSaleEditor({})}><Plus />Record sale</Button></div>
          {businessSales.length ? <div className="bz-sale-list">{businessSales.map(sale => { const customer = customers.find(c => c.id === sale.customer_id); const status = saleStatus(sale, payments); const remaining = saleRemaining(sale, payments); return <div className="bz-sale-row" key={sale.id}><div className="bz-sale-main"><strong onClick={() => setSaleDetailId(sale.id)} style={{ cursor: "pointer" }}>{customer?.name || "Unknown customer"}</strong><span>{dateLabel(sale.date)} · {sale.items.length} {sale.items.length === 1 ? "item" : "items"}</span></div><span className={`bz-status bz-status-${status}`}>{status === "settled" ? <CheckCheck size={13} /> : null} {status === "settled" ? "Paid" : remaining === saleTotal(sale.items) ? "Unpaid" : "Partially paid"}</span><div className="bz-sale-amounts"><strong>{money(saleTotal(sale.items))}</strong><span>Profit {money(saleProfit(sale.items))}</span></div><Button variant="ghost" size="sm" onClick={() => setSaleDetailId(sale.id)}>View</Button></div>; })}</div> : <div className="bz-empty"><span className="bz-empty-icon"><Briefcase size={24} strokeWidth={1.5} /></span><h3>No sales recorded yet</h3><p>{businessCustomers.length ? "Record your first sale with one or more items." : "Add a customer first, then record a sale."}</p></div>}
        </section>

        <section className="bz-section"><div className="bz-section-head"><div><h3>Stock purchases</h3><p>{businessPurchases.length} {businessPurchases.length === 1 ? "purchase" : "purchases"} · {money(summary.invested)} invested</p></div><Button size="sm" disabled={!canWrite} onClick={() => setPurchaseEditor(true)}><Plus />Record purchase</Button></div>
          {businessPurchases.length ? <div className="bz-history">{businessPurchases.map(purchase => <div className="bz-history-entry" key={purchase.id}><div><strong>{money(purchase.amount_paisa)}</strong><span>{dateLabel(purchase.date)} · {purchase.supplier || "No supplier noted"} · {accounts.find(a => a.id === purchase.account_id)?.name || (!purchase.account_id ? "Unassigned" : "Unavailable account")}</span>{purchase.notes && <span>{purchase.notes}</span>}</div><Button variant="ghost" size="icon" aria-label={`Delete stock purchase of ${money(purchase.amount_paisa)}`} disabled={!canWrite} onClick={() => setDeletingPurchaseId(purchase.id)}><Trash2 size={15} /></Button>{deletingPurchaseId === purchase.id && <div className="bz-delete-confirm" style={{ gridColumn: "1/-1" }}><p>Remove this {money(purchase.amount_paisa)} stock purchase?</p><div><Button variant="outline" size="sm" onClick={() => setDeletingPurchaseId(null)}>Keep it</Button><Button variant="destructive" size="sm" disabled={!canWrite} onClick={async () => { await onDeletePurchase(purchase.id); setDeletingPurchaseId(null); setNotice("Stock purchase removed."); }}>Remove</Button></div></div>}</div>)}</div> : <div className="bz-empty"><span className="bz-empty-icon"><Package size={24} strokeWidth={1.5} /></span><h3>No stock purchases yet</h3><p>Record what you spend buying stock for {business.name} to see it reflected here.</p></div>}
        </section>
      </>}
    </>}

    {businessEditor && <BusinessEditor business={businessEditor.business} canWrite={canWrite} onClose={() => setBusinessEditor(null)} onSave={async (input, id) => { await onSaveBusiness(input, id); if (!id) setBusinessId(null); setNotice(id ? "Business updated." : "Business registered."); }} />}
    {customerEditor && business && <CustomerEditor customer={customerEditor.customer} businessId={business.id} canWrite={canWrite} onClose={() => setCustomerEditor(null)} onSave={async (input, id) => { await onSaveCustomer(input, id); setNotice(id ? "Customer updated." : "Customer added."); }} />}
    {saleEditor && business && <SaleEditor sale={saleEditor.sale} business={business} customers={businessCustomers} payments={payments} canWrite={canWrite} onClose={() => setSaleEditor(null)} onSave={async (input, id) => { await onSaveSale(input, id); setNotice(id ? "Sale updated." : "Sale recorded."); }} />}
    {saleDetail && business && !saleEditor && <SaleDetail sale={saleDetail} business={business} customer={customers.find(c => c.id === saleDetail.customer_id)} accounts={accounts} payments={payments} canWrite={canWrite} onClose={() => setSaleDetailId(null)} onEdit={() => setSaleEditor({ sale: saleDetail })} onDelete={async () => { await onDeleteSale(saleDetail.id); setSaleDetailId(null); setNotice("Sale deleted."); }} onSavePayment={async input => { await onSavePayment(input); setNotice("Payment recorded."); }} onDeletePayment={async id => { await onDeletePayment(id); setNotice("Payment removed."); }} />}
    {purchaseEditor && business && <StockPurchaseEditor business={business} accounts={accounts} canWrite={canWrite} onClose={() => setPurchaseEditor(false)} onSave={async input => { await onSavePurchase(input); setNotice("Stock purchase recorded."); }} />}
  </section>;
}

function BusinessEditor({ business, canWrite, onClose, onSave }: { business?: Business; canWrite: boolean; onClose: () => void; onSave: (input: BusinessInput, id?: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !canWrite) return;
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const input: BusinessInput = { name: String(form.get("name")).trim(), notes: String(form.get("notes")).trim(), archived: business?.archived || false };
      validateBusiness(input);
      pending.current = true; setBusy(true);
      await onSave(input, business?.id); onClose();
    } catch (err) { setError(errorText(err)); }
    finally { pending.current = false; setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending.current) onClose(); }}><DialogContent className="bz-dialog"><span className="bz-modal-icon"><Building2 size={22} /></span><DialogTitle className="bz-dialog-title">{business ? "Edit business" : "Register a business"}</DialogTitle><DialogDescription className="bz-dialog-description">{business ? "Update this business's name or notes." : "Give it a name. You can add customers and sales next."}</DialogDescription><form onSubmit={submit} className="bz-form"><fieldset disabled={busy || !canWrite} className="bz-fieldset"><label>Business name<Input name="name" placeholder="e.g. Al-Noor Traders" defaultValue={business?.name || ""} maxLength={100} required autoFocus /></label><label>Notes <span className="field-optional">optional</span><textarea name="notes" placeholder="Anything you'd like to remember" defaultValue={business?.notes || ""} maxLength={500} rows={3} /></label></fieldset>{error && <p className="error-message" role="alert">{error}</p>}<div className="bz-dialog-actions"><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || !canWrite}>{busy && <LoaderCircle className="animate-spin" />}{business ? "Save changes" : "Register business"}</Button></div></form></DialogContent></Dialog>;
}

function CustomerEditor({ customer, businessId, canWrite, onClose, onSave }: { customer?: Customer; businessId: string; canWrite: boolean; onClose: () => void; onSave: (input: CustomerInput, id?: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !canWrite) return;
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const input: CustomerInput = { business_id: businessId, name: String(form.get("name")).trim(), phone: String(form.get("phone")).trim(), notes: String(form.get("notes")).trim(), archived: customer?.archived || false };
      validateCustomer(input);
      pending.current = true; setBusy(true);
      await onSave(input, customer?.id); onClose();
    } catch (err) { setError(errorText(err)); }
    finally { pending.current = false; setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending.current) onClose(); }}><DialogContent className="bz-dialog"><span className="bz-modal-icon"><Users size={22} /></span><DialogTitle className="bz-dialog-title">{customer ? "Edit customer" : "Add a customer"}</DialogTitle><DialogDescription className="bz-dialog-description">{customer ? "Update this customer's details." : "You can record a sale for them next."}</DialogDescription><form onSubmit={submit} className="bz-form"><fieldset disabled={busy || !canWrite} className="bz-fieldset"><label>Customer name<Input name="name" placeholder="Full name" defaultValue={customer?.name || ""} maxLength={100} required autoFocus /></label><label>Phone <span className="field-optional">optional</span><Input name="phone" placeholder="03xx-xxxxxxx" defaultValue={customer?.phone || ""} maxLength={30} /></label><label>Notes <span className="field-optional">optional</span><textarea name="notes" placeholder="Anything you'd like to remember" defaultValue={customer?.notes || ""} maxLength={500} rows={2} /></label></fieldset>{error && <p className="error-message" role="alert">{error}</p>}<div className="bz-dialog-actions"><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || !canWrite}>{busy && <LoaderCircle className="animate-spin" />}{customer ? "Save changes" : "Add customer"}</Button></div></form></DialogContent></Dialog>;
}

function StockPurchaseEditor({ business, accounts, canWrite, onClose, onSave }: { business: Business; accounts: Account[]; canWrite: boolean; onClose: () => void; onSave: (input: StockPurchaseInput) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !canWrite) return;
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const input: StockPurchaseInput = { business_id: business.id, account_id: String(form.get("account_id") || "") || null, amount_paisa: parsePkrAmount(String(form.get("amount"))), date: String(form.get("date")), supplier: String(form.get("supplier")).trim(), notes: String(form.get("notes")).trim() };
      validateStockPurchase(input);
      pending.current = true; setBusy(true);
      await onSave(input); onClose();
    } catch (err) { setError(errorText(err)); }
    finally { pending.current = false; setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending.current) onClose(); }}><DialogContent className="bz-dialog"><span className="bz-modal-icon"><Package size={22} /></span><DialogTitle className="bz-dialog-title">Record a stock purchase</DialogTitle><DialogDescription className="bz-dialog-description">{business.name} · money spent buying stock, separate from what each sale costs.</DialogDescription><form onSubmit={submit} className="bz-form"><fieldset disabled={busy || !canWrite} className="bz-fieldset"><label>Amount spent<Input name="amount" inputMode="decimal" placeholder="0.00" maxLength={32} required autoFocus /></label><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 15 }}><label>Date<Input type="date" name="date" defaultValue={today()} min="1900-01-01" max="9999-12-31" required /></label><label>Supplier <span className="field-optional">optional</span><Input name="supplier" placeholder="e.g. Karachi Wholesale" maxLength={100} /></label></div><AccountSelect accounts={accounts} /><label>Notes <span className="field-optional">optional</span><textarea name="notes" placeholder="Anything you'd like to remember" maxLength={500} rows={2} /></label></fieldset>{error && <p className="error-message" role="alert">{error}</p>}<div className="bz-dialog-actions"><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || !canWrite}>{busy && <LoaderCircle className="animate-spin" />}Save purchase</Button></div></form></DialogContent></Dialog>;
}

type ItemRow = { key: string; name: string; quantity: string; cost: string; price: string };
let rowSequence = 0;
function blankRow(): ItemRow { rowSequence += 1; return { key: `row-${rowSequence}`, name: "", quantity: "1", cost: "", price: "" }; }
function rowToInput(row: ItemRow): SaleItemInput { return { name: row.name.trim(), quantity: parseInt(row.quantity, 10) || 0, cost_price_paisa: safeAmount(row.cost), sale_price_paisa: safeAmount(row.price) }; }

function SaleEditor({ sale, business, customers, payments, canWrite, onClose, onSave }: { sale?: Sale; business: Business; customers: Customer[]; payments: SalePayment[]; canWrite: boolean; onClose: () => void; onSave: (input: SaleInput, id?: string) => Promise<void> }) {
  const [customerId, setCustomerId] = useState(sale?.customer_id || customers.find(c => !c.archived)?.id || customers[0]?.id || "");
  const [date, setDate] = useState(sale?.date || today());
  const [rows, setRows] = useState<ItemRow[]>(sale ? sale.items.map(item => ({ key: item.id, name: item.name, quantity: String(item.quantity), cost: (item.cost_price_paisa / 100).toFixed(2), price: (item.sale_price_paisa / 100).toFixed(2) })) : [blankRow()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const paid = sale ? salePaid(sale.id, payments) : 0;
  const parsedItems = rows.map(rowToInput);
  const total = itemTotalSum(parsedItems);
  const cost = itemCostSum(parsedItems);
  const profit = total - cost;

  function updateRow(key: string, patch: Partial<ItemRow>) { setRows(current => current.map(row => row.key === key ? { ...row, ...patch } : row)); }
  function addRow() { if (rows.length < maxSaleItems) setRows(current => [...current, blankRow()]); }
  function removeRow(key: string) { setRows(current => current.length > 1 ? current.filter(row => row.key !== key) : current); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !canWrite) return;
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const items = rows.map(rowToInput);
      items.forEach(validateSaleItem);
      const input: SaleInput = { business_id: business.id, customer_id: customerId, date: String(form.get("date")), payment_method: String(form.get("payment_method")) as PaymentMethod, notes: String(form.get("notes")).trim(), items };
      validateSale(input);
      if (sale && saleTotal(items) < paid) throw new Error(`The sale total cannot be less than ${money(paid)}, which has already been paid.`);
      if (sale && payments.some(p => p.sale_id === sale.id && !p.deleted_at && p.date < input.date)) throw new Error("The sale date cannot be after a recorded payment.");
      pending.current = true; setBusy(true);
      await onSave(input, sale?.id); onClose();
    } catch (err) { setError(errorText(err)); }
    finally { pending.current = false; setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending.current) onClose(); }}><DialogContent className="bz-dialog bz-dialog-wide" onEscapeKeyDown={event => { if (pending.current) event.preventDefault(); }} onPointerDownOutside={event => { if (pending.current) event.preventDefault(); }}><span className="bz-modal-icon"><Briefcase size={22} /></span><DialogTitle className="bz-dialog-title">{sale ? "Edit sale" : "Record a sale"}</DialogTitle><DialogDescription className="bz-dialog-description">{business.name} · add one or more items. Profit is calculated automatically.</DialogDescription>
    <form onSubmit={submit} className="bz-form"><fieldset disabled={busy || !canWrite} className="bz-fieldset">
      <label>Customer<Select aria-label="Customer" value={customerId} onChange={event => setCustomerId(event.target.value)} required>{customers.length === 0 && <option value="">No customers yet</option>}{customers.map(customer => <option key={customer.id} value={customer.id}>{customer.name}{customer.archived ? " · archived" : ""}</option>)}</Select></label>
      <div className="bz-form-row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 15 }}><label>Date<Input name="date" type="date" value={date} onChange={event => setDate(event.target.value)} min="1900-01-01" max="9999-12-31" required /></label><label>Payment method<Select aria-label="Payment method" name="payment_method" defaultValue={sale?.payment_method || "Cash"}>{paymentMethods.map(method => <option key={method}>{method}</option>)}</Select></label></div>
      <div>
        <div className="bz-item-head"><span>Item</span><span>Qty</span><span>Cost/unit</span><span>Sale/unit</span><span>Profit</span><span /></div>
        <div className="bz-item-table">{rows.map(row => { const parsed = rowToInput(row); return <div className="bz-item-row" key={row.key}><Input aria-label="Item name" placeholder="Item name" value={row.name} onChange={event => updateRow(row.key, { name: event.target.value })} maxLength={100} /><Input aria-label="Quantity" inputMode="numeric" value={row.quantity} onChange={event => updateRow(row.key, { quantity: event.target.value.replace(/[^0-9]/g, "") })} /><Input aria-label="Cost per unit" inputMode="decimal" placeholder="0.00" value={row.cost} onChange={event => updateRow(row.key, { cost: event.target.value })} /><Input aria-label="Sale price per unit" inputMode="decimal" placeholder="0.00" value={row.price} onChange={event => updateRow(row.key, { price: event.target.value })} /><span className="bz-item-profit">{money(itemProfit(parsed))}</span><button type="button" className="bz-item-remove" aria-label="Remove item" onClick={() => removeRow(row.key)} disabled={rows.length === 1}><Trash2 size={15} /></button></div>; })}</div>
        <Button type="button" variant="outline" size="sm" className="bz-add-item" onClick={addRow} disabled={rows.length >= maxSaleItems}><Plus size={14} />Add item</Button>
      </div>
      <div className="bz-sale-totals"><div><span>Total sale</span><strong>{money(total)}</strong></div><div><span>Total cost</span><strong>{money(cost)}</strong></div><div className="profit"><span>Profit</span><strong>{money(profit)}</strong></div></div>
      {paid > 0 && <p className="bz-form-hint">Already paid: {money(paid)}. The sale total must cover this amount.</p>}
      <label>Notes <span className="field-optional">optional</span><textarea name="notes" placeholder="Anything you'd like to remember" defaultValue={sale?.notes || ""} maxLength={500} rows={2} /></label>
    </fieldset>{error && <p className="error-message" role="alert">{error}</p>}<div className="bz-dialog-actions"><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || !canWrite || !customerId}>{busy && <LoaderCircle className="animate-spin" />}{sale ? "Save changes" : "Save sale"}</Button></div></form></DialogContent></Dialog>;
}
function itemTotalSum(items: SaleItemInput[]) { return items.reduce((sum, item) => sum + item.quantity * item.sale_price_paisa, 0); }
function itemCostSum(items: SaleItemInput[]) { return items.reduce((sum, item) => sum + item.quantity * item.cost_price_paisa, 0); }

function SaleDetail({ sale, business, customer, accounts, payments, canWrite, onClose, onEdit, onDelete, onSavePayment, onDeletePayment }: { sale: Sale; business: Business; customer?: Customer; accounts: Account[]; payments: SalePayment[]; canWrite: boolean; onClose: () => void; onEdit: () => void; onDelete: () => Promise<void>; onSavePayment: (input: SalePaymentInput) => Promise<void>; onDeletePayment: (id: string) => Promise<void> }) {
  const [recording, setRecording] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [invoiceBusy, setInvoiceBusy] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const [invoiceNotice, setInvoiceNotice] = useState("");
  const pending = useRef(false);
  const whatsappPhone = customer?.phone ? normalizeWhatsappPhone(customer.phone) : null;
  async function downloadInvoice() {
    if (invoiceBusy || !customer) return;
    setInvoiceBusy(true); setInvoiceError(""); setInvoiceNotice("");
    try { await downloadInvoicePdf(sale, business, customer, payments); }
    catch (err) { setInvoiceError(errorText(err)); }
    finally { setInvoiceBusy(false); }
  }
  async function sendWhatsapp() {
    if (invoiceBusy || !customer) return;
    setInvoiceBusy(true); setInvoiceError(""); setInvoiceNotice("");
    try {
      const result = await sharePdfOnWhatsapp(sale, business, customer, payments);
      if (!result.shared) setInvoiceNotice(whatsappPhone ? "Invoice downloaded and WhatsApp opened — attach the file to send it." : "Invoice downloaded. Add this customer's phone number to open their WhatsApp chat automatically.");
    } catch (err) { setInvoiceError(errorText(err)); }
    finally { setInvoiceBusy(false); }
  }
  const history = payments.filter(p => p.sale_id === sale.id && !p.deleted_at).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
  const total = saleTotal(sale.items);
  const cost = saleCost(sale.items);
  const profit = saleProfit(sale.items);
  const paid = salePaid(sale.id, payments);
  const remaining = saleRemaining(sale, payments);

  async function mutate(action: () => Promise<void>, onSuccess?: () => void) {
    if (pending.current || !canWrite) return;
    pending.current = true; setBusy(true); setError("");
    try { await action(); onSuccess?.(); }
    catch (err) { setError(errorText(err)); }
    finally { pending.current = false; setBusy(false); }
  }
  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !canWrite) return;
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const input: SalePaymentInput = { sale_id: sale.id, account_id: String(form.get("account_id") || "") || null, amount_paisa: parsePkrAmount(String(form.get("amount"))), date: String(form.get("date")), payment_method: String(form.get("payment_method")) as PaymentMethod, notes: String(form.get("notes")).trim() };
      validateSalePayment(input, sale, payments);
      await mutate(() => onSavePayment(input), () => setRecording(false));
    } catch (err) { setError(errorText(err)); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending.current) onClose(); }}><DialogContent className="bz-dialog" onEscapeKeyDown={event => { if (pending.current) event.preventDefault(); }} onPointerDownOutside={event => { if (pending.current) event.preventDefault(); }}><span className="bz-modal-icon"><Briefcase size={22} /></span><DialogTitle className="bz-dialog-title">{customer?.name || "Unknown customer"}</DialogTitle><DialogDescription className="bz-dialog-description">{dateLabel(sale.date)} · {sale.payment_method}</DialogDescription>
    <div className="bz-detail-items">{sale.items.map(item => <div className="bz-detail-item" key={item.id}><span>{item.name} × {item.quantity}</span><span>{money(itemTotal(item))} · profit {money(itemProfit(item))}</span></div>)}</div>
    <div className="bz-detail-totals"><div><span>Total sale</span><strong>{money(total)}</strong></div><div><span>Total cost</span><strong>{money(cost)}</strong></div><div className="profit"><span>Profit</span><strong>{money(profit)}</strong></div><div className="outstanding"><span>{remaining > 0 ? "Still owed" : "Paid"}</span><strong>{remaining > 0 ? money(remaining) : money(paid)}</strong></div></div>
    {sale.notes && <p style={{ fontSize: 14, color: "#7984a8", marginTop: -8 }}>{sale.notes}</p>}
    {!confirmDelete && <div className="bz-dialog-actions" style={{ justifyContent: "flex-start", borderTop: 0, paddingTop: 0, marginTop: 10, flexWrap: "wrap" }}>{remaining > 0 && !recording && <Button disabled={busy || !canWrite} onClick={() => { setRecording(true); setDeletingPaymentId(null); setError(""); }}><Plus />Record payment</Button>}<Button variant="outline" disabled={busy || !canWrite} onClick={onEdit}><Pencil />Edit sale</Button><Button variant="outline" disabled={invoiceBusy || !customer} onClick={downloadInvoice}>{invoiceBusy ? <LoaderCircle className="animate-spin" /> : <Download />}Download invoice</Button><Button variant="outline" disabled={invoiceBusy || !customer} onClick={sendWhatsapp}>{invoiceBusy ? <LoaderCircle className="animate-spin" /> : <MessageCircle />}Send on WhatsApp</Button><Button variant="ghost" disabled={busy || !canWrite} onClick={() => { setConfirmDelete(true); setRecording(false); setError(""); }}><Trash2 />Delete</Button></div>}
    {invoiceError && <p className="error-message" role="alert">{invoiceError}</p>}
    {invoiceNotice && <p className="bz-form-hint">{invoiceNotice}</p>}
    {confirmDelete && <div className="bz-delete-confirm"><p>Delete this {money(total)} sale{history.length ? ` and its ${history.length} recorded ${history.length === 1 ? "payment" : "payments"}` : ""}? This cannot be undone.</p><div><Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirmDelete(false)}>Keep sale</Button><Button variant="destructive" size="sm" disabled={busy || !canWrite} onClick={() => mutate(onDelete)}>{busy && <LoaderCircle className="animate-spin" />}Delete sale</Button></div></div>}
    {recording && remaining > 0 && <section style={{ marginTop: 18 }}><form onSubmit={submitPayment} className="bz-form"><fieldset className="bz-fieldset" disabled={busy || !canWrite}><label>Payment amount <span className="field-optional">PKR, up to {money(remaining)}</span><Input name="amount" inputMode="decimal" placeholder="0.00" defaultValue={(remaining / 100).toFixed(2)} maxLength={32} required autoFocus /></label><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 15 }}><label>Date received<Input type="date" name="date" defaultValue={today() < sale.date ? sale.date : today()} min={sale.date} max="9999-12-31" required /></label><label>Payment method<Select aria-label="Payment method" name="payment_method" defaultValue="Cash">{paymentMethods.map(method => <option key={method}>{method}</option>)}</Select></label></div><AccountSelect accounts={accounts} /><label>Notes <span className="field-optional">optional</span><textarea name="notes" maxLength={500} rows={2} /></label></fieldset><div className="bz-dialog-actions"><Button variant="outline" disabled={busy} onClick={() => { setRecording(false); setError(""); }}>Cancel</Button><Button type="submit" disabled={busy || !canWrite}>{busy && <LoaderCircle className="animate-spin" />}Save payment</Button></div></form></section>}
    {error && <p className="error-message" role="alert">{error}</p>}
    <section className="bz-history"><div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, color: "#7984a8", marginBottom: 6 }}><span>Payment history</span><strong>{history.length}</strong></div>{history.length ? history.map(payment => <div className="bz-history-entry" key={payment.id}><div><strong>{money(payment.amount_paisa)}</strong><span>{dateLabel(payment.date)} · {payment.payment_method} · {accounts.find(a => a.id === payment.account_id)?.name || (!payment.account_id ? "Unassigned" : "Unavailable account")}</span>{payment.notes && <span>{payment.notes}</span>}</div><Button variant="ghost" size="icon" aria-label={`Delete payment of ${money(payment.amount_paisa)}`} disabled={busy || !canWrite} onClick={() => { setDeletingPaymentId(payment.id); setError(""); }}><Trash2 size={15} /></Button>{deletingPaymentId === payment.id && <div className="bz-delete-confirm" style={{ gridColumn: "1/-1" }}><p>Remove this {money(payment.amount_paisa)} payment? The amount owed will increase again.</p><div><Button variant="outline" size="sm" disabled={busy} onClick={() => setDeletingPaymentId(null)}>Keep payment</Button><Button variant="destructive" size="sm" disabled={busy || !canWrite} onClick={() => mutate(() => onDeletePayment(payment.id), () => setDeletingPaymentId(null))}>{busy && <LoaderCircle className="animate-spin" />}Remove</Button></div></div>}</div>) : <p style={{ fontSize: 14, color: "#8793b5" }}>No payments recorded yet.</p>}</section>
  </DialogContent></Dialog>;
}
