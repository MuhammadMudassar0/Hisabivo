import test from 'node:test';
import assert from 'node:assert/strict';
import {periodRange,periodMonth,validCycleDay} from '../lib/reporting-period';
import {changeCycle,changeMonth,validateMonthState,initialOpenMonth} from '../lib/month-closing';
import {monthSummary,pendingExpenses,type Transaction} from '../lib/ledger';
import {cashSummary,type UdharLoan} from '../lib/udhar';
import {accountCashMovements,accountPeriodSummary,type Account} from '../lib/accounts';
import {dateRange,filterTransactions} from '../lib/transaction-filters';
import {createMonthlyPdf} from '../lib/pdf';

const row=(id:string,type:'income'|'expense',amount:number,date:string,extra:Partial<Transaction>={}):Transaction=>({id,type,amount_paisa:amount,date,description:id,category:type==='income'?'Salary':'Groceries',payment_method:'Cash',notes:'',created_at:`${date}T12:00:00Z`,...extra});
const entries=[row('Prior cash','income',50000,'2026-11-23'),row('Payday','income',100000,'2026-11-24'),row('Cycle purchase','expense',20000,'2026-12-23'),row('Next payday','income',200000,'2026-12-24')];

test('salary received on 25 November keeps November and December expenses in one spending cycle',()=>{
 const rows=[
  row('Before payday','expense',5000,'2026-11-24'),
  row('November salary','income',100000,'2026-11-25'),
  row('November groceries','expense',10000,'2026-11-30'),
  row('December fuel','expense',20000,'2026-12-01'),
  row('Last day purchase','expense',5000,'2026-12-24'),
  row('Next salary','income',200000,'2026-12-25'),
  row('Next cycle purchase','expense',40000,'2026-12-25'),
 ];
 const range=periodRange('2026-11',25);
 assert.deepEqual(range,{start:'2026-11-25',end:'2026-12-24'});
 assert.equal(periodMonth('2026-12-07',25),'2026-11');
 const summary=monthSummary(rows,'2026-11',25);
 const filtered=filterTransactions(rows,{range,asOf:'2026-12-24'});
 assert.equal(summary.income,100000);assert.equal(summary.expense,35000);
 assert.equal(filtered.income,summary.income);assert.equal(filtered.expense,summary.expense);
 assert.deepEqual(new Set(filtered.rows.map(entry=>entry.id)),new Set(['November salary','November groceries','December fuel','Last day purchase']));
 const following=monthSummary(rows,'2026-12',25);
 assert.equal(following.opening,summary.closing);
 assert.equal(following.income,200000);assert.equal(following.expense,40000);
 const pdf=createMonthlyPdf(rows,'2026-11','Owner',false,undefined,[],{accounts:[],transfers:[]},undefined,25).output();
 for(const description of ['November salary','November groceries','December fuel','Last day purchase'])assert.ok(pdf.includes(description));
 for(const description of ['Before payday','Next salary','Next cycle purchase'])assert.ok(!pdf.includes(description));
});

