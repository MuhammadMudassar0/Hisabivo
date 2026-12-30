"use client";

import Link from "next/link";
import AccountsWorkspace from './accounts-workspace';
import ForecastWorkspace from './forecast-workspace';
import TeamWorkspace from './team-workspace';
import RecoveryWorkspace from './recovery-workspace';
import DataTools from './data-tools';
import QuickEntryDialog from './quick-entry-dialog';
import ReceiptAttachments from './receipt-attachments';
import {LocaleProvider,LanguageSwitcher,useLocale} from './locale-provider';
import {useAccounts} from './use-accounts';
import {useSalaryExtras} from './use-salary-extras';
import SalaryAdvances from './salary-advances';
import {accountCashMovements,accountPeriodSummary} from '@/lib/accounts';
import {entryFingerprint} from '@/lib/csv';
import {supabase} from '@/lib/supabase';
import {recordDemoChange} from '@/lib/demo-recovery';
import type {WorkspaceContext} from '@/lib/team';
import type {TeamController} from './use-team';
import type {UdharDraft} from './udhar-workspace';
import '@/app/recovery.css';
import { Calculator } from "lucide-react";
import PakistanTax, { PakistanTaxProvider } from "./pakistan-tax";
import TransactionList from "./transaction-list";
import TransactionDetailsDialog from "./transaction-details-dialog";
import DashboardSetup from "./dashboard-setup";
import { usePakistanDate } from "./use-pakistan-date";
import TodaySpending from "./today-spending";
import MoneyBalances from "./money-balances";
import type {DatePreset,TransactionTypeFilter} from "@/lib/transaction-filters";
import ExpensePaymentDialog from "./expense-payment-dialog";
import PlanningWorkspace from "./planning-workspace";
import ReminderCenter from "./reminder-center";
import SalariesWorkspace from "./salaries-workspace";
import {useSalaries} from "./use-salaries";
import { usePlanning } from "./use-planning";
import { buildReminders, visibleReminders, type Reminder } from "@/lib/planning";
import MonthPicker from "./month-picker";
import FounderAttribution from "./founder-attribution";
import CycleSettings from "./cycle-settings";
import {periodLabel,periodRange,periodMonth} from "@/lib/reporting-period";
import MonthClosing from "./month-closing";
import { useMonthClosing } from "./use-month-closing";
import { initialOpenMonth } from "@/lib/month-closing";
import OverviewCharts from "./overview-charts";
import WorkspaceSidebar from "./workspace-sidebar";
import UdharWorkspace from "./udhar-workspace";
import { useUdhar } from "./use-udhar";
import { cashSummary } from "@/lib/udhar";
import { HandCoins } from "lucide-react";
import "@/app/udhar-integration.css";
import { useEffect, useMemo, useState, useRef, type FormEvent } from "react";
import { BookOpen, Briefcase, CalendarDays, Bell, Repeat2, Users, ChartNoAxesCombined, Check, ChevronRight, CircleHelp, CreditCard, Download, FileText, FolderOpen, LayoutDashboard, Leaf, Lightbulb, LoaderCircle, LogOut, Minus, Pencil, Plus, RefreshCw, Settings2, ShieldCheck, Sparkles, Tag, Trash2, TrendingUp, Wallet, X } from "lucide-react";
import SalesWorkspace from "./sales-workspace";
import { useSales } from "./use-sales";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import EntryDialog, { Select } from "./entry-dialog";
import { createDemoId, categoryTotals, defaultCategories, demoEntries, money, monthSummary, palette, today, validDate, validateEntry, isExpectedExpense, normalizeEntry, expenseRemaining, expensePaid, transactionDate, type Category, type EntryInput, type EntryType, type Transaction } from "@/lib/ledger";
import { addCategory, fetchCategories, fetchEntries, removeEntry, saveEntry, recordExpensePayment, removeExpensePayment, type ExpensePaymentInput } from "@/lib/supabase";
import { goals, purposes, referralSources, type Profile } from "@/lib/profile";
import "@/app/workspace.css";
import "@/app/dashboard.css";

export type WorkspaceView = "accounts" | "forecast" | "team" | "data" | "salaries" | "recurring" | "reminders" | "udhar" | "business" | "overview" | "transactions" | "categories" | "reports" | "insights" | "tax" | "settings";
type View=WorkspaceView;
type Props = { actorId?:string; workspace?:WorkspaceContext; team?:TeamController; readOnly?:boolean; initialView?:View; onRouteNavigate?:(view:View)=>void; userId: string; email: string; profile: Profile; demo: boolean; onExit: () => Promise<void> | void; onProfileUpdate: (profile: Profile) => void };
const navigation = [
  { id: "overview", name: "Dashboard", urdu: "ڈیش بورڈ", icon: LayoutDashboard },
  { id: "accounts", name: "Accounts", urdu: "اکاؤنٹس", icon: Wallet },
  { id: "forecast", name: "Cash forecast", urdu: "آنے والی نقدی", icon: TrendingUp },
  { id: "team", name: "Workspaces & team", urdu: "ورک اسپیس اور ٹیم", icon: Users },
  { id: "data", name: "Data & recovery", urdu: "ڈیٹا اور بحالی", icon: FolderOpen },
  { id: "transactions", name: "Transactions", urdu: "آمدن اور اخراجات", icon: CreditCard },
  { id: "salaries", name: "Salaries", urdu: "تنخواہیں", icon: Users },
  { id: "recurring", name: "Recurring & upcoming", urdu: "متوقع آمدن اور بل", icon: Repeat2 },
  { id: "reminders", name: "Reminders", urdu: "یاد دہانیاں", icon: Bell },
  { id: "udhar", name: "Udhar", urdu: "ادھار", icon: HandCoins },
  { id: "business", name: "Business", urdu: "کاروبار", icon: Briefcase },
  { id: "categories", name: "Categories", urdu: "زمرے", icon: Tag },
  { id: "reports", name: "Reports", urdu: "رپورٹس", icon: FileText },
  { id: "insights", name: "Your insights", urdu: "مشورے", icon: Lightbulb },
  { id: "tax", name: "Tax estimate", urdu: "ٹیکس کا تخمینہ", icon: Calculator },
  { id: "settings", name: "Settings", urdu: "ترتیبات", icon: Settings2 },
] as const;
const demoStorageKey = "hisabivo.demo.ledger.v1";
const errorText = (err: unknown) => err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String(err.message) : "Something went wrong. Please try again.";

export default function Workspace(props: Props) {
  return <LocaleProvider><PakistanTaxProvider key={props.userId}><WorkspaceContent {...props} /></PakistanTaxProvider></LocaleProvider>;
}

