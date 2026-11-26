export const STANDARD_VACANCY_OPEN_DAYS = 120;

/** Add a number of calendar days to a YYYY-MM-DD date. This does not change any published vacancy. */
export function addCalendarDays(isoDate: string, days: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error("A closing-date calculation needs a YYYY-MM-DD date.");
  }

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function suggestedClosingOn(publishedOn: string) {
  return addCalendarDays(publishedOn, STANDARD_VACANCY_OPEN_DAYS);
}

export function extendClosingOn(currentClosingOn: string, extraDays: number) {
  if (extraDays <= 0) {
    throw new Error("An extension needs a positive number of days and a recorded reason.");
  }
  return addCalendarDays(currentClosingOn, extraDays);
}
