import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Database,
  History,
  LayoutGrid,
  Menu,
  QrCode,
  Settings,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { getSocket } from '../lib/socket.js';
import { playChime } from '../lib/sound.js';
import { formatShortTime } from '../lib/format.js';
import { BrandMark } from './BrandMark.jsx';
import { useToast } from './Toast.jsx';
import { FloorGridView } from '../views/FloorGridView.jsx';
import { BillingWorkspace } from '../views/BillingWorkspace.jsx';
import { LiveQrView } from '../views/LiveQrView.jsx';
import { MenuManagerView } from '../views/MenuManagerView.jsx';
import { QrCodesView } from '../views/QrCodesView.jsx';
import { HistoryView } from '../views/HistoryView.jsx';
import { SettingsView } from '../views/SettingsView.jsx';

const TABS = [
  { id: 'tables', label: 'Tables & Billing', icon: LayoutGrid },
  { id: 'live_qr', label: 'Live QR Orders', icon: BellRing },
  { id: 'menu', label: 'Menu Manager', icon: UtensilsCrossed },
  { id: 'qr', label: 'QR Codes', icon: QrCode },
  { id: 'history', label: 'Order History (40 Days)', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function StaffPos() {
  const toast = useToast();
  const [tab, setTab] = useState('tables');
  const [floor, setFloor] = useState({ indoor: [], outdoor: [], pending_qr_count: 0 });
  const [activeOrder, setActiveOrder] = useState(null);
  const [menu, setMenu] = useState([]);
  const [globalNote, setGlobalNote] = useState('');
  const [liveQr, setLiveQr] = useState([]);
  const [dbStats, setDbStats] = useState(null);
  const [soundOn, setSoundOn] = useState(true);
  const [connected, setConnected] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [busy, setBusy] = useState(false);

  const activeOrderRef = useRef(null);
  const soundRef = useRef(true);
  useEffect(() => { activeOrderRef.current = activeOrder?.id || null; }, [activeOrder]);
  useEffect(() => { soundRef.current = soundOn; }, [soundOn]);

  const loadFloor = useCallback(async () => {
    try { setFloor(await api.getFloor()); } catch (e) { toast.error('Floor sync error', e.message); }
  }, [toast]);

  const loadMenu = useCallback(async () => {
    try {
      const m = await api.getMenu(false);
      setMenu(m.categories || []);
      setGlobalNote(m.global_icecream_note || '');
    } catch (e) { toast.error('Menu error', e.message); }
  }, [toast]);

  const loadLiveQr = useCallback(async () => {
    try { setLiveQr(await api.getLiveQr()); } catch { /* ignore */ }
  }, []);

  const loadHealth = useCallback(async () => {
    try {
      const h = await api.health();
      setDbStats(h.db);
      const s = await api.getSettings();
      setSoundOn(s.settings?.sound_enabled !== 'false');
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    loadFloor();
    loadMenu();
    loadLiveQr();
    loadHealth();

    const sock = getSocket();
    const onConn = () => setConnected(true);
    const onDisc = () => setConnected(false);
    const onFloor = (f) => { setFloor(f); loadLiveQr(); };
    const onOrder = (o) => {
      if (activeOrderRef.current === o.id) setActiveOrder(o);
      loadLiveQr();
    };
    const onQr = (p) => {
      if (soundRef.current) playChime();
      toast.warning(
        `New QR Order · ${p.order.table_label}`,
        `${p.new_item_count} item${p.new_item_count === 1 ? '' : 's'} (${p.order.order_number})`,
        6500
      );
      loadLiveQr();
    };
    const onPaid = (info) => {
      if (activeOrderRef.current === info.order_id) setActiveOrder(null);
      loadHealth();
    };

    if (sock.connected) setConnected(true);
    sock.on('connect', onConn);
    sock.on('disconnect', onDisc);
    sock.on('floor_updated', onFloor);
    sock.on('order_updated', onOrder);
    sock.on('qr_order_received', onQr);
    sock.on('menu_updated', loadMenu);
    sock.on('order_paid', onPaid);
    sock.on('cleanup_completed', loadHealth);

    return () => {
      sock.off('connect', onConn);
      sock.off('disconnect', onDisc);
      sock.off('floor_updated', onFloor);
      sock.off('order_updated', onOrder);
      sock.off('qr_order_received', onQr);
      sock.off('menu_updated', loadMenu);
      sock.off('order_paid', onPaid);
      sock.off('cleanup_completed', loadHealth);
    };
  }, [loadFloor, loadMenu, loadLiveQr, loadHealth, toast]);

  const openIndoor = async (tableNumber) => {
    setBusy(true);
    try {
      const o = await api.openOrder({ section: 'indoor', table_number: tableNumber });
      setActiveOrder(o);
      setTab('tables');
      loadFloor();
    } catch (e) { toast.error('Cannot open table', e.message); }
    finally { setBusy(false); }
  };

  const newOutdoor = async () => {
    setBusy(true);
    try {
      const o = await api.openOrder({ section: 'outdoor' });
      setActiveOrder(o);
      setTab('tables');
      loadFloor();
    } catch (e) { toast.error('Cannot create outdoor order', e.message); }
    finally { setBusy(false); }
  };

  const openById = async (id) => {
    try {
      setActiveOrder(await api.getOrder(id));
      setTab('tables');
    } catch (e) { toast.error('Cannot load order', e.message); }
  };

  const goTab = (id) => {
    setTab(id);
    setMobileMenu(false);
    if (id !== 'tables') setActiveOrder(null);
    if (id === 'tables') loadFloor();
    if (id === 'live_qr') loadLiveQr();
  };

  const pendingQr = floor.pending_qr_count || 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <header className="sticky top-0 z-40 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)] no-print">
        <div className="flex items-center gap-4 min-w-0">
          <button onClick={() => goTab('tables')} className="text-left shrink-0">
            <BrandMark compact subtitle="Café POS" />
          </button>

          <nav className="hidden xl:flex items-center gap-1 ml-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => goTab(t.id)}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    active ? 'bg-[#0F9D9A] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{t.label}</span>
                  {t.id === 'live_qr' && pendingQr > 0 && (
                    <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-extrabold flex items-center justify-center animate-pulse tabular-nums">
                      {pendingQr}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="hidden sm:flex items-center gap-2 rounded-full bg-slate-50 border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-600"
            title={dbStats?.last_cleanup_summary || 'Local SQLite active'}
          >
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-rose-400 animate-pulse'}`} />
            <Database className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Local SQLite
              {dbStats?.last_cleanup_at ? ` · Cleaned ${formatShortTime(dbStats.last_cleanup_at)}` : ''}
            </span>
          </div>

          <button
            onClick={() => setMobileMenu((v) => !v)}
            className="xl:hidden h-10 w-10 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-700 relative"
          >
            {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            {!mobileMenu && pendingQr > 0 && (
              <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-amber-400 text-amber-950 text-[9px] font-extrabold flex items-center justify-center animate-pulse">
                {pendingQr}
              </span>
            )}
          </button>
        </div>
      </header>

      {mobileMenu && (
        <div className="xl:hidden fixed inset-x-0 top-16 z-30 bg-white border-b border-slate-200 shadow-lg p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 no-print">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => goTab(t.id)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                  tab === t.id ? 'bg-[#0F9D9A] text-white' : 'bg-slate-50 text-slate-700 border border-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.id === 'history' ? 'History' : t.label}</span>
                {t.id === 'live_qr' && pendingQr > 0 && (
                  <span className="h-4 min-w-[16px] px-1 rounded-full bg-amber-400 text-amber-950 text-[10px] font-extrabold flex items-center justify-center">
                    {pendingQr}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex-1 min-h-0">
        {tab === 'tables' && activeOrder ? (
          <BillingWorkspace
            order={activeOrder}
            menu={menu}
            globalNote={globalNote}
            onOrderChange={setActiveOrder}
            onBack={() => { setActiveOrder(null); loadFloor(); }}
            onSettled={() => { setActiveOrder(null); loadFloor(); loadHealth(); }}
          />
        ) : tab === 'tables' ? (
          <FloorGridView floor={floor} loading={busy} onOpenIndoor={openIndoor} onOpenOutdoor={openById} onNewOutdoor={newOutdoor} />
        ) : tab === 'live_qr' ? (
          <LiveQrView orders={liveQr} onRefresh={loadLiveQr} onOpenOrder={openById} />
        ) : tab === 'menu' ? (
          <MenuManagerView menu={menu} onMenuChange={loadMenu} />
        ) : tab === 'qr' ? (
          <QrCodesView />
        ) : tab === 'history' ? (
          <HistoryView />
        ) : (
          <SettingsView onSettingsUpdated={loadHealth} />
        )}
      </div>
    </div>
  );
}
