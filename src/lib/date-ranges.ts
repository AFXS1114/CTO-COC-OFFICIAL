import { addDays, format, isValid, parse } from 'date-fns';

/**
 * Groups a list of dates into runs of consecutive days.
 * [Dec 5] + [Dec 7, 8, 9] + [Dec 12] => [[Dec5], [Dec7,8,9], [Dec12]]
 */
export function groupConsecutiveRuns(dates: Date[]): Date[][] {
  const sorted = dates.slice().sort((a, b) => a.getTime() - b.getTime());
  const runs: Date[][] = [];
  for (const d of sorted) {
    const last = runs[runs.length - 1];
    if (last && addDays(last[last.length - 1], 1).getTime() === d.getTime()) {
      last.push(d);
    } else {
      runs.push([d]);
    }
  }
  return runs;
}

/**
 * Formats a run of consecutive dates:
 *  - 1 day, Dec 5, 2026        -> "December 5, 2026"
 *  - Dec 7-9, 2026             -> "December 7-9, 2026"
 *  - Dec 29 - Jan 2, 2027      -> "Dec 29-Jan 2, 2027"
 *  - Dec 30, 2026 - Jan 2, 2027-> "Dec 30, 2026-Jan 2, 2027"
 */
export function formatConsecutiveRun(run: Date[]): string {
  const start = run[0];
  const end = run[run.length - 1];

  if (run.length === 1) {
    return format(start, 'MMMM d, yyyy');
  }
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return `${format(start, 'MMMM')} ${start.getDate()}-${end.getDate()}, ${format(end, 'yyyy')}`;
  }
  if (start.getFullYear() === end.getFullYear()) {
    return `${format(start, 'MMM d')}-${format(end, 'MMM d, yyyy')}`;
  }
  return `${format(start, 'MMM d, yyyy')}-${format(end, 'MMM d, yyyy')}`;
}

/**
 * Formats a full list of inclusive dates, collapsing consecutive runs into
 * ranges and leaving non-consecutive dates listed individually.
 * Dec 7, 8, 9, 12 -> "December 7-9, 2026, December 12, 2026"
 */
export function formatInclusiveDates(dates: Date[] | string | undefined | null): string {
  if (!dates || dates.length === 0) return 'N/A';
  if (typeof dates === 'string') {
    const d = parse(dates, 'yyyy-MM-dd', new Date());
    return isValid(d) ? formatInclusiveDates([d]) : 'N/A';
  }
  return groupConsecutiveRuns(dates).map(formatConsecutiveRun).join(', ');
}

/**
 * Same as formatInclusiveDates but accepts 'yyyy-MM-dd' strings as stored
 * in Firestore.
 */
export function formatInclusiveDateStrings(dateStrings: string[] | string): string {
  if (typeof dateStrings === 'string') {
    const d = parse(dateStrings, 'yyyy-MM-dd', new Date());
    return isValid(d) ? formatInclusiveDates([d]) : 'N/A';
  }
  const dates = dateStrings
    .map((s) => {
      const d = parse(s, 'yyyy-MM-dd', new Date());
      return isValid(d) ? d : null;
    })
    .filter((d): d is Date => d !== null);
  return formatInclusiveDates(dates);
}
