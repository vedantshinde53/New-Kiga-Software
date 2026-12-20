import React from 'react';
import { QrCode, UserCheck } from 'lucide-react';

export function VegDot() {
  return (
    <span
      className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border border-emerald-600 shrink-0"
      title="Pure Veg"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
    </span>
  );
}

export function SourceBadge({ source }) {
  if (source === 'qr') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 text-amber-950 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide">
        <QrCode className="h-2.5 w-2.5" /> QR
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
      <UserCheck className="h-2.5 w-2.5" /> Staff
    </span>
  );
}

export function TableStatusBadge({ status }) {
  const cfg = {
    available: { label: 'Available', cls: 'bg-slate-100 text-slate-500 border-slate-200' },
    occupied: { label: 'Running', cls: 'bg-teal-50 text-[#0B7E7B] border-teal-200' },
    open: { label: 'Running', cls: 'bg-teal-50 text-[#0B7E7B] border-teal-200' },
    pending_qr: { label: 'New QR Order', cls: 'bg-amber-400 text-amber-950 border-amber-500 animate-pulse' },
    bill_printed: { label: 'Bill Printed', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  }[status] || { label: status, cls: 'bg-slate-100 text-slate-600 border-slate-200' };

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}
