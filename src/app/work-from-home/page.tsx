'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  ArrowLeft,
  User,
  Laptop,
  Calendar as CalendarIcon,
  Plus,
  Trash2,
  Clock,
  Printer,
  ChevronsUpDown,
  Loader2,
} from 'lucide-react';
import React, { useState, useEffect, Suspense, useMemo } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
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
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, setDoc, runTransaction } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { useRouter, useSearchParams } from 'next/navigation';
import { ToastAction } from '@/components/ui/toast';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import WfhPrintForm from '../print-wfh/WfhPrintForm';

interface Employee {
  id: string;
  name: string;
  position: string;
}

const wfhFormSchema = z.object({
  wfhCode: z.string().optional(),
  name: z.string().min(1, 'Name is required.'),
  position: z.string(),
  dateOfWfh: z.date(),
  timeIn: z.string().min(1, 'Time In is required.'),
  breakIn: z.string().optional(),
  breakOut: z.string().optional(),
  timeOut: z.string().min(1, 'Time Out is required.'),
  activities: z.array(z.object({
    value: z.string().min(1, "Please provide an activity description.")
  })).min(1, "At least one activity is required."),
});

type WfhFormValues = z.infer<typeof wfhFormSchema>;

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
        <CardTitle className="text-3xl font-headline flex items-center gap-2">
          <Laptop className="h-8 w-8 text-primary" />
          Work From Home
        </CardTitle>
        <p className="text-muted-foreground">Choose your name to begin your WFH accomplishment report.</p>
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
              {selectedEmployee ? selectedEmployee.name : "Select an employee..."}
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
        <Button asChild variant="link" className="mt-6 w-full">
          <Link href="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Home
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function WfhForm({ employee, onBack, onFormSubmit }: { employee: Employee, onBack: () => void, onFormSubmit: (id: string) => void }) {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<WfhFormValues>({
    resolver: zodResolver(wfhFormSchema),
    defaultValues: {
      wfhCode: '',
      name: employee.name,
      position: employee.position,
      dateOfWfh: new Date(),
      timeIn: '08:00',
      breakIn: '12:00',
      breakOut: '13:00',
      timeOut: '17:00',
      activities: [{ value: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "activities",
  });

  async function onSubmit(data: WfhFormValues) {
    setIsSubmitting(true);
    try {
        const datePart = format(data.dateOfWfh, 'MMyyyy');
        const counterRef = doc(firestore, 'counters', `WFH-${datePart}`);
        
        let newCount = 1;
        await runTransaction(firestore, async (transaction) => {
            const counterSnap = await transaction.get(counterRef);
            if (counterSnap.exists()) {
                newCount = (counterSnap.data().count || 0) + 1;
            }
            transaction.set(counterRef, { count: newCount }, { merge: true });
        });

        const newCode = `WFH-${datePart}-${newCount.toString().padStart(5, '0')}`;
        
        const submissionData = {
          ...data,
          id: newCode,
          wfhCode: newCode,
          dateOfWfh: format(data.dateOfWfh, 'yyyy-MM-dd'),
          status: 'submitted',
          submittedDate: format(new Date(), 'yyyy-MM-dd HH:mm:ss'),
        };

        const docRef = doc(firestore, 'filed-wfh', submissionData.id);
        await setDoc(docRef, submissionData);

        toast({
          title: 'WFH Report Filed!',
          description: `Your report (${newCode}) has been submitted.`,
          action: (
            <ToastAction altText="View Form" onClick={() => onFormSubmit(newCode)}>
              View Form
            </ToastAction>
          ),
        });
        onBack();
    } catch (error) {
        console.error("Error saving WFH report:", error);
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Failed to save WFH report.',
        });
    } finally {
        setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-3xl font-headline">WFH Accomplishment Report</CardTitle>
        <CardDescription>Log your time and activities for off-site productivity.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="dateOfWfh"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button variant="outline" className={cn("w-full text-left font-normal", !field.value && "text-muted-foreground")}>
                            {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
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
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Employee Name</FormLabel>
                    <FormControl><Input {...field} readOnly className="bg-muted" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="bg-muted/30 p-6 rounded-lg border border-primary/10 space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <Clock className="h-5 w-5 text-primary" />
                <h3 className="font-semibold text-lg">Time Attendance</h3>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="timeIn"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Time In</FormLabel>
                      <FormControl><Input type="time" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="breakIn"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Break In</FormLabel>
                      <FormControl><Input type="time" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="breakOut"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Break Out</FormLabel>
                      <FormControl><Input type="time" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="timeOut"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Time Out</FormLabel>
                      <FormControl><Input type="time" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <FormLabel className="text-lg">Accomplishments / Activities</FormLabel>
                <Button type="button" variant="outline" size="sm" onClick={() => append({ value: '' })} disabled={isSubmitting}>
                  <Plus className="mr-2 h-4 w-4" /> Add Activity
                </Button>
              </div>
              <div className="space-y-3">
                {fields.map((item, index) => (
                  <div key={item.id} className="flex gap-2 items-start">
                    <span className="mt-2.5 font-bold text-muted-foreground w-4">{index + 1}.</span>
                    <FormField
                      control={form.control}
                      name={`activities.${index}.value`}
                      render={({ field }) => (
                        <FormItem className="flex-1">
                          <FormControl><Input placeholder="Describe your activity..." {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      onClick={() => remove(index)}
                      disabled={fields.length === 1 || isSubmitting}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <Button type="button" variant="outline" onClick={onBack} className="w-full" disabled={isSubmitting}>Back</Button>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Submit Report
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

function PrintPreviewModal({ docId, open, onOpenChange }: { docId: string | null, open: boolean, onOpenChange: (open: boolean) => void }) {
  if (!docId) return null;

  const handlePrint = () => {
    const printContent = document.getElementById('wfh-print-content');
    if (printContent) {
      const originalContents = document.body.innerHTML;
      document.body.innerHTML = printContent.innerHTML;
      window.print();
      document.body.innerHTML = originalContents;
      window.location.reload();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[90vh]">
        <DialogHeader>
          <DialogTitle>Print Preview: {docId}</DialogTitle>
        </DialogHeader>
        <ScrollArea className="h-full">
          <div id="wfh-print-content">
            <WfhPrintForm wfhId={docId} />
          </div>
        </ScrollArea>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4" /> Print</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function WorkFromHomeContent() {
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
        console.error("Failed to parse employee data", error);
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
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center p-4 antialiased">
      <main className="w-full max-w-3xl mt-8">
        {!selectedEmployee ? (
          <EmployeeSelector onEmployeeSelect={setSelectedEmployee} />
        ) : (
          <WfhForm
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

export default function WorkFromHomePage() {
  return (
    <Suspense fallback={<div className="flex h-screen w-screen items-center justify-center"><Skeleton className="h-96 w-[600px]" /></div>}>
      <WorkFromHomeContent />
    </Suspense>
  )
}