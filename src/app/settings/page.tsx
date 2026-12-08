
'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ArrowLeft,
  UserPlus,
  Users,
  Pencil,
  Trash2,
  Loader2,
  ClipboardList,
  Settings2,
  HeartPulse,
  RefreshCcw,
  AlertTriangle,
  FileSignature,
  RotateCcw,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  where,
  getDocs,
  writeBatch,
  DocumentData,
} from 'firebase/firestore';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import {
  DEFAULT_FORM_DESIGNATIONS,
  FORM_OPTIONS,
  ROLE_OPTIONS_BY_FORM,
  resolveFormDesignations,
  type FormDesignations,
  type SignatoryRole,
  type TargetForm,
} from '@/lib/form-designations';

interface Employee extends DocumentData {
  id: string;
  name: string;
  employmentType: string;
  position: string;
}

interface AppUser extends DocumentData {
  docId: string;
  employeeId: string;
  restrictionLevel: string;
}

interface EmployeeWithCategory extends Employee {
  category: string;
  appUserId?: string;
}

const editEmployeeFormSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Name is required.'),
  employmentType: z.string().min(1, 'Employment Type is required.'),
  position: z.string().min(1, 'Position is required.'),
});

type EditEmployeeFormValues = z.infer<typeof editEmployeeFormSchema>;

const wanConfigSchema = z.object({
  minWanHours: z.coerce.number().min(0.5, 'Minimum hours must be at least 0.5'),
  maxWanHours: z.coerce.number().min(1, 'Maximum hours must be greater than 0'),
  priorMonthWanOnly: z.boolean(),
});

type WanConfigValues = z.infer<typeof wanConfigSchema>;

function WanConfigForm() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const configRef = useMemoFirebase(() => doc(firestore, 'app-settings', 'wan-config'), [firestore]);
  const { data: config, isLoading } = useDoc<any>(configRef);

  const form = useForm<WanConfigValues>({
    resolver: zodResolver(wanConfigSchema),
    defaultValues: {
      minWanHours: 2,
      maxWanHours: 24,
      priorMonthWanOnly: true,
    },
  });

  useEffect(() => {
    if (config) {
      form.reset({
        minWanHours: config.minWanHours || 2,
        maxWanHours: config.maxWanHours || 24,
        priorMonthWanOnly: config.priorMonthWanOnly !== false,
      });
    }
  }, [config, form]);

  const onSubmit = async (data: WanConfigValues) => {
    try {
      await setDoc(configRef, data, { merge: true });
      toast({
        title: 'Settings Updated',
        description: 'WAN filing limits and rules have been saved.',
      });
    } catch (error) {
      console.error('Error saving config:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to save settings.',
      });
    }
  };

  if (isLoading) return <Skeleton className="h-48 w-full" />;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 max-w-md">
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="minWanHours"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Min Filing Hours</FormLabel>
                <FormControl>
                  <Input type="number" step="0.5" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="maxWanHours"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Max Filing Hours</FormLabel>
                <FormControl>
                  <Input type="number" step="0.5" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="p-4 border rounded-lg bg-muted/30">
            <FormField
                control={form.control}
                name="priorMonthWanOnly"
                render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4 shadow-sm bg-background">
                    <div className="space-y-0.5">
                    <FormLabel>Prior Month Rule</FormLabel>
                    <FormDescription>
                        When ON, only WANs earned in previous months can be used for leave.
                    </FormDescription>
                    </div>
                    <FormControl>
                    <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                    />
                    </FormControl>
                </FormItem>
                )}
            />
        </div>

        <Button type="submit" className="w-full">
          Save Settings
        </Button>
      </form>
    </Form>
  );
}

const formDesignationSchema = z.object({
  targetForm: z.enum(['cto-leave', 'wan', 'both']),
  role: z.enum(['certifyingOfficer', 'recommendingOfficer', 'approvingOfficer']),
  name: z
    .string()
    .trim()
    .min(1, 'Name is required.')
    .max(120, 'Name must be 120 characters or fewer.'),
  designation: z
    .string()
    .trim()
    .min(1, 'Designation is required.')
    .max(150, 'Designation must be 150 characters or fewer.'),
});

type FormDesignationValues = z.infer<typeof formDesignationSchema>;

