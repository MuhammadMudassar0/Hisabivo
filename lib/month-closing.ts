import { periodMonth, periodRange, validCycleDay } from "./reporting-period";
import { expenseCashRows, shiftMonth, transactionDate, validDate, type Transaction } from "./ledger";

export type MonthState = { open_month: string; closed_months: string[]; version: number; cycle_start_day?: number };
export type MonthAction = "close" | "reopen";
export function validMonth(month: unknown): month is string { return typeof month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month >= "1900-01" && month <= "9998-12" && validDate(`${month}-01`); }
export function validateMonthState(value: unknown): asserts value is MonthState {
  if (!value || typeof value !== "object") throw new Error("Month settings could not be read.");
  const state = value as MonthState;
  if (state.cycle_start_day !== undefined && !validCycleDay(state.cycle_start_day)) throw new Error("Month settings could not be read.");
  if (!validMonth(state.open_month) || !Array.isArray(state.closed_months) || state.closed_months.some(month => !validMonth(month) || month >= state.open_month) || new Set(state.closed_months).size !== state.closed_months.length || !Number.isSafeInteger(state.version) || state.version < 0) throw new Error("Month settings could not be read.");
}
/** Start with the latest month of actual recorded cash, so a calendar rollover does not hide it. */
export function initialOpenMonth(entries: Transaction[], day: string, startDay = 1) {
  const dates = expenseCashRows(entries.filter(entry => !entry.deleted_at)).map(transactionDate).filter(date => date <= day).sort();
  return periodMonth(dates.at(-1) || day, startDay);
}
export function changeMonth(state: MonthState, month: string, action: MonthAction, day: string): MonthState {
  validateMonthState(state);
  if (!validMonth(month)) throw new Error("Choose a valid month.");
  if (action === "close") {
    if (month !== state.open_month) throw new Error("Only the open month can be closed. Refresh and try again.");
    if (periodRange(month, state.cycle_start_day || 1).start > day) throw new Error("A future month cannot be closed yet.");
    const next = shiftMonth(month, 1);
    if (!validMonth(next)) throw new Error("The next month is outside the supported date range.");
    return {...state,open_month:next,closed_months:[...state.closed_months,month],version:state.version+1};
  }
  if (month !== shiftMonth(state.open_month, -1) || !state.closed_months.includes(month)) throw new Error("Only the most recently closed month can be reopened.");
  return {...state,open_month:month,closed_months:state.closed_months.filter(item => item !== month),version:state.version+1};
}

export function changeCycle(state: MonthState, startDay: number, day: string): MonthState {
  validateMonthState(state);
  if (!validCycleDay(startDay)) throw new Error("Choose a start day from 1 to 31.");
  if (startDay === (state.cycle_start_day || 1)) return state;
  const month = periodMonth(day, startDay);
  if (!validMonth(month)) throw new Error("The period is outside the supported date range.");
  return {open_month:month,closed_months:[],version:state.version+1,cycle_start_day:startDay};
}
