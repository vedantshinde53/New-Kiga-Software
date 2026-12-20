import React, { useEffect, useState } from 'react';
import { Banknote, Calendar, CreditCard, Database, History, IndianRupee, Receipt, Search, Smartphone, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { formatDateTime, formatINR } from '../lib/format.js';
import { SourceBadge } from '../components/Badges.jsx';
import { useToast } from '../components/Toast.jsx';

export function HistoryView() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [date, setDate] = useState('');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);

  const load = async (d = date, s = search) => {
    try { setData(await api.getHistory({ date: d, search: s })); }
    catch (e) { toast.error('History error', e.message); }
  };

  useEffect(() => { load('', ''); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const totals = data?.totals || { orders: 0, revenue: 0, qr_count: 0, staff_count: 0, cash: 0, upi: 0, card: 0 };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <History className="h-6 w-6 text-[#0F9D9A]" /> Order History (Last 40 Days)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">Completed &amp; paid bills stored locally on this PC.</p>
        </div>
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-semibold text-amber-900 flex items-center gap-2">
          <Database className="h-4 w-4 text-amber-600 shrink-0" />
          All data is stored locally on this PC and automatically vanishes after 40 days.
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Kpi label="Total Orders" value={totals.orders} sub={`QR: ${totals.qr_count} · Staff: ${totals.staff_count}`} icon={Receipt} cls="bg-teal-50 text-[#0F9D9A]" />
        <Kpi label="Revenue" value={formatINR(totals.revenue)} sub="Paid bills" icon={IndianRupee} cls="bg-emerald-50 text-emerald-700" />
        <Kpi label="UPI / Card" value={formatINR(totals.upi + totals.card)} sub={`UPI ${formatINR(totals.upi)} · Card ${formatINR(totals.card)}`} icon={Smartphone} cls="bg-indigo-50 text-indigo-700" />
        <Kpi label="Cash" value={formatINR(totals.cash)} sub="Collected in cash" icon={Banknote} cls="bg-amber-50 text-amber-700" />
      </div>

      <form onSubmit={(e) => { e.preventDefault(); load(); }} className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search bill #, order #, or table..." className="w-full min-h-[42px] rounded-xl bg-slate-50 border border-slate-200 pl-10 pr-4 text-sm" />
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Calendar className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input type="date" value={date} onChange={(e) => { setDate(e.target.value); load(e.target.value, search); }} className="min-h-[42px] rounded-xl bg-slate-50 border border-slate-200 pl-9 pr-3 text-sm" />
          </div>
          <button type="submit" className="min-h-[42px] px-4 rounded-xl bg-[#0F9D9A] text-white text-sm font-bold">Filter</button>
          {(date || search) && (
            <button type="button" onClick={() => { setDate(''); setSearch(''); load('', ''); }} className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm font-semibold">Reset</button>
          )}
        </div>
      </form>

      {(data?.daily || []).length > 0 && (
        <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
          {data.daily.map((d) => (
            <button key={d.date} onClick={() => { setDate(d.date); load(d.date, search); }} className={`shrink-0 text-left rounded-xl border px-3.5 py-2.5 min-w-[175px] ${date === d.date ? 'bg-teal-50 border-[#0F9D9A]' : 'bg-white border-slate-200'}`}>
              <p className="text-xs font-bold text-slate-600">{d.date}</p>
              <p className="text-lg font-extrabold tabular-nums">{formatINR(d.revenue)}</p>
              <p className="text-[11px] text-slate-500">{d.orders} orders · QR {d.qr_count} / Staff {d.staff_count}</p>
            </button>
          ))}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Bill / Order</th>
                <th className="py-3 px-4">Table</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-4">Paid At</th>
                <th className="py-3 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!(data?.orders || []).length ? (
                <tr><td colSpan={6} className="py-12 text-center text-sm text-slate-500">No paid bills in this range.</td></tr>
              ) : (
                data.orders.map((o) => (
                  <tr key={o.id} onClick={() => setDetail(o)} className="hover:bg-teal-50/40 cursor-pointer">
                    <td className="py-3 px-4"><p className="text-sm font-bold">{o.bill_number || '—'}</p><p className="text-xs text-slate-500">{o.order_number}</p></td>
                    <td className="py-3 px-4 text-sm font-semibold">{o.table_label}</td>
                    <td className="py-3 px-4"><SourceBadge source={o.source} /></td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold">
                        {o.payment_mode === 'Card' ? <CreditCard className="h-3 w-3" /> : <Banknote className="h-3 w-3" />} {o.payment_mode || 'Cash'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(o.paid_at || o.created_at)}</td>
                    <td className="py-3 px-4 text-right text-sm font-extrabold tabular-nums">{formatINR(o.total)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detail && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold">Bill {detail.bill_number || detail.order_number}</h3>
                <p className="text-xs text-slate-500">{detail.table_label} · {formatDateTime(detail.paid_at || detail.created_at)}</p>
              </div>
              <button onClick={() => setDetail(null)} className="p-1 text-slate-400"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
              <div className="divide-y divide-slate-100 border-y border-slate-200">
                {(detail.items || []).map((i, idx) => (
                  <div key={idx} className="py-2 flex justify-between text-sm">
                    <span><strong>{i.quantity}x</strong> {i.item_name}</span>
                    <span className="font-bold tabular-nums">{formatINR(i.unit_price * i.quantity)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between items-center pt-1">
                <span className="text-sm font-bold text-slate-600">Total ({detail.payment_mode || 'Cash'})</span>
                <span className="text-2xl font-extrabold tabular-nums">{formatINR(detail.total)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, sub, icon: Icon, cls }) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-start justify-between gap-2 shadow-xs">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="text-2xl font-extrabold tabular-nums mt-1">{value}</p>
        <p className="text-[11px] text-slate-500 mt-1">{sub}</p>
      </div>
      <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${cls}`}><Icon className="h-5 w-5" /></div>
    </div>
  );
}
