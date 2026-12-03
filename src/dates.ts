export function nextMonthlyDate(dueDay: number, from = new Date(), timezone = "Asia/Kolkata"): Date {
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) throw new Error("dueDay must be between 1 and 31");
  // Calendar date calculation is UTC-based; production deployments should use a timezone-aware
  // date library for local wall-clock delivery and DST handling.
  let year = from.getUTCFullYear();
  let month = from.getUTCMonth();
  if (Date.UTC(year, month, Math.min(dueDay, new Date(Date.UTC(year, month + 1, 0)).getUTCDate())) <= from.getTime()) month++;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(dueDay, last), 9, 0, 0));
}
