import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { getSocket } from '../lib/socket.js';
import { formatINR } from '../lib/format.js';
import { VegDot } from '../components/Badges.jsx';
import { BrandMark } from '../components/BrandMark.jsx';
import { useToast } from '../components/Toast.jsx';

export function CustomerMenuApp({ tableNumber }) {
  const toast = useToast();
  const tbl = parseInt(tableNumber, 10);
  const valid = !Number.isNaN(tbl) && tbl >= 1 && tbl <= 7;

  const [menuData, setMenuData] = useState({ categories: [], global_icecream_note: '' });
  const [loading, setLoading] = useState(true);
  const [activeCat, setActiveCat] = useState(null);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState({});
  const [tableNote, setTableNote] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(null);
  const refs = useRef({});

  const load = async () => {
    try {
      const r = await api.getMenu(true);
      setMenuData(r);
      if (r.categories?.length && !activeCat) setActiveCat(r.categories[0].id);
    } catch (e) { toast.error('Menu load failed', e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    load();
    const sock = getSocket();
    sock.on('menu_updated', load);
    return () => sock.off('menu_updated', load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const add = (item) =>
    setCart((p) => ({
      ...p,
      [item.id]: { item, qty: (p[item.id]?.qty || 0) + 1, note: p[item.id]?.note || '' },
    }));

  const step = (id, delta) =>
    setCart((p) => {
      const cur = p[id];
      if (!cur) return p;
      const n = cur.qty + delta;
      if (n <= 0) { const c = { ...p }; delete c[id]; return c; }
      return { ...p, [id]: { ...cur, qty: n } };
    });

  const setNote = (id, note) =>
    setCart((p) => (p[id] ? { ...p, [id]: { ...p[id], note } } : p));

  const entries = Object.values(cart);
  const count = entries.reduce((s, e) => s + e.qty, 0);
  const total = entries.reduce((s, e) => s + Number(e.item.price) * e.qty, 0);

  const visibleCats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (menuData.categories || [])
      .map((c) => ({
        ...c,
        items: (c.items || []).filter((i) => !q || `${i.name} ${i.description || ''} ${c.name}`.toLowerCase().includes(q)),
      }))
      .filter((c) => c.items.length > 0);
  }, [menuData.categories, search]);

  const placeOrder = async () => {
    if (!entries.length) return;
    setSubmitting(true);
    try {
      const res = await api.placeQrOrder({
        table_number: tbl,
        customer_note: tableNote,
        items: entries.map((e) => ({ menu_item_id: e.item.id, name: e.item.name, quantity: e.qty, note: e.note })),
      });
      setDone(res);
      setCart({});
      setTableNote('');
      setDrawerOpen(false);
    } catch (e) {
      toast.error('Could not place order', e.message);
      load();
    } finally { setSubmitting(false); }
  };

  if (!valid) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F8FAFC]">
        <div className="max-w-sm w-full bg-white rounded-3xl border border-slate-200 p-7 text-center shadow-lg">
          <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900">Invalid Table QR</h1>
          <p className="text-sm text-slate-500 mt-2">QR ordering is available for <strong>Table 1 to Table 7</strong> only.</p>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-teal-50 via-[#F8FAFC] to-white flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-white rounded-3xl border border-teal-200 shadow-xl overflow-hidden">
          <div className="bg-gradient-to-r from-[#0F9D9A] to-[#0B7E7B] px-6 py-8 text-center text-white">
            <CheckCircle2 className="h-14 w-14 mx-auto mb-3" />
            <h1 className="text-2xl font-extrabold">Order Received!</h1>
            <p className="text-teal-100 text-sm mt-1">Sent live to the Kiga Ice-cream counter.</p>
          </div>
          <div className="p-6 space-y-4">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">Order #</p>
                <p className="text-lg font-extrabold text-slate-900">{done.order_number}</p>
              </div>
              <span className="rounded-full bg-amber-100 border border-amber-300 text-amber-950 px-3.5 py-1 text-xs font-extrabold">{done.table_label}</span>
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
              {done.added_items.map((it, idx) => (
                <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-bold text-slate-800">{it.quantity}x {it.item_name}</p>
                    {it.note && <p className="text-[11px] text-amber-700">Note: {it.note}</p>}
                  </div>
                  <span className="font-bold tabular-nums">{formatINR(it.unit_price * it.quantity)}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <span className="text-sm font-bold text-slate-600">{done.is_append ? 'Added Total' : 'Order Total'}</span>
              <span className="text-2xl font-extrabold text-slate-900 tabular-nums">{formatINR(done.added_total)}</span>
            </div>
            <button onClick={() => setDone(null)} className="w-full min-h-[48px] rounded-2xl bg-[#0F9D9A] hover:bg-[#0B7E7B] text-white text-sm font-extrabold">
              Order More Items
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] max-w-2xl mx-auto pb-28 shadow-sm">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <BrandMark compact subtitle="100% Pure Veg" />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-300 text-amber-950 px-3 py-1.5 text-xs font-extrabold shrink-0">
            <Sparkles className="h-3.5 w-3.5 text-amber-600" /> Ordering for Table {tbl}
          </span>
        </div>
        <div className="px-4 pb-2.5">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search scoops, shakes, pizza, fries..."
              className="w-full min-h-[42px] rounded-xl bg-slate-100 pl-10 pr-9 text-sm font-medium focus:bg-white focus:border-[#0F9D9A] focus:outline-none border border-transparent"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400"><X className="h-4 w-4" /></button>
            )}
          </div>
        </div>
        {!search && (
          <div className="flex gap-2 overflow-x-auto px-4 pb-3 no-scrollbar">
            {(menuData.categories || []).map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setActiveCat(c.id);
                  refs.current[c.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold border ${
                  activeCat === c.id ? 'bg-[#0F9D9A] text-white border-[#0F9D9A]' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="px-4 pt-4">
        <div className="rounded-2xl bg-gradient-to-r from-teal-50 to-amber-50 border border-teal-200/70 p-3.5 flex items-start gap-2.5">
          <Info className="h-4 w-4 text-[#0F9D9A] shrink-0 mt-0.5" />
          <p className="text-xs text-slate-700 font-medium leading-relaxed">
            {menuData.global_icecream_note || 'We proudly serve ice cream, not frozen desserts.'}
          </p>
        </div>
      </div>

      <div className="px-4 pt-5 space-y-6">
        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-[#0F9D9A] mb-2" /> Loading menu...
          </div>
        ) : (
          visibleCats.map((c) => (
            <section key={c.id} ref={(el) => { refs.current[c.id] = el; }} className="scroll-mt-[175px] space-y-3">
              <div className="border-b border-slate-200 pb-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">{c.name}</h2>
                  <span className="text-[11px] font-semibold text-slate-400">{c.items.length}</span>
                </div>
                {c.note && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 inline-flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-amber-500" /> {c.note}
                  </p>
                )}
              </div>
              <div className="space-y-2.5">
                {c.items.map((it) => {
                  const qty = cart[it.id]?.qty || 0;
                  return (
                    <div key={it.id} className="rounded-2xl bg-white border border-slate-200 p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <VegDot />
                          {it.is_addon === 1 && <span className="text-[9px] font-extrabold uppercase bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">Add-on</span>}
                        </div>
                        <h3 className="text-[15px] font-bold text-slate-900 mt-1">{it.name}</h3>
                        {it.description && <p className="text-xs text-slate-500 mt-0.5">{it.description}</p>}
                        <p className="text-sm font-extrabold text-[#0B7E7B] tabular-nums mt-1">{formatINR(it.price)}</p>
                      </div>
                      {qty === 0 ? (
                        <button onClick={() => add(it)} className="min-h-[40px] px-5 rounded-xl bg-teal-50 hover:bg-[#0F9D9A] text-[#0B7E7B] hover:text-white border border-teal-200 text-xs font-extrabold uppercase">
                          + Add
                        </button>
                      ) : (
                        <div className="inline-flex items-center rounded-xl bg-[#0F9D9A] text-white overflow-hidden">
                          <button onClick={() => step(it.id, -1)} className="h-10 w-10 flex items-center justify-center"><Minus className="h-4 w-4" /></button>
                          <span className="min-w-[26px] text-center text-sm font-extrabold tabular-nums">{qty}</span>
                          <button onClick={() => step(it.id, 1)} className="h-10 w-10 flex items-center justify-center"><Plus className="h-4 w-4" /></button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>

      {count > 0 && !drawerOpen && (
        <div className="fixed bottom-4 inset-x-0 z-40 px-4 max-w-2xl mx-auto">
          <button onClick={() => setDrawerOpen(true)} className="w-full min-h-[58px] rounded-2xl bg-[#1E293B] text-white px-5 flex items-center justify-between shadow-xl">
            <div className="flex items-center gap-3">
              <span className="h-9 w-9 rounded-xl bg-[#0F9D9A] flex items-center justify-center"><ShoppingBag className="h-4 w-4" /></span>
              <div className="text-left leading-tight">
                <p className="text-xs text-slate-300">{count} item{count === 1 ? '' : 's'}</p>
                <p className="text-base font-extrabold tabular-nums">{formatINR(total)}</p>
              </div>
            </div>
            <span className="text-sm font-extrabold text-amber-300 inline-flex items-center gap-1">View Order <ArrowRight className="h-4 w-4" /></span>
          </button>
        </div>
      )}

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px]">
          <div className="absolute inset-0" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-full max-w-2xl bg-white rounded-t-3xl shadow-2xl max-h-[86vh] flex flex-col animate-slide-up">
            <div className="w-12 h-1.5 rounded-full bg-slate-200 mx-auto mt-3" />
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">Your Order</h2>
                <p className="text-xs font-semibold text-[#0F9D9A]">Table {tbl} · Kiga Ice-cream</p>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="h-9 w-9 rounded-full bg-slate-100 flex items-center justify-center"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {entries.map(({ item, qty, note }) => (
                <div key={item.id} className="rounded-2xl border border-slate-200 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500 tabular-nums">{formatINR(item.price)} × {qty} = <strong>{formatINR(item.price * qty)}</strong></p>
                    </div>
                    <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50">
                      <button onClick={() => step(item.id, -1)} className="h-9 w-9 flex items-center justify-center"><Minus className="h-4 w-4" /></button>
                      <span className="min-w-[24px] text-center text-sm font-extrabold tabular-nums">{qty}</span>
                      <button onClick={() => step(item.id, 1)} className="h-9 w-9 flex items-center justify-center"><Plus className="h-4 w-4" /></button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(item.id, e.target.value)}
                    placeholder="Optional note (e.g. less sugar, extra spicy)"
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs focus:bg-white focus:border-[#0F9D9A] focus:outline-none"
                  />
                </div>
              ))}
              <input
                type="text"
                value={tableNote}
                onChange={(e) => setTableNote(e.target.value)}
                placeholder={`Optional instructions for Table ${tbl}`}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#0F9D9A] focus:outline-none"
              />
            </div>
            <div className="px-5 py-4 border-t border-slate-200 bg-white space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-600">Total ({count} items)</span>
                <span className="text-2xl font-extrabold text-slate-900 tabular-nums">{formatINR(total)}</span>
              </div>
              <button
                onClick={placeOrder}
                disabled={submitting}
                className="w-full min-h-[52px] rounded-2xl bg-[#0F9D9A] hover:bg-[#0B7E7B] disabled:bg-slate-300 text-white text-base font-extrabold inline-flex items-center justify-center gap-2"
              >
                {submitting ? <><Loader2 className="h-5 w-5 animate-spin" /> Sending...</> : <>Place Order · {formatINR(total)}</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
