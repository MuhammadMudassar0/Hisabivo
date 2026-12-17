"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Building2, LoaderCircle, Package, Plus, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select } from "./entry-dialog";
import { money, paymentMethods, parseAmount, today } from "@/lib/ledger";
import { addManagerCustomer, addManagerStockPurchase, fetchManagerCustomers, recordManagerSale } from "@/lib/team-store";
import type { ManagerCustomer, WorkspaceContext } from "@/lib/team";
import "@/app/manager-workspace.css";

type Row = { name: string; quantity: string; cost_price: string; sale_price: string };
const blankRow = (): Row => ({ name: "", quantity: "1", cost_price: "", sale_price: "" });

export default function ManagerWorkspace({ workspace, onExit }: { workspace: WorkspaceContext; onExit: () => void }) {
  const businesses = workspace.businesses || [];
  const [businessId, setBusinessId] = useState(businesses[0]?.id || "");
  const [customers, setCustomers] = useState<ManagerCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [rows, setRows] = useState<Row[]>([blankRow()]);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true; setLoading(true); setError(""); setCustomerId("");
    if (!businessId) { setCustomers([]); setLoading(false); return; }
    fetchManagerCustomers(workspace.id, businessId).then(list => { if (active) { setCustomers(list.filter(c => !c.archived)); setCustomerId(list.find(c => !c.archived)?.id || ""); } })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Customers could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [workspace.id, businessId, revision]);

  async function run(work: () => Promise<unknown>, success: string) {
    setBusy(true); setError(""); setNotice("");
    try { await work(); setNotice(success); }
    catch (err) { setError(err instanceof Error ? err.message : "This could not be saved."); }
    finally { setBusy(false); }
  }

  async function addCustomer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const form = e.currentTarget;
    await run(async () => {
      const created = await addManagerCustomer(workspace.id, businessId, String(f.get("name") || ""), String(f.get("phone") || ""), String(f.get("notes") || ""));
      setCustomers(list => [...list, created].sort((a, b) => a.name.localeCompare(b.name)));
      setCustomerId(created.id); form.reset();
    }, "Customer added.");
  }

  function updateRow(index: number, patch: Partial<Row>) { setRows(list => list.map((r, i) => i === index ? { ...r, ...patch } : r)); }
  function removeRow(index: number) { setRows(list => list.length > 1 ? list.filter((_, i) => i !== index) : list); }
  const total = rows.reduce((sum, r) => sum + (Number(r.quantity) || 0) * parseAmount(r.sale_price || "0"), 0);

  async function recordSale(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const form = e.currentTarget;
    if (!customerId) { setError("Choose a customer."); return; }
    const items = rows.map(r => ({ name: r.name.trim(), quantity: Number(r.quantity) || 0, cost_price_paisa: parseAmount(r.cost_price || "0"), sale_price_paisa: parseAmount(r.sale_price || "0") })).filter(i => i.name);
    if (!items.length) { setError("Add at least one item."); return; }
    await run(async () => {
      await recordManagerSale(workspace.id, businessId, customerId, String(f.get("date")), String(f.get("payment_method")), String(f.get("notes") || ""), items);
      setRows([blankRow()]); form.reset();
    }, "Sale recorded.");
  }

  async function addStock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const form = e.currentTarget;
    await run(async () => {
      await addManagerStockPurchase(workspace.id, businessId, String(f.get("date")), parseAmount(String(f.get("amount") || "0")), String(f.get("supplier") || ""), String(f.get("notes") || ""));
      form.reset();
    }, "Stock purchase logged.");
  }

  return <div className="manager-workspace">
    <section className="tw-context"><span className="tw-icon"><Building2 /></span><div><span className="tw-eyebrow">MANAGER ACCESS</span><h2>{workspace.name}</h2><p>You can add customers, sales and stock purchases for the businesses below. Payments, balances, profit and other businesses are not shown here.</p></div><span className="tw-role"><ShieldCheck size={15} />manager</span></section>
    {!businesses.length ? <p className="error-message" role="alert">You have not been assigned to any business yet. Ask the workspace owner to add you to one.</p> : <>
    {businesses.length > 1 && <label className="mg-business-switch">Business<Select value={businessId} onChange={e => setBusinessId(e.target.value)}>{businesses.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></label>}
    {error && <p className="error-message" role="alert">{error}</p>}{notice && <p className="success-message tw-notice" role="status">{notice}</p>}
    {loading ? <p><LoaderCircle className="animate-spin" size={18} /> Loading…</p> : <div className="tw-grid">
      <section className="tw-card"><div className="tw-section-heading"><span className="tw-icon"><UserPlus /></span><div><h2>Add a customer</h2><p>Add someone before recording a sale for them.</p></div></div>
        <form onSubmit={addCustomer} className="tw-form"><fieldset disabled={busy}>
          <label>Name<Input name="name" maxLength={100} required placeholder="Customer name" /></label>
          <div className="tw-form-row"><label>Phone<Input name="phone" maxLength={30} placeholder="Optional" /></label><label>Notes<Input name="notes" maxLength={500} placeholder="Optional" /></label></div>
          <Button type="submit" disabled={busy}><Plus />Add customer</Button>
        </fieldset></form>
      </section>
      <section className="tw-card"><h2>Customers</h2>{!customers.length ? <p>No customers yet.</p> : <div className="tw-list">{customers.map(c => <div className="tw-list-row" key={c.id}><div><strong>{c.name}</strong>{c.phone && <span>{c.phone}</span>}</div></div>)}</div>}</section>
    </div>}
    <section className="tw-card">
      <div className="tw-section-heading"><span className="tw-icon"><Package /></span><div><h2>Record a sale</h2><p>Enter the cost and sale price for each item. Profit is not shown here — only the owner sees it.</p></div></div>
      <form onSubmit={recordSale} className="tw-form"><fieldset disabled={busy || !customers.length}>
        <div className="tw-form-row">
          <label>Customer<Select value={customerId} onChange={e => setCustomerId(e.target.value)} required>{!customers.length && <option value="">Add a customer first</option>}{customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></label>
          <label>Date<Input type="date" name="date" defaultValue={today()} required /></label>
        </div>
        <div className="mg-item-table">
          <div className="mg-item-head"><span>Item</span><span>Qty</span><span>Cost price</span><span>Sale price</span><span /></div>
          {rows.map((row, i) => <div className="mg-item-row" key={i}>
            <Input value={row.name} onChange={e => updateRow(i, { name: e.target.value })} placeholder="Item name" maxLength={100} />
            <Input type="number" min={1} step={1} value={row.quantity} onChange={e => updateRow(i, { quantity: e.target.value })} />
            <Input value={row.cost_price} onChange={e => updateRow(i, { cost_price: e.target.value })} placeholder="0.00" inputMode="decimal" />
            <Input value={row.sale_price} onChange={e => updateRow(i, { sale_price: e.target.value })} placeholder="0.00" inputMode="decimal" />
            <button type="button" className="mg-item-remove" onClick={() => removeRow(i)} aria-label="Remove item"><Trash2 size={16} /></button>
          </div>)}
        </div>
        <Button type="button" variant="outline" className="mg-add-item" onClick={() => setRows(list => [...list, blankRow()])}><Plus />Add item</Button>
        <p className="mg-total">Sale total: {money(total)}</p>
        <div className="tw-form-row"><label>Payment method<Select name="payment_method" defaultValue="Cash" required>{paymentMethods.map(m => <option key={m} value={m}>{m}</option>)}</Select></label><label>Notes<Input name="notes" maxLength={500} placeholder="Optional" /></label></div>
        <Button type="submit" disabled={busy || !customers.length}><Plus />Record sale</Button>
      </fieldset></form>
    </section>
    <section className="tw-card">
      <h2>Log a stock purchase</h2><p>Record money spent on buying stock for this business.</p>
      <form onSubmit={addStock} className="tw-form"><fieldset disabled={busy}>
        <div className="tw-form-row"><label>Date<Input type="date" name="date" defaultValue={today()} required /></label><label>Amount<Input name="amount" placeholder="0.00" inputMode="decimal" required /></label></div>
        <div className="tw-form-row"><label>Supplier<Input name="supplier" maxLength={100} placeholder="Optional" /></label><label>Notes<Input name="notes" maxLength={500} placeholder="Optional" /></label></div>
        <Button type="submit" disabled={busy}><Plus />Log purchase</Button>
      </fieldset></form>
    </section>
    </>}
    <Button variant="ghost" onClick={onExit}>Sign out</Button>
  </div>;
}
