"use client";

import {useMemo} from 'react';
import {Banknote,Landmark,LoaderCircle,RefreshCw,Smartphone,Wallet} from 'lucide-react';
import {accountBalanceSummary,accountMonthlyBalanceSummary,accountCashMovements,type Account,type AccountLoan,type AccountLoanPayment,type AccountTransaction,type AccountTransfer} from '@/lib/accounts';
import {money} from '@/lib/ledger';
import {periodLabel,periodRange} from '@/lib/reporting-period';
import {displayDate} from '@/lib/urdu-labels';
import {usePakistanDate} from './use-pakistan-date';
import {useLocale} from './locale-provider';
import {Button} from './ui/button';
import type {SalePayment,StockPurchase} from '@/lib/sales';
import '@/app/money-balances.css';

type Props={accounts:Account[];entries:AccountTransaction[];loans:AccountLoan[];payments:AccountLoanPayment[];transfers:AccountTransfer[];salePayments?:SalePayment[];stockPurchases?:StockPurchase[];loading?:boolean;error?:string;onManage?:()=>void;onRetry?:()=>void;compact?:boolean;period?:{month:string;startDay:number}};
export default function MoneyBalances({accounts,entries,loans,payments,transfers,salePayments=[],stockPurchases=[],loading=false,error='',onManage,onRetry,compact=false,period}:Props){
 const{t,locale}=useLocale(),day=usePakistanDate();
 const range=period?periodRange(period.month,period.startDay):undefined;
 const rangeStart=range?.start,rangeEnd=range?.end;
 const summary=useMemo(()=>{
  const movements=accountCashMovements(entries,loans,payments,transfers,salePayments,stockPurchases);
  return rangeStart&&rangeEnd?accountMonthlyBalanceSummary(accounts,movements,rangeStart,rangeEnd):accountBalanceSummary(accounts,movements,day);
 },[accounts,entries,loans,payments,transfers,salePayments,stockPurchases,day,rangeStart,rangeEnd]);
 const available=!loading&&!error;
 const groups=[{key:'cash',title:period?t('Cash activity this month','اس ماہ نقد رقم کا حساب'):t('Cash in hand','نقد رقم'),amount:summary.cash,count:summary.cashAccounts,icon:Banknote,detail:t('Your cash accounts','آپ کے نقد اکاؤنٹس')},
  {key:'bank',title:period?t('Bank activity this month','اس ماہ بینک کا حساب'):t('In bank accounts','بینک اکاؤنٹس میں'),amount:summary.bank,count:summary.bankAccounts,icon:Landmark,detail:period?t('Money in and out this month','اس ماہ کی آمد و خرچ'):t('All recorded bank balances','تمام درج شدہ بینک بیلنس')},
  {key:'wallets',title:period?t('Wallet activity this month','اس ماہ والٹس کا حساب'):t('In mobile wallets','موبائل والٹس میں'),amount:summary.wallets,count:summary.walletAccounts,icon:Smartphone,detail:t('Easypaisa + JazzCash','ایزی پیسہ اور جاز کیش')}];
 const details=<>
   <div className="mb-groups">{groups.map(group=><div className="mb-group" key={group.key}><span className="mb-group-label"><group.icon size={18}/>{group.title}</span><strong className={available&&!group.count?'mb-not-set':''} data-negative={available&&group.amount<0?true:undefined}>{!available?'—':group.count?<bdi>{money(group.amount,true)}</bdi>:t('Not set up','ابھی شامل نہیں')}</strong><p>{group.count?`${group.count} ${t(group.count===1?'account':'accounts',group.count===1?'اکاؤنٹ':'اکاؤنٹس')} · ${group.detail}`:t('Add an account to track this balance.','یہ بیلنس دیکھنے کے لیے اکاؤنٹ شامل کریں۔')}</p></div>)}</div>
   {available&&summary.unassignedCount>0&&<div className="mb-unassigned"><div><strong>{t('Unassigned balance','غیر مختص بیلنس')}<bdi>{money(summary.unassigned,true)}</bdi></strong><p>{t('Included in your total. These records have no money account, so we cannot tell whether this is cash, bank money, or a wallet balance. Choose the account on the original entry or payment.','یہ رقم کل میں شامل ہے۔ ان ریکارڈز کا اکاؤنٹ منتخب نہیں، اس لیے نقد، بینک یا والٹ کا تعین نہیں ہو سکتا۔ اصل اندراج یا ادائیگی میں اکاؤنٹ منتخب کریں۔')}</p></div></div>}
   {available&&!accounts.length&&<p className="mb-setup-note">{t('Start in Accounts & transfers: add Cash in hand, your bank, or a wallet. Enter the balance at the beginning of your chosen starting date; use a date before the transactions you want to track.','اکاؤنٹس اور منتقلی میں نقد، بینک یا والٹ شامل کریں۔ شروع کی تاریخ کے آغاز کا بیلنس درج کریں اور ایسی تاریخ چنیں جو متعلقہ لین دین سے پہلے ہو۔')}</p>}
   <footer className="mb-explanation"><p>{period?t('Money recorded in the selected month, including Udhar and starting balances added in this month. Each month starts fresh. View accounts for your total recorded balances.','منتخب ماہ کی درج شدہ رقم، بشمول ادھار اور اس ماہ شامل کردہ ابتدائی بیلنس۔ ہر ماہ کا حساب نئے سرے سے شروع ہوتا ہے۔ کل بیلنس کے لیے اکاؤنٹس دیکھیں۔'):t('Based on starting balances and money actually received or paid, including Udhar. Internal transfers keep the total unchanged. Expected income and unpaid bills do not change money you have now.','یہ حساب ابتدائی بیلنس اور ادھار سمیت وصول یا ادا شدہ رقم پر مبنی ہے۔ اکاؤنٹس کے درمیان منتقلی سے کل رقم نہیں بدلتی۔ متوقع آمدن اور بقایا بل موجودہ رقم میں شامل نہیں۔')}</p>{available&&summary.archivedAccounts>0&&<span>{period?t('Archived account activity is included.','محفوظ شدہ اکاؤنٹس کی سرگرمی بھی شامل ہے۔'):t('Archived account balances are included.','محفوظ شدہ اکاؤنٹس کے بیلنس بھی شامل ہیں۔')}</span>}</footer>
 </>;
 return <section className={`money-balances${compact?' mb-compact':''}`} aria-label={period?t('Monthly money balances','ماہانہ رقم کا حساب'):t('Current money balances','موجودہ رقم کا حساب')} aria-busy={loading&&!error}>
  <header className="mb-heading"><div>{!compact&&<span className="mb-eyebrow">{t('WHERE YOUR MONEY STANDS','آپ کی رقم کا حساب')}</span>}<h2>{period?t('Monthly balance','ماہانہ بیلنس'):t('Your recorded balance','آپ کا درج شدہ بیلنس')}</h2><p>{period?periodLabel(period.month,period.startDay,locale==='ur'?'ur-PK':'en-GB'):<>{t('As of today','آج تک')} · {displayDate(day,locale)} · {t('Pakistan time','پاکستانی وقت')}</>}</p></div>{onManage&&<Button variant="outline" onClick={onManage}>{t('View accounts','اکاؤنٹس دیکھیں')}</Button>}</header>
  {error?<div className="mb-error" role="alert"><strong>{t('Your balance is not ready yet.','آپ کا بیلنس ابھی دستیاب نہیں۔')}</strong><p>{error}</p>{onRetry&&<Button variant="outline" size="sm" onClick={onRetry}><RefreshCw size={15}/>{t('Try again','دوبارہ کوشش کریں')}</Button>}</div>:<>
   <div className="mb-total"><span className="mb-total-icon"><Wallet size={24}/></span><div>{!compact&&<span>{t('Total recorded money','کل درج شدہ رقم')}</span>}<strong aria-live="polite" data-negative={available&&summary.total<0?true:undefined}>{available?<bdi>{money(summary.total,true)}</bdi>:<span className="mb-loading"><LoaderCircle className="animate-spin" size={20}/>{t('Loading balances…','بیلنس لوڈ ہو رہے ہیں…')}</span>}</strong><p>{period?t('This month’s activity starts at zero. Previous months are available in Month history.','اس ماہ کا حساب صفر سے شروع ہوتا ہے۔ پچھلے ماہ سابقہ ماہ کے حساب میں دستیاب ہیں۔'):t('Based on your entries. Bank balances are not synced automatically.','یہ آپ کے اندراجات کا حساب ہے۔ بینک بیلنس خودکار طور پر حاصل نہیں ہوتا۔')}</p></div></div>
   {compact?<details className="mb-details"><summary>{t('Balance details','بیلنس کی تفصیل')}</summary>{details}</details>:details}
  </>}
 </section>;
}
