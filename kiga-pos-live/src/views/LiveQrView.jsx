import React, { useState } from 'react';
import { BellRing, ChefHat, Clock, ExternalLink, Loader2, QrCode, RefreshCw } from 'lucide-react';
import { api } from '../lib/api.js';
import { formatElapsed, formatINR, formatShortTime } from '../lib/format.js';
import { SourceBadge, TableStatusBadge } from '../components/Badges.jsx';
import { useToast } from '../components/Toast.jsx';

export function LiveQrView({ orders, onRefresh, onOpenOrder }) {
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);

  const printKot = async (o) => {
    setBusyId(o.id);
    try {
      const r = await api.printKot(o.id);
      if (r.print?.printed) toast.success(`KOT #${r.kot_number} Printed`, o.table_label);
      else toast.warning(`KOT #${r.kot_number} Saved (Printer Offline)`, r.print?.message);
      onRefresh();
    } catch (e) { toast.error('KOT Error', e.message); }
    finally { setBusyId(null); }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <BellRing className="h-6 w-6 text-amber-500" /> Live QR Orders
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">Real-time orders from Table 1–7 QR scans over mobile data.</p>
        </div>
        <button onClick={onRefresh} className="min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-bold inline-flex items-center gap-1.5">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {!orders.length ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <QrCode className="h-10 w-10 text-amber-500 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-800">No active QR orders</h3>
          <p className="text-sm text-slate-500 mt-1">Customer orders from `/order/1` … `/order/7` appear here instantly with a chime.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => {
            const pending = o.status === 'pending_qr';
            const unsent = (o.items || []).filter((i) => i.kot_printed === 0);
            return (
              <div key={o.id} className={`rounded-2xl border bg-white p-5 ${pending ? 'border-amber-400 ring-2 ring-amber-200 shadow-md' : 'border-slate-200 shadow-xs'}`}>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xl font-extrabold text-slate-900">{o.table_label}</span>
                      <SourceBadge source="qr" />
                      <TableStatusBadge status={pending ? 'pending_qr' : o.status} />
                    </div>
                    <p className="text-xs text-slate-500 mt-1 inline-flex items-center gap-2">
                      <span>{o.order_number}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {formatShortTime(o.updated_at)} ({formatElapsed(o.updated_at)})</span>
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{formatINR(o.total)}</p>
                </div>

                <div className="py-3 divide-y divide-slate-100">
                  {(o.items || []).map((i) => (
                    <div key={i.id} className="py-2 flex items-start justify-between gap-3 text-sm">
                      <div>
                        <span className="font-bold text-slate-900">{i.quantity}x {i.item_name}</span>{' '}
                        <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${i.kot_printed === 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>
                          {i.kot_printed === 0 ? 'New' : 'KOT Sent'}
                        </span>
                        {i.note && <p className="text-xs text-amber-800 mt-0.5">Note: {i.note}</p>}
                      </div>
                      <span className="font-bold tabular-nums">{formatINR(i.unit_price * i.quantity)}</span>
                    </div>
                  ))}
                </div>

                {o.customer_note && (
                  <p className="mb-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                    <strong>Table Note:</strong> {o.customer_note}
                  </p>
                )}

                <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                  {unsent.length > 0 && (
                    <button onClick={() => printKot(o)} disabled={busyId === o.id} className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5">
                      {busyId === o.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChefHat className="h-4 w-4" />}
                      Print KOT ({unsent.reduce((s, i) => s + i.quantity, 0)})
                    </button>
                  )}
                  <button onClick={() => onOpenOrder(o.id)} className="min-h-[42px] px-4 rounded-xl bg-[#0F9D9A] hover:bg-[#0B7E7B] text-white text-xs font-extrabold inline-flex items-center gap-1.5">
                    <ExternalLink className="h-4 w-4" /> Open in Billing
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
