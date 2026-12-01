import test from 'node:test';
import assert from 'node:assert/strict';
import {initialOpenMonth,changeMonth,validateMonthState,type MonthState} from '../lib/month-closing';
import {accountCashMovements,accountPeriodSummary} from '../lib/accounts';
import {type Transaction} from '../lib/ledger';
const salary:Transaction={id:'salary',type:'income',description:'Salary',category:'Salary',amount_paisa:10000000,date:'2026-11-30',payment_method:'Cash',notes:'',created_at:'2026-11-30'};
const expense:Transaction={...salary,id:'expense',type:'expense',description:'Groceries',category:'Groceries',amount_paisa:2000000,date:'2026-11-28',paid_date:'2026-11-28',expense_status:'paid'};
const state:MonthState={open_month:'2026-11',closed_months:[],version:0};
test('month-end salary retains its actual date and the full remaining balance carries into December',()=>{
 const entries=[salary,expense],before=JSON.stringify(entries);
 assert.equal(initialOpenMonth(entries,'2026-12-01'),'2026-11');
 const next=changeMonth(state,'2026-11','close','2026-12-01');assert.deepEqual(next,{open_month:'2026-12',closed_months:['2026-11'],version:1});
 const movements=accountCashMovements(entries),nov=accountPeriodSummary([],movements,'2026-11-01','2026-11-30'),dec=accountPeriodSummary([],movements,'2026-12-01','2026-12-31');
 assert.equal(nov.closing,8000000);assert.equal(dec.opening,nov.closing);assert.equal(dec.movementNet,0);assert.equal(JSON.stringify(entries),before);
});
test('month selection ignores future and deleted cash, scheduled bills and advance-credit duplicates',()=>{
 const future={...salary,id:'future',date:'2026-12-30'},deleted={...salary,id:'deleted',date:'2026-12-01',deleted_at:'2026-12-01'},bill={...expense,id:'bill',date:'2026-12-01',expense_status:'expected' as const,paid_date:null};
 assert.equal(initialOpenMonth([salary,future,deleted,bill],'2026-12-01'),'2026-11');assert.equal(initialOpenMonth([],'2026-12-01'),'2026-12');
});
test('month closure supports year rollover and reopening only the latest closure',()=>{
 const next=changeMonth({open_month:'2026-12',closed_months:['2026-11'],version:2},'2026-12','close','2027-01-01');assert.equal(next.open_month,'2027-01');
 assert.deepEqual(changeMonth(next,'2026-12','reopen','2027-01-01'),{open_month:'2026-12',closed_months:['2026-11'],version:4});
 assert.throws(()=>changeMonth(next,'2026-11','reopen','2027-01-01'),/most recently/);assert.throws(()=>changeMonth(next,'2027-01','close','2026-12-01'),/future/);assert.throws(()=>changeMonth(state,'2026-10','close','2026-12-01'),/open month/);
});
test('corrupt month settings cannot silently replace saved state',()=>{
 for(const value of [null,{...state,open_month:'2026-13'},{...state,open_month:['2026-11']},{...state,closed_months:['2026-12']},{...state,closed_months:['2026-10','2026-10']},{...state,version:-1}])assert.throws(()=>validateMonthState(value));
});

test('carried recorded cash includes account starting balances and Udhar without counting either as salary',()=>{
 const accounts=[{id:'cash',name:'Cash',kind:'cash' as const,opening_balance_paisa:5000000,opening_date:'2026-11-01',archived:false,created_at:'2026-11-01'}];
 const loans=[{id:'loan',direction:'given' as const,person:'Ali',amount_paisa:1000000,date:'2026-11-29',due_date:null,payment_method:'Cash' as const,notes:'',created_at:'2026-11-29',account_id:'cash'}];
 const movements=accountCashMovements([{...salary,account_id:'cash'},{...expense,account_id:'cash'}],loans);
 const nov=accountPeriodSummary(accounts,movements,'2026-11-01','2026-11-30'),dec=accountPeriodSummary(accounts,movements,'2026-12-01','2026-12-31');
 assert.equal(nov.startingAdjustments,5000000);assert.equal(nov.closing,12000000);assert.equal(dec.opening,12000000);
 assert.equal(changeMonth(state,'2026-11','close','2026-12-01').open_month,'2026-12');
});
