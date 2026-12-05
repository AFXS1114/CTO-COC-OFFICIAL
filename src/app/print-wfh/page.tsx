
'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Printer, Loader2 } from 'lucide-react';
import WfhPrintForm from './WfhPrintForm';

function PrintWfhContent() {
  const searchParams = useSearchParams();
  const wfhId = searchParams.get('id');

  const handlePrint = () => {
    window.print();
  };

  if (!wfhId) {
    return (
      <div className="flex items-center justify-center h-screen text-red-500">
        WFH ID is missing.
      </div>
    )
  }

  return (
    <div className="bg-gray-100 min-h-screen">
      <div className="p-4 sm:p-8 flex justify-center print-container">
        <div className="w-full max-w-4xl bg-white shadow-lg print:shadow-none print-content">
          <WfhPrintForm wfhId={wfhId} />
        </div>
      </div>
      <div className="fixed bottom-4 right-4 print:hidden flex gap-2">
        <Button variant="outline" onClick={() => window.close()}>Close</Button>
        <Button onClick={handlePrint}>
          <Printer className="mr-2 h-4 w-4" />
          Print
        </Button>
      </div>
      <style jsx global>{`
        @media print {
          body { background-color: #fff !important; }
          .print-container { padding: 0 !important; margin: 0 !important; }
          .print-content { box-shadow: none !important; border: none !important; }
          @page { size: A4; margin: 15mm; }
        }
      `}</style>
    </div>
  );
}

export default function PrintWfhPage() {
  return (
    <Suspense fallback={<div className="flex h-screen w-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>}>
      <PrintWfhContent />
    </Suspense>
  );
}