test('24th payday uses inclusive 24 November–23 December with no overlap at the next payday',()=>{
 assert.deepEqual(periodRange('2026-11',24),{start:'2026-11-24',end:'2026-12-23'});
 assert.equal(periodMonth('2026-12-23',24),'2026-11');assert.equal(periodMonth('2026-12-24',24),'2026-12');
 assert.deepEqual(periodRange('2026-12',24),{start:'2026-12-24',end:'2027-01-23'});
 assert.equal(initialOpenMonth(entries,'2026-12-23',24),'2026-11');
});
test('all start days retain their anchor across shorter months, leap years and year boundaries without gaps',()=>{
 for(const year of [2026,2027,2028])for(let month=1;month<=12;month++)for(let day=1;day<=31;day++){
  const key=`${year}-${String(month).padStart(2,'0')}`,range=periodRange(key,day);
  const tomorrow=new Date(`${range.end}T12:00:00Z`);tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
  const next=tomorrow.toISOString().slice(0,10);
  assert.equal(periodRange(periodMonth(next,day),day).start,next);
  assert.equal(periodMonth(range.start,day),key);assert.equal(periodMonth(range.end,day),key);
 }
 assert.deepEqual(periodRange('2028-02',31),{start:'2028-02-29',end:'2028-03-30'});
 assert.deepEqual(periodRange('2026-02',31),{start:'2026-02-28',end:'2026-03-30'});
 assert.deepEqual(periodRange('2026-12'),{start:'2026-12-01',end:'2026-12-31'});
 for(const value of [0,32,1.5,NaN,'24',null])assert.equal(validCycleDay(value),false);
 assert.throws(()=>periodRange('2026-13',24));assert.throws(()=>periodRange('2026-11',32));
});
test('cycle summaries and filters agree on actual payment boundaries, opening cash and unpaid installments',()=>{
 const bill=row('Installment bill','expense',40000,'2026-11-20',{payment_tracking:true,payments:[
  {id:'before',expense_id:'bill',amount_paisa:10000,date:'2026-11-23',payment_method:'Cash',notes:'',created_at:'2026-11-23'},
  {id:'inside',expense_id:'bill',amount_paisa:10000,date:'2026-12-23',payment_method:'Cash',notes:'',created_at:'2026-12-23'},
  {id:'after',expense_id:'bill',amount_paisa:10000,date:'2026-12-24',payment_method:'Cash',notes:'',created_at:'2026-12-24'},
  {id:'advance-credit',expense_id:'bill',amount_paisa:10000,date:'2026-12-23',advance_id:'advance',payment_method:'Cash',notes:'',created_at:'2026-12-23'}]});
 const rows=[...entries,bill];const before=JSON.stringify(rows),summary=monthSummary(rows,'2026-11',24);
 assert.equal(summary.income,100000);assert.equal(summary.expense,30000);assert.equal(summary.opening,40000);assert.equal(summary.closing,110000);
 assert.equal(pendingExpenses(rows,'2026-11',24).length,1);
 const range=dateRange('month','2026-11','2026-12-23',{start:'',end:''},24);
 const filtered=filterTransactions(rows,{range,asOf:'2026-12-23'});assert.equal(filtered.income,summary.income);assert.equal(filtered.expense,summary.expense);assert.equal(filtered.expected,10000);
 assert.deepEqual(dateRange('calendar','2026-11','2026-12-23',range,24),{start:'2026-11-01',end:'2026-11-30'});
 assert.equal(JSON.stringify(rows),before);
});
test('cycle cash carries account openings and Udhar across payday without creating income',()=>{
 const loan:UdharLoan={id:'loan',direction:'given',person:'Ali',amount_paisa:10000,date:'2026-12-23',due_date:null,payment_method:'Cash',notes:'',created_at:'2026-12-23'};
 const accounts:Account[]=[{id:'cash',name:'Cash',kind:'cash',opening_date:'2026-11-01',opening_balance_paisa:30000,archived:false,created_at:'2026-11-01'}];
 const summary=cashSummary(entries,[loan],[],'2026-11',24);assert.equal(summary.income,100000);assert.equal(summary.loanOut,10000);
 const movements=accountCashMovements(entries,[loan]);const range=periodRange('2026-11',24),next=periodRange('2026-12',24);
 const current=accountPeriodSummary(accounts,movements,range.start,range.end),following=accountPeriodSummary(accounts,movements,next.start,next.end);
 assert.equal(current.opening,80000);assert.equal(current.closing,150000);assert.equal(following.opening,current.closing);
});
test('cycle closing rejects unstarted cycles, retains the day on close/reopen and resets reviews only on a cycle change',()=>{
 const state={open_month:'2026-11',closed_months:[],version:0,cycle_start_day:24};
 const next=changeMonth(state,'2026-11','close','2026-12-23');assert.equal(next.cycle_start_day,24);assert.equal(next.open_month,'2026-12');
 assert.throws(()=>changeMonth(next,'2026-12','close','2026-12-23'),/future/);
 assert.equal(changeMonth(next,'2026-11','reopen','2026-12-23').cycle_start_day,24);
 const changed=changeCycle(next,31,'2026-12-23');assert.deepEqual(changed,{open_month:'2026-11',closed_months:[],version:2,cycle_start_day:31});
 assert.equal(changeCycle(changed,31,'2026-12-23'),changed);
 assert.throws(()=>validateMonthState({...state,cycle_start_day:32}));
});
test('PDF cycle includes only the selected cash and pending dates while calendar export remains available',()=>{
 const rows=[...entries,row('Bill still due','expense',10000,'2026-12-23',{expense_status:'expected',paid_date:null}),row('Next cycle bill','expense',10000,'2026-12-24',{expense_status:'expected',paid_date:null})];
 const doc=createMonthlyPdf(rows,'2026-11','Owner',false,undefined,[],{accounts:[],transfers:[]},undefined,24);
 const pages=(doc.internal as unknown as {pages:string[][]}).pages.slice(1).map(page=>page.join('\n'));
 const cash=pages.find(page=>page.includes('Transaction details'))!;
 assert.match(cash,/Payday/);assert.match(cash,/Cycle purchase/);assert.doesNotMatch(cash,/Next payday|Prior cash/);
 assert.match(pages[0],/Rs 1,300.00/);assert.match(pages.join('\n'),/Bill still due/);assert.doesNotMatch(pages.join('\n'),/Next cycle bill/);
 const calendar=createMonthlyPdf(rows,'2026-11','Owner',false).output();assert.doesNotMatch(calendar,/Cycle purchase/);assert.match(calendar,/Prior cash/);
});
