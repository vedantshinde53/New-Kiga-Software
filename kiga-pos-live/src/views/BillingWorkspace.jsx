import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  Check,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Info,
  Layers,
  Loader2,
  MessageSquarePlus,
  Minus,
  Plus,
  Printer,
  Receipt,
  Search,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { formatElapsed, formatINR } from '../lib/format.js';
import { SourceBadge, TableStatusBadge, VegDot } from '../components/Badges.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { useToast } from '../components/Toast.jsx';

export function BillingWorkspace({ order, menu, globalNote, onOrderChange, onBack, onSettled }) {
  const toast = useToast();
  const [catId, setCatId] = useState('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(null);
  const [noteEditId, setNoteEditId] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [payMode, setPayMode] = useState('UPI');
  const [confirmClear, setConfirmClear] = useState(false);

  const cats = menu || [];
  const activeCat = useMemo(() => cats.find((c) => c.id === catId) || null, [cats, catId]);

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out = [];
    for (const c of cats) {
      if (!q && catId !== 'all' && c.id !== catId) continue;
      for (const it of c.items || []) {
        if (q && !`${it.name} ${it.description || ''} ${c.name}`.toLowerCase().includes(q)) continue;
        out.push({ ...it, category_name: c.name });
      }
    }
    return out;
  }, [cats, catId, search]);

  const unsent = (order?.items || []).filter((i) => i.kot_printed === 0);
  const sent = (order?.items || []).filter((i) => i.kot_printed === 1);
  const qtyByMenuId = useMemo(() => {
    const m = new Map();
    for (const i of order?.items || []) {
      if (i.menu_item_id) m.set(i.menu_item_id, (m.get(i.menu_item_id) || 0) + i.quantity);
    }
    return m;
  }, [order?.items]);

  const addItem = async (it) => {
    if (!it.in_stock) return toast.warning('Out of Stock', `${it.name} is unavailable.`);
    try {
      onOrderChange(await api.addItem(order.id, { menu_item_id: it.id, quantity: 1 }));
    } catch (e) { toast.error('Add failed', e.message); }
  };

  const changeQty = async (row, delta) => {
    try {
      const next = row.quantity + delta;
      onOrderChange(next <= 0 ? await api.removeItem(order.id, row.id) : await api.updateItem(order.id, row.id, { quantity: next }));
    } catch (e) { toast.error('Update failed', e.message); }
  };

  const saveNote = async (rowId) => {
    try {
      onOrderChange(await api.updateItem(order.id, rowId, { note: noteText }));
      setNoteEditId(null);
    } catch (e) { toast.error('Note failed', e.message); }
  };

  const showPrintToast = (res, title) => {
    if (res.print?.printed) toast.success(title, res.print.message);
    else toast.warning(`${title} (Printer Offline)`, `${res.print?.message || 'Preview saved in Settings.'}`);
  };

  const handleKot = async () => {
    if (!unsent.length) return toast.info('All sent', 'No new unsent items for KOT.');
    setBusy('kot');
    try {
      const r = await api.printKot(order.id);
      onOrderChange(r.order);
      showPrintToast(r, `KOT #${r.kot_number} Printed`);
    } catch (e) { toast.error('KOT failed', e.message); }
    finally { setBusy(null); }
  };

  const handleBill = async () => {
    if (!order.items.length) return toast.warning('Order empty', 'Add items first.');
    setBusy('bill');
    try {
      const r = await api.printBill(order.id);
      onOrderChange(r.order);
      showPrintToast(r, `Bill ${r.bill_number} Printed`);
    } catch (e) { toast.error('Bill failed', e.message); }
    finally { setBusy(null); }
  };

  const handleKotBill = async () => {
    if (!order.items.length) return toast.warning('Order empty', 'Add items first.');
    setBusy('both');
    try {
      const r = await api.printKotBill(order.id);
      onOrderChange(r.order);
      showPrintToast(r, `KOT #${r.kot_number} & Bill ${r.bill_number}`);
    } catch (e) { toast.error('Print KOT & Bill failed', e.message); }
    finally { setBusy(null); }
  };

  const handlePay = async (mode) => {
    setBusy('pay');
    try {
      const r = await api.payOrder(order.id, mode);
      setPayOpen(false);
      toast.success(`${order.table_label} Paid (${mode})`, `Bill ${r.bill_number} · ${formatINR(r.order.total)}. Table is now Available.`);
      onSettled();
    } catch (e) { toast.error('Payment failed', e.message); }
    finally { setBusy(null); }
  };

  const handleClear = async () => {
    try {
      await api.deleteOrder(order.id);
      setConfirmClear(false);
      toast.info(`${order.table_label} cleared`, 'Returned to Available.');
      onSettled();
    } catch (e) { toast.error('Clear failed', e.message); }
  };

  const badgeStatus = order.status === 'pending_qr' ? 'pending_qr' : order.status === 'bill_printed' ? 'bill_printed' : 'occupied';

  return (
    <div className="flex flex-row h-[calc(100vh-64px)] bg-[#F8FAFC] overflow-hidden">
      {/* Left/Center: 21 Categories + Menu Grid */}
      <div className="flex-1 flex flex-col lg:flex-row min-w-0 overflow-hidden">
        <aside className="lg:w-56 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex lg:flex-col overflow-x-auto lg:overflow-y-auto no-scrollbar">
          <div className="hidden lg:flex items-center justify-between px-4 py-3 border-b border-slate-100 sticky top-0 bg-white z-10">
            <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 hover:text-[#0F9D9A]">
              <ArrowLeft className="h-4 w-4" /> All Tables
            </button>
            <span className="text-[11px] font-semibold text-slate-400">{cats.length} Sections</span>
          </div>
          <div className="flex lg:flex-col gap-1.5 p-2">
            <button
              onClick={() => { setCatId('all'); setSearch(''); }}
              className={`shrink-0 text-left rounded-xl px-3 py-2.5 text-xs font-bold ${catId === 'all' ? 'bg-[#1E293B] text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              ALL MENU ITEMS
            </button>
            {cats.map((c) => (
              <button
                key={c.id}
                onClick={() => { setCatId(c.id); setSearch(''); }}
                className={`shrink-0 text-left rounded-xl px-3 py-2.5 text-xs font-bold flex items-center justify-between gap-2 ${
                  catId === c.id ? 'bg-[#0F9D9A] text-white' : 'text-slate-700 hover:bg-teal-50/70'
                }`}
              >
                <span className="truncate">{c.name}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${catId === c.id ? 'bg-white/25' : 'bg-slate-100 text-slate-500'}`}>
                  {c.items?.length || 0}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-2.5">
            <button onClick={onBack} className="lg:hidden min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-bold inline-flex items-center gap-1">
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ice cream, pizza, sandwich, shakes..."
                className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 pl-10 pr-9 text-sm font-medium focus:bg-white focus:border-[#0F9D9A] focus:outline-none"
              />
              {search && (
                <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <span className="hidden sm:inline text-xs font-bold text-slate-500 tabular-nums">{items.length} items</span>
          </div>

          {(activeCat?.note || catId === 'all') && (
            <div className="px-4 pt-3">
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 flex items-center gap-2 text-xs text-amber-900 font-medium">
                <Info className="h-4 w-4 text-amber-500 shrink-0" />
                <span className="truncate">{activeCat?.note || globalNote}</span>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
              {items.map((it) => {
                const qty = qtyByMenuId.get(it.id) || 0;
                const oos = !it.in_stock;
                return (
                  <button
                    key={it.id}
                    onClick={() => addItem(it)}
                    disabled={oos}
                    className={`group text-left rounded-2xl border p-3.5 min-h-[106px] flex flex-col justify-between transition-all ${
                      oos
                        ? 'bg-slate-50 border-slate-200 opacity-55 cursor-not-allowed'
                        : qty > 0
                        ? 'bg-teal-50/50 border-[#0F9D9A] shadow-sm active:scale-[0.97]'
                        : 'bg-white border-slate-200 hover:border-[#0F9D9A]/60 hover:shadow-md active:scale-[0.97]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <VegDot />
                          {it.is_addon === 1 && (
                            <span className="text-[10px] font-bold uppercase bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">Add-on</span>
                          )}
                        </div>
                        {qty > 0 && (
                          <span className="h-6 min-w-[24px] px-1.5 rounded-full bg-[#0F9D9A] text-white text-xs font-extrabold flex items-center justify-center tabular-nums">
                            {qty}
                          </span>
                        )}
                      </div>
                      <h3 className="text-[13px] font-bold text-slate-900 mt-1.5 leading-snug line-clamp-2">{it.name}</h3>
                      {it.description && <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{it.description}</p>}
                    </div>
                    <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-100">
                      <span className="text-sm font-extrabold text-slate-900 tabular-nums">{formatINR(it.price)}</span>
                      {oos ? (
                        <span className="text-[10px] font-bold uppercase text-rose-600">Out of Stock</span>
                      ) : (
                        <span className="h-7 w-7 rounded-lg bg-slate-100 group-hover:bg-[#0F9D9A] text-slate-600 group-hover:text-white flex items-center justify-center transition-colors">
                          <Plus className="h-4 w-4" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </main>
      </div>

      {/* Right: Active Order Ticket & 4 Action Buttons */}
      <aside className="w-[290px] sm:w-[330px] lg:w-[390px] xl:w-[420px] shrink-0 bg-white border-l border-slate-200 flex flex-col h-full">
        <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold text-slate-900">{order.table_label}</h2>
                <SourceBadge source={order.source} />
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {order.order_number} · {formatElapsed(order.created_at)}
                {order.bill?.bill_number ? ` · ${order.bill.bill_number}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <TableStatusBadge status={badgeStatus} />
              {!order.items.length && (
                <button onClick={() => setConfirmClear(true)} className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50" title="Discard empty order">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {order.status === 'pending_qr' && (
            <div className="mt-2.5 rounded-xl bg-amber-100 border border-amber-300 px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-950">New QR order awaiting KOT!</span>
              <button
                onClick={async () => onOrderChange(await api.acceptQr(order.id))}
                className="text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-white px-2.5 py-1 rounded-lg"
              >
                Acknowledge
              </button>
            </div>
          )}
          {order.customer_note && (
            <p className="mt-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              <strong>Note:</strong> {order.customer_note}
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4">
          {!order.items.length ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <Receipt className="h-10 w-10 text-slate-300 mb-2" />
              <p className="text-sm font-bold text-slate-700">No items added yet</p>
              <p className="text-xs text-slate-400 mt-1">Tap any menu item on the left to add it instantly.</p>
            </div>
          ) : (
            <>
              {unsent.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 flex items-center gap-1.5 px-1">
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                    New / Unsent ({unsent.reduce((s, i) => s + i.quantity, 0)})
                  </p>
                  {unsent.map((row) => (
                    <TicketItem
                      key={row.id}
                      row={row}
                      unsent
                      editing={noteEditId === row.id}
                      noteText={noteText}
                      setNoteText={setNoteText}
                      onStartEdit={() => { setNoteEditId(row.id); setNoteText(row.note || ''); }}
                      onCancelEdit={() => setNoteEditId(null)}
                      onSaveNote={() => saveNote(row.id)}
                      onQty={(d) => changeQty(row, d)}
                      onRemove={async () => onOrderChange(await api.removeItem(order.id, row.id))}
                    />
                  ))}
                </div>
              )}
              {sent.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5 px-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Sent to Kitchen / KOT Printed ({sent.reduce((s, i) => s + i.quantity, 0)})
                  </p>
                  {sent.map((row) => (
                    <TicketItem
                      key={row.id}
                      row={row}
                      unsent={false}
                      editing={noteEditId === row.id}
                      noteText={noteText}
                      setNoteText={setNoteText}
                      onStartEdit={() => { setNoteEditId(row.id); setNoteText(row.note || ''); }}
                      onCancelEdit={() => setNoteEditId(null)}
                      onSaveNote={() => saveNote(row.id)}
                      onQty={(d) => changeQty(row, d)}
                      onRemove={async () => onOrderChange(await api.removeItem(order.id, row.id))}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Totals + 4 Pinned Action Buttons */}
        <div className="border-t border-slate-200 bg-white px-4 pt-3 pb-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Subtotal ({order.item_count || 0} items)</span>
            <span className="tabular-nums font-semibold">{formatINR(order.subtotal)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-slate-900">Grand Total</span>
            <span className="text-2xl font-extrabold text-[#1E293B] tabular-nums">{formatINR(order.total)}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleKot}
              disabled={busy !== null || !unsent.length}
              className="min-h-[46px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              {busy === 'kot' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChefHat className="h-4 w-4" />} Print KOT
            </button>
            <button
              onClick={handleBill}
              disabled={busy !== null || !order.items.length}
              className="min-h-[46px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              {busy === 'bill' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />} Print Bill
            </button>
            <button
              onClick={handleKotBill}
              disabled={busy !== null || !order.items.length}
              className="min-h-[48px] px-3 rounded-xl bg-[#0F9D9A] hover:bg-[#0B7E7B] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm"
            >
              {busy === 'both' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />} Print KOT &amp; Bill
            </button>
            <button
              onClick={() => setPayOpen(true)}
              disabled={busy !== null || !order.items.length}
              className="min-h-[48px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Check className="h-4 w-4 stroke-[2.8]" /> Paid
            </button>
          </div>
        </div>
      </aside>

      {/* Payment Mode Modal */}
      {payOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 pt-5 pb-3 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Settle {order.table_label}</h3>
                <p className="text-xs text-slate-500 mt-0.5">Select payment mode &amp; reset table to Available.</p>
              </div>
              <button onClick={() => setPayOpen(false)} className="p-1 text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>
            <div className="px-5 py-3 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Amount Payable</p>
                <p className="text-3xl font-extrabold text-slate-900 tabular-nums mt-1">{formatINR(order.total)}</p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[{ id: 'UPI', icon: Smartphone }, { id: 'Cash', icon: Banknote }, { id: 'Card', icon: CreditCard }].map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => setPayMode(id)}
                    className={`min-h-[66px] rounded-xl border flex flex-col items-center justify-center gap-1.5 text-xs font-bold ${
                      payMode === id ? 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-2 ring-emerald-200' : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <Icon className="h-5 w-5" /> {id}
                  </button>
                ))}
              </div>
            </div>
            <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex gap-2.5">
              <button onClick={() => setPayOpen(false)} className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700">Cancel</button>
              <button onClick={() => handlePay(payMode)} disabled={busy === 'pay'} className="flex-[1.6] min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5">
                {busy === 'pay' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Confirm ({payMode})
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmClear}
        title={`Clear ${order.table_label}?`}
        message="This empty order will be removed and the table will reset to Available."
        confirmLabel="Clear Table"
        onConfirm={handleClear}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}

function TicketItem({ row, unsent, editing, noteText, setNoteText, onStartEdit, onCancelEdit, onSaveNote, onQty, onRemove }) {
  return (
    <div className={`rounded-xl border p-2.5 ${unsent ? 'bg-amber-50/45 border-amber-200' : 'bg-slate-50/80 border-slate-200'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[13px] font-bold text-slate-900">{row.item_name}</span>
            {row.source === 'qr' && <span className="rounded bg-amber-200/80 text-amber-950 px-1 text-[9px] font-extrabold uppercase">QR</span>}
          </div>
          <p className="text-[11px] text-slate-500 tabular-nums">{formatINR(row.unit_price)} each</p>
        </div>
        <span className="text-sm font-extrabold text-slate-900 tabular-nums shrink-0">{formatINR(row.unit_price * row.quantity)}</span>
      </div>

      {editing ? (
        <div className="mt-2 flex items-center gap-1.5">
          <input
            type="text"
            autoFocus
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSaveNote()}
            placeholder="e.g. less sugar, extra spicy"
            className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#0F9D9A] focus:outline-none"
          />
          <button onClick={onSaveNote} className="rounded-lg bg-[#0F9D9A] text-white px-2.5 py-1.5 text-xs font-bold">Save</button>
          <button onClick={onCancelEdit} className="rounded-lg bg-slate-200 text-slate-600 p-1.5"><X className="h-3.5 w-3.5" /></button>
        </div>
      ) : (
        row.note && <p className="mt-1 text-[11px] font-medium text-amber-800 bg-amber-100/70 rounded px-2 py-0.5 inline-block">Note: {row.note}</p>
      )}

      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <button onClick={onStartEdit} className="text-[11px] font-semibold text-slate-500 hover:text-[#0F9D9A] inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-white">
            <MessageSquarePlus className="h-3.5 w-3.5" /> {row.note ? 'Edit' : 'Note'}
          </button>
          <button onClick={onRemove} className="text-[11px] text-slate-400 hover:text-rose-600 p-1 rounded hover:bg-rose-50">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
          <button onClick={() => onQty(-1)} className="h-7 w-7 flex items-center justify-center hover:bg-slate-100"><Minus className="h-3.5 w-3.5" /></button>
          <span className="min-w-[26px] text-center text-xs font-extrabold tabular-nums">{row.quantity}</span>
          <button onClick={() => onQty(1)} className="h-7 w-7 flex items-center justify-center hover:bg-slate-100"><Plus className="h-3.5 w-3.5" /></button>
        </div>
      </div>
    </div>
  );
}
