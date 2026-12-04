"use client";

import { useState } from "react";
import { Check, LockKeyhole, LoaderCircle, RotateCcw } from "lucide-react";
import { money, shiftMonth } from "@/lib/ledger";
import { periodLabel, periodRange } from "@/lib/reporting-period";
import type { MonthAction, MonthState } from "@/lib/month-closing";
import { useLocale } from "./locale-provider";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

type Props = {
  state:MonthState|null;month:string;day:string;ready:boolean;busy:boolean;error:string;canWrite:boolean;
  totals:{opening:number;income:number;expense:number;closing:number;expected:number;loanIn?:number;loanOut?:number;startingAdjustments?:number};
  onSelect:(month:string)=>void;onApply:(month:string,action:MonthAction)=>Promise<void>;onRetry:()=>void;
};
export default function MonthClosing({state,month,day,ready,busy,error,canWrite,totals,onSelect,onApply,onRetry}:Props){
  const {t,locale}=useLocale();
  const [confirm,setConfirm]=useState<MonthAction|null>(null),[actionError,setActionError]=useState("");
  const closed=state?.closed_months.includes(month);
  const canReopen=Boolean(closed&&state&&month===shiftMonth(state.open_month,-1));
  const startDay=state?.cycle_start_day||1;
  const displayMonth=(value:string)=>periodLabel(value,startDay,locale==="ur"?"ur-PK":"en-GB");
  const label=displayMonth(month);
  async function apply(){if(!confirm||busy)return;setActionError("");try{await onApply(month,confirm);setConfirm(null);}catch(reason){setActionError(reason instanceof Error?reason.message:"This month could not be updated.");}}
  return <section className="month-closing" aria-label={t("Period status","ماہ کی حالت")}>
    <div className="mc-status"><span className={`mc-icon${closed?" is-closed":""}`}>{closed?<Check size={18}/>:<LockKeyhole size={18}/>}</span><div>
      <strong>{!ready?error?t("Period closing unavailable","ماہ بند کرنا دستیاب نہیں"):t("Loading period settings…","ماہ کی ترتیبات لوڈ ہو رہی ہیں…"):closed?t(`${label} · Closed`,`${label} · بند`):state&&month===state.open_month?t(`${label} · Open`,`${label} · کھلا`):t(`${label} · History`,`${label} · سابقہ حساب`)}</strong>
      <p>{error||t("Your period stays open until you close it. Remaining recorded money carries forward.","ماہ آپ کے بند کرنے تک کھلا رہے گا۔ باقی درج شدہ رقم اگلے ماہ منتقل ہو گی۔")}</p>
    </div></div>
    <div className="mc-controls">
      {error&&<Button variant="outline" onClick={onRetry}>{t("Try again","دوبارہ کوشش کریں")}</Button>}
      {ready&&state&&month!==state.open_month&&<Button variant="outline" onClick={()=>onSelect(state.open_month)}>{t(`Open period: ${displayMonth(state.open_month)}`,`کھلا ماہ: ${displayMonth(state.open_month)}`)}</Button>}
      {ready&&state&&month===state.open_month&&<Button variant="outline" disabled={!canWrite||busy||periodRange(month,startDay).start>day} onClick={()=>{setConfirm("close");setActionError("");}}><LockKeyhole size={15}/>{t("Close period","ماہ بند کریں")}</Button>}
      {canReopen&&<Button variant="outline" disabled={!canWrite||busy} onClick={()=>{setConfirm("reopen");setActionError("");}}><RotateCcw size={15}/>{t("Reopen period","ماہ دوبارہ کھولیں")}</Button>}
    </div>
    <Dialog open={Boolean(confirm)} onOpenChange={open=>{if(!open&&!busy)setConfirm(null);}}><DialogContent onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onPointerDownOutside={event=>{if(busy)event.preventDefault();}}>
      <DialogTitle className="dialog-title">{confirm==="reopen"?t(`Reopen ${label}?`,`${label} دوبارہ کھولیں؟`):t(`Close ${label}?`,`${label} بند کریں؟`)}</DialogTitle>
      <DialogDescription className="dialog-description">{confirm==="reopen"?t("Make this your open period again. Your financial records stay in place.","اس ماہ کو دوبارہ کھلا ماہ بنائیں۔ مالی اندراجات اپنی جگہ رہیں گے۔"):t(`Review this period before opening ${displayMonth(shiftMonth(month,1))}. Salary and expenses keep their actual dates.`,`${displayMonth(shiftMonth(month,1))} کھولنے سے پہلے حساب دیکھیں۔ تنخواہ اور اخراجات کی اصل تاریخیں برقرار رہیں گی۔`)}</DialogDescription>
      {confirm==="close"&&<><dl className="mc-review">
        {[[t("Opening recorded balance","ابتدائی درج شدہ بیلنس"),totals.opening],[t("Money received","موصولہ رقم"),totals.income],[t("Money spent","ادا شدہ خرچ"),totals.expense],...(totals.loanIn?[[t("Udhar money in","ادھار سے موصولہ رقم"),totals.loanIn]]:[]),...(totals.loanOut?[[t("Udhar money out","ادھار میں ادا شدہ رقم"),totals.loanOut]]:[]),...(totals.startingAdjustments?[[t("Account starting balances added","اکاؤنٹس کے شامل شدہ ابتدائی بیلنس"),totals.startingAdjustments]]:[]),[t("Unpaid bills from this period","اس ماہ کے بقایا بل"),totals.expected],[t("Balance carried forward","اگلے ماہ جانے والا بیلنس"),totals.closing]].map(([name,value])=><div key={name}><dt>{name}</dt><dd><bdi>{money(Number(value),true)}</bdi></dd></div>)}
      </dl><p className="mc-help">{t("Closing marks the period as reviewed. Outstanding bills remain due. Corrections to past entries update reports and carried balances.","بند کرنے سے ماہ نظرثانی شدہ ہو گا۔ بقایا بل واجب الادا رہیں گے۔ سابقہ اندراجات کی درستگی سے رپورٹس اور منتقل شدہ بیلنس بدلیں گے۔")}</p>{day>=periodRange(month,startDay).start&&day<=periodRange(month,startDay).end&&<p className="mc-help">{t("This period is still in progress. Close it only when you are ready.","یہ دور ابھی جاری ہے۔ تیار ہونے پر ہی اسے بند کریں۔")}</p>}</>}
      {actionError&&<p className="error-message" role="alert">{actionError}</p>}
      <div className="dialog-actions"><Button variant="outline" disabled={busy} onClick={()=>setConfirm(null)}>{t("Cancel","منسوخ کریں")}</Button><Button disabled={busy} onClick={apply}>{busy&&<LoaderCircle className="animate-spin"/>}{confirm==="reopen"?t("Reopen period","ماہ دوبارہ کھولیں"):t("Confirm close period","ماہ بند کرنے کی تصدیق")}</Button></div>
    </DialogContent></Dialog>
  </section>;
}
