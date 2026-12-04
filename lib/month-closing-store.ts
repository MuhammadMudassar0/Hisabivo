import { supabase } from "./supabase";
import { validateMonthState, type MonthAction, type MonthState } from "./month-closing";

export const monthClosingSetupMessage = "Month closing is not available for this workspace yet. Your transaction history is still available.";
function handleError(error: unknown): never {
  if (error && typeof error === "object" && "code" in error && ["PGRST202","PGRST205","42P01","42883"].includes(String(error.code))) throw new Error(monthClosingSetupMessage);
  throw new Error(error && typeof error === "object" && "message" in error ? String(error.message) : "Month settings could not be updated.");
}
export async function fetchMonthState(ownerId: string, workspaceId: string, initialMonth: string, readOnly: boolean): Promise<MonthState | null> {
  const response = readOnly
    ? await supabase().from("ledger_month_state").select("*").eq("user_id",ownerId).eq("workspace_id",workspaceId).maybeSingle()
    : await supabase().rpc("ledger_load_month",{p_initial_month:initialMonth});
  if (response.error) handleError(response.error);
  if (!response.data) return null;
  validateMonthState(response.data);
  return response.data;
}
export async function saveMonthAction(state: MonthState, month: string, action: MonthAction, requestId: string): Promise<MonthState> {
  const {data,error} = await supabase().rpc("ledger_change_month",{p_month:month,p_action:action,p_version:state.version,p_request:requestId});
  if (error) handleError(error);
  validateMonthState(data);
  return data;
}

export async function saveCycleDay(state: MonthState, startDay: number, requestId: string): Promise<MonthState> {
  const {data,error} = await supabase().rpc("ledger_set_cycle_day", {p_day:startDay,p_version:state.version,p_request:requestId});
  if (error) handleError(error);
  validateMonthState(data);
  return data;
}
