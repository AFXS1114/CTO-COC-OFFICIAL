'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
  } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ArrowLeft, CheckCircle, Search, XCircle, Eye, Printer, Loader2, EyeOff, LogOut, CalendarIcon, X, ChevronDown, Download, FileDown, HeartPulse, FileText } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc, setDoc, deleteDoc, DocumentData, writeBatch, query, where, getDocs, Firestore, runTransaction } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { format, isSameDay, isValid } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import LeavePrintForm from '../print-leave/LeavePrintForm';
import WanPrintForm from '../print-wan/WanPrintForm';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import JSZip from 'jszip';
import { resolveFormDesignations } from '@/lib/form-designations';


interface LeaveRequest extends DocumentData {
  id: string; // This is the leaveCode
  name: string;
  dateOfFiling: string;
  daysApplied: number;
  inclusiveDates: { from: string; to?: string } | string[] | string;
  status?: 'Pending' | 'Approved' | 'Cancelled';
  attachedWanCodes?: string[];
  noAttachedWan?: boolean;
  remarks?: string;
  totalHours?: number;
  startDate: string;
  requestType?: 'Leave' | 'Wellness';
}

interface WanRequest extends DocumentData {
    id: string; // This is the wanCode
    name: string;
    dateOfWan: string;
    totalHours: number;
    status?: 'available' | 'used' | 'rejected';
    remarks?: string;
    sourceWanId?: string;
}

interface AppUser extends DocumentData {
    docId: string;
    employeeId: string;
    password?: string;
    restrictionLevel: 'Employee' | 'System Admin' | 'Records Admin';
}

interface Employee {
  id: string;
  name: string;
}

const formatDateSafe = (dateString: string | undefined, formatStr: string) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    if (!isValid(date)) return dateString;
    return format(date, formatStr);
}

const formatDateRange = (dates: { from: string; to?: string } | string[] | string) => {
    if (typeof dates === 'string') {
        return formatDateSafe(dates, 'MMM d, yyyy');
    }
  if (Array.isArray(dates)) {
    return dates.map(d => formatDateSafe(d, 'MMM d, yyyy')).join(', ');
  }
  if (typeof dates === 'object' && dates.from) {
    const from = formatDateSafe(dates.from, 'MMM d, yyyy');
    if (dates.to) {
        const to = formatDateSafe(dates.to, 'MMM d, yyyy');
        return `${from} - ${to}`;
    }
    return from;
  }
  return 'N/A';
};

