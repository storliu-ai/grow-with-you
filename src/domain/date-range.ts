import { eventsOnDate, offsetDate, type CareEvent } from './records';

export type DateRange = { start: string; end: string };

export function dateRangeLabel({ start, end }: DateRange, compact = false) {
  const acrossYears = start.slice(0, 4) !== end.slice(0, 4);
  return [start, end]
    .map(date => {
      const [year, month, day] = date.split('-');
      const prefix = acrossYears ? `${compact ? year.slice(2) : year}/` : '';
      return `${prefix}${Number(month)}/${Number(day)}`;
    })
    .join('–');
}

export function eventInDateRange(event: CareEvent, range: DateRange): boolean {
  const first = event.date < range.start ? range.start : event.date;
  return first <= range.end && eventsOnDate(event, first);
}

export function eventsByDate(events: CareEvent[], range: DateRange) {
  const byDate = new Map<string, CareEvent[]>();
  for (const event of events) {
    for (
      let day = event.date < range.start ? range.start : event.date;
      day <= range.end && eventsOnDate(event, day);
      day = offsetDate(day, 1)
    ) {
      const entries = byDate.get(day);
      if (entries) entries.push(event);
      else byDate.set(day, [event]);
    }
  }
  return byDate;
}
