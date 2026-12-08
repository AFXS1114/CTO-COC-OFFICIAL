'use client';

import { useEffect, useState } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, DocumentData } from 'firebase/firestore';
import {
  addDays,
  addMonths,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  CalendarDays,
  Sparkles,
  MapPin,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface DayEvent extends DocumentData {
  title: string;
  date: string; // yyyy-MM-dd
  time?: string;
  location?: string;
  englishName?: string; // for seeded holidays
  types?: string[]; // ["Public"] etc. — holiday marker from the seed script
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function TodaySpotlight() {
  const firestore = useFirestore();
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [viewMonth, setViewMonth] = useState(() => startOfMonth(new Date()));

  // Live clock, tick every second (start only after hydration to avoid
  // server/client time mismatch)
  useEffect(() => {
    setMounted(true);
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const todayKey = format(now, 'yyyy-MM-dd');
  const eventsQuery = useMemoFirebase(
    () => query(collection(firestore, 'events'), where('date', '==', todayKey)),
    [firestore, todayKey]
  );
  const { data: events, isLoading: eventsLoading, error: eventsError } =
    useCollection<DayEvent>(eventsQuery);

  const todaysEvents = (events ?? [])
    .filter((e) => e.title)
    .sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
  // Mini calendar grid
  const monthStart = startOfMonth(viewMonth);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const days: Date[] = [];
  for (let i = 0; i < 42; i++) days.push(addDays(gridStart, i));

  const time = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  return (
    <Card className="w-full overflow-hidden border-primary/20 shadow-lg shadow-blue-950/40">
      <CardContent className="grid grid-cols-1 gap-6 p-5 md:grid-cols-3 md:gap-0">
        {/* ————— Live clock ————— */}
        <div className="flex flex-col justify-center md:border-r md:border-dashed md:border-muted-foreground/25 md:pr-6">
          <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.25em] text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            Current Time
          </div>
          <div
            className={cn(
              'text-5xl font-extralight tabular-nums leading-none tracking-tight md:text-6xl',
              'bg-gradient-to-br from-foreground to-muted-foreground bg-clip-text text-transparent'
            )}
            aria-label={mounted ? time : undefined}
          >
            {mounted ? time : '00:00:00 AM'}
          </div>
          <div className="mt-3 text-sm text-muted-foreground">
            {mounted
              ? format(now, 'EEEE, MMMM d, yyyy')
              : 'Loading current date…'}
          </div>
        </div>

        {/* ————— Mini calendar ————— */}
        <div className="flex flex-col justify-center md:border-r md:border-dashed md:border-muted-foreground/25 md:px-6">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.25em] text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" />
              {format(viewMonth, 'MMMM yyyy')}
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setViewMonth(subMonths(viewMonth, 1))}
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMonth(addMonths(viewMonth, 1))}
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
            {WEEKDAYS.map((w, i) => (
              <div key={`${w}-${i}`} className="font-medium text-muted-foreground">
                {w}
              </div>
            ))}
            {days.map((d) => {
              const inMonth = isSameMonth(d, viewMonth);
              return (
                <div key={d.toISOString()} className="flex justify-center">
                  <span
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-full font-extralight',
                      inMonth ? 'text-foreground' : 'text-muted-foreground/40',
                      isToday(d) &&
                        'bg-primary font-semibold text-primary-foreground shadow-sm shadow-primary/50 ring-2 ring-primary/40'
                    )}
                  >
                    {d.getDate()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* ————— Today's events ————— */}
        <div className="flex flex-col justify-start md:px-6">
          <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.25em] text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5" />
            Today&apos;s Events
          </div>
          {eventsLoading ? (
            <p className="text-sm text-muted-foreground">Loading events…</p>
          ) : eventsError ? (
            <p className="text-sm text-muted-foreground">
              No events feed available. Add documents to the{' '}
              <code className="rounded bg-muted px-1">events</code> collection
              with a <code className="rounded bg-muted px-1">date</code> field
              (yyyy-MM-dd) to see them here.
            </p>
          ) : todaysEvents.length === 0 ? (
            <div className="rounded-lg border border-dashed border-muted-foreground/30 p-3">
              <p className="text-sm font-medium">All clear today</p>
              <p className="mt-1 text-xs text-muted-foreground">
                No scheduled events on {format(now, 'MMMM d')}. Enjoy the
                downtime.
              </p>
            </div>
          ) : (
            <ul className="space-y-2 max-h-[180px] overflow-y-auto pr-1">
              {todaysEvents.map((ev, i) => (
                <li
                  key={ev.id ?? i}
                  className="flex items-start gap-3 rounded-lg border bg-muted/40 p-3"
                >
                  <Badge
                    variant="outline"
                    className={cn(
                      'shrink-0 tabular-nums mt-0.5',
                      ev.time ? '' : 'border-primary/40 bg-primary/10 text-primary'
                    )}
                    title={ev.time ? `at ${ev.time}` : undefined}
                  >
                    {ev.time ? ev.time : ev.types?.length ? 'Holiday' : 'All day'}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-snug whitespace-normal break-words">
                      {ev.title}
                      {ev.englishName && ev.englishName !== ev.title && (
                        <span className="font-normal text-muted-foreground block mt-0.5">
                          {ev.englishName}
                        </span>
                      )}
                    </p>
                    {ev.location && (
                      <p className="flex items-center gap-1 mt-1 text-xs text-muted-foreground whitespace-normal break-words">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {ev.location}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