function PrintPreviewModal({ docInfo, open, onOpenChange }: { docInfo: {type: 'leave' | 'wan', id: string} | null, open: boolean, onOpenChange: (open: boolean) => void }) {
    if (!docInfo) return null;

    const handlePrint = () => {
        const printContent = document.getElementById('print-content');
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
                    <DialogTitle>Print Preview: {docInfo.id}</DialogTitle>
                </DialogHeader>
                <ScrollArea className="h-full">
                    <div id="print-content">
                        {docInfo.type === 'leave' && <LeavePrintForm leaveId={docInfo.id} />}
                        {docInfo.type === 'wan' && <WanPrintForm wanId={docInfo.id} />}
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

function AttachWansDialog({ request, onOpenChange, open }: { request: LeaveRequest, onOpenChange: (open: boolean) => void, open: boolean }) {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [selectedWans, setSelectedWans] = useState<WanRequest[]>([]);
    const [isApproving, setIsApproving] = useState(false);
    
    const configRef = useMemoFirebase(() => doc(firestore, 'app-settings', 'wan-config'), [firestore]);
    const { data: config } = useDoc<any>(configRef);

    const allAvailableWansQuery = useMemoFirebase(() => {
        if (!firestore || !request) return null;
        return query(
            collection(firestore, 'filed-wan'),
            where('name', '==', request.name),
            where('status', '==', 'available')
        );
    }, [firestore, request]);
    
    const { data: allAvailableWans, isLoading } = useCollection<WanRequest>(allAvailableWansQuery);

    const eligibleWans = useMemo(() => {
        if (!allAvailableWans) return [];
        
        const isPriorMonthOnly = config?.priorMonthWanOnly !== false;

        if (!isPriorMonthOnly) {
            return allAvailableWans;
        }

        if (!request.startDate) return [];

        try {
            const leaveStartDate = new Date(request.startDate);
            if (!isValid(leaveStartDate)) return [];

            const leaveStartMonth = leaveStartDate.getMonth();
            const leaveStartYear = leaveStartDate.getFullYear();

            return allAvailableWans.filter(wan => {
                const wanDate = new Date(wan.dateOfWan);
                if (!isValid(wanDate)) return false;
                const wanMonth = wanDate.getMonth();
                const wanYear = wanDate.getFullYear();

                return wanYear < leaveStartYear || (wanYear === leaveStartYear && wanMonth < leaveStartMonth);
            });
        } catch(e) {
            console.error('Error filtering eligible WANs:', e);
            return [];
        }
    }, [allAvailableWans, request.startDate, config]);


    const requiredHours = (request.daysApplied || 0) * 8;
    const selectedHours = useMemo(() => {
        return selectedWans.reduce((total, wan) => total + (wan.totalHours || 0), 0);
    }, [selectedWans]);

    const handleSelectWan = (wan: WanRequest) => {
        setSelectedWans(prev => 
            prev.some(w => w.id === wan.id) 
            ? prev.filter(w => w.id !== wan.id)
            : [...prev, wan]
        );
    }
    
    const handleApprove = async () => {
        if (!firestore) return;
        if (selectedHours < requiredHours) {
            toast({
                variant: 'destructive',
                title: 'Insufficient Hours',
                description: `You need to select at least ${requiredHours} hours worth of WANs.`
            });
            return;
        }

        await performApproval(selectedWans, selectedHours);
    };

    const handleApproveWithoutWan = async () => {
        await performApproval([], 0);
    };

    const performApproval = async (wans: WanRequest[], hours: number) => {
        if (!firestore) return;

        setIsApproving(true);
        try {
            const batch = writeBatch(firestore);

            const approvedLeaveData = {
                ...request,
                status: 'Approved' as const,
                attachedWanCodes: wans.map(w => w.id),
                noAttachedWan: wans.length === 0,
                totalHours: hours
            };
            const newDocRef = doc(firestore, 'processed-cto', request.id);
            batch.set(newDocRef, approvedLeaveData);

            let leftoverHours = hours - requiredHours;

            for (const wan of wans) {
                const usedWanRef = doc(firestore, 'used-wan', wan.id);
                batch.set(usedWanRef, { ...wan, status: 'used' });

                const filedWanRef = doc(firestore, 'filed-wan', wan.id);
                batch.delete(filedWanRef);
            }

            if (leftoverHours > 0) {
                const today = new Date();
                const datePart = format(today, 'MMyyyy');
                const counterRef = doc(firestore, 'counters', `WAN-${datePart}`);

                let newCount = 1;
                await runTransaction(firestore, async (transaction) => {
                    const counterSnap = await transaction.get(counterRef);
                    if (counterSnap.exists()) {
                        newCount = (counterSnap.data().count || 0) + 1;
                    }
                    transaction.set(counterRef, { count: newCount }, { merge: true });
                });

                const newWanCode = `WAN-${datePart}-${newCount.toString().padStart(5, '0')}`;
                const newWanRef = doc(firestore, 'filed-wan', newWanCode);

                const originalWan = wans[wans.length - 1];

                const newWanData = {
                    ...originalWan,
                    id: newWanCode,
                    dateOfWan: format(today, 'yyyy-MM-dd'),
                    totalHours: leftoverHours,
                    status: 'available',
                    sourceWanId: wans.map(w => w.id).join(','),
                    remarks: `Created as leftover from leave ${request.id}`,
                    tasks: [{value: `Leftover credit from leave ${request.id}`}],
                    inclusiveTimes: [],
                };
                batch.set(newWanRef, newWanData);
            }

            const oldDocRef = doc(firestore, 'to-process-leave', request.id);
            batch.delete(oldDocRef);

            await batch.commit();

            toast({
                title: `Request Approved`,
                description: `The leave request for ${request.name} has been approved.`
            });
            onOpenChange(false);
            setSelectedWans([]);

        } catch (error) {
            console.error('Error approving leave request:', error);
            toast({
                variant: 'destructive',
                title: 'Error',
                description: 'Failed to approve leave request.'
            });
        } finally {
            setIsApproving(false);
        }
    };


    return (
        <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) setSelectedWans([]); onOpenChange(isOpen); }}>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Attach WAN to Approve Leave</DialogTitle>
                    <DialogDescription>
                        Select available WANs for {request.name} to fulfill the required hours for this leave. 
                        {config?.priorMonthWanOnly !== false ? 
                            `Only WANs from months prior to the leave start date (${formatDateSafe(request.startDate, 'MMM yyyy')}) are shown.` :
                            `All available WANs are currently eligible for this request.`
                        }
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="flex justify-between items-center bg-muted p-3 rounded-lg">
                        <div>
                            <p className="font-semibold">Leave Days: {request.daysApplied}</p>
                            <p className="text-sm text-muted-foreground">Required Hours: {requiredHours.toFixed(2)}</p>
                        </div>
                        <div className={selectedHours >= requiredHours ? 'text-green-600' : 'text-destructive'}>
                            <p className="font-semibold text-right">Selected Hours</p>
                            <p className="text-2xl font-bold text-right">{selectedHours.toFixed(2)}</p>
                        </div>
                    </div>
                    {selectedHours > requiredHours && (
                        <div className="text-sm text-amber-600 bg-amber-50 p-2 rounded-md border border-amber-200">
                           A new WAN credit of <strong>{(selectedHours - requiredHours).toFixed(2)} hours</strong> will be generated and returned to the employee.
                        </div>
                    )}

                    <Button
                        variant="outline"
                        className="w-full justify-start"
                        onClick={handleApproveWithoutWan}
                        disabled={isApproving}
                    >
                        <FileText className="mr-2 h-4 w-4" />
                        Approve without WAN ("No attached WAN")
                    </Button>

                    <p className="font-medium">Eligible WANs for {request.name}</p>
                    <ScrollArea className="h-64 border rounded-md">
                        {isLoading ? <Skeleton className="h-full w-full" /> : 
                         !eligibleWans || eligibleWans.length === 0 ? <p className="p-4 text-center text-muted-foreground">No eligible WANs found.</p> :
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[50px]"></TableHead>
                                    <TableHead>WAN Code</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead className="text-right">Hours</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {eligibleWans.map(wan => (
                                    <TableRow key={wan.id}>
                                        <TableCell>
                                            <Checkbox 
                                                checked={selectedWans.some(w => w.id === wan.id)}
                                                onCheckedChange={() => handleSelectWan(wan)}
                                                id={`wan-${wan.id}`}
                                            />
                                        </TableCell>
                                        <TableCell><label htmlFor={`wan-${wan.id}`} className="font-mono">{wan.id}</label></TableCell>
                                        <TableCell><label htmlFor={`wan-${wan.id}`}>{formatDateSafe(wan.dateOfWan, 'MMM dd, yyyy')}</label></TableCell>
                                        <TableCell className="text-right"><label htmlFor={`wan-${wan.id}`}>{(wan.totalHours || 0).toFixed(2)}</label></TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        }
                    </ScrollArea>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isApproving}>Cancel</Button>
                    <Button onClick={handleApprove} disabled={selectedHours < requiredHours || isLoading || isApproving}>
                        {isApproving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Confirm Approve
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function PendingLeaveTable({ pendingRequests, isLoading, onPrint }: { pendingRequests: LeaveRequest[] | null, isLoading: boolean, onPrint: (id: string) => void }) {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [remarks, setRemarks] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
    const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null);
    const [wellnessToApprove, setWellnessToApprove] = useState<LeaveRequest | null>(null);
    const [isApprovingWellness, setIsApprovingWellness] = useState(false);
  
    const filteredRequests = useMemo(() => {
      if (!pendingRequests) return [];
      
      let filtered = pendingRequests;
  
      if (searchTerm) {
        filtered = filtered.filter(request =>
          request.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          request.id.toLowerCase().includes(searchTerm.toLowerCase())
        );
      }
  
      if (selectedDate) {
        filtered = filtered.filter(request =>
          isSameDay(new Date(request.dateOfFiling), selectedDate)
        );
      }
  
      return filtered;
    }, [pendingRequests, searchTerm, selectedDate]);
  
    const handleCancel = async (request: LeaveRequest) => {
      if (!firestore) return;
      
      try {
        const newDocRef = doc(firestore, 'cancelled-cto', request.id);
        await setDoc(newDocRef, { ...request, status: 'Cancelled', remarks });
  
        const oldDocRef = doc(firestore, 'to-process-leave', request.id);
        await deleteDoc(oldDocRef);
        
        toast({
          title: `Request Cancelled`,
          description: `The leave request for ${request.name} has been cancelled.`
        });
        setRemarks('');
  
      } catch (error) {
        console.error('Error cancelling leave status:', error);
        toast({
          variant: 'destructive',
          title: 'Error',
          description: 'Failed to cancel leave request.'
        });
      }
    };

    const handleApproveWellness = async () => {
        if (!firestore || !wellnessToApprove) return;
        setIsApprovingWellness(true);
        try {
            const batch = writeBatch(firestore);
            const approvedData = { ...wellnessToApprove, status: 'Approved' as const };
            
            const newDocRef = doc(firestore, 'processed-cto', wellnessToApprove.id);
            batch.set(newDocRef, approvedData);

            const oldDocRef = doc(firestore, 'to-process-leave', wellnessToApprove.id);
            batch.delete(oldDocRef);

            await batch.commit();

            toast({
                title: 'Wellness Leave Approved',
                description: `The wellness leave for ${wellnessToApprove.name} has been approved.`
            });
            setWellnessToApprove(null);
        } catch (error) {
            console.error('Error approving wellness leave:', error);
            toast({
                variant: 'destructive',
                title: 'Error',
                description: 'Failed to approve wellness leave.'
            });
        } finally {
            setIsApprovingWellness(false);
        }
    };
  
    return (
      <>
        <div className="flex flex-col sm:flex-row gap-2 mb-4">
            <div className="relative flex-grow">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <Input
                placeholder="Search by name or leave code..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
                />
            </div>
            <div className="flex items-center">
                <Popover>
                    <PopoverTrigger asChild>
                        <Button
                        variant={'outline'}
                        className={cn(
                            'w-full sm:w-[240px] justify-start text-left font-normal',
                            !selectedDate && 'text-muted-foreground'
                        )}
                        >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {selectedDate ? format(selectedDate, 'PPP') : <span>Filter by date filed</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                            mode="single"
                            selected={selectedDate}
                            onSelect={setSelectedDate}
                            initialFocus
                        />
                    </PopoverContent>
                </Popover>
                 {selectedDate && (
                    <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-9 w-9 ml-1"
                        onClick={() => setSelectedDate(undefined)}
                    >
                        <X className="h-4 w-4" />
                    </Button>
                )}
            </div>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : filteredRequests.length === 0 ? (
          <p className="text-center text-muted-foreground py-4">
            {pendingRequests && pendingRequests.length > 0 ? 'No matching requests found.' : 'No pending requests to manage.'}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Employee Name</TableHead>
                <TableHead>Date Filed</TableHead>
                <TableHead>No. of Days</TableHead>
                <TableHead>Inclusive Dates</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRequests.map((request) => (
                <TableRow key={request.id}>
                  <TableCell>
                    {request.requestType === 'Wellness' ? (
                        <Badge variant="outline" className="flex items-center gap-1 w-fit border-primary/30 text-primary">
                            <HeartPulse className="h-3 w-3" />
                            WL
                        </Badge>
                    ) : (
                        <Badge variant="outline" className="flex items-center gap-1 w-fit border-sky-300 text-sky-700">
                            <FileText className="h-3 w-3" />
                            CTO
                        </Badge>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{request.id}</TableCell>
                  <TableCell>{request.name}</TableCell>
                  <TableCell>{formatDateSafe(request.dateOfFiling, 'MMM dd, yyyy')}</TableCell>
                  <TableCell>{request.daysApplied}</TableCell>
                  <TableCell>{formatDateRange(request.inclusiveDates)}</TableCell>
                  <TableCell className="text-right space-x-1">
                    
                    <Button 
                        variant="ghost" 
                        size="icon" 
                        className="text-green-600 hover:text-green-700" 
                        onClick={() => {
                            if (request.requestType === 'Wellness') {
                                setWellnessToApprove(request);
                            } else {
                                setSelectedRequest(request);
                            }
                        }}
                    >
                      <CheckCircle className="h-5 w-5" />
                    </Button>
                    
                    <Button variant="ghost" size="icon" className="text-blue-600 hover:text-blue-700" onClick={() => onPrint(request.id)}>
                      <Printer className="h-5 w-5" />
                    </Button>
  
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="text-red-600 hover:text-red-700">
                          <XCircle className="h-5 w-5" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Cancel Leave Request?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This will cancel the leave request for {request.name}. Please provide a reason for the cancellation.
                          </AlertDialogDescription>
                          <div className="grid gap-2 pt-2">
                              <Label htmlFor="remarks">Remarks</Label>
                              <Textarea 
                                  id="remarks" 
                                  placeholder="Enter cancellation reason..." 
                                  value={remarks}
                                  onChange={(e) => setRemarks(e.target.value)}
                              />
                          </div>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel onClick={() => setRemarks('')}>Keep Pending</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleCancel(request)} disabled={!remarks}>
                            Confirm Cancel
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
         {selectedRequest && (
          <AttachWansDialog
            open={!!selectedRequest}
            onOpenChange={(isOpen) => {
              if (!isOpen) {
                setSelectedRequest(null);
              }
            }}
            request={selectedRequest}
          />
        )}
        
        <AlertDialog open={!!wellnessToApprove} onOpenChange={(open) => !open && setWellnessToApprove(null)}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Approve Wellness Leave?</AlertDialogTitle>
                    <AlertDialogDescription>
                        You are about to approve the Wellness Leave for <strong>{wellnessToApprove?.name}</strong> for {wellnessToApprove?.daysApplied} day(s). 
                        No COC hours will be deducted for this type of request.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleApproveWellness} disabled={isApprovingWellness}>
                        {isApprovingWellness ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm Approval"}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
      </>
    );
  }

function FiledWanTable({ wanRequests, isLoading, onRejectSuccess, onPrint }: { wanRequests: WanRequest[] | null, isLoading: boolean, onRejectSuccess: () => void, onPrint: (id: string) => void }) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [remarks, setRemarks] = useState('');

  const filteredRequests = useMemo(() => {
    if (!wanRequests) return [];
    const availableWans = wanRequests.filter(r => r.status === 'available');
    if (!searchTerm) return availableWans;

    return availableWans.filter(request =>
      request.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      request.id.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [wanRequests, searchTerm]);

  const handleReject = async (request: WanRequest, db: Firestore) => {
    if (!db || !remarks) return;

    try {
        const batch = writeBatch(db);

        const rejectedWanRef = doc(db, 'rejected-wan', request.id);
        batch.set(rejectedWanRef, { ...request, status: 'rejected', remarks });

        const filedWanRef = doc(db, 'filed-wan', request.id);
        batch.delete(filedWanRef);

        await batch.commit();

        toast({
            title: `WAN Rejected`,
            description: `The WAN request for ${request.name} has been rejected.`
        });
        setRemarks('');
        onRejectSuccess();

    } catch (error) {
        console.error("Error rejecting WAN:", error);
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Failed to reject WAN request.'
        });
    }
  };

  return (
    <>
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
        <Input
          placeholder="Search by name or WAN code..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
        />
      </div>
      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : filteredRequests.length === 0 ? (
        <p className="text-center text-muted-foreground py-4">
          {wanRequests && wanRequests.filter(r => r.status === 'available').length > 0 ? 'No matching requests found.' : 'No filed WAN requests found.'}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>WAN Code</TableHead>
              <TableHead>Employee Name</TableHead>
              <TableHead>Date of WAN</TableHead>
              <TableHead>Total Hours</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRequests.map((request) => (
              <TableRow key={request.id}>
                <TableCell className="font-mono">{request.id}</TableCell>
                <TableCell>{request.name}</TableCell>
                <TableCell>{formatDateSafe(request.dateOfWan, 'MMM dd, yyyy')}</TableCell>
                <TableCell>{(request.totalHours || 0).toFixed(2)}</TableCell>
                <TableCell>
                    <Badge variant={request.status === 'used' ? 'destructive' : 'secondary'}>
                        {request.status || 'available'}
                    </Badge>
                </TableCell>
                <TableCell className="text-right space-x-1">
                  <Button variant="ghost" size="icon" className="text-blue-600 hover:text-blue-700" onClick={() => onPrint(request.id)}>
                    <Printer className="h-5 w-5" />
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="text-red-600 hover:text-red-700">
                        <XCircle className="h-5 w-5" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Reject WAN Request?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This will reject the WAN for {request.name}. Please provide a reason.
                        </AlertDialogDescription>
                        <div className="grid gap-2 pt-2">
                            <Label htmlFor={`remarks-${request.id}`}>Remarks</Label>
                            <Textarea 
                                id={`remarks-${request.id}`}
                                placeholder="Enter rejection reason..." 
                                value={remarks}
                                onChange={(e) => setRemarks(e.target.value)}
                            />
                        </div>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setRemarks('')}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleReject(request, firestore)} disabled={!remarks}>
                          Confirm Reject
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}

function ProcessedRecords({ approvedRequests, cancelledRequests, isLoading, onPrint }: { approvedRequests: LeaveRequest[] | null, cancelledRequests: LeaveRequest[] | null, isLoading: boolean, onPrint: (id: string) => void }) {
    const [searchTerm, setSearchTerm] = useState('');
    const [activeTab, setActiveTab] = useState('approved');

    const filteredApproved = useMemo(() => {
        if (!approvedRequests) return [];
        return approvedRequests.filter(r => r.name.toLowerCase().includes(searchTerm.toLowerCase()) || r.id.toLowerCase().includes(searchTerm.toLowerCase()));
    }, [approvedRequests, searchTerm]);

    const filteredCancelled = useMemo(() => {
        if (!cancelledRequests) return [];
        return cancelledRequests.filter(r => r.name.toLowerCase().includes(searchTerm.toLowerCase()) || r.id.toLowerCase().includes(searchTerm.toLowerCase()));
    }, [cancelledRequests, searchTerm]);

    return (
        <div>
            <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <Input
                placeholder="Search by name or leave code..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
                />
            </div>
            <Tabs value={activeTab} onValueChange={setActiveTab} defaultValue="approved">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="approved">Approved</TabsTrigger>
                    <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
                </TabsList>
                <TabsContent value="approved">
                    {isLoading ? <Skeleton className="h-48 w-full" /> : 
                     filteredApproved.length === 0 ? <p className="text-center text-muted-foreground py-4">No approved requests found.</p> :
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Type</TableHead>
                                <TableHead>Code</TableHead>
                                <TableHead>Employee Name</TableHead>
                                <TableHead>Date Filed</TableHead>
                                <TableHead>Attached WANs</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredApproved.map((request) => (
                                <TableRow key={request.id}>
                                    <TableCell>
                                        {request.requestType === 'Wellness' ? (
                                            <Badge variant="outline" className="text-primary border-primary/30">WL</Badge>
                                        ) : (
                                            <Badge variant="outline" className="text-sky-700 border-sky-300">CTO</Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs">{request.id}</TableCell>
                                    <TableCell>{request.name}</TableCell>
                                    <TableCell>{formatDateSafe(request.dateOfFiling, 'MMM dd, yyyy')}</TableCell>
                                    <TableCell className="font-mono text-[10px] max-w-[200px] truncate">
                                        {request.requestType === 'Wellness' ? 'N/A' : (request.attachedWanCodes?.length ? request.attachedWanCodes.join(', ') : (request.noAttachedWan ? 'No attached WAN' : 'N/A'))}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button variant="ghost" size="icon" className="text-blue-600 hover:text-blue-700" onClick={() => onPrint(request.id)}>
                                            <Printer className="h-5 w-5" />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    }
                </TabsContent>
                <TabsContent value="cancelled">
                     {isLoading ? <Skeleton className="h-48 w-full" /> : 
                     filteredCancelled.length === 0 ? <p className="text-center text-muted-foreground py-4">No cancelled requests found.</p> :
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Type</TableHead>
                                <TableHead>Code</TableHead>
                                <TableHead>Employee Name</TableHead>
                                <TableHead>Date Filed</TableHead>
                                <TableHead>Remarks</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredCancelled.map((request) => (
                                <TableRow key={request.id}>
                                    <TableCell>
                                        {request.requestType === 'Wellness' ? (
                                            <Badge variant="outline" className="text-primary border-primary/30">WL</Badge>
                                        ) : (
                                            <Badge variant="outline" className="text-sky-700 border-sky-300">CTO</Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs">{request.id}</TableCell>
                                    <TableCell>{request.name}</TableCell>
                                    <TableCell>{formatDateSafe(request.dateOfFiling, 'MMM dd, yyyy')}</TableCell>
                                    <TableCell>{request.remarks || 'N/A'}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    }
                </TabsContent>
            </Tabs>
        </div>
    );
}

function WanBalances({ wanRequests, isLoading }: { wanRequests: WanRequest[] | null, isLoading: boolean }) {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedYear, setSelectedYear] = useState<string>('all');
    const [selectedMonth, setSelectedMonth] = useState<string>('all');
    const firestore = useFirestore();
    const employeesQuery = useMemoFirebase(() => collection(firestore, 'employees'), [firestore]);
    const { data: employees, isLoading: isLoadingEmployees } = useCollection<Employee>(employeesQuery);

    useEffect(() => {
        // Default to current year after mount to avoid hydration mismatch
        setSelectedYear(String(new Date().getFullYear()));
    }, []);

    const { years, months } = useMemo(() => {
        const allWans = wanRequests || [];
        const yearSet = new Set<string>();
        const monthSet = new Set<string>();
        allWans.forEach(wan => {
            try {
                const date = new Date(wan.dateOfWan);
                if (isValid(date)) {
                    yearSet.add(format(date, 'yyyy'));
                    monthSet.add(format(date, 'MMMM'));
                }
            } catch(e) {
                console.error('Error parsing WAN date for filters:', wan.dateOfWan, e);
            }
        });
        const sortedYears = Array.from(yearSet).sort((a, b) => parseInt(b) - parseInt(a));
        const allMonths = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const sortedMonths = allMonths.filter(m => monthSet.has(m));
        return { years: sortedYears, months: sortedMonths };
    }, [wanRequests]);

    const employeeBalances = useMemo(() => {
        if (!employees) return [];
        
        let filteredWans = wanRequests || [];

        if (selectedYear !== 'all') {
            filteredWans = filteredWans.filter(wan => {
                try { return formatDateSafe(wan.dateOfWan, 'yyyy') === selectedYear; }
                catch(e) {
                    console.error('Error filtering WAN by year:', wan.dateOfWan, e);
                    return false;
                }
            });
        }
        if (selectedMonth !== 'all') {
            filteredWans = filteredWans.filter(wan => {
                try { return formatDateSafe(wan.dateOfWan, 'MMMM') === selectedMonth; }
                catch(e) {
                    console.error('Error filtering WAN by month:', wan.dateOfWan, e);
                    return false;
                }
            });
        }
        
        const balances = employees.map(employee => {
            const employeeWans = filteredWans.filter(wan => wan.name === employee.name && wan.status === 'available');
            const totalHours = employeeWans.reduce((sum, wan) => sum + (wan.totalHours || 0), 0);
            return {
                employeeId: employee.id,
                name: employee.name,
                totalHours: totalHours,
                availableWans: employeeWans,
            };
        });
        
        if (searchTerm) {
            return balances.filter(e => e.name.toLowerCase().includes(searchTerm.toLowerCase()) || e.employeeId.includes(searchTerm));
        }

        return balances;

    }, [wanRequests, employees, selectedYear, selectedMonth, searchTerm]);


    if (isLoading || isLoadingEmployees) {
        return (
            <div className="space-y-4 pt-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-24 w-full" />
            </div>
        )
    }

    if (!wanRequests || wanRequests.length === 0) {
        return <p className="text-center text-muted-foreground py-4">No WAN records found.</p>;
    }


    return (
        <div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
                <div className="relative sm:col-span-1">
                     <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                    <Input
                        placeholder="Search by name or ID..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                    />
                </div>
                <Select value={selectedYear} onValueChange={setSelectedYear}>
                    <SelectTrigger>
                        <SelectValue placeholder="Select Year" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Years</SelectItem>
                        {years.map(year => <SelectItem key={year} value={year}>{year}</SelectItem>)}
                    </SelectContent>
                </Select>
                 <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                    <SelectTrigger>
                        <SelectValue placeholder="Select Month" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Months</SelectItem>
                        {months.map(month => <SelectItem key={month} value={month}>{month}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            {employeeBalances.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">No matching records found for the selected period.</p>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-12"></TableHead>
                            <TableHead>ID No.</TableHead>
                            <TableHead>Employee Name</TableHead>
                            <TableHead className="text-right">Total Available Hours</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {employeeBalances.map((employee) => (
                             <Collapsible key={employee.employeeId} asChild>
                                <>
                                    <TableRow>
                                        <TableCell colSpan={4} className="p-0">
                                            <CollapsibleTrigger asChild>
                                                <div className="flex items-center cursor-pointer p-4">
                                                    <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
                                                    <div className="w-1/4 pl-4">{employee.employeeId}</div>
                                                    <div className="w-2/4">{employee.name}</div>
                                                    <div className="w-1/4 text-right font-medium">{(employee.totalHours).toFixed(2)}</div>
                                                </div>
                                            </CollapsibleTrigger>
                                        </TableCell>
                                    </TableRow>
                                    <CollapsibleContent asChild>
                                        <TableRow>
                                            <TableCell colSpan={4} className="p-0">
                                                <div className="p-4 bg-muted/50">
                                                    {employee.availableWans.length > 0 ? (
                                                        <Table>
                                                            <TableHeader>
                                                                <TableRow>
                                                                    <TableHead>WAN Code</TableHead>
                                                                    <TableHead>Date</TableHead>
                                                                    <TableHead className="text-right">Hours</TableHead>
                                                                </TableRow>
                                                            </TableHeader>
                                                            <TableBody>
                                                                {employee.availableWans.map(wan => (
                                                                    <TableRow key={wan.id}>
                                                                        <TableCell className="font-mono">{wan.id}</TableCell>
                                                                        <TableCell>{formatDateSafe(wan.dateOfWan, 'MMM dd, yyyy')}</TableCell>
                                                                        <TableCell className="text-right">{(wan.totalHours || 0).toFixed(2)}</TableCell>
                                                                    </TableRow>
                                                                ))}
                                                            </TableBody>
                                                        </Table>
                                                    ) : (
                                                        <p className="text-center text-muted-foreground text-sm py-2">No available WANs for this period.</p>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    </CollapsibleContent>
                                </>
                            </Collapsible>
                        ))}
                    </TableBody>
                </Table>
            )}
        </div>
    )
}

function WanExportTab({ wanRequests, isLoading }: { wanRequests: WanRequest[] | null, isLoading: boolean }) {
    const firestore = useFirestore();
    const configRef = useMemoFirebase(() => doc(firestore, 'app-settings', 'wan-config'), [firestore]);
    const { data: config } = useDoc<DocumentData>(configRef);
    const wanDesignations = useMemo(
        () => resolveFormDesignations(config?.formDesignations).wan,
        [config?.formDesignations]
    );
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedWans, setSelectedWans] = useState<string[]>([]);
    const [isExporting, setIsExporting] = useState(false);
    const { toast } = useToast();
    const printAreaRef = useRef<HTMLDivElement>(null);

    const filteredWanRequests = useMemo(() => {
        if (!wanRequests) return [];
        if (!searchTerm) return wanRequests;
        return wanRequests.filter(wan => 
            wan.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
            wan.id.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [wanRequests, searchTerm]);

    const handleSelectAll = (checked: boolean | 'indeterminate') => {
        if (checked === true) {
            setSelectedWans(filteredWanRequests?.map(wan => wan.id) || []);
        } else {
            setSelectedWans([]);
        }
    };
    
    const getFileName = (wan: WanRequest) => {
        const dateStr = wan.dateOfWan || 'no-date';
        return `${wan.name}_${dateStr}_${wan.id}.pdf`.replace(/ /g, '_');
    }

    const handleExport = async () => {
        if (selectedWans.length === 0) {
            toast({
                variant: 'destructive',
                title: 'No WANs Selected',
                description: 'Please select at least one WAN record to export.',
            });
            return;
        }

        setIsExporting(true);
        try {
            const wanDocsToExport = wanRequests?.filter(wan => selectedWans.includes(wan.id)) || [];

            if (wanDocsToExport.length === 1) {
                const wan = wanDocsToExport[0];
                const wanFormElement = document.getElementById(`wan-form-to-export-${wan.id}`);
                if (wanFormElement) {
                    const canvas = await html2canvas(wanFormElement, { scale: 2, useCORS: true });
                    const pdf = new jsPDF('p', 'mm', 'a4');
                    const imgData = canvas.toDataURL('image/png');
                    const imgProps = pdf.getImageProperties(imgData);
                    const pdfWidth = pdf.internal.pageSize.getWidth();
                    const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
                    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
                    pdf.save(getFileName(wan));
                }
            } else {
                const zip = new JSZip();
                for (const wan of wanDocsToExport) {
                    const wanFormElement = document.getElementById(`wan-form-to-export-${wan.id}`);
                    if (wanFormElement) {
                        const canvas = await html2canvas(wanFormElement, { scale: 2, useCORS: true });
                        const pdf = new jsPDF('p', 'mm', 'a4');
                        const imgData = canvas.toDataURL('image/png');
                        const imgProps = pdf.getImageProperties(imgData);
                        const pdfWidth = pdf.internal.pageSize.getWidth();
                        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
                        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
                        const pdfBlob = pdf.output('blob');
                        zip.file(getFileName(wan), pdfBlob);
                    }
                }
                const zipBlob = await zip.generateAsync({ type: 'blob' });
                const link = document.createElement('a');
                link.href = URL.createObjectURL(zipBlob);
                link.download = 'WAN_Export.zip';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }

            const exportedCount = selectedWans.length;
            setSelectedWans([]);
            toast({
                title: 'Export Successful',
                description: `${exportedCount} WAN records have been exported.`,
            });
        } catch (error) {
            console.error('Error exporting WAN records:', error);
            toast({
                variant: 'destructive',
                title: 'Export Failed',
                description: 'An error occurred while exporting WAN records.',
            });
        } finally {
            setIsExporting(false);
        }
    };
    

    return (
        <div>
            <div className="flex flex-col sm:flex-row justify-between items-center mb-4 gap-4">
                 <div className="relative w-full sm:w-auto sm:flex-grow">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                    <Input
                        placeholder="Search by name or WAN code..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                    />
                </div>
                <Button onClick={handleExport} disabled={isExporting || selectedWans.length === 0} className="w-full sm:w-auto">
                    {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
                    Export {selectedWans.length > 0 ? `(${selectedWans.length})` : ''}
                </Button>
            </div>
             {isLoading ? (
                <div className="space-y-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                </div>
            ) : !filteredWanRequests || filteredWanRequests.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">No WAN records found.</p>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-[50px]">
                                <Checkbox
                                    checked={selectedWans.length > 0 && selectedWans.length === filteredWanRequests.length}
                                    onCheckedChange={handleSelectAll}
                                />
                            </TableHead>
                            <TableHead>WAN Code</TableHead>
                            <TableHead>Employee Name</TableHead>
                            <TableHead>Date of WAN</TableHead>
                            <TableHead>Status</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {filteredWanRequests.map(wan => (
                            <TableRow key={wan.id}>
                                <TableCell>
                                    <Checkbox
                                        checked={selectedWans.includes(wan.id)}
                                        onCheckedChange={checked => {
                                            if (checked) {
                                                setSelectedWans(prev => [...prev, wan.id]);
                                            } else {
                                                setSelectedWans(prev => prev.filter(id => id !== wan.id));
                                            }
                                        }}
                                    />
                                </TableCell>
                                <TableCell className="font-mono">{wan.id}</TableCell>
                                <TableCell>{wan.name}</TableCell>
                                <TableCell>{formatDateSafe(wan.dateOfWan, 'MMM dd, yyyy')}</TableCell>
                                <TableCell>
                                    <Badge variant={
                                        wan.status === 'used' ? 'destructive' :
                                        wan.status === 'rejected' ? 'destructive' :
                                        'secondary'
                                    }>
                                        {wan.status}
                                    </Badge>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
            <div ref={printAreaRef} style={{ position: 'absolute', left: '-9999px', top: 0, zIndex: -10 }}>
                {wanRequests?.map(wan => {
                    if (!wan) return null;
                    return (
                        <div key={wan.id} id={`wan-form-to-export-${wan.id}`} style={{ width: '800px', background: 'white', padding: '20px' }}>
                             <WanPrintForm wanId={wan.id} designations={wanDesignations} />
                        </div>
                    )
                })}
            </div>
        </div>
    );
}

function ManageCtoCocContent({onLogout}: {onLogout: () => void}) {
    const firestore = useFirestore();
    const [wanDataVersion, setWanDataVersion] = useState(0);
    const [previewDoc, setPreviewDoc] = useState<{type: 'leave' | 'wan', id: string} | null>(null);

    const pendingLeaveQuery = useMemoFirebase(
        () => collection(firestore, 'to-process-leave'),
        [firestore]
    );
    const { data: pendingRequests, isLoading: isLoadingPending } = useCollection<LeaveRequest>(pendingLeaveQuery);

    const filedWanQuery = useMemoFirebase(
        () => collection(firestore, 'filed-wan'),
        [firestore, wanDataVersion]
    );
    const { data: filedWans, isLoading: isLoadingFiled } = useCollection<WanRequest>(filedWanQuery);
    
    const usedWanQuery = useMemoFirebase(() => collection(firestore, 'used-wan'), [firestore, wanDataVersion]);
    const { data: usedWans, isLoading: isLoadingUsed } = useCollection<WanRequest>(usedWanQuery);

    const rejectedWanQuery = useMemoFirebase(() => collection(firestore, 'rejected-wan'), [firestore, wanDataVersion]);
    const { data: rejectedWans, isLoading: isLoadingRejected } = useCollection<WanRequest>(rejectedWanQuery);

    const allWanRequests = useMemo(() => {
        const wans: WanRequest[] = [];
        if (filedWans) wans.push(...filedWans.map(w => ({...w, status: 'available' as const})));
        if (usedWans) wans.push(...usedWans.map(w => ({...w, status: 'used' as const})));
        if (rejectedWans) wans.push(...rejectedWans.map(w => ({...w, status: 'rejected' as const})));
        return wans.sort((a,b) => {
            const dateA = new Date(a.dateOfWan || 0).getTime();
            const dateB = new Date(b.dateOfWan || 0).getTime();
            return dateB - dateA;
        });
    }, [filedWans, usedWans, rejectedWans]);

    const isLoadingWan = isLoadingFiled || isLoadingUsed || isLoadingRejected;

    const approvedLeaveQuery = useMemoFirebase(
        () => collection(firestore, 'processed-cto'),
        [firestore]
    );
    const { data: approvedRequests, isLoading: isLoadingApproved } = useCollection<LeaveRequest>(approvedLeaveQuery);

    const cancelledLeaveQuery = useMemoFirebase(
        () => collection(firestore, 'cancelled-cto'),
        [firestore]
    );
    const { data: cancelledRequests, isLoading: isLoadingCancelled } = useCollection<LeaveRequest>(cancelledLeaveQuery);


  return (
    <>
    <Card>
        <CardHeader className="flex flex-row items-center justify-between">
            <div>
                <CardTitle className="text-3xl font-headline">Manage CTO/COC</CardTitle>
                <CardDescription>Review, approve, or cancel pending leave requests.</CardDescription>
            </div>
            <Button variant="outline" size="icon" onClick={onLogout}>
                <LogOut className="h-5 w-5" />
                <span className="sr-only">Logout</span>
            </Button>
        </CardHeader>
      <CardContent>
        <Tabs defaultValue="pending-leave">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="pending-leave" className="flex items-center gap-2">
                Pending Leave
                {pendingRequests && pendingRequests.length > 0 && (
                    <Badge className="h-5 w-5 flex items-center justify-center p-1">{pendingRequests.length}</Badge>
                )}
                </TabsTrigger>
            <TabsTrigger value="filed-wan" className="flex items-center gap-2">
                Filed WAN
                {filedWans && filedWans.length > 0 && (
                    <Badge variant="secondary" className="h-5 w-5 flex items-center justify-center p-1">{filedWans.length}</Badge>
                )}
            </TabsTrigger>
            <TabsTrigger value="wan-balances">WAN Balances</TabsTrigger>
            <TabsTrigger value="cto-coc-records">CTO/COC Records</TabsTrigger>
            <TabsTrigger value="export">Export</TabsTrigger>
          </TabsList>
          <TabsContent value="pending-leave" className="pt-4">
            <PendingLeaveTable 
                pendingRequests={pendingRequests} 
                isLoading={isLoadingPending}
                onPrint={(id) => setPreviewDoc({type: 'leave', id})} 
            />
          </TabsContent>
          <TabsContent value="filed-wan" className="pt-4">
            <FiledWanTable 
                wanRequests={allWanRequests} 
                isLoading={isLoadingWan}
                onRejectSuccess={() => setWanDataVersion(v => v + 1)}
                onPrint={(id) => setPreviewDoc({type: 'wan', id})}
            />
          </TabsContent>
           <TabsContent value="wan-balances" className="pt-4">
            <WanBalances wanRequests={allWanRequests} isLoading={isLoadingWan} />
          </TabsContent>
          <TabsContent value="cto-coc-records" className="pt-4">
            <ProcessedRecords 
                approvedRequests={approvedRequests} 
                cancelledRequests={cancelledRequests}
                isLoading={isLoadingApproved || isLoadingCancelled}
                onPrint={(id) => setPreviewDoc({type: 'leave', id})}
            />
          </TabsContent>
          <TabsContent value="export" className="pt-4">
            <WanExportTab wanRequests={allWanRequests} isLoading={isLoadingWan} />
          </TabsContent>
        </Tabs>
        <Button asChild variant="link" className="mt-6 w-full">
          <Link href="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Home
          </Link>
        </Button>
      </CardContent>
    </Card>
    <PrintPreviewModal 
        docInfo={previewDoc}
        open={!!previewDoc}
        onOpenChange={(isOpen) => { if (!isOpen) setPreviewDoc(null) }}
    />
    </>
  );
}

const adminLoginSchema = z.object({
  appUserId: z.string().min(1, { message: 'Please select your name.' }),
  password: z.string().min(1, { message: 'Password is required.'}),
});

type AdminLoginFormValues = z.infer<typeof adminLoginSchema>;

function AdminLogin({ onLoginSuccess }: { onLoginSuccess: (user: AppUser) => void }) {
    const { toast } = useToast();
    const firestore = useFirestore();
    const [showPassword, setShowPassword] = useState(false);
  
    const adminUsersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'app-users'), where('restrictionLevel', 'in', ['System Admin', 'Records Admin']));
    }, [firestore]);
    
    const { data: allAdminUsers, isLoading: isLoadingAdmins } = useCollection<AppUser>(adminUsersQuery);

    const employeesQuery = useMemoFirebase(() => collection(firestore, 'employees'), [firestore]);
    const { data: employees, isLoading: isLoadingEmployees } = useCollection<Employee>(employeesQuery);

    const isLoading = isLoadingAdmins || isLoadingEmployees;
  
    const form = useForm<AdminLoginFormValues>({
      resolver: zodResolver(adminLoginSchema),
      defaultValues: {
        appUserId: '',
        password: '',
      },
    });

    const getEmployeeName = (employeeId: string) => {
        if (!employees) return 'Loading...';
        return employees.find(e => e.id === employeeId)?.name || 'Unknown User';
    }

    const validAdminUsers = useMemo(() => {
        if (!allAdminUsers || !employees) return [];
        const employeeIds = new Set(employees.map(e => e.id));
        return allAdminUsers.filter(user => employeeIds.has(user.employeeId));
    }, [allAdminUsers, employees]);
  
    const onSubmit = async (data: AdminLoginFormValues) => {
      if (!firestore || !validAdminUsers) return;
  
      const selectedUser = validAdminUsers.find(u => u.docId === data.appUserId);
      
      if (!selectedUser) {
          toast({
              variant: 'destructive',
              title: 'Login Failed',
              description: 'Could not find the selected user.',
          });
          return;
      }
      
      if (selectedUser.password === data.password) {
        if (selectedUser.restrictionLevel === 'System Admin' || selectedUser.restrictionLevel === 'Records Admin') {
            toast({
                title: 'Login Successful',
                description: `Welcome, ${getEmployeeName(selectedUser.employeeId)}!`,
            });
            sessionStorage.setItem('loggedInAdmin', JSON.stringify(selectedUser));
            onLoginSuccess(selectedUser);
        } else {
            toast({
                variant: 'destructive',
                title: 'Access Denied',
                description: 'You do not have sufficient permissions.',
            });
        }
      } else {
          toast({
              variant: 'destructive',
              title: 'Login Failed',
              description: 'Incorrect password. Please try again.',
          });
          form.resetField('password');
      }
    };
    
    if (isLoading) {
        return (
            <Card>
                <CardHeader>
                    <Skeleton className="h-8 w-1/2" />
                    <Skeleton className="h-4 w-3/4" />
                </CardHeader>
                <CardContent>
                    <div className="space-y-6">
                        <Skeleton className="h-10 w-full" />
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
          <CardTitle className="text-3xl font-headline">Admin Access</CardTitle>
          <CardDescription>
            Please enter your credentials to manage CTO/COC records.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="appUserId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select your name from the list" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {validAdminUsers.map((user) => (
                          <SelectItem key={user.docId} value={user.docId}>
                            {getEmployeeName(user.employeeId)}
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
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                     <FormControl>
                      <div className="relative">
                        <Input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Enter your password"
                          {...field}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="absolute inset-y-0 right-0 h-full"
                          onClick={() => setShowPassword(!showPassword)}
                        >
                          {showPassword ? <EyeOff /> : <Eye />}
                        </Button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                    "Login"
                )}
              </Button>
            </form>
          </Form>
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

export default function ManageCtoCocPage() {
    const [loggedInAdmin, setLoggedInAdmin] = useState<AppUser | null>(null);
    const [isClient, setIsClient] = useState(false);
  
    const handleLogout = () => {
        sessionStorage.removeItem('loggedInAdmin');
        setLoggedInAdmin(null);
    }
  
    useEffect(() => {
      setIsClient(true);
      const adminData = sessionStorage.getItem('loggedInAdmin');
      if (adminData) {
        try {
          setLoggedInAdmin(JSON.parse(adminData));
        } catch (e) {
            console.error("Failed to parse admin data from session storage", e);
            sessionStorage.removeItem('loggedInAdmin');
        }
      }
    }, []);
  
    if (!isClient) {
      return (
          <div className="flex min-h-screen w-full flex-col items-center justify-center p-4 antialiased">
              <main className="w-full max-w-6xl mt-8">
                   <div className="flex items-center justify-center h-40">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
              </main>
          </div>
      );
    }
  
    return (
      <div className="flex min-h-screen w-full flex-col items-center p-4 antialiased">
        <main className="w-full max-w-6xl mt-8">
          {loggedInAdmin ? (
            <ManageCtoCocContent onLogout={handleLogout} />
          ) : (
            <AdminLogin onLoginSuccess={setLoggedInAdmin} />
          )}
        </main>
      </div>
    );
}
