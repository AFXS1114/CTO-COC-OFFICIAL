
'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useFirestore } from '@/firebase';
import { doc, getDoc, DocumentData } from 'firebase/firestore';
import { format, isValid } from 'date-fns';
import { Loader2 } from 'lucide-react';

interface WfhRecord extends DocumentData {
  id: string;
  name: string;
  position: string;
  dateOfWfh: string;
  timeIn: string;
  breakIn?: string;
  breakOut?: string;
  timeOut: string;
  activities: { value: string }[];
}

export default function WfhPrintForm({ wfhId }: { wfhId: string }) {
  const firestore = useFirestore();
  const [data, setData] = useState<WfhRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      if (!firestore || !wfhId) return;
      setIsLoading(true);
      try {
        const docRef = doc(firestore, 'filed-wfh', wfhId);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          setData(snap.data() as WfhRecord);
        } else {
          setError("Record not found.");
        }
      } catch (e) {
        console.error('Error fetching WFH record:', e);
        setError("Error fetching data.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [firestore, wfhId]);

  if (isLoading) return <div className="flex h-96 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  if (error || !data) return <div className="p-8 text-center text-red-500">{error || "No data"}</div>;

  const formatDate = (d: string) => {
    const date = new Date(d);
    return isValid(date) ? format(date, 'MMMM dd, yyyy') : d;
  };

  const formatTime = (t: string | undefined) => {
    if (!t) return 'N/A';
    try {
      const [h, m] = t.split(':');
      const hour = parseInt(h);
      const ampm = hour >= 12 ? 'PM' : 'AM';
      const displayHour = hour % 12 || 12;
      return `${displayHour}:${m} ${ampm}`;
    } catch (e) {
      console.error('Error formatting WFH time:', t, e);
      return t;
    }
  };

  return (
    <div style={{ padding: '30px 40px', fontFamily: '"Times New Roman", Times, serif', color: '#000', fontSize: '12pt', backgroundColor: 'white' }}>
      {/* Header same as Leave/WAN */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '30px', marginBottom: '25px', marginLeft: '-80px' }}>
        <Image src="/pfda-logo.png" alt="PFDA Logo" width={80} height={80} />
        <div style={{ lineHeight: '1.2', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: '12pt' }}>Republic of the Philippines</p>
          <p style={{ margin: 0, fontSize: '12pt' }}>Department of Agriculture</p>
          <p style={{ margin: 0, fontSize: '14pt', fontWeight: 'bold' }}>PHILIPPINE FISHERIES DEVELOPMENT AUTHORITY</p>
          <p style={{ margin: 0, fontSize: '12pt' }}>Bulan Fish Port Complex</p>
          <p style={{ margin: 0, fontSize: '12pt' }}>Bulan, Sorsogon</p>
        </div>
      </div>

      <h1 style={{ textAlign: 'center', fontSize: '16pt', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '30px', borderBottom: '2px solid black', paddingBottom: '10px' }}>
        WORK FROM HOME (WFH) ACCOMPLISHMENT REPORT
      </h1>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '25px' }}>
        <div>
          <p style={{ margin: '5px 0' }}><strong>NAME:</strong> <span style={{ textTransform: 'uppercase', borderBottom: '1px solid black', paddingRight: '20px' }}>{data.name}</span></p>
          <p style={{ margin: '5px 0' }}><strong>POSITION:</strong> <span style={{ borderBottom: '1px solid black', paddingRight: '20px' }}>{data.position || 'N/A'}</span></p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <p style={{ margin: '5px 0' }}><strong>DATE:</strong> <span style={{ borderBottom: '1px solid black', paddingRight: '20px' }}>{formatDate(data.dateOfWfh)}</span></p>
          <p style={{ margin: '5px 0' }}><strong>CODE:</strong> <span style={{ fontFamily: 'monospace' }}>{data.id}</span></p>
        </div>
      </div>

      <div style={{ marginBottom: '25px' }}>
        <h2 style={{ fontSize: '13pt', fontWeight: 'bold', borderBottom: '1px solid #ccc', paddingBottom: '5px', marginBottom: '10px' }}>TIME LOGS</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid black' }}>
          <thead>
            <tr style={{ backgroundColor: '#f0f0f0' }}>
              <th style={{ border: '1px solid black', padding: '8px' }}>TIME IN</th>
              <th style={{ border: '1px solid black', padding: '8px' }}>BREAK START</th>
              <th style={{ border: '1px solid black', padding: '8px' }}>BREAK END</th>
              <th style={{ border: '1px solid black', padding: '8px' }}>TIME OUT</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ textAlign: 'center' }}>
              <td style={{ border: '1px solid black', padding: '10px' }}>{formatTime(data.timeIn)}</td>
              <td style={{ border: '1px solid black', padding: '10px' }}>{formatTime(data.breakIn)}</td>
              <td style={{ border: '1px solid black', padding: '10px' }}>{formatTime(data.breakOut)}</td>
              <td style={{ border: '1px solid black', padding: '10px' }}>{formatTime(data.timeOut)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style={{ marginBottom: '40px' }}>
        <h2 style={{ fontSize: '13pt', fontWeight: 'bold', borderBottom: '1px solid #ccc', paddingBottom: '5px', marginBottom: '10px' }}>ACCOMPLISHMENTS / ACTIVITIES</h2>
        <div style={{ border: '1px solid black', minHeight: '300px', padding: '15px' }}>
          <ul style={{ listStyleType: 'decimal', margin: 0, paddingLeft: '25px', lineHeight: '1.8' }}>
            {data.activities.map((act, i) => (
              <li key={i}>{act.value}</li>
            ))}
          </ul>
        </div>
      </div>

      <div style={{ marginTop: '60px', display: 'flex', justifyContent: 'flex-end' }}>
        <div style={{ textAlign: 'center', width: '300px' }}>
          <p style={{ fontWeight: 'bold', textTransform: 'uppercase', borderBottom: '1px solid black', margin: '0 0 5px 0' }}>{data.name}</p>
          <p style={{ margin: 0, fontSize: '10pt' }}>{data.position || 'Employee'}</p>
          <p style={{ margin: '5px 0 0 0', fontStyle: 'italic', fontSize: '9pt' }}>(Signature over Printed Name)</p>
        </div>
      </div>
    </div>
  );
}
