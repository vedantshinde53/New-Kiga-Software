import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Plus,
  QrCode,
  Receipt,
  ShoppingBag,
  Sparkles,
  Sun,
  UtensilsCrossed,
} from 'lucide-react';
import { formatElapsed, formatINR } from '../lib/format.js';
import { SourceBadge, TableStatusBadge } from '../components/Badges.jsx';

export function FloorGridView({ floor, loading, onOpenIndoor, onOpenOutdoor, onNewOutdoor }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const indoor = floor?.indoor || [];
  const outdoor = floor?.outdoor || [];
  const liveOpen = [...indoor.map((t) => t.order?.total || 0), ...outdoor.map((o) => o.total || 0)].reduce((a, b) => a + b, 0);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Tables &amp; Floor Billing</h1>
          <p className="text-sm text-slate-500 mt-0.5">Tap any table to take orders, print silent KOT / Bills, or settle payment.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill dot="bg-slate-300" text={`Available (${indoor.filter((t) => t.status === 'available').length})`} />
          <Pill dot="bg-[#0F9D9A]" text={`Running (${indoor.filter((t) => t.status === 'occupied').length})`} />
          <Pill
            dot="bg-amber-400 animate-pulse"
            text={`QR Pending (${indoor.filter((t) => t.status === 'pending_qr').length})`}
            active={indoor.some((t) => t.status === 'pending_qr')}
          />
          <Pill dot="bg-indigo-500" text={`Bill Printed (${indoor.filter((t) => t.status === 'bill_printed').length})`} />
          <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Open Total</span>
            <span className="text-sm font-extrabold text-slate-900 tabular-nums">{formatINR(liveOpen)}</span>
          </div>
        </div>
      </div>

      {/* Indoor Tables 1-7 */}
      <section className="space-y-3.5">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-teal-50 text-[#0F9D9A] flex items-center justify-center">
            <UtensilsCrossed className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 leading-tight">Indoor Section (Tables 1–7)</h2>
            <p className="text-xs text-slate-500">Customer QR self-ordering enabled on all 7 tables</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {indoor.map((t) => {
            const o = t.order;
            const style = {
              available: 'bg-white border-slate-200 hover:border-[#0F9D9A]/60 hover:shadow-md',
              occupied: 'bg-gradient-to-br from-teal-50/90 to-white border-teal-300 shadow-sm',
              pending_qr: 'bg-gradient-to-br from-amber-50 to-white border-amber-400 ring-2 ring-amber-300/70 animate-qr-pulse shadow-md',
              bill_printed: 'bg-gradient-to-br from-indigo-50/90 to-white border-indigo-300 shadow-sm',
            }[t.status];
            const bar = {
              available: 'bg-slate-200',
              occupied: 'bg-[#0F9D9A]',
              pending_qr: 'bg-amber-400',
              bill_printed: 'bg-indigo-500',
            }[t.status];

            return (
              <button
                key={t.table_number}
                onClick={() => onOpenIndoor(t.table_number)}
                disabled={loading}
                className={`group relative text-left rounded-2xl border overflow-hidden transition-all active:scale-[0.98] min-h-[168px] flex flex-col justify-between p-5 ${style}`}
              >
                <span className={`absolute top-0 inset-x-0 h-1.5 ${bar}`} />
                <div className="flex items-start justify-between gap-2 pt-0.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-extrabold text-slate-900">{t.table_label}</span>
                      {o?.source === 'qr' && <SourceBadge source="qr" />}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 mt-0.5">
                      <QrCode className="h-3 w-3" /> /order/{t.table_number}
                    </span>
                  </div>
                  <TableStatusBadge status={t.status} />
                </div>

                {o ? (
                  <div className="mt-5 pt-3 border-t border-slate-200/70 space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <ShoppingBag className="h-3.5 w-3.5 text-slate-400" />
                        {o.item_count} item{o.item_count === 1 ? '' : 's'}
                        {o.unsent_count > 0 && (
                          <span className="rounded-full bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[10px] font-bold">
                            {o.unsent_count} new
                          </span>
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Clock className="h-3.5 w-3.5" /> {formatElapsed(o.created_at)}
                      </span>
                    </div>
                    <div className="flex items-end justify-between">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {t.status === 'bill_printed' ? 'Awaiting Payment' : 'Running Total'}
                        </p>
                        <p className="text-2xl font-extrabold text-slate-900 tabular-nums leading-none mt-1">
                          {formatINR(o.total)}
                        </p>
                      </div>
                      <span className="h-8 w-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 group-hover:text-[#0F9D9A]">
                        {t.status === 'bill_printed' ? (
                          <Receipt className="h-4 w-4 text-indigo-600" />
                        ) : t.status === 'pending_qr' ? (
                          <Sparkles className="h-4 w-4 text-amber-500" />
                        ) : (
                          <ArrowRight className="h-4 w-4" />
                        )}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 pt-3 border-t border-dashed border-slate-200 flex items-center justify-between text-slate-400 group-hover:text-[#0F9D9A]">
                    <span className="text-xs font-semibold inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-slate-300 group-hover:text-[#0F9D9A]" /> Ready for guests
                    </span>
                    <span className="text-xs font-bold">+ Start Order</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Outdoor Section */}
      <section className="space-y-3.5 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Sun className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">Outdoor Section</h2>
              <p className="text-xs text-slate-500">Manual staff orders (e.g., Outdoor 1, Outdoor 2) — No QR codes</p>
            </div>
          </div>
          <button
            onClick={onNewOutdoor}
            disabled={loading}
            className="min-h-[44px] px-4 rounded-xl bg-[#0F9D9A] hover:bg-[#0B7E7B] text-white text-sm font-bold shadow-sm inline-flex items-center justify-center gap-2"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" /> New Outdoor Order
          </button>
        </div>

        {outdoor.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-7 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-slate-700">No active outdoor orders</p>
              <p className="text-xs text-slate-500 mt-0.5">Tap &ldquo;+ New Outdoor Order&rdquo; to start billing outdoor guests or takeaways.</p>
            </div>
            <button
              onClick={onNewOutdoor}
              className="min-h-[42px] px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-sm font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" /> Create Outdoor 1
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {outdoor.map((o) => {
              const billed = o.status === 'bill_printed';
              return (
                <button
                  key={o.id}
                  onClick={() => onOpenOutdoor(o.id)}
                  className={`group relative text-left rounded-2xl border overflow-hidden p-5 min-h-[146px] flex flex-col justify-between transition-all active:scale-[0.98] ${
                    billed ? 'bg-gradient-to-br from-indigo-50/90 to-white border-indigo-300' : 'bg-gradient-to-br from-amber-50/60 to-white border-amber-200 hover:border-amber-400'
                  }`}
                >
                  <span className={`absolute top-0 inset-x-0 h-1.5 ${billed ? 'bg-indigo-500' : 'bg-amber-400'}`} />
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-lg font-extrabold text-slate-900">{o.table_label}</p>
                      <p className="text-[11px] font-medium text-slate-500 mt-0.5">{o.order_number} · Staff Only</p>
                    </div>
                    <TableStatusBadge status={billed ? 'bill_printed' : 'occupied'} />
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-200/70 flex items-end justify-between">
                    <div>
                      <p className="text-xs text-slate-500 mb-1">{o.item_count} item{o.item_count === 1 ? '' : 's'} • {formatElapsed(o.created_at)}</p>
                      <p className="text-2xl font-extrabold text-slate-900 tabular-nums leading-none">{formatINR(o.total)}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#0F9D9A]" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function Pill({ dot, text, active }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${active ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-white border-slate-200 text-slate-600'}`}>
      <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
      {text}
    </span>
  );
}