function FormDesignationsManager() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const configRef = useMemoFirebase(() => doc(firestore, 'app-settings', 'wan-config'), [firestore]);
  const { data: config, isLoading } = useDoc<any>(configRef);
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const currentDesignations = useMemo(
    () => resolveFormDesignations(config?.formDesignations),
    [config?.formDesignations]
  );

  const form = useForm<FormDesignationValues>({
    resolver: zodResolver(formDesignationSchema),
    defaultValues: {
      targetForm: 'cto-leave',
      role: 'certifyingOfficer',
      name: DEFAULT_FORM_DESIGNATIONS.ctoLeave.certifyingOfficer.name,
      designation: DEFAULT_FORM_DESIGNATIONS.ctoLeave.certifyingOfficer.designation,
    },
  });

  const selectedForm = form.watch('targetForm');
  const selectedRole = form.watch('role');
  const availableRoles = ROLE_OPTIONS_BY_FORM[selectedForm];

  const getEntryForSelection = (
    designations: FormDesignations,
    targetForm: TargetForm,
    role: SignatoryRole
  ) => {
    if (targetForm === 'wan') {
      return role === 'approvingOfficer'
        ? designations.wan.approvingOfficer
        : designations.wan.recommendingOfficer;
    }
    if (role === 'certifyingOfficer') {
      return designations.ctoLeave.certifyingOfficer;
    }
    if (role === 'approvingOfficer') {
      return designations.ctoLeave.approvingOfficer;
    }
    return designations.ctoLeave.recommendingOfficer;
  };

  useEffect(() => {
    const validRoles = ROLE_OPTIONS_BY_FORM[selectedForm].map((r) => r.value);
    const nextRole: SignatoryRole = validRoles.includes(selectedRole)
      ? selectedRole
      : validRoles[0];

    if (nextRole !== selectedRole) {
      form.setValue('role', nextRole);
      return;
    }

    const entry = getEntryForSelection(currentDesignations, selectedForm, nextRole);
    form.setValue('name', entry.name);
    form.setValue('designation', entry.designation);
  }, [selectedForm, selectedRole, currentDesignations, form]);

  const handleSelectRowForEdit = (targetForm: 'cto-leave' | 'wan', role: SignatoryRole) => {
    const entry = getEntryForSelection(currentDesignations, targetForm, role);
    form.reset({
      targetForm,
      role,
      name: entry.name,
      designation: entry.designation,
    });
  };

  const onSubmit = async (data: FormDesignationValues) => {
    setIsSaving(true);
    try {
      const updated: FormDesignations = {
        ctoLeave: {
          certifyingOfficer: { ...currentDesignations.ctoLeave.certifyingOfficer },
          recommendingOfficer: { ...currentDesignations.ctoLeave.recommendingOfficer },
          approvingOfficer: { ...currentDesignations.ctoLeave.approvingOfficer },
        },
        wan: {
          recommendingOfficer: { ...currentDesignations.wan.recommendingOfficer },
          approvingOfficer: { ...currentDesignations.wan.approvingOfficer },
        },
        updatedAt: new Date().toISOString(),
      };

      const cleanName = data.name.trim();
      const cleanDesignation = data.designation.trim();

      if (data.targetForm === 'cto-leave' || data.targetForm === 'both') {
        if (data.role === 'certifyingOfficer' && data.targetForm === 'cto-leave') {
          updated.ctoLeave.certifyingOfficer = {
            name: cleanName,
            designation: cleanDesignation,
            form: 'CTO / Leave Form',
          };
        } else if (data.role === 'recommendingOfficer') {
          updated.ctoLeave.recommendingOfficer = {
            name: cleanName,
            designation: cleanDesignation,
            form: data.targetForm === 'both' ? 'Both CTO / Leave & WAN Forms' : 'CTO / Leave Form',
          };
        } else if (data.role === 'approvingOfficer') {
          updated.ctoLeave.approvingOfficer = {
            name: cleanName,
            designation: cleanDesignation,
            form: data.targetForm === 'both' ? 'Both CTO / Leave & WAN Forms' : 'CTO / Leave Form',
          };
        }
      }

      if (data.targetForm === 'wan' || data.targetForm === 'both') {
        if (data.role === 'recommendingOfficer') {
          updated.wan.recommendingOfficer = {
            name: cleanName,
            designation: cleanDesignation,
            form: data.targetForm === 'both' ? 'Both CTO / Leave & WAN Forms' : 'WAN Form',
          };
        } else if (data.role === 'approvingOfficer') {
          updated.wan.approvingOfficer = {
            name: cleanName,
            designation: cleanDesignation,
            form: data.targetForm === 'both' ? 'Both CTO / Leave & WAN Forms' : 'WAN Form',
          };
        }
      }

      await setDoc(configRef, { formDesignations: updated }, { merge: true });

      const formLabel =
        FORM_OPTIONS.find((opt) => opt.value === data.targetForm)?.label ?? data.targetForm;
      toast({
        title: 'Designation Saved',
        description: `Updated signatory for ${formLabel}.`,
      });
    } catch (error) {
      console.error('Error saving form designation:', error);
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: 'Could not save form designation to Firestore.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setIsResetting(true);
    try {
      await setDoc(
        configRef,
        {
          formDesignations: {
            ...DEFAULT_FORM_DESIGNATIONS,
            updatedAt: new Date().toISOString(),
          },
        },
        { merge: true }
      );
      toast({
        title: 'Defaults Restored',
        description: 'CTO/Leave and WAN form designations have been reset to default values.',
      });
    } catch (error) {
      console.error('Error resetting form designations:', error);
      toast({
        variant: 'destructive',
        title: 'Reset Failed',
        description: 'Could not restore default form designations.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  const summaryRows: {
    key: string;
    targetForm: 'cto-leave' | 'wan';
    formBadge: string;
    role: SignatoryRole;
    roleLabel: string;
    name: string;
    designation: string;
  }[] = [
    {
      key: 'cto-cert',
      targetForm: 'cto-leave',
      formBadge: 'CTO / Leave',
      role: 'certifyingOfficer',
      roleLabel: '7(a) Certifying Officer',
      name: currentDesignations.ctoLeave.certifyingOfficer.name,
      designation: currentDesignations.ctoLeave.certifyingOfficer.designation,
    },
    {
      key: 'cto-rec',
      targetForm: 'cto-leave',
      formBadge: 'CTO / Leave',
      role: 'recommendingOfficer',
      roleLabel: '7(b) Recommending Officer',
      name: currentDesignations.ctoLeave.recommendingOfficer.name,
      designation: currentDesignations.ctoLeave.recommendingOfficer.designation,
    },
    {
      key: 'cto-app',
      targetForm: 'cto-leave',
      formBadge: 'CTO / Leave',
      role: 'approvingOfficer',
      roleLabel: '7(c) Approving Officer',
      name: currentDesignations.ctoLeave.approvingOfficer.name,
      designation: currentDesignations.ctoLeave.approvingOfficer.designation,
    },
    {
      key: 'wan-rec',
      targetForm: 'wan',
      formBadge: 'WAN Form',
      role: 'recommendingOfficer',
      roleLabel: "Supervisor's Certification",
      name: currentDesignations.wan.recommendingOfficer.name,
      designation: currentDesignations.wan.recommendingOfficer.designation,
    },
    {
      key: 'wan-app',
      targetForm: 'wan',
      formBadge: 'WAN Form',
      role: 'approvingOfficer',
      roleLabel: 'Approved By',
      name: currentDesignations.wan.approvingOfficer.name,
      designation: currentDesignations.wan.approvingOfficer.designation,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold tracking-tight font-headline flex items-center gap-2">
            <FileSignature className="h-5 w-5 text-primary" />
            Form Signatories &amp; Designations
          </h3>
          <p className="text-sm text-muted-foreground mt-1">
            Change the signatory name and designation printed on CTO/Leave and WAN forms.
          </p>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" size="sm" disabled={isResetting}>
              {isResetting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="mr-2 h-4 w-4" />
              )}
              Reset Defaults
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Reset form designations?</AlertDialogTitle>
              <AlertDialogDescription>
                This will restore the default signatory names and designations for both the CTO/Leave and WAN forms.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleResetDefaults}>Restore Defaults</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <div className="p-5 border rounded-lg bg-muted/20">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="targetForm"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Form to Take Effect</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="bg-background">
                          <SelectValue placeholder="Select form" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {FORM_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Signatory Role</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="bg-background">
                          <SelectValue placeholder="Select signatory role" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {availableRoles.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g., ATTY. CHERRY ANN S. DE LA ROSA"
                        className="bg-background"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>Printed in uppercase on the form.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="designation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Designation</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g., HRMO II / OIC Port Manager"
                        className="bg-background"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>Title or label shown directly under the name.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="pt-2">
              <Button type="submit" disabled={isSaving} className="w-full sm:w-auto">
                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Designation
              </Button>
            </div>
          </form>
        </Form>
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Active Saved Designations
        </h4>
        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Form</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summaryRows.map((row) => {
                const isSelected =
                  (selectedForm === row.targetForm || selectedForm === 'both') &&
                  selectedRole === row.role;
                return (
                  <TableRow key={row.key} className={isSelected ? 'bg-primary/5' : undefined}>
                    <TableCell>
                      <Badge variant={row.targetForm === 'cto-leave' ? 'default' : 'secondary'}>
                        {row.formBadge}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">{row.roleLabel}</TableCell>
                    <TableCell className="font-medium uppercase text-sm">{row.name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{row.designation}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSelectRowForEdit(row.targetForm, row.role)}
                      >
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}

function WellnessMonitoring() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isResetting, setIsResetting] = useState(false);

  const employeesQuery = useMemoFirebase(() => collection(firestore, 'employees'), [firestore]);
  const { data: employees, isLoading: loadingEmployees } = useCollection<Employee>(employeesQuery);

  const pendingWellnessQuery = useMemoFirebase(() => 
    query(collection(firestore, 'to-process-leave'), where('requestType', '==', 'Wellness')), [firestore]
  );
  const { data: pendingWellness } = useCollection(pendingWellnessQuery);

  const approvedWellnessQuery = useMemoFirebase(() => 
    query(collection(firestore, 'processed-cto'), where('requestType', '==', 'Wellness')), [firestore]
  );
  const { data: approvedWellness } = useCollection(approvedWellnessQuery);

  const monitoringData = useMemo(() => {
    if (!employees) return [];
    return employees.map(emp => {
      const pDays = pendingWellness?.filter(r => r.name === emp.name).reduce((sum, r) => sum + (Number(r.daysApplied) || 0), 0) || 0;
      const aDays = approvedWellness?.filter(r => r.name === emp.name).reduce((sum, r) => sum + (Number(r.daysApplied) || 0), 0) || 0;
      return {
        id: emp.id,
        name: emp.name,
        used: pDays + aDays,
        remaining: Math.max(0, 5 - (pDays + aDays))
      };
    }).sort((a, b) => b.used - a.used);
  }, [employees, pendingWellness, approvedWellness]);

  const handleReset = async () => {
    setIsResetting(true);
    try {
      const batch = writeBatch(firestore);
      
      const pSnap = await getDocs(query(collection(firestore, 'to-process-leave'), where('requestType', '==', 'Wellness')));
      pSnap.forEach(doc => batch.delete(doc.ref));

      const aSnap = await getDocs(query(collection(firestore, 'processed-cto'), where('requestType', '==', 'Wellness')));
      aSnap.forEach(doc => batch.delete(doc.ref));

      const cSnap = await getDocs(query(collection(firestore, 'cancelled-cto'), where('requestType', '==', 'Wellness')));
      cSnap.forEach(doc => batch.delete(doc.ref));

      await batch.commit();
      toast({ title: 'Wellness Reset Complete', description: 'All wellness leave records have been cleared for the new year.' });
    } catch (e) {
      console.error('Error resetting wellness leave records:', e);
      toast({ variant: 'destructive', title: 'Reset Failed', description: 'An error occurred during reset.' });
    } finally {
      setIsResetting(false);
    }
  };

  if (loadingEmployees) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-semibold font-headline">Annual Wellness Monitoring</h3>
          <p className="text-sm text-muted-foreground">Tracking the 5-day annual limit per employee.</p>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" disabled={isResetting}>
              {isResetting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCcw className="mr-2 h-4 w-4" />}
              Reset for New Year
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                DANGER: Permanent Action
              </AlertDialogTitle>
              <AlertDialogDescription>
                This will **PERMANENTLY DELETE** all wellness leave records (Pending, Approved, and Cancelled) to reset everyone's balance to 5 days. 
                <br /><br />
                This action is intended to be performed **ONLY ONCE A YEAR** (e.g., every January 1st). Ensure you have exported all necessary reports before proceeding.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleReset} className="bg-destructive hover:bg-destructive/90">
                Yes, Reset Balances
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee Name</TableHead>
              <TableHead className="text-center">Days Used</TableHead>
              <TableHead className="text-center">Days Remaining</TableHead>
              <TableHead className="text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {monitoringData.map(data => (
              <TableRow key={data.id}>
                <TableCell className="font-medium">{data.name}</TableCell>
                <TableCell className="text-center">{data.used}</TableCell>
                <TableCell className="text-center font-bold">{data.remaining}</TableCell>
                <TableCell className="text-right">
                  {data.remaining === 0 ? (
                    <Badge variant="destructive">Limit Reached</Badge>
                  ) : data.used > 0 ? (
                    <Badge variant="secondary">In Progress</Badge>
                  ) : (
                    <Badge variant="outline" className="text-muted-foreground">No Usage</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function EditEmployeeModal({
  employee,
  open,
  onOpenChange,
  onUpdateSuccess,
}: {
  employee: EmployeeWithCategory | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdateSuccess: () => void;
}) {
  const { toast } = useToast();
  const firestore = useFirestore();

  const form = useForm<EditEmployeeFormValues>({
    resolver: zodResolver(editEmployeeFormSchema),
  });

  useEffect(() => {
    if (employee) {
      form.reset({
        id: employee.id,
        name: employee.name,
        position: employee.position,
        employmentType: employee.employmentType,
      });
    }
  }, [employee, form]);
  
  const onSubmit = async (data: EditEmployeeFormValues) => {
    if (!firestore || !employee) return;
    
    try {
        const employeeRef = doc(firestore, 'employees', employee.id);
        await setDoc(employeeRef, { name: data.name, position: data.position, employmentType: data.employmentType }, { merge: true });
        
        toast({
            title: 'Employee Updated',
            description: `${data.name}'s record has been updated.`,
        });
        onUpdateSuccess();
        onOpenChange(false);
    } catch (error) {
        console.error("Error updating employee: ", error);
        toast({
            variant: 'destructive',
            title: 'Update Failed',
            description: 'Could not update employee record.',
        });
    }
  }

  if (!employee) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Employee: {employee.name}</DialogTitle>
          <DialogDescription>
            Update the details for this employee.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
            <FormField
              control={form.control}
              name="id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>ID No.</FormLabel>
                  <FormControl>
                    <Input {...field} readOnly className="bg-muted" />
                  </FormControl>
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
                    <Input {...field} placeholder="Enter full name" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
                control={form.control}
                name="employmentType"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Employment Type</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                        <SelectTrigger>
                            <SelectValue placeholder="Select employment type" />
                        </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                        <SelectItem value="Organic">Organic</SelectItem>
                        <SelectItem value="Job Order">Job Order</SelectItem>
                        </SelectContent>
                    </Select>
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
                    <Input {...field} placeholder="Enter position" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save Changes
                </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function EmployeesTable() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [dataVersion, setDataVersion] = useState(0); 
  const [employeeToEdit, setEmployeeToEdit] = useState<EmployeeWithCategory | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);


  const employeesQuery = useMemoFirebase(
    () => collection(firestore, 'employees'),
    [firestore, dataVersion]
  );
  const appUsersQuery = useMemoFirebase(
    () => collection(firestore, 'app-users'),
    [firestore, dataVersion]
  );

  const { data: employees, isLoading: isLoadingEmployees } =
    useCollection<Employee>(employeesQuery);
  const { data: appUsers, isLoading: isLoadingAppUsers } =
    useCollection<AppUser>(appUsersQuery);

  const employeesWithCategory = useMemo((): EmployeeWithCategory[] => {
    if (!employees || !appUsers) return [];

    const appUserMap = new Map(
      appUsers.map((user) => [user.employeeId, {level: user.restrictionLevel, appUserId: user.docId}])
    );

    return employees.map((employee) => ({
      ...employee,
      category: appUserMap.get(employee.id)?.level || '-',
      appUserId: appUserMap.get(employee.id)?.appUserId,
    }));
  }, [employees, appUsers]);

  const handleEdit = (employee: EmployeeWithCategory) => {
    setEmployeeToEdit(employee);
    setIsEditModalOpen(true);
  }

  const handleDelete = async (employee: EmployeeWithCategory) => {
    if (!firestore) return;

    try {
      const batch = writeBatch(firestore);

      const employeeRef = doc(firestore, 'employees', employee.id);
      batch.delete(employeeRef);

      if (employee.appUserId) {
        const appUserRef = doc(firestore, 'app-users', employee.appUserId);
        batch.delete(appUserRef);
      }

      await batch.commit();

      toast({
        title: 'Employee Deleted',
        description: `${employee.name} has been removed from the system.`,
      });
      setDataVersion(v => v + 1); 
    } catch (error) {
      console.error("Error deleting employee: ", error);
      toast({
        variant: 'destructive',
        title: 'Deletion Failed',
        description: `Could not remove ${employee.name}.`,
      });
    }
  };

  if (isLoadingEmployees || isLoadingAppUsers) {
    return (
      <div className="space-y-2 mt-6">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  return (
    <>
    <div className="mt-6">
      <h3 className="text-xl font-semibold tracking-tight font-headline mb-4">Employee Records</h3>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID No.</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Position</TableHead>
              <TableHead>Access</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {employeesWithCategory.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center">
                  No employees found.
                </TableCell>
              </TableRow>
            ) : (
              employeesWithCategory.map((employee) => (
                <TableRow key={employee.id}>
                  <TableCell className="font-mono">{employee.id}</TableCell>
                  <TableCell>{employee.name}</TableCell>
                  <TableCell>{employee.position}</TableCell>
                  <TableCell>{employee.category}</TableCell>
                  <TableCell>{employee.employmentType}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => handleEdit(employee)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This action will permanently delete{' '}
                            <strong>{employee.name}</strong> and their associated
                            app user account (if any). This cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(employee)}>
                            Confirm Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
    <EditEmployeeModal 
        employee={employeeToEdit}
        open={isEditModalOpen}
        onOpenChange={setIsEditModalOpen}
        onUpdateSuccess={() => setDataVersion(v => v + 1)}
    />
    </>
  );
}

function SettingsNavbar() {
  return (
    <nav className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between p-4 bg-transparent">
      <div className="flex items-center gap-4">
        <Link
          href="/add-employee"
          className="flex items-center gap-2 text-primary hover:text-primary transition-colors font-medium"
        >
          <UserPlus className="h-5 w-5" />
          <span>Add Employee</span>
        </Link>
        <Link
          href="/add-app-user"
          className="flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors font-medium"
        >
          <Users className="h-5 w-5" />
          <span>Add App User</span>
        </Link>
        <Link
          href="/forms"
          className="flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors font-medium"
        >
          <ClipboardList className="h-5 w-5" />
          <span>Forms</span>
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

export default function SettingsPage() {
  const [passcode, setPasscode] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const { toast } = useToast();
  const correctPasscode = 'AFXS14';

  const handlePasscodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode === correctPasscode) {
      setIsAuthenticated(true);
      toast({
        title: 'Access Granted',
        description: 'Welcome to the settings page.',
      });
    } else {
      toast({
        variant: 'destructive',
        title: 'Access Denied',
        description: 'Incorrect passcode. Please try again.',
      });
      setPasscode('');
    }
  };

  if (isAuthenticated) {
    return (
      <div className="relative flex min-h-screen w-full flex-col items-center justify-center p-4 antialiased">
        <SettingsNavbar />
        <main className="w-full max-w-6xl mt-16">
          <Card>
            <CardHeader>
              <CardTitle className="text-3xl font-headline">Settings</CardTitle>
               <CardDescription>
                System configuration and employee records.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="employees">
                <TabsList className="grid w-full grid-cols-4 mb-6">
                  <TabsTrigger value="employees" className="flex items-center gap-2">
                    <Users className="h-4 w-4" /> Employees
                  </TabsTrigger>
                  <TabsTrigger value="app-config" className="flex items-center gap-2">
                    <Settings2 className="h-4 w-4" /> System Config
                  </TabsTrigger>
                  <TabsTrigger value="wellness" className="flex items-center gap-2">
                    <HeartPulse className="h-4 w-4" /> Wellness Monitoring
                  </TabsTrigger>
                  <TabsTrigger value="data-cleanup" className="flex items-center gap-2">
                    <Trash2 className="h-4 w-4" /> Data Cleanup
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="employees">
                  <EmployeesTable />
                </TabsContent>
                <TabsContent value="app-config">
                  <div className="mt-6 space-y-8">
                    <div>
                      <h3 className="text-xl font-semibold tracking-tight font-headline mb-4">System Rules &amp; Limits</h3>
                      <WanConfigForm />
                    </div>
                    <Separator />
                    <FormDesignationsManager />
                  </div>
                </TabsContent>
                <TabsContent value="wellness">
                  <div className="mt-6">
                    <WellnessMonitoring />
                  </div>
                </TabsContent>
                <TabsContent value="data-cleanup">
                  <div className="mt-6">
                    <BatchDeleteRecords />
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center p-4 antialiased">
      <main className="w-full max-w-sm">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl font-headline">
              Enter Passcode
            </CardTitle>
            <CardDescription>
              Please enter the passcode to access the settings page.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasscodeSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="passcode">Passcode</Label>
                <Input
                  id="passcode"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="********"
                  required
                />
              </div>
              <Button type="submit" className="w-full">
                Enter
              </Button>
            </form>
            <Button asChild variant="link" className="mt-4 w-full">
                <Link href="/">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Home
                </Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

interface CleanupRecord {
  docId: string;
  collection: string;
  name: string;
  dateLabel: string;
  detail: string;
}

interface CleanupEmployeeGroup {
  name: string;
  records: CleanupRecord[];
}

function formatDateSafe(value?: string): string {
  if (!value) return '—';
  const d = new Date(value);
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

function BatchDeleteRecords() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [deleteType, setDeleteType] = useState<'leave' | 'wan'>('leave');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  const pendingLeaveQuery = useMemoFirebase(
    () => collection(firestore, 'to-process-leave'),
    [firestore, dataVersion]
  );
  const approvedLeaveQuery = useMemoFirebase(
    () => collection(firestore, 'processed-cto'),
    [firestore, dataVersion]
  );
  const cancelledLeaveQuery = useMemoFirebase(
    () => collection(firestore, 'cancelled-cto'),
    [firestore, dataVersion]
  );
  const filedWanQuery = useMemoFirebase(
    () => collection(firestore, 'filed-wan'),
    [firestore, dataVersion]
  );
  const usedWanQuery = useMemoFirebase(
    () => collection(firestore, 'used-wan'),
    [firestore, dataVersion]
  );
  const rejectedWanQuery = useMemoFirebase(
    () => collection(firestore, 'rejected-wan'),
    [firestore, dataVersion]
  );

  const { data: pendingLeave, isLoading: isLoadingPending } = useCollection<any>(pendingLeaveQuery);
  const { data: approvedLeave, isLoading: isLoadingApproved } = useCollection<any>(approvedLeaveQuery);
  const { data: cancelledLeave, isLoading: isLoadingCancelled } = useCollection<any>(cancelledLeaveQuery);
  const { data: filedWan, isLoading: isLoadingFiled } = useCollection<any>(filedWanQuery);
  const { data: usedWan, isLoading: isLoadingUsed } = useCollection<any>(usedWanQuery);
  const { data: rejectedWan, isLoading: isLoadingRejected } = useCollection<any>(rejectedWanQuery);

  const isLoading =
    isLoadingPending || isLoadingApproved || isLoadingCancelled ||
    isLoadingFiled || isLoadingUsed || isLoadingRejected;

  const groups = useMemo((): CleanupEmployeeGroup[] => {
    const records: CleanupRecord[] = [];

    if (deleteType === 'leave') {
      const sources: { docs: any[]; collection: string; detail: string }[] = [
        { docs: pendingLeave ?? [], collection: 'to-process-leave', detail: 'Pending' },
        { docs: approvedLeave ?? [], collection: 'processed-cto', detail: 'Approved' },
        { docs: cancelledLeave ?? [], collection: 'cancelled-cto', detail: 'Cancelled' },
      ];
      sources.forEach((s) => {
        s.docs.forEach((r) => {
          records.push({
            docId: r.docId,
            collection: s.collection,
            name: r.name || 'Unknown',
            dateLabel: formatDateSafe(r.dateOfFiling || r.startDate),
            detail: `${s.detail}${r.requestType ? ` · ${r.requestType}` : ''}${r.daysApplied ? ` · ${r.daysApplied}d` : ''}`,
          });
        });
      });
    } else {
      const sources: { docs: any[]; collection: string; detail: string }[] = [
        { docs: filedWan ?? [], collection: 'filed-wan', detail: 'Filed' },
        { docs: usedWan ?? [], collection: 'used-wan', detail: 'Used' },
        { docs: rejectedWan ?? [], collection: 'rejected-wan', detail: 'Rejected' },
      ];
      sources.forEach((s) => {
        s.docs.forEach((r) => {
          records.push({
            docId: r.docId,
            collection: s.collection,
            name: r.name || 'Unknown',
            dateLabel: formatDateSafe(r.dateOfWan),
            detail: `${s.detail}${r.totalHours ? ` · ${r.totalHours}h` : ''}`,
          });
        });
      });
    }

    const byEmployee = new Map<string, CleanupRecord[]>();
    records.forEach((r) => {
      const key = r.name;
      if (!byEmployee.has(key)) byEmployee.set(key, []);
      byEmployee.get(key)!.push(r);
    });

    return Array.from(byEmployee.entries())
      .map(([name, recs]) => ({ name, records: recs }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [deleteType, pendingLeave, approvedLeave, cancelledLeave, filedWan, usedWan, rejectedWan]);

  const totalRecords = groups.reduce((n, g) => n + g.records.length, 0);

  const toggleRecord = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleEmployee = (group: CleanupEmployeeGroup) => {
    const keys = group.records.map((r) => `${r.collection}/${r.docId}`);
    const allChecked = keys.length > 0 && keys.every((k) => selected.has(k));
    setSelected((prev) => {
      const next = new Set(prev);
      keys.forEach((k) => {
        if (allChecked) next.delete(k);
        else next.add(k);
      });
      return next;
    });
  };

  const isEmployeeAllSelected = (group: CleanupEmployeeGroup) =>
    group.records.length > 0 && group.records.every((r) => selected.has(`${r.collection}/${r.docId}`));

  const handleConfirmDelete = async () => {
    if (!firestore || selected.size === 0) return;
    setIsDeleting(true);
    try {
      const batch = writeBatch(firestore);
      let count = 0;
      selected.forEach((key) => {
        const sep = key.indexOf('/');
        const col = key.slice(0, sep);
        const docId = key.slice(sep + 1);
        batch.delete(doc(firestore, col, docId));
        count++;
      });
      await batch.commit();
      toast({
        title: 'Records Deleted',
        description: `${count} ${deleteType === 'leave' ? 'leave' : 'WAN/COC'} record${count === 1 ? '' : 's'} permanently deleted.`,
      });
      setSelected(new Set());
      setDataVersion((v) => v + 1);
    } catch (error) {
      console.error('Error deleting records:', error);
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: 'Some records could not be deleted. Please try again.',
      });
    } finally {
      setIsDeleting(false);
      setConfirmOpen(false);
    }
  };

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  const renderGroups = () =>
    totalRecords === 0 ? (
      <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
        No {deleteType === 'leave' ? 'leave' : 'WAN/COC'} records found. Nothing to delete.
      </div>
    ) : (
      <div className="space-y-4">
        {groups.map((group) => (
          <div key={group.name} className="rounded-md border overflow-hidden">
            <div className="flex items-center gap-3 p-3 bg-muted/40">
              <Checkbox
                id={`all-${deleteType}-${group.name}`}
                checked={isEmployeeAllSelected(group)}
                onCheckedChange={() => toggleEmployee(group)}
                aria-label={`Select all records for ${group.name}`}
              />
              <label
                htmlFor={`all-${deleteType}-${group.name}`}
                className="font-semibold text-sm cursor-pointer flex-1 select-none"
              >
                {group.name}
              </label>
              <Badge variant="secondary">{group.records.length}</Badge>
            </div>
            <div className="divide-y">
              {group.records.map((r) => {
                const key = `${r.collection}/${r.docId}`;
                return (
                  <div
                    key={key}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2 transition-colors',
                      selected.has(key) && 'bg-destructive/5'
                    )}
                  >
                    <Checkbox
                      id={key}
                      checked={selected.has(key)}
                      onCheckedChange={() => toggleRecord(key)}
                      aria-label={`Delete ${r.name} ${deleteType} record`}
                    />
                    <label
                      htmlFor={key}
                      className="text-sm cursor-pointer select-none flex-1"
                    >
                      {r.detail}
                    </label>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">{r.dateLabel}</span>
                    <Badge variant="outline" className="text-xs">{r.collection.replace(/-/g, ' ')}</Badge>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h3 className="text-xl font-semibold tracking-tight font-headline flex items-center gap-2">
          <Trash2 className="h-5 w-5 text-destructive" />
          Batch Delete Records
        </h3>
        <p className="text-sm text-muted-foreground">
          Select leave or WAN/COC records per employee to permanently remove them — useful for a clean start to the new year.
        </p>
      </div>

      <Tabs
        defaultValue="leave"
        onValueChange={(v) => {
          setDeleteType(v as 'leave' | 'wan');
          setSelected(new Set());
        }}
      >
        <TabsList>
          <TabsTrigger value="leave">Leave Records</TabsTrigger>
          <TabsTrigger value="wan">WAN/COC Records</TabsTrigger>
        </TabsList>
        <TabsContent value="leave" className="pt-4">
          {renderGroups()}
        </TabsContent>
        <TabsContent value="wan" className="pt-4">
          {renderGroups()}
        </TabsContent>
      </Tabs>

      <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-muted-foreground">
          {selected.size} of {totalRecords} records selected
        </span>
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogTrigger asChild>
            <Button
              variant="destructive"
              disabled={selected.size === 0 || isDeleting}
              onClick={() => setConfirmOpen(true)}
            >
              {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              Delete {selected.size} {deleteType === 'leave' ? 'Leave' : 'WAN/COC'} Record{selected.size === 1 ? '' : 's'}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                Permanently delete {selected.size} records?
              </AlertDialogTitle>
              <AlertDialogDescription>
                The selected {deleteType === 'leave' ? 'leave' : 'WAN/COC'} records will be permanently
                removed from the system. This cannot be undone. Export any reports you need first.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                disabled={isDeleting}
              >
                {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Yes, Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