function WorkspaceContent({ actorId,workspace,team,readOnly=false,userId, email, profile, demo, onExit, initialView="overview", onRouteNavigate }: Props) {
  const {t}=useLocale();
  const navigationItems = navigation.map(item => ({ ...item, name: t(item.name, item.urdu) }));
  const workspaceId=workspace?.id||'demo-personal';
  const [quickOpen,setQuickOpen]=useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [receiptEntry,setReceiptEntry]=useState<Transaction|null>(null);
  const [udharDraft,setUdharDraft]=useState<UdharDraft|undefined>();
  const ledgerFetchVersion=useRef(0);
  const mutationLock=useRef(false);
  const [udharFocus,setUdharFocus]=useState<string|null>(null);
  const [view, setView] = useState<View>(initialView);
  const pageTitle = navigationItems.find(item => item.id === view)?.name;
  const [transactionStart,setTransactionStart]=useState<{period:DatePreset;type:TransactionTypeFilter;revision:number}>({period:"all",type:"all",revision:0});
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarPreferenceLoaded, setSidebarPreferenceLoaded] = useState(false);
  const [entries, setEntries] = useState<Transaction[]>([]);
  const [customCategories, setCustomCategories] = useState<Category[]>([]);
  const [reportMode,setReportMode]=useState<"cycle"|"calendar">("cycle");
  const [cycleReturnView,setCycleReturnView]=useState<View|null>(null);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [storageWarning, setStorageWarning] = useState("");
  const [retry, setRetry] = useState(0);
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<{ type: EntryType; entry?: Transaction; draft?:Partial<EntryInput> } | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [payingExpense, setPayingExpense] = useState<Transaction | null>(null);
  const [clearDemo, setClearDemo] = useState(false);
  const [categoryModal, setCategoryModal] = useState(false);
  const [categoryType, setCategoryType] = useState<EntryType>("expense");
  const [modalError, setModalError] = useState("");
  const [mutationBusy, setMutationBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exitBusy, setExitBusy] = useState(false);
  const udhar = useUdhar(userId, demo, setNotice,readOnly);
  const planning=usePlanning(userId,demo,setEntries,async()=>{const version=++ledgerFetchVersion.current;try{const rows=await fetchEntries(userId);if(version===ledgerFetchVersion.current)setEntries(rows);}catch(e){setLoadError(errorText(e));setReady(false);throw e;}},readOnly);
  const salaries=useSalaries(userId,demo,planning,readOnly);
  const accounts=useAccounts(userId,demo,readOnly,workspaceId);
  const sales=useSales(userId,demo,readOnly,workspaceId);
  async function reloadLedger(){if(!demo){const rows=await fetchEntries(userId);setEntries(rows);}else setRetry(n=>n+1);}
  const extras=useSalaryExtras(userId,demo,salaries.employees,entries,setEntries,reloadLedger,readOnly);
  const salaryBills=useMemo(()=>planning.occurrences.flatMap(o=>{const employee=salaries.employees.find(e=>e.schedule_id===o.schedule_id),entry=entries.find(e=>e.id===o.transaction_id);return employee&&entry?[{employeeId:employee.id,entry}]:[];}),[planning.occurrences,salaries.employees,entries]);
  useEffect(()=>{extras.captureStatements(salaryBills);},[salaryBills,extras.captureStatements,extras.ready]);
  const reminderToday = usePakistanDate();
  const reminders=useMemo(()=>buildReminders(entries,udhar.loans,udhar.payments,planning.occurrences,reminderToday,7,planning.schedules),[entries,udhar.loans,udhar.payments,planning.occurrences,planning.schedules,reminderToday]);
  const urgentReminderCount=visibleReminders(reminders,planning.states,reminderToday,"urgent").length;
  const activeReminderCount=visibleReminders(reminders,planning.states,reminderToday).length;
  const monthSeed=useMemo(()=>initialOpenMonth(entries,reminderToday),[entries,reminderToday]);
  const closing=useMonthClosing({ownerId:userId,workspaceId,demo,readOnly,initialMonth:monthSeed,ledgerReady:ready,day:reminderToday});
  const cycleDay=closing.state?.cycle_start_day||1;
  const startDay=(view==="reports"||view==="insights")&&reportMode==="calendar"?1:cycleDay;
  const monthInitialized=useRef(false);
  useEffect(()=>{if(closing.ready&&closing.state&&!monthInitialized.current){monthInitialized.current=true;setMonth(closing.state.open_month);}},[closing.ready,closing.state]);
  function selectMonth(next:string){monthInitialized.current=true;setMonth(next);}
  const categories = useMemo(() => [...defaultCategories, ...customCategories], [customCategories]);
  const summary = useMemo(() => {const base=cashSummary(entries,udhar.loans,udhar.payments,month,startDay);const range=periodRange(month,startDay);const bounds=accountPeriodSummary(accounts.accounts,accountCashMovements(entries,udhar.loans,udhar.payments,accounts.transfers,sales.payments,sales.purchases),range.start,range.end);return {...base,opening:bounds.opening,closing:bounds.closing,startingAdjustments:bounds.startingAdjustments};}, [entries,udhar.loans,udhar.payments,month,startDay,accounts.accounts,accounts.transfers,sales.payments,sales.purchases]);
  const totals = useMemo(() => categoryTotals(summary.cashRows), [summary.cashRows]);
  const purposeName = purposes.find(p => p.id === profile.purpose)?.name || "Personal finances";
  const loading = (!ready && !loadError)||(!closing.ready&&!closing.error);
  const canWrite = !closing.busy && !readOnly && ready && !mutationBusy && !udhar.busy && !planning.busy && !planning.loading && !salaries.busy && !extras.busy && !sales.busy;

  useEffect(() => {
    try { setSidebarCollapsed(window.localStorage.getItem("hisabivo.sidebar.collapsed") === "true"); } catch { /* Sidebar preferences are optional. */ }
    setSidebarPreferenceLoaded(true);
  }, []);
  useEffect(() => {
    if (!sidebarPreferenceLoaded) return;
    try { window.localStorage.setItem("hisabivo.sidebar.collapsed", String(sidebarCollapsed)); } catch { /* Keep the session preference. */ }
  }, [sidebarCollapsed, sidebarPreferenceLoaded]);

  useEffect(() => {
    let cancelled = false;
    const version=ledgerFetchVersion.current;
    setReady(false); setLoadError(""); setEntries([]); setCustomCategories([]);
    if (demo) {
      try {
        const saved = window.localStorage.getItem(demoStorageKey);
        if (saved) {
          const stored = JSON.parse(saved);
          if (!Array.isArray(stored.entries) || !Array.isArray(stored.categories)) throw new Error("Invalid demo data");
          for (const entry of stored.entries) { validateEntry(entry); if (typeof entry.id !== "string" || typeof entry.created_at !== "string") throw new Error("Invalid demo data"); }
          for (const c of stored.categories) if (typeof c.id !== "string" || typeof c.name !== "string" || !c.name.trim() || c.name.length > 60 || !["income", "expense"].includes(c.type)) throw new Error("Invalid demo categories");
          setEntries(stored.entries); setCustomCategories(stored.categories);
        } else setEntries(demoEntries());
      } catch {
        setEntries(demoEntries()); setStorageWarning("The saved demo could not be loaded. Sample data is shown. Changes may only last for this visit.");
      }
      setReady(true);
    } else {
      Promise.all([fetchEntries(userId), fetchCategories(userId)]).then(([rows, cats]) => {
        if (!cancelled) { if(version===ledgerFetchVersion.current)setEntries(rows); setCustomCategories(cats); setReady(true); }
      }).catch(err => { if (!cancelled) setLoadError(errorText(err)); });
    }
    return () => { cancelled = true; };
  }, [demo, userId, retry]);

  useEffect(() => {
    if (!demo || !ready || storageWarning) return;
    try { window.localStorage.setItem(demoStorageKey, JSON.stringify({ entries, categories: customCategories })); }
    catch { setStorageWarning("Your browser could not save demo changes. They will only last for this visit."); }
  }, [demo, ready, entries, customCategories, storageWarning]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 4500); return () => window.clearTimeout(timer); }, [notice]);

  function navigate(next: View,transactionFilters?:{period:DatePreset;type:TransactionTypeFilter}) { if(next==="transactions")setTransactionStart(current => ({...(transactionFilters||{period:"all",type:"all"}),revision:current.revision+1})); if(onRouteNavigate&&next!==view&&(next==="salaries"||view==="salaries")){onRouteNavigate(next);return;}setView(next); if(next!=="udhar")setUdharFocus(null); }
  async function handleSave(input: EntryInput, id?: string) {
    if(readOnly)throw new Error("This workspace is read-only.");
    if (!ready) throw new Error("Wait for your ledger to finish loading.");
    if(id && planning.occurrences.some(o=>o.transaction_id===id&&salaries.employees.some(e=>e.schedule_id===o.schedule_id))&&(input.type!=="expense"||input.category!=="Payroll"))throw new Error("Salary bills must remain Payroll expenses.");
    const previousForSave=id?entries.find(e=>e.id===id):undefined;
    if(demo&&previousForSave&&extras.advances.some(a=>a.transaction_id===id)&&(['type','amount_paisa','date','expense_status','paid_date','payment_tracking','category'] as const).some(field=>(input[field]??null)!==(previousForSave[field]??null)))throw new Error('Issued salary advances keep their original amount, date and Payroll classification. Delete an unapplied mistaken advance and create a corrected one.');
    input = normalizeEntry(previousForSave?.payment_tracking ? {...input,payment_tracking:true,payments:previousForSave.payments} : input);
    validateEntry(input); setMutationBusy(true);
    try {
      const previous = id ? entries.find(e => e.id === id) : undefined;
      const saved = demo ? { ...input, id: id || createDemoId(), created_at: previous?.created_at || new Date().toISOString() } : await saveEntry(userId, input, id);
      if(demo)recordDemoChange("ledger_transactions",saved.id,id?"updated":"created",previous||null,saved);
      setEntries(rows => id ? rows.map(e => e.id === id ? saved : e) : [...rows, saved]);
      if (view !== "overview") setMonth(periodMonth(transactionDate(saved),view==="salaries"?1:startDay));
      setNotice(id ? "Transaction updated." : `${input.type === "income" ? "Income" : isExpectedExpense(input) ? "Expected expense" : "Paid expense"} added to your ledger.`);
    } finally { setMutationBusy(false); }
  }
  async function handleRecordPayment(input:ExpensePaymentInput,requestId:string){
    if(readOnly)throw new Error("This workspace is read-only.");
    if(!payingExpense||!ready||mutationLock.current)throw new Error("Wait for your records to finish saving.");
    const current=entries.find(e=>e.id===payingExpense.id);if(!current)throw new Error("This bill no longer exists.");
    if(!Number.isSafeInteger(input.amount_paisa)||input.amount_paisa<=0||input.amount_paisa>expenseRemaining(current))throw new Error("Enter an amount no greater than the remaining bill.");
    if(!validDate(input.date)||input.date>today())throw new Error("Choose an actual payment date, today or earlier.");
    mutationLock.current=true;setMutationBusy(true);
    try{
      let saved:Transaction;
      if(demo){const existing=current.payments?.find(p=>p.id===requestId);const payments=existing?current.payments!:[...(current.payments||[]),{...input,id:requestId,expense_id:current.id,created_at:new Date().toISOString()}];saved=normalizeEntry({...current,payment_tracking:true,payments});}
      else saved=await recordExpensePayment(userId,current.id,input,requestId);
      setEntries(rows=>rows.map(e=>e.id===saved.id?saved:e));if(view!=="overview")setMonth(periodMonth(input.date,view==="salaries"?1:startDay));setNotice("Payment recorded. Only this installment is included in spending.");
    }finally{mutationLock.current=false;setMutationBusy(false);}
  }
  async function handleRemovePayment(paymentId:string){
    if(readOnly)throw new Error("This workspace is read-only.");
    if(!payingExpense||mutationLock.current)throw new Error("Wait for the current change to finish.");const current=entries.find(e=>e.id===payingExpense.id);if(!current)throw new Error("Bill unavailable.");
    mutationLock.current=true;setMutationBusy(true);try{const saved=demo?normalizeEntry({...current,payments:(current.payments||[]).filter(p=>p.id!==paymentId)}):await removeExpensePayment(userId,paymentId);setEntries(rows=>rows.map(e=>e.id===saved.id?saved:e));setNotice("Payment undone. The outstanding amount and cash totals are updated.");}finally{mutationLock.current=false;setMutationBusy(false);}
  }
  async function handleExpectedIncome(input:EntryInput){if(readOnly)throw new Error("This workspace is read-only.");await planning.save({type:"income",description:input.description,category:input.category,amount_paisa:input.amount_paisa,payment_method:input.payment_method,notes:input.notes,frequency:"once",start_date:input.date,end_date:null,reminder_days:3,active:true});setNotice("Expected income added to Upcoming money. Your received totals have not changed.");}
  function openReminder(reminder:Reminder){if(reminder.kind==="bill"){const entry=entries.find(e=>e.id===reminder.targetId);if(entry)setPayingExpense(entry);}else if(reminder.kind==="income")navigate("recurring");else{setUdharFocus(reminder.targetId);setView("udhar");}}
  function openBill(id:string){const entry=entries.find(e=>e.id===id);if(entry)setPayingExpense(entry);else setNotice("This bill was removed. Refresh planning to update its history.");}
  async function confirmDelete() {
    if (!deleting || !canWrite) return;
    setMutationBusy(true); setModalError("");
    try {
      if (!demo) await removeEntry(userId, deleting.id);
      else {if((deleting.payments||[]).some(p=>p.advance_id)||extras.advances.some(a=>a.transaction_id===deleting.id&&entries.some(e=>(e.payments||[]).some(p=>p.advance_id===a.id))))throw new Error('Undo applied salary advances before deleting this record.');recordDemoChange("ledger_transactions",deleting.id,"deleted",deleting,null);}
      setEntries(rows => rows.filter(e => e.id !== deleting.id)); setDeleting(null); setNotice("Transaction deleted.");
    } catch (err) { setModalError(errorText(err)); }
    finally { setMutationBusy(false); }
  }
  async function persistCategory(rawName: string, type: EntryType): Promise<Category> {
    if (!canWrite) throw new Error("Wait for your ledger to finish loading.");
    const name = rawName.trim();
    if (!name || name.length > 60) throw new Error("Enter a name with 1–60 characters.");
    if (categories.some(c => c.type === type && c.name.toLowerCase() === name.toLowerCase())) throw new Error(type === "income" ? "This income source already exists." : "This category already exists.");
    setMutationBusy(true);
    try {
      const saved = demo ? { id: createDemoId(), name, type, custom: true } : await addCategory(userId, name, type);
      setCustomCategories(rows => [...rows, saved]);
      setNotice(type === "income" ? "Your income source is ready." : "Your new category is ready.");
      return saved;
    } finally { setMutationBusy(false); }
  }
  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!canWrite) return;
    const name = String(new FormData(event.currentTarget).get("name") || "");
    setModalError("");
    try { await persistCategory(name, categoryType); setCategoryModal(false); }
    catch (err) { setModalError(errorText(err)); }
  }
  async function downloadPdf() {
    if (!ready || exportBusy) throw new Error("Wait for your records to load or the current PDF to finish.");
    if (!accounts.ready) throw new Error("Open Accounts & transfers to finish loading account balances before exporting a complete statement.");
    setExportBusy(true);
    try { const { downloadMonthlyPdf } = await import("@/lib/pdf"); await downloadMonthlyPdf(entries, month, email, demo, udhar.ready ? { loans: udhar.loans, payments: udhar.payments } : undefined, planning.ready ? planning.occurrences : undefined,{accounts:accounts.accounts,transfers:accounts.transfers,salePayments:sales.payments,stockPurchases:sales.purchases},undefined,startDay); setNotice(udhar.ready ? "Your monthly PDF is ready, including Udhar movements." : "PDF ready. Udhar is unavailable, so this statement includes income and expenses only."); }
    finally { setExportBusy(false); }
  }
  async function exportPdf() {
    try { await downloadPdf(); }
    catch (err) { setNotice(`Could not create your PDF: ${errorText(err)}`); }
  }
  async function exit() {
    setExitBusy(true);
    try { await onExit(); }
    catch (err) { setNotice(errorText(err)); setExitBusy(false); }
  }
  const detailEntry = entries.find(entry => entry.id === detailId && !entry.deleted_at);
  const transactionTable = <TransactionList onView={entry => setDetailId(entry.id)} key={view === "overview" ? "recent" : `full:${transactionStart.revision}`} entries={entries} month={month} startDay={cycleDay} initialPeriod={transactionStart.period} initialType={transactionStart.type} compact={view === "overview"} loading={loading} canWrite={canWrite} onEdit={entry => setEditor({ type: entry.type, entry })} onDelete={entry => { setDeleting(entry); setModalError(""); }} onViewAll={() => navigate("transactions", {period:"month",type:"all"})} onViewHistory={() => navigate("transactions")} onMarkPaid={entry => setPayingExpense(entry)} onReceipts={setReceiptEntry} />;

  const periodPicker = <MonthPicker month={month} startDay={startDay} cycleStartDay={cycleDay} onChange={selectMonth} loading={loading} count={summary.rows.length} onConfigureCycle={readOnly?undefined:()=>{setCycleReturnView(view);navigate("settings");}} />;
  async function saveCycle(day:number){
    const next=await closing.setCycleDay(day);
    selectMonth(next.open_month);
    setReportMode("cycle");
    setNotice(`Spending cycle saved: ${periodLabel(next.open_month,day)}.`);
    if(cycleReturnView){navigate(cycleReturnView);setCycleReturnView(null);}
  }

  return <div className="workspace" data-sidebar-collapsed={sidebarCollapsed}><a className="ws-skip" href="#workspace-main">Skip to content</a><WorkspaceSidebar items={navigationItems} activeView={view} onNavigate={next => { if (navigation.some(item => item.id === next)) navigate(next as View); }} profileName={profile.display_name} purposeName={purposeName} demo={demo} onExit={() => { void exit(); }} exitBusy={exitBusy} disabled={mutationBusy || udhar.busy || planning.busy || sales.busy} collapsed={sidebarCollapsed} onCollapsedChange={setSidebarCollapsed} /><div className="ws-body"><header className="ws-topbar"><div className="ws-breadcrumb">{workspace?.name||t("Your workspace","آپ کی ورک اسپیس")} <ChevronRight size={14} /><strong>{pageTitle}</strong></div><div className="ws-topbar-right">{team&&<select className="workspace-select" aria-label="Choose workspace" value={workspaceId} disabled={closing.busy||mutationBusy||planning.busy||udhar.busy||salaries.busy||extras.busy||accounts.busy||sales.busy} onChange={e=>team.selectWorkspace(e.target.value)}>{team.workspaces.map(w=><option key={w.id} value={w.id}>{w.name} · {w.role}</option>)}</select>}<LanguageSwitcher compact/>{!!team?.incomingInvites.length&&<Button variant="outline" size="sm" onClick={()=>navigate("team")}>Invitations · {team.incomingInvites.length}</Button>}<span className="ws-currency">PKR <span>Pakistani rupee</span></span><Button variant="ghost" size="sm" aria-label={`Reminders, ${activeReminderCount} active`} onClick={()=>navigate("reminders")}><Bell size={17}/>{activeReminderCount}</Button><span className="ws-private"><ShieldCheck size={15} /> {demo ? "Demo mode" : readOnly?"Accountant · read only":"Private workspace"}</span></div></header>{demo && <div className="ws-demo-banner"><span><CircleHelp size={17} /><strong>You’re exploring the demo.</strong> Sample records and edits stay in this browser.</span><Link href="/signup/">Create your own account</Link></div>}{storageWarning && <p className="ws-storage-warning" role="alert">{storageWarning}</p>}{udhar.storageWarning && <p className="ws-storage-warning" role="alert">{udhar.storageWarning}</p>}<main id="workspace-main" className="ws-main"><div className="ws-page-heading"><div><h1>{pageTitle}</h1><p>{view === "overview" ? t("Your balance, recent activity, and what’s coming next.", "آپ کا بیلنس، حالیہ اندراجات اور آنے والے معاملات۔") : view === "transactions" ? t("Find and manage your income and expenses.", "اپنی آمدنی اور اخراجات دیکھیں اور ان کا حساب رکھیں۔") : view === "salaries" ? "Employee salary schedules, monthly bills, and every payment in one place." : view === "recurring" ? "Recurring bills, expected income, and every receipt in one place." : view === "reminders" ? "Stay ahead of bills, expected income, and Udhar return dates." : view === "udhar" ? "What you’re owed. What you owe. Keep every repayment in view." : view === "business" ? "Register a business, add customers, record every sale with its cost and profit, and track what you invest in stock." : view === "categories" ? "Everyday life or business costs — keep them organised your way." : view === "reports" ? "A clear, downloadable statement for any month you choose." : view === "insights" ? "Practical ideas shaped by your goals and the records you keep." : view === "tax" ? "A planning estimate for your expected annual taxable income, across all ordinary sources." : "Your account, your goals, and your preferences."}</p></div><div className="ws-heading-actions">{["overview", "transactions"].includes(view) && <><Button variant="outline" onClick={() => setEditor({ type: "income" })} disabled={!canWrite}><Plus />{t("Add income", "آمدنی درج کریں")}</Button><Button onClick={() => setEditor({ type: "expense" })} disabled={!canWrite}><Plus />{t("Add expense", "خرچ درج کریں")}</Button></>}{view === "categories" && <Button onClick={() => { setCategoryType("expense"); setCategoryModal(true); setModalError(""); }} disabled={!canWrite}><Plus />New category</Button>}</div></div>{loadError && view !== "tax" && view !== "udhar" && view !== "recurring" && view !== "reminders" ? <div className="ws-load-error" role="alert"><div><FolderOpen size={28} /><h2>We couldn’t load your ledger.</h2><p>{loadError}</p><p className="muted">Your records haven’t been changed. Try again when the connection is ready.</p></div><Button onClick={() => setRetry(v => v + 1)}><RefreshCw />Try again</Button></div> : <>{["reports", "insights"].includes(view) && <>{cycleDay!==1&&<label className="ws-report-mode">{t("Report period","رپورٹ کا دور")}<select aria-label={t("Report period","رپورٹ کا دور")} value={reportMode} onChange={event=>setReportMode(event.target.value as "cycle"|"calendar")}><option value="cycle">{t("My spending cycle","میرے خرچ کا دور")}</option><option value="calendar">{t("Calendar month","تقویمی ماہ")}</option></select></label>}{periodPicker}</>}

      {view === "overview" && <div className="dashboard-overview">
        <MoneyBalances compact period={{month,startDay:cycleDay}} accounts={accounts.accounts} transfers={accounts.transfers} entries={entries} loans={udhar.loans} payments={udhar.payments} salePayments={sales.payments} stockPurchases={sales.purchases} loading={!ready || !accounts.ready || !udhar.ready} error={accounts.error || udhar.error} onManage={() => navigate("accounts")} onRetry={() => { accounts.retry(); udhar.retry(); sales.retry(); setRetry(value => value + 1); }} />
        {urgentReminderCount > 0 && <ReminderCenter compact priority="urgent" notificationSource={false} reminders={reminders} states={planning.states} scopeKey={workspaceId} canWrite={!readOnly && planning.ready && !planning.busy} onState={planning.reminder} asOf={reminderToday} onAction={openReminder} onViewAll={() => navigate("reminders")} />}
        {!readOnly && ready && accounts.ready && <DashboardSetup hasAccount={accounts.accounts.length > 0} hasEntry={entries.some(entry => !entry.deleted_at)} canWrite={canWrite && !accounts.busy} onAccounts={() => navigate("accounts")} onEntry={() => setEditor({type:"expense"})} />}
        <section className="dashboard-month" aria-label={t("Monthly summary", "ماہانہ خلاصہ")}>
          {periodPicker}
          <MonthClosing state={closing.state} month={month} day={reminderToday} ready={closing.ready} busy={closing.busy} error={closing.error} canWrite={canWrite&&accounts.ready&&udhar.ready&&!accounts.busy} totals={summary} canDownload={ready&&accounts.ready} exportBusy={exportBusy} onDownload={downloadPdf} onSelect={selectMonth} onRetry={closing.retry} onApply={async(selected,action)=>{const next=await closing.apply(selected,action);selectMonth(action==="close"?selected:next.open_month);setNotice(action==="close"?t("Month closed. Download a PDF if you want, or select Start next month to continue.","ماہ بند ہو گیا۔ چاہیں تو پی ڈی ایف ڈاؤن لوڈ کریں، یا اگلا ماہ شروع کریں۔"):t("Month reopened. Your records have not changed.","ماہ دوبارہ کھل گیا۔ آپ کے اندراجات برقرار ہیں۔"));}} />
          <div className="ws-stats">
            <Stat title={t("Money received", "موصولہ رقم")} value={summary.income} icon={Wallet} detail={t("Income received in the selected period", "منتخب ماہ میں موصولہ آمدنی")} color="income" loading={loading} />
            <Stat title={t("Money spent", "ادا شدہ خرچ")} value={summary.expense} icon={CreditCard} detail={t("Expenses paid in the selected period", "منتخب ماہ میں ادا شدہ اخراجات")} color="expense" loading={loading} />
            <Stat title={t("Received minus spent", "آمدنی منفی خرچ")} value={summary.net} icon={ChartNoAxesCombined} detail={t("Period difference, separate from your balance", "ماہانہ فرق، آپ کے بیلنس سے الگ")} color="net" loading={loading} />
          </div>
        </section>
        {transactionTable}
        <ReminderCenter compact priority="upcoming" reminders={reminders} states={planning.states} scopeKey={workspaceId} canWrite={!readOnly && planning.ready && !planning.busy} onState={planning.reminder} asOf={reminderToday} loading={loading || planning.loading || udhar.loading} warning={planning.error || udhar.error} onAction={openReminder} onViewAll={() => navigate("reminders")} />
      </div>}
      {view==='accounts'&&<AccountsWorkspace accounts={accounts.accounts} transfers={accounts.transfers} entries={entries} loans={udhar.loans} payments={udhar.payments} salePayments={sales.payments} stockPurchases={sales.purchases} loading={accounts.loading||loading||udhar.loading} error={accounts.error||udhar.error} canWrite={canWrite&&accounts.ready&&!accounts.busy} onSave={accounts.saveAccount} onArchive={accounts.archiveAccount} onTransfer={accounts.saveTransfer} onRetry={accounts.retry}/>}
      {view === "business" && <SalesWorkspace accounts={accounts.accounts} businesses={sales.businesses} customers={sales.customers} sales={sales.sales} payments={sales.payments} purchases={sales.purchases} loading={sales.loading} error={sales.error} canWrite={canWrite && sales.ready && !sales.busy} onRetry={sales.retry} onSaveBusiness={sales.saveBusiness} onArchiveBusiness={sales.archiveBusiness} onSaveCustomer={sales.saveCustomer} onArchiveCustomer={sales.archiveCustomer} onSaveSale={sales.saveSale} onDeleteSale={sales.removeSale} onSavePayment={sales.savePayment} onDeletePayment={sales.removePayment} onSavePurchase={sales.savePurchase} onDeletePurchase={sales.removePurchase} />}
      {view==='forecast'&&<ForecastWorkspace accounts={accounts.accounts} transfers={accounts.transfers} entries={entries} loans={udhar.loans} payments={udhar.payments} schedules={planning.schedules} occurrences={planning.occurrences} loading={loading||accounts.loading||udhar.loading||planning.loading} error={accounts.error||udhar.error||planning.error}/>}
      {view==='team'&&team&&<TeamWorkspace team={team} actorId={actorId||userId} demo={demo} onDataChange={()=>{void reloadLedger();planning.reload();}}/>}
      {view==='data'&&<RecoveryWorkspace ownerId={userId} workspaceId={workspaceId} demo={demo} readOnly={readOnly} onChanged={async()=>{await reloadLedger();await planning.reload();udhar.retry();accounts.retry();salaries.retry();extras.retry();sales.retry();}}><DataTools entries={entries} disabled={!canWrite} onImport={async(rows,request)=>{if(!canWrite)throw new Error('This workspace is not ready for changes.');if(demo){setEntries(current=>{const seen=new Set(current.map(entryFingerprint));return [...current,...rows.filter(row=>{const key=entryFingerprint(row);if(seen.has(key))return false;seen.add(key);return true;}).map(row=>({...normalizeEntry(row),id:createDemoId(),created_at:new Date().toISOString()}))];});}else{const {error}=await supabase().rpc('ledger_import_csv',{p_rows:rows,p_request:request,p_workspace:workspaceId});if(error)throw error;await reloadLedger();}}}/></RecoveryWorkspace>}
      {view === "salaries" && <><SalariesWorkspace salaries={salaries} planning={planning} entries={entries} month={month} onMonthChange={setMonth} canWrite={canWrite} onPay={setPayingExpense}/><SalaryAdvances extras={extras} employees={salaries.employees} entries={entries} accounts={accounts.accounts} month={month} canWrite={canWrite} salaryBills={salaryBills}/></>}
      {view === "recurring" && <PlanningWorkspace accounts={accounts.accounts} readOnly={readOnly} planning={planning} categories={categories} salaryScheduleIds={salaries.employees.map(e=>e.schedule_id)} onBill={openBill}/>}
      {view === "reminders" && <ReminderCenter reminders={reminders} states={planning.states} scopeKey={workspaceId} canWrite={!readOnly&&planning.ready&&!planning.busy} onState={planning.reminder} onAction={openReminder} warning={planning.error||(!udhar.ready?"Udhar reminders are unavailable until Udhar records finish loading.":undefined)}/>}
      {view === "transactions" && <><TodaySpending entries={entries} loading={loading} onView={() => navigate("transactions", {period:"today", type:"expense"})} />{transactionTable}</>}
      {view === "categories" && <><div className="ws-category-intro"><Tag size={22} /><p><strong>Start with the essentials. Add your own.</strong><br />Categories make your monthly reports easier to understand. Your custom categories are private to your account.</p></div>{(["expense", "income"] as const).map(type => <section className="ws-category-section" key={type}><div className="ws-section-header"><div><h2>{type === "expense" ? "Expense categories" : "Income sources"}</h2><p>{categories.filter(c => c.type === type).length} ways to keep your records organised</p></div>{type === "income" && <Button variant="outline" size="sm" onClick={() => { setCategoryType("income"); setCategoryModal(true); setModalError(""); }} disabled={!canWrite}><Plus />New income source</Button>}<span className={`ws-type-label ${type}`}>{type === "expense" ? <Minus size={15} /> : <Plus size={15} />}{type === "expense" ? "Money out" : "Money in"}</span></div><div className="ws-category-grid">{categories.filter(c => c.type === type).map((c, i) => <div className="ws-category-item" key={c.id}><span className="ws-category-symbol" style={{ background: `${palette[i % palette.length]}15`, color: palette[i % palette.length] }}><Tag size={17} /></span><strong>{c.name}</strong>{c.custom && <span className="ws-custom-label">Custom</span>}</div>)}</div></section>)}</>}
      {view === "reports" && <><OverviewCharts entries={entries} month={month} startDay={startDay} /><IncomeSources totals={categoryTotals(summary.cashRows, "income")} total={summary.income} onAdd={() => setEditor({ type: "income" })} ready={canWrite} /><Reports summary={summary} month={month} startDay={startDay} exportBusy={exportBusy} ready={ready} onExport={exportPdf} demo={demo} udharAvailable={udhar.ready} /></>}
      {view === "insights" && <Insights profile={profile} summary={summary} totals={totals} month={month} startDay={startDay} />}
      {view === "tax" && <PakistanTax />}
      {view === "udhar" && <UdharWorkspace key={udharDraft?JSON.stringify(udharDraft):udharFocus||"udhar"} initialLoanId={udharFocus} loans={udhar.loans} payments={udhar.payments} loading={udhar.loading} error={udhar.error} accounts={accounts.accounts} initialDraft={udharDraft} canWrite={!readOnly && udhar.ready && !udhar.busy && !mutationBusy} onRetry={udhar.retry} onSaveLoan={udhar.saveLoan} onDeleteLoan={udhar.removeLoan} onSavePayment={udhar.savePayment} onDeletePayment={udhar.removePayment} />}
      {view === "settings" && <div className="ws-settings-grid"><section className="ws-card"><div className="ws-section-header"><div><h2>Your profile</h2><p>A little context helps make this space useful.</p></div><div className="ws-avatar ws-large-avatar">{profile.display_name.slice(0, 1).toUpperCase()}</div></div><dl className="ws-profile-details"><div><dt>Name</dt><dd>{profile.display_name}</dd></div><div><dt>Email</dt><dd>{demo ? "Demo workspace · no account" : email}</dd></div><div><dt>Using Hisabivo for</dt><dd>{purposeName}</dd></div>{profile.business_name && <div><dt>Business name</dt><dd>{profile.business_name}</dd></div>}<div><dt>Heard about us through</dt><dd>{referralSources.find(s => s.id === profile.referral_source)?.name || "—"}{profile.referral_details ? ` · ${profile.referral_details}` : ""}</dd></div><div><dt>Currency</dt><dd>PKR — Pakistani rupee</dd></div></dl>{!demo && <Button asChild variant="outline"><Link href="/onboarding/?edit=1"><Pencil />Edit profile & goals</Link></Button>}</section><div className="ws-settings-stack"><CycleSettings state={closing.state} day={reminderToday} ready={closing.ready} busy={closing.busy} canWrite={canWrite} error={closing.error} onRetry={closing.retry} onSave={saveCycle}/><section className="ws-card"><div className="ws-section-header"><div><h2>Your goals</h2><p>What you’d like to work toward.</p></div><TrendingUp size={20} /></div><div className="ws-goal-tags">{profile.goals.map(g => <span key={g}><Check size={15} />{goals.find(goal => goal.id === g)?.name || g}</span>)}</div></section><section className="ws-card ws-privacy-card"><ShieldCheck size={25} /><h2>{demo ? "Just a look around" : "Your records belong to you"}</h2><p>{demo ? "This workspace contains sample records and any demo changes you make in this browser. Nothing here is copied to your real account." : "Your profile stays private. Financial records belong to the selected workspace and are visible only to its owner and invited accountant. Staff can see only their own proposals. PDF reports are generated on your device."}</p>{demo ? <Button variant="outline" onClick={() => { setClearDemo(true); setModalError(""); }}><Trash2 />Clear demo records</Button> : <Button variant="outline" onClick={exit} disabled={exitBusy || mutationBusy || udhar.busy}><LogOut />Sign out</Button>}</section></div></div>}
      </>}<footer className="ws-footer"><span>hisabivo<span>.</span> <span>A little clearer, every day.</span></span><FounderAttribution /><span><ShieldCheck size={14} />{demo ? "Demo data · stored in this browser" : "Your private money space"}</span></footer></main></div>
      {detailEntry && <TransactionDetailsDialog entry={detailEntry} accounts={accounts.accounts} accountsReady={accounts.ready} canWrite={canWrite} onClose={() => setDetailId(null)} onEdit={entry => setEditor({type:entry.type,entry})} onDelete={entry => { setDeleting(entry); setModalError(""); }} onReceipts={setReceiptEntry} onMarkPaid={setPayingExpense} />}
      {quickOpen&&<QuickEntryDialog ownerId={userId} workspaceId={workspaceId} demo={demo} readOnly={readOnly} categories={categories} onClose={()=>setQuickOpen(false)} onDraft={(draft,intent)=>{setQuickOpen(false);if(intent?.kind==='udhar_given'||intent?.kind==='udhar_taken'){setUdharDraft({direction:intent.kind==='udhar_given'?'given':'taken',person:intent.person,amount_paisa:draft.amount_paisa,date:draft.date,notes:draft.notes});navigate('udhar');}else setEditor({type:draft.type||'expense',draft});}}/>}
      {receiptEntry&&<Dialog open onOpenChange={o=>{if(!o)setReceiptEntry(null);}}><DialogContent><DialogTitle className="dialog-title">{t('Transaction receipts','لین دین کی رسیدیں')}</DialogTitle><DialogDescription className="dialog-description">{receiptEntry.description}</DialogDescription><ReceiptAttachments entryId={receiptEntry.id} ownerId={userId} workspaceId={workspaceId} demo={demo} readOnly={readOnly}/></DialogContent></Dialog>}
      {notice && <div className="ws-toast" role="status"><Check size={18} /><span>{notice}</span><button type="button" aria-label="Dismiss notification" onClick={() => setNotice("")}><X size={16} /></button></div>}
      {payingExpense && entries.some(e=>e.id===payingExpense.id) && <ExpensePaymentDialog accounts={accounts.accounts} readOnly={readOnly} entry={entries.find(e=>e.id===payingExpense.id)!} onClose={()=>setPayingExpense(null)} onRecord={handleRecordPayment} onRemove={handleRemovePayment}/>}
      {editor && <EntryDialog key={editor.entry?.id || editor.type} entry={editor.entry} initialType={editor.type} draft={editor.draft} accounts={accounts.accounts} categories={categories} onClose={() => setEditor(null)} onSave={handleSave} onAddCategory={persistCategory} onExpectedIncome={handleExpectedIncome} onQuickEntry={() => { setEditor(null); setQuickOpen(true); }} />}
      <Dialog open={Boolean(deleting)} onOpenChange={open => { if (!open && !mutationBusy) setDeleting(null); }}><DialogContent><div className="ws-delete-icon"><Trash2 size={22} /></div><DialogTitle className="dialog-title">Delete this transaction?</DialogTitle><DialogDescription className="dialog-description">{deleting?.description} · {deleting ? money(deleting.amount_paisa) : ""}. This will remove the entry and update your totals. You can restore it from Data & recovery.</DialogDescription>{modalError && <p role="alert" className="error-message">{modalError}</p>}<div className="dialog-actions"><Button variant="outline" disabled={mutationBusy} onClick={() => setDeleting(null)}>Keep transaction</Button><Button variant="destructive" disabled={mutationBusy} onClick={confirmDelete}>{mutationBusy && <LoaderCircle className="animate-spin" />}Delete transaction</Button></div></DialogContent></Dialog>
      <Dialog open={categoryModal} onOpenChange={open => { if (!mutationBusy) setCategoryModal(open); }}><DialogContent><div className="modal-icon"><Tag size={22} /></div><DialogTitle className="dialog-title">{categoryType === "income" ? "A source of income of your own." : "A category of your own."}</DialogTitle><DialogDescription className="dialog-description">Make room for the things that matter to you.</DialogDescription><form onSubmit={createCategory} className="entry-form"><fieldset disabled={mutationBusy} className="form-fieldset"><label>{categoryType === "income" ? "Income source name" : "Category name"}<Input name="name" placeholder={categoryType === "income" ? "e.g. Acme salary or weekend tutoring" : "e.g. Weekend business"} maxLength={60} required autoFocus /></label><label>Used for<Select value={categoryType} onChange={e => setCategoryType(e.target.value as EntryType)}><option value="expense">Expenses</option><option value="income">Income</option></Select></label></fieldset>{modalError && <p role="alert" className="error-message">{modalError}</p>}<div className="dialog-actions"><Button variant="outline" disabled={mutationBusy} onClick={() => setCategoryModal(false)}>Cancel</Button><Button type="submit" disabled={mutationBusy}>{mutationBusy && <LoaderCircle className="animate-spin" />}{categoryType === "income" ? "Create income source" : "Create category"}</Button></div></form></DialogContent></Dialog>
      <Dialog open={clearDemo} onOpenChange={setClearDemo}><DialogContent><DialogTitle className="dialog-title">Clear the demo ledger?</DialogTitle><DialogDescription className="dialog-description">All sample transactions, demo edits, custom categories, recurring schedules, reminders, employees, businesses, customers, sales, stock purchases, and Udhar records in this browser will be removed. Your real account is unaffected.</DialogDescription><div className="dialog-actions"><Button variant="outline" onClick={() => setClearDemo(false)}>Keep records</Button><Button variant="destructive" onClick={() => { setEntries([]); setCustomCategories([]); udhar.clearDemo(); planning.clearDemo(); salaries.clearDemo(); accounts.clearDemo(); extras.clearDemo(); closing.clearDemo(); sales.clearDemo();setMonth(reminderToday.slice(0,7)); for(let i=localStorage.length-1;i>=0;i--){const key=localStorage.key(i);if(key?.startsWith('hisabivo.demo.')&&!['hisabivo.demo.ledger.v1','hisabivo.demo.udhar.v1','hisabivo.demo.planning.v1','hisabivo.demo.salaries.v1','hisabivo.demo.salary-extras.v1'].includes(key))localStorage.removeItem(key);} setClearDemo(false); setNotice("Demo records cleared. Start with a blank ledger."); }}>Clear demo records</Button></div></DialogContent></Dialog>
    </div>;
}

