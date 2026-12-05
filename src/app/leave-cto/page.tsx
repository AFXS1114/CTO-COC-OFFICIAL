'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ArrowLeft,
  User,
  FileText,
  Calendar as CalendarIcon,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Info as InfoIcon,
} from 'lucide-react';
import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import {
  format,
  startOfMonth,
  startOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isToday,
  isBefore,
} from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, setDoc, runTransaction } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Printer, Loader2 } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import LeavePrintForm from '../print-leave/LeavePrintForm';
import { ToastAction } from '@/components/ui/toast';
import { formatConsecutiveRun, groupConsecutiveRuns } from '@/lib/date-ranges';

interface Employee {
    id: string;
    name: string;
    position: string;
}

type DayLength = 0.5 | 1;
export type CalendarSelection = Record<string, DayLength>;

const leaveFormSchema = z.object({
  leaveCode: z.string().optional(),
  officeAgency: z.string(),
  name: z.string().min(1, 'Name is required.'),
  dateOfFiling: z.date(),
  position: z.string(),
  daysApplied: z.number().min(0.5, 'Please select at least a half day.'),
  inclusiveDates: z.array(z.date()).min(1, 'Please select at least one date.'),
});


type LeaveFormValues = z.infer<typeof leaveFormSchema>;

const DAY_OPTIONS: { value: DayLength; label: string }[] = [
  { value: 0.5, label: '½ Day' },
  { value: 1, label: 'Full' },
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const toKey = (date: Date) => format(date, 'yyyy-MM-dd');

function ClickableCalendar({
  selection,
  onToggleDay,
}: {
  selection: CalendarSelection;
  onToggleDay: (date: Date, length: DayLength | null) => void;
}) {
  const [viewMonth, setViewMonth] = useState(() => startOfMonth(new Date()));

  const monthStart = startOfMonth(viewMonth);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const days: Date[] = [];
  for (let i = 0; i < 42; i++) days.push(addDays(gridStart, i));

  const totalDays = Object.values(selection).reduce((sum, v) => sum + v, 0);

  const isPast = (d: Date) => isBefore(d, new Date().setHours(0, 0, 0, 0));

  const cycleLength = (len: DayLength | null): DayLength | null => {
    const state = len === null ? 0 : DAY_OPTIONS.findIndex(o => o.value === len) + 1;
    const next = (state + 1) % 3;
    return next === 0 ? null : DAY_OPTIONS[next - 1].value;
  };

  const handleCardClick = (d: Date) => {
    if (isPast(d)) return;
    const current = selection[toKey(d)] ?? null;
    const next = cycleLength(current);
    onToggleDay(d, next);
  };

  return (
    <div className="rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-2 p-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={() => setViewMonth(subMonths(viewMonth, 1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-base font-semibold">
            {format(viewMonth, 'MMMM yyyy')}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={() => setViewMonth(addMonths(viewMonth, 1))}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-1 px-3 text-center text-xs font-medium text-muted-foreground">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1">{w}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 p-3 pt-0">
        {days.map((d) => {
          const key = toKey(d);
          const len = selection[key] ?? null;
          const past = isPast(d);
          const inMonth = isSameMonth(d, viewMonth);
          const today = isToday(d);

          let chip: React.ReactNode = null;
          if (len !== null) {
            const option = DAY_OPTIONS.find(o => o.value === len);
            chip = (
              <span className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none',
                len === 0.5 && 'bg-amber-100 text-amber-700',
                len === 1 && 'bg-emerald-100 text-emerald-700',
              )}>
                {option?.label}
              </span>
            );
          }

          return (
            <button
              key={key}
              type="button"
              disabled={past}
              onClick={() => handleCardClick(d)}
              title={
                past
                  ? 'Past dates are not available'
                  : len
                  ? `${format(d, 'LLL dd')} — ${DAY_OPTIONS.find(o => o.value === len)?.label}`
                  : 'Tap to add a half day or a full day'
              }
              className={cn(
                'group flex h-14 flex-col items-center justify-center gap-1 rounded-lg border text-sm transition-colors sm:h-16',
                'border-transparent hover:border-primary/40 hover:bg-muted',
                len === null && 'border-dashed',
                len === 0.5 && 'border-amber-300 bg-amber-50 hover:bg-amber-100',
                len === 1 && 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100',
                today && 'ring-2 ring-primary/40',
                !inMonth && 'text-muted-foreground/60',
                past && 'cursor-not-allowed opacity-40 hover:border-transparent hover:bg-transparent',
              )}
            >
              <span className={cn('font-medium', !inMonth && 'opacity-60')}>
                {d.getDate()}
              </span>
              {chip}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-full bg-amber-300" /> Half
          </span>
          <span className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-full bg-emerald-300" /> Full
          </span>
        </div>
        <span className="font-medium text-foreground">
          {totalDays} day{totalDays === 1 ? '' : 's'} selected
        </span>
      </div>
    </div>
  );
}


function EmployeeSelector({ onEmployeeSelect }: { onEmployeeSelect: (employee: Employee) => void }) {
  const firestore = useFirestore();
  const employeesQuery = useMemoFirebase(() => collection(firestore, 'employees'), [firestore]);
  const { data: employees, isLoading } = useCollection<Employee>(employeesQuery);
  const [open, setOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  const handleSelect = (employee: Employee) => {
    setSelectedEmployee(employee);
    onEmployeeSelect(employee);
    setOpen(false);
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl font-headline">Select Employee</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-3xl font-headline">Select Employee</CardTitle>
        <p className="text-muted-foreground">Choose your name from the list to begin filing your leave.</p>
      </CardHeader>
      <CardContent>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="w-full justify-between"
            >
              {selectedEmployee
                ? selectedEmployee.name
                : "Select an employee..."}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
            <Command>
              <CommandInput placeholder="Search employee..." />
              <CommandList>
                <CommandEmpty>No employee found.</CommandEmpty>
                <CommandGroup>
                  {employees?.map((employee) => (
                    <CommandItem
                      key={employee.id}
                      value={employee.name}
                      onSelect={() => handleSelect(employee)}
                    >
                      <User className="mr-2 h-4 w-4" />
                      {employee.name}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </CardContent>
    </Card>
  );
}


function LeaveForm({ employee, onBack, onFormSubmit }: { employee: Employee, onBack: () => void, onFormSubmit: (id: string) => void }) {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<LeaveFormValues>({
    resolver: zodResolver(leaveFormSchema),
    defaultValues: {
      leaveCode: '',
      officeAgency: 'PFDA-BFPC',
      name: employee?.name || '',
      dateOfFiling: new Date(),
      position: employee?.position || 'Administrative Aide IV',
      daysApplied: 0,
      inclusiveDates: [],
    },
  });

  const [calendarSelection, setCalendarSelection] = useState<CalendarSelection>({});

  const totalDays = useMemo(
    () => Object.values(calendarSelection).reduce((sum, v) => sum + v, 0),
    [calendarSelection]
  );

  useEffect(() => {
    form.setValue('daysApplied', totalDays);
  }, [totalDays, form]);

  useEffect(() => {
    const dates = Object.keys(calendarSelection)
      .sort()
      .map((k) => new Date(`${k}T00:00:00`));
    form.setValue('inclusiveDates', dates);
  }, [calendarSelection, form]);

  const handleToggleDay = (date: Date, length: DayLength | null) => {
    setCalendarSelection((prev) => {
      const next = { ...prev };
      const key = toKey(date);
      if (length === null) {
        delete next[key];
      } else {
        next[key] = length;
      }
      return next;
    });
  };

  const selectedDateRuns = useMemo(() => {
    const dates = Object.keys(calendarSelection)
      .sort()
      .map((k) => new Date(`${k}T00:00:00`));
    return groupConsecutiveRuns(dates);
  }, [calendarSelection]);


  useEffect(() => {
    if(employee) {
        form.setValue('name', employee.name);
        form.setValue('position', employee.position);
    }
  }, [employee, form]);

  async function onSubmit(data: LeaveFormValues) {
    setIsSubmitting(true);
    try {
        const datePart = format(data.dateOfFiling, 'MMyyyy');
        const counterRef = doc(firestore, 'counters', `CTO-${datePart}`);

        let newCount = 1;
        await runTransaction(firestore, async (transaction) => {
            const counterSnap = await transaction.get(counterRef);
            if (counterSnap.exists()) {
                newCount = (counterSnap.data().count || 0) + 1;
            }
            transaction.set(counterRef, { count: newCount }, { merge: true });
        });

        const newLeaveCode = `CTO-${datePart}-${newCount.toString().padStart(5, '0')}`;

        const inclusiveDatesFormatted = data.inclusiveDates.map(date => format(date, 'yyyy-MM-dd'));

        const getStartDate = () => {
            if (inclusiveDatesFormatted.length > 0) return inclusiveDatesFormatted[0];
            return format(new Date(), 'yyyy-MM-dd');
        };

        const getEndDate = () => {
            if (inclusiveDatesFormatted.length > 0) return inclusiveDatesFormatted[inclusiveDatesFormatted.length - 1];
            return getStartDate();
        };

        const submissionData = {
          ...data,
          id: newLeaveCode,
          leaveCode: newLeaveCode,
          requestType: 'Leave',
          submittedDate: format(new Date(), 'yyyy-MM-dd'),
          startDate: getStartDate(),
          endDate: getEndDate(),
          reason: 'N/A',
          status: 'Pending',
          userId: 'temp-user-id',
          dateOfFiling: format(data.dateOfFiling, 'yyyy-MM-dd'),
          inclusiveDates: inclusiveDatesFormatted,
          daysApplied: data.daysApplied,
          leaveType: 'Compensatory Time-off',
        };

        const docRef = doc(firestore, 'to-process-leave', submissionData.id);
        await setDoc(docRef, submissionData);

        toast({
          title: 'Leave Filed Successfully!',
          description: `Your leave request (${newLeaveCode}) has been submitted.`,
          action: (
            <ToastAction altText="View Form" onClick={() => onFormSubmit(newLeaveCode)}>
              View Form
            </ToastAction>
          ),
        });

        onBack();
      } catch (error) {
        console.error("Error submitting leave:", error);
        toast({
          variant: 'destructive',
          title: 'Submission Failed',
          description: 'Could not submit your leave application.',
        });
      } finally {
        setIsSubmitting(false);
      }
    }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-3xl font-headline">
          File Leave/CTO
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="leaveCode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Leave Code</FormLabel>
                    <FormControl>
                      <Input {...field} readOnly placeholder="Generated on submission" className="bg-muted" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="officeAgency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Office/Agency</FormLabel>
                    <FormControl>
                      <Input {...field} readOnly className="bg-muted" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input {...field} readOnly className="bg-muted"/>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="dateOfFiling"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date of Filing</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant={'outline'}
                            className={cn(
                              'w-full text-left font-normal',
                              !field.value && 'text-muted-foreground'
                            )}
                          >
                            {field.value ? (
                              format(field.value, 'PPP')
                            ) : (
                              <span>Pick a date</span>
                            )}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          disabled={(date) =>
                            date > new Date() || date < new Date('1900-01-01')
                          }
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="position"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Position</FormLabel>
                    <FormControl>
                      <Input {...field} readOnly className="bg-muted" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="daysApplied"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>No. of Days Applied for</FormLabel>
                    <FormControl>
                      <div className="flex h-9 items-center rounded-md border bg-muted px-3">
                        <span className="font-medium">{field.value ? Number(field.value).toLocaleString() : 0}</span>
                        <span className="ml-1 text-sm text-muted-foreground">day(s)</span>
                      </div>
                    </FormControl>
                    <p className="text-xs text-muted-foreground">Auto-calculated from the dates you select below.</p>
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="inclusiveDates"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Inclusive Date(s)</FormLabel>
                  <div className="flex items-start gap-2 rounded-lg border-2 border-primary/40 bg-primary/10 p-3 leave-cto-hint">
                    <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <p className="text-sm font-medium leading-snug">
                      Tap a date to mark it <strong>½ day</strong>, tap again for a{' '}
                      <strong>full day</strong>, tap a third time to clear.
                      Consecutive days will display as a range.
                    </p>
                  </div>
                  <style>{`
                    @keyframes leave-cto-fade-blink {
                      0%, 100% {
                        opacity: 1;
                        border-color: hsl(var(--primary) / 0.9);
                      }
                      50% {
                        opacity: 0.35;
                        border-color: hsl(45 90% 55% / 0.6);
                      }
                    }
                    .leave-cto-hint {
                      border-color: hsl(var(--primary) / 0.4);
                      animation: leave-cto-fade-blink 1.6s ease-in-out infinite;
                    }
                    @media (prefers-reduced-motion: reduce) {
                      .leave-cto-hint { animation: none; }
                    }
                  `}</style>
                  <div className="mt-3">
                    <ClickableCalendar
                      selection={calendarSelection}
                      onToggleDay={handleToggleDay}
                    />
                    {selectedDateRuns.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {selectedDateRuns.map((run) => (
                          <div key={formatConsecutiveRun(run)} className="flex items-center justify-between rounded-md border bg-muted/50 px-3 py-2">
                            <Badge variant="secondary" className="flex items-center gap-1">
                              {formatConsecutiveRun(run)}
                              {run.length > 1 && (
                                <span className="opacity-60">({run.length} consecutive days)</span>
                              )}
                            </Badge>
                            <button
                              type="button"
                              onClick={() => {
                                setCalendarSelection((prev) => {
                                  const next = { ...prev };
                                  for (const d of run) delete next[toKey(d)];
                                  return next;
                                });
                              }}
                              className="rounded-full p-0.5 text-muted-foreground hover:bg-muted-foreground/20"
                              aria-label={`Clear ${formatConsecutiveRun(run)}`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-auto px-2 text-xs text-muted-foreground"
                          onClick={() => setCalendarSelection({})}
                        >
                          Clear all
                        </Button>
                      </div>
                    )}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex gap-4">
              <Button variant="outline" onClick={onBack} className="w-full" disabled={isSubmitting}>Back</Button>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Submit Application
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}


function Navbar() {
  return (
    <nav className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between p-4 bg-transparent">
      <div className="flex items-center gap-4">
        <div
          className="flex items-center gap-2 text-primary hover:text-primary transition-colors font-medium cursor-pointer"
        >
          <FileText className="h-5 w-5" />
          <span>File Leave</span>
        </div>
        <Link
          href="/profile"
          className="flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors font-medium"
        >
          <User className="h-5 w-5" />
          <span>Profile</span>
        </Link>
      </div>
      <Button asChild variant="outline">
        <Link href="/">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Home
        </Link>
      </Button>
    </nav>
  );
}


function PrintPreviewModal({ docId, open, onOpenChange }: { docId: string | null, open: boolean, onOpenChange: (open: boolean) => void }) {
  if (!docId) return null;

  const handlePrint = () => {
    const printContent = document.getElementById('print-content');
    if (printContent) {
      const originalContents = document.body.innerHTML;
      document.body.innerHTML = printContent.innerHTML;
      window.print();
      document.body.innerHTML = originalContents;
      window.location.reload();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[90vh]">
        <DialogHeader>
          <DialogTitle>Print Preview: {docId}</DialogTitle>
        </DialogHeader>
        <ScrollArea className="h-full">
          <div id="print-content">
            <LeavePrintForm leaveId={docId} />
          </div>
        </ScrollArea>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4"/> Print</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


function LeaveCtoPageContent() {
  const searchParams = useSearchParams();
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const employeeDataString = searchParams.get('employee');
    if (employeeDataString) {
      try {
        const employeeData = JSON.parse(decodeURIComponent(employeeDataString));
        setSelectedEmployee(employeeData);
      } catch (error) {
        console.error("Failed to parse employee data from URL", error);
      }
    }
  }, [searchParams]);

  const handleFormSubmit = (id: string) => {
    setPreviewDocId(id);
  };

  const handleBack = () => {
    if (searchParams.get('employee')) {
      router.push('/profile');
    } else {
      setSelectedEmployee(null);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center p-4 antialiased">
      <Navbar />
      <main className="w-full max-w-3xl mt-16">
        {!selectedEmployee ? (
          <EmployeeSelector onEmployeeSelect={setSelectedEmployee} />
        ) : (
          <LeaveForm
            employee={selectedEmployee}
            onBack={handleBack}
            onFormSubmit={handleFormSubmit}
          />
        )}
      </main>
      <PrintPreviewModal
        docId={previewDocId}
        open={!!previewDocId}
        onOpenChange={(isOpen) => { if (!isOpen) setPreviewDocId(null) }}
      />
    </div>
  );
}


export default function LeaveCtoPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <LeaveCtoPageContent />
    </Suspense>
  )
}
