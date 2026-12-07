/** A period is named for the calendar month in which it starts. All bounds are inclusive. */
export function validCycleDay(day: unknown): day is number {
  return Number.isInteger(day) && Number(day) >= 1 && Number(day) <= 31;
}
function anchor(month: string, day: number) {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  date.setUTCDate(0);
  return `${month}-${String(Math.min(day, date.getUTCDate())).padStart(2, '0')}`;
}
function nextMonth(month: string, offset: number) {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}
export function periodRange(month: string, startDay = 1) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month < '1900-01' || month > '9998-12' || !validCycleDay(startDay)) throw new Error('Choose a valid reporting period and start day.');
  const start = anchor(month, startDay);
  const next = new Date(`${anchor(nextMonth(month, 1), startDay)}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() - 1);
  return { start, end: next.toISOString().slice(0, 10) };
}
export function periodMonth(date: string, startDay = 1) {
  if (!validCycleDay(startDay)) throw new Error('Choose a start day from 1 to 31.');
  const month = date.slice(0, 7);
  return date < anchor(month, startDay) ? nextMonth(month, -1) : month;
}
export function periodLabel(month: string, startDay = 1, locale = 'en-GB') {
  const range = periodRange(month, startDay);
  if (startDay === 1) return new Date(`${month}-01T12:00:00Z`).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const format = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return `${format(range.start)} – ${format(range.end)}`;
}