function IncomeSources({ totals, total, onAdd, ready }: { totals: { name: string; amount: number }[]; total: number; onAdd: () => void; ready: boolean }) {
  return <section className="ws-card ws-income-sources" aria-labelledby="income-sources-heading"><div className="ws-section-header"><div><h2 id="income-sources-heading">Income by source</h2><p>Every source, together in your monthly picture.</p></div><Button variant="outline" size="sm" onClick={onAdd} disabled={!ready}><Plus />Record income</Button></div>{totals.length ? <><div className="ws-income-source-grid">{totals.map((source, i) => <div className="ws-income-source-row" key={source.name}><div><span><i style={{ background: palette[i % palette.length] }} />{source.name}</span><strong>{money(source.amount)}</strong></div><div className="ws-income-source-track" aria-hidden="true"><i style={{ width: `${source.amount / total * 100}%`, background: palette[i % palette.length] }} /></div></div>)}</div><div className="ws-income-source-total"><span>{totals.length} {totals.length === 1 ? "source" : "sources"} this month</span><strong>Total received {money(total)}</strong></div></> : <EmptyState title="One income source or several — all welcome" description="Record salary, client payments, rent, and any other income. Add your own named sources as you go." />}</section>;
}

function EmptyState({ title, description }: { title: string; description: string }) { return <div className="ws-empty"><span><BookOpen size={25} /></span><h3>{title}</h3><p>{description}</p></div>; }
function Stat({ title, value, icon: Icon, detail, color, loading }: { title: string; value: number; icon: typeof Wallet; detail: string; color: string; loading: boolean }) { return <section className={`ws-stat ws-stat-${color}`}><div><span>{title}</span><span className="ws-stat-icon"><Icon size={19} strokeWidth={1.7} /></span></div><strong>{loading ? <span className="ws-loading-number" /> : money(value)}</strong><p>{detail}</p></section>; }
function Reports({ summary, month, startDay, exportBusy, ready, onExport, demo, udharAvailable }: { summary: ReturnType<typeof monthSummary>; month: string; startDay: number; exportBusy: boolean; ready: boolean; onExport: () => void; demo: boolean; udharAvailable: boolean }) {
  return <div className="ws-report-layout"><section className="ws-report-preview"><div className="ws-report-paper"><div className="ws-report-paper-header"><div><BookOpen size={24} /><strong>hisabivo.</strong></div><span>MONTHLY STATEMENT</span></div><div className="ws-report-title"><span>{demo ? "DEMO REPORT" : "YOUR PRIVATE RECORDS"}</span><h2>{periodLabel(month,startDay)}</h2><p>Income, paid expenses & the details in between.</p></div><div className="ws-report-totals"><div><span>Income received</span><strong>{money(summary.income)}</strong></div><div><span>Expenses paid</span><strong>{money(summary.expense)}</strong></div><div><span>Net this period</span><strong>{money(summary.net)}</strong></div></div><div className="ws-report-balance"><span>{udharAvailable ? "Opening recorded cash" : "Opening income/expense balance"} <strong>{money(summary.opening)}</strong></span><span>{udharAvailable ? "Closing recorded cash" : "Closing income/expense balance"} <strong>{money(summary.closing)}</strong></span></div><h3>Paid spending breakdown</h3>{categoryTotals(summary.cashRows).slice(0, 5).map(c => <div className="ws-report-category" key={c.name}><span>{c.name}</span><strong>{money(c.amount)}</strong></div>)}{!summary.expense && <p className="muted">No paid expenses recorded this period.</p>}<div className="ws-report-paper-foot"><span>Currency: PKR</span><span>{summary.rows.length} income/expense entries</span></div></div><p className="ws-report-caption">A preview of your statement. {udharAvailable ? "The PDF includes income, expenses, and Udhar cash movements for this period." : "Udhar is unavailable. This report covers income and expenses only."}</p></section><section className="ws-card ws-report-download"><span className="ws-report-file-icon"><FileText size={31} /></span><span className="ws-eyebrow">YOUR SELECTED PERIOD, TO KEEP</span><h2>Your records.<br />Ready when you are.</h2><p>Download a clear period statement to review, print, or share on your terms.</p><ul><li><Check size={17} /> Income and expense totals</li><li><Check size={17} /> Opening and closing balances</li><li><Check size={17} /> Category breakdowns</li><li><Check size={17} /> Transaction details and separate expected expenses</li>{udharAvailable && <li><Check size={17} /> Udhar movements and outstanding balances</li>}</ul><Button size="lg" onClick={onExport} disabled={!ready || exportBusy}>{exportBusy ? <LoaderCircle className="animate-spin" /> : <Download />}Download {periodLabel(month,startDay)} PDF</Button><span className="ws-report-local"><ShieldCheck size={14} />Generated on your device</span></section></div>;
}
function Insights({ profile, summary, totals, month, startDay }: { profile: Profile; summary: ReturnType<typeof monthSummary>; totals: { name: string; amount: number }[]; month: string; startDay: number }) {
  const tips: { title: string; description: string; label: string; icon: typeof Lightbulb }[] = [];
  if (totals[0]) tips.push({ title: `${totals[0].name} is your largest expense category.`, description: `${money(totals[0].amount)} went here in ${periodLabel(month,startDay)} — ${Math.round(totals[0].amount / summary.expense * 100)}% of your recorded spending. Review its entries to see which costs are essential and which are flexible.`, label: "FROM YOUR RECORDS", icon: ChartNoAxesCombined });
  else tips.push({ title: "Start with a few everyday entries.", description: "Record your income and a few expenses. As your ledger fills up, you’ll be able to see your largest spending categories and how much remains each month.", label: "A GOOD FIRST STEP", icon: BookOpen });
  if (profile.goals.includes("save_more")) tips.push({ title: summary.income > 0 && summary.net > 0 ? "Give your unspent income a clear purpose." : "Make a little room to save.", description: summary.income > 0 && summary.net > 0 ? `Your recorded income exceeds expenses by ${money(summary.net)} this month. Check upcoming costs before deciding what amount to set aside.` : "Review recurring subscriptions and flexible expenses first. A small, realistic savings target is easier to track consistently.", label: "YOUR GOAL · SAVE MORE", icon: Leaf });
  if (profile.goals.includes("grow_audience")) tips.push({ title: "Connect your marketing effort to real results.", description: "Record promotion costs under Advertising. Keep a simple weekly note of the content you published, enquiries received, and which channels brought them. Compare these before increasing your spending.", label: "YOUR GOAL · GROW YOUR AUDIENCE", icon: TrendingUp });
  if (profile.goals.includes("manage_cashflow") || profile.purpose !== "personal") tips.push({ title: "Keep business costs visible.", description: "Record client or sales payments when received, and keep business expenses in consistent categories. Review your monthly net alongside upcoming bills so a profitable-looking month doesn’t hide costs still to come.", label: "YOUR GOAL · CASH FLOW", icon: Wallet });
  if (profile.goals.includes("understand_spending")) tips.push({ title: "Check in at the same time each week.", description: "Review uncategorised or repeated expenses, add anything you missed, and download your monthly statement when you want a complete view. Consistent entries make the comparison more useful.", label: "YOUR GOAL · UNDERSTAND SPENDING", icon: CalendarDays });
  return <><div className="ws-insights-intro"><span><Sparkles size={24} /></span><div><h2>Built around your goals.</h2><p>These suggestions use your selected goals and recorded monthly totals. They’re a starting point for your own review.</p></div><span className="ws-insights-badge">Practical guidance</span></div><div className="ws-insight-grid">{tips.map(t => <section className="ws-card ws-insight-card" key={t.title}><div className="ws-insight-top"><span className="ws-eyebrow">{t.label}</span><t.icon size={22} /></div><h2>{t.title}</h2><p>{t.description}</p></section>)}</div><p className="ws-insights-footnote">Your ledger shows the records you enter; it doesn’t connect to your bank or account for unrecorded bills.</p></>;
}
