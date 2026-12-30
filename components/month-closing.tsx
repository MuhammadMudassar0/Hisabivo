"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, Download, LockKeyhole, LoaderCircle, RotateCcw } from "lucide-react";
import { money, shiftMonth } from "@/lib/ledger";
import { periodLabel, periodRange } from "@/lib/reporting-period";
import type { MonthAction, MonthState } from "@/lib/month-closing";
import { useLocale } from "./locale-provider";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

type Props = {
  state:MonthState|null;month:string;day:string;ready:boolean;busy:boolean;error:string;canWrite:boolean;
  totals:{opening:number;income:number;expense:number;closing:number;expected:number;loanIn?:number;loanOut?:number;startingAdjustments?:number};
  canDownload:boolean;exportBusy:boolean;onDownload:()=>Promise<void>;
  onSelect:(month:string)=>void;onApply:(month:string,action:MonthAction)=>Promise<void>;onRetry:()=>void;
};
export default function MonthClosing({state,month,day,ready,busy:closingBusy,error,canWrite,totals,canDownload,exportBusy,onDownload,onSelect,onApply,onRetry}:Props){
  const {t,locale}=useLocale();
  const [confirm,setConfirm]=useState<MonthAction|null>(null),[actionError,setActionError]=useState("");
  const [pdfError,setPdfError]=useState("");
  useEffect(()=>{setPdfError("");},[month]);
  const busy=closingBusy||exportBusy;
  const closed=state?.closed_months.includes(month);
  const isOpen=Boolean(state&&month===state.open_month);
  const canReopen=Boolean(closed&&state&&month===shiftMonth(state.open_month,-1));
  const showNextMonth=!ready||isOpen||canReopen;
  const startDay=state?.cycle_start_day||1;
  const displayMonth=(value:string)=>periodLabel(value,startDay,locale==="ur"?"ur-PK":"en-GB");
  const label=displayMonth(month);
  async function download(){if(busy||!canDownload)return;setPdfError("");try{await onDownload();}catch(reason){setPdfError(t("Could not create your PDF: ","پی ڈی ایف نہیں بن سکی: ")+(reason instanceof Error?reason.message:t("Try again, or continue without a PDF.","دوبارہ کوشش کریں، یا پی ڈی ایف کے بغیر جاری رکھیں۔")));}}
  const downloadButton=<Button variant="outline" disabled={!canDownload||busy} onClick={download}>{exportBusy?<LoaderCircle className="animate-spin"/>:<Download size={15}/>} {exportBusy?t("Preparing PDF…","پی ڈی ایف بن رہی ہے…"):t("Download PDF","پی ڈی ایف ڈاؤن لوڈ کریں")}</Button>;
  async function apply(){if(!confirm||busy)return;setActionError("");try{await onApply(month,confirm);setConfirm(null);}catch(reason){setActionError(reason instanceof Error?reason.message:"This month could not be updated.");}}
  return <section className="month-closing" aria-label={t("Period status","ماہ کی حالت")}>
    <div className="mc-status"><span className={`mc-icon${closed?" is-closed":""}`}>{closed?<Check size={18}/>:<LockKeyhole size={18}/>}</span><div>
      <strong>{!ready?error?t("Period closing unavailable","ماہ بند کرنا دستیاب نہیں"):t("Loading period settings…","ماہ کی ترتیبات لوڈ ہو رہی ہیں…"):closed?t(`${label} · Closed`,`${label} · بند`):state&&month===state.open_month?t(`${label} · Open`,`${label} · کھلا`):t(`${label} · History`,`${label} · سابقہ حساب`)}</strong>
      <p>{error||(canReopen?t("This month is closed. Download a PDF to save or print, or select Start next month. Your remaining recorded balance carries forward.","یہ ماہ بند ہے۔ محفوظ کرنے یا پرنٹ کے لیے پی ڈی ایف ڈاؤن لوڈ کریں، یا اگلا ماہ شروع کریں۔ باقی درج شدہ بیلنس اگلے ماہ منتقل ہو گا۔"):t("Close this month after reviewing it, then select Start next month. Your remaining recorded balance carries forward.","حساب دیکھنے کے بعد یہ ماہ بند کریں، پھر اگلا ماہ شروع کریں۔ باقی درج شدہ بیلنس اگلے ماہ منتقل ہو گا۔"))}</p>
      {!confirm&&pdfError&&<p className="error-message" role="alert">{pdfError}</p>}
    </div></div>
    <div className="mc-controls">
      {error&&<Button variant="outline" onClick={onRetry}>{t("Try again","دوبارہ کوشش کریں")}</Button>}
      {ready&&state&&month!==state.open_month&&!canReopen&&<Button variant="outline" disabled={busy} onClick={()=>onSelect(state.open_month)}>{t(`Open month: ${displayMonth(state.open_month)}`,`کھلا ماہ: ${displayMonth(state.open_month)}`)}</Button>}
      {ready&&state&&month===state.open_month&&<Button variant="outline" disabled={!canWrite||busy||periodRange(month,startDay).start>day} onClick={()=>{setConfirm("close");setActionError("");}}><LockKeyhole size={15}/>{t("Close month","ماہ بند کریں")}</Button>}
      {ready&&canReopen&&<Button variant="outline" disabled={!canWrite||busy} onClick={()=>{setConfirm("reopen");setActionError("");}}><RotateCcw size={15}/>{t("Reopen month","ماہ دوبارہ کھولیں")}</Button>}
      {ready&&closed&&downloadButton}
      {showNextMonth&&<Button disabled={!ready||!canReopen||busy} title={canReopen&&state?displayMonth(state.open_month):t("Close this month first","پہلے یہ ماہ بند کریں")} onClick={()=>{if(state&&canReopen)onSelect(state.open_month);}}>{t("Start next month","اگلا ماہ شروع کریں")}<ArrowRight size={15}/></Button>}
    </div>
    <Dialog open={Boolean(confirm)} onOpenChange={open=>{if(!open&&!busy)setConfirm(null);}}><DialogContent onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onPointerDownOutside={event=>{if(busy)event.preventDefault();}}>
      <DialogTitle className="dialog-title">{confirm==="reopen"?t(`Reopen ${label}?`,`${label} دوبارہ کھولیں؟`):t(`Close ${label}?`,`${label} بند کریں؟`)}</DialogTitle>
      <DialogDescription className="dialog-description">{confirm==="reopen"?t("Make this your open month again. Your financial records stay in place.","اس ماہ کو دوبارہ کھلا ماہ بنائیں۔ مالی اندراجات اپنی جگہ رہیں گے۔"):t(`Review this month before continuing to ${displayMonth(shiftMonth(month,1))}. After closing, select Start next month to view it. Salary and expenses keep their actual dates.`,`${displayMonth(shiftMonth(month,1))} شروع کرنے سے پہلے حساب دیکھیں۔ بند کرنے کے بعد اگلا ماہ شروع کریں منتخب کریں۔ تنخواہ اور اخراجات کی اصل تاریخیں برقرار رہیں گی۔`)}</DialogDescription>
      {confirm==="close"&&<><dl className="mc-review">
        {[[t("Opening recorded balance","ابتدائی درج شدہ بیلنس"),totals.opening],[t("Money received","موصولہ رقم"),totals.income],[t("Money spent","ادا شدہ خرچ"),totals.expense],...(totals.loanIn?[[t("Udhar money in","ادھار سے موصولہ رقم"),totals.loanIn]]:[]),...(totals.loanOut?[[t("Udhar money out","ادھار میں ادا شدہ رقم"),totals.loanOut]]:[]),...(totals.startingAdjustments?[[t("Account starting balances added","اکاؤنٹس کے شامل شدہ ابتدائی بیلنس"),totals.startingAdjustments]]:[]),[t("Unpaid bills from this period","اس ماہ کے بقایا بل"),totals.expected],[t("Balance carried forward","اگلے ماہ جانے والا بیلنس"),totals.closing]].map(([name,value])=><div key={name}><dt>{name}</dt><dd><bdi>{money(Number(value),true)}</bdi></dd></div>)}
      </dl><p className="mc-help">{t("Closing marks the period as reviewed. Outstanding bills remain due. Corrections to past entries update reports and carried balances.","بند کرنے سے ماہ نظرثانی شدہ ہو گا۔ بقایا بل واجب الادا رہیں گے۔ سابقہ اندراجات کی درستگی سے رپورٹس اور منتقل شدہ بیلنس بدلیں گے۔")}</p>{day>=periodRange(month,startDay).start&&day<=periodRange(month,startDay).end&&<p className="mc-help">{t("This period is still in progress. Close it only when you are ready.","یہ دور ابھی جاری ہے۔ تیار ہونے پر ہی اسے بند کریں۔")}</p>}</>}
      {actionError&&<p className="error-message" role="alert">{actionError}</p>}
      {confirm==="close"&&<div className="mc-pdf-option"><p className="mc-help">{t("Want a copy to save or print? Download this month’s PDF. This is optional; you can close the month and continue without it.","محفوظ کرنے یا پرنٹ کے لیے نقل چاہیے؟ اس ماہ کی پی ڈی ایف ڈاؤن لوڈ کریں۔ یہ اختیاری ہے؛ آپ اس کے بغیر بھی ماہ بند کر کے آگے بڑھ سکتے ہیں۔")}</p>{downloadButton}{pdfError&&<p className="error-message" role="alert">{pdfError}</p>}</div>}
      <div className="dialog-actions"><Button variant="outline" disabled={busy} onClick={()=>setConfirm(null)}>{t("Cancel","منسوخ کریں")}</Button><Button disabled={busy} onClick={apply}>{closingBusy&&<LoaderCircle className="animate-spin"/>}{confirm==="reopen"?t("Reopen month","ماہ دوبارہ کھولیں"):t("Confirm close month","ماہ بند کرنے کی تصدیق")}</Button></div>
    </DialogContent></Dialog>
  </section>;
}
