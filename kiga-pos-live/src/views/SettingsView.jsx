import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Printer,
  ReceiptText,
  RefreshCw,
  Save,
  Settings,
  Store,
  Trash2,
  Usb,
  Volume2,
  Wifi,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { formatBytes, formatDateTime } from '../lib/format.js';
import { playChime } from '../lib/sound.js';
import { useToast } from '../components/Toast.jsx';

export function SettingsView({ onSettingsUpdated }) {
  const toast = useToast();
  const [form, setForm] = useState(null);
  const [stats, setStats] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [cleaning, setCleaning] = useState(false);

  const load = async () => {
    try {
      const r = await api.getSettings();
      setForm(r.settings);
      setStats(r.db_stats);
      setJobs(r.recent_print_jobs || []);
      if (r.recent_print_jobs?.[0] && !preview) setPreview(r.recent_print_jobs[0]);
    } catch (e) { toast.error('Settings error', e.message); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const save = async () => {
    setSaving(true);
    try {
      await api.updateSettings(form);
      toast.success('Settings Saved', 'Stored in local SQLite.');
      onSettingsUpdated?.();
      await load();
    } catch (e) { toast.error('Save failed', e.message); }
    finally { setSaving(false); }
  };

  const testPrint = async () => {
    setTesting(true);
    try {
      const r = await api.testPrint({
        mode: form.printer_mode,
        windowsName: form.printer_windows_name,
        lanIp: form.printer_lan_ip,
        lanPort: form.printer_lan_port,
        width: form.printer_width,
        autoCut: form.printer_auto_cut,
      });
      setPreview(r);
      setJobs(await api.getPrintJobs());
      if (r.printed) toast.success('Test Print Sent', r.message);
      else toast.warning('Printer Offline (Preview Ready)', r.message);
    } catch (e) { toast.error('Test failed', e.message); }
    finally { setTesting(false); }
  };

  const cleanupNow = async () => {
    setCleaning(true);
    try {
      const r = await api.runCleanup();
      setStats(r.db_stats);
      toast.success('40-Day Cleanup Complete', r.summary);
      onSettingsUpdated?.();
    } catch (e) { toast.error('Cleanup failed', e.message); }
    finally { setCleaning(false); }
  };

  if (!form) return <div className="p-10 text-center text-sm text-slate-500">Loading settings...</div>;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <Settings className="h-6 w-6 text-[#0F9D9A]" /> Settings &amp; Printer Setup
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">Configure Retsol RTP-82UE silent thermal printing, receipt branding &amp; 40-day SQLite expiry.</p>
        </div>
        <button onClick={save} disabled={saving} className="min-h-[44px] px-5 rounded-xl bg-[#0F9D9A] hover:bg-[#0B7E7B] text-white text-sm font-bold inline-flex items-center gap-2">
          <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          {/* Printer */}
          <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><Printer className="h-5 w-5" /></div>
                <div>
                  <h2 className="text-base font-extrabold">Retsol RTP-82UE (80mm Thermal)</h2>
                  <p className="text-xs text-slate-500">Silent raw ESC/POS + auto paper cutter (zero popup)</p>
                </div>
              </div>
              <button onClick={testPrint} disabled={testing} className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0">
                <Printer className="h-3.5 w-3.5" /> {testing ? 'Sending...' : 'Test Print'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setForm({ ...form, printer_mode: 'usb' })} className={`p-3 rounded-xl border text-left flex gap-2.5 ${form.printer_mode === 'usb' ? 'bg-teal-50 border-[#0F9D9A] ring-2 ring-teal-200' : 'bg-slate-50 border-slate-200'}`}>
                <Usb className="h-5 w-5 text-[#0F9D9A] shrink-0" />
                <div><p className="text-xs font-extrabold">USB (Default)</p><p className="text-[11px] text-slate-500">Windows Spooler RAW</p></div>
              </button>
              <button type="button" onClick={() => setForm({ ...form, printer_mode: 'lan' })} className={`p-3 rounded-xl border text-left flex gap-2.5 ${form.printer_mode === 'lan' ? 'bg-teal-50 border-[#0F9D9A] ring-2 ring-teal-200' : 'bg-slate-50 border-slate-200'}`}>
                <Wifi className="h-5 w-5 text-[#0F9D9A] shrink-0" />
                <div><p className="text-xs font-extrabold">Ethernet / LAN</p><p className="text-[11px] text-slate-500">TCP Port 9100</p></div>
              </button>
            </div>

            {form.printer_mode === 'usb' ? (
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Windows Printer Name</label>
                <input value={form.printer_windows_name || ''} onChange={(e) => setForm({ ...form, printer_windows_name: e.target.value })} placeholder="Retsol RTP-82UE" className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm font-semibold" />
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Printer IP</label>
                  <input value={form.printer_lan_ip || ''} onChange={(e) => setForm({ ...form, printer_lan_ip: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm font-semibold tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Port</label>
                  <input type="number" value={form.printer_lan_port || '9100'} onChange={(e) => setForm({ ...form, printer_lan_port: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm font-semibold tabular-nums" />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Chars Per Line (80mm = 48)</label>
                <input type="number" min="32" max="64" value={form.printer_width || '48'} onChange={(e) => setForm({ ...form, printer_width: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm font-bold tabular-nums" />
              </div>
              <label className="flex items-end pb-2.5 gap-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={form.printer_auto_cut !== 'false'} onChange={(e) => setForm({ ...form, printer_auto_cut: e.target.checked ? 'true' : 'false' })} className="h-4 w-4 accent-[#0F9D9A]" />
                Auto Paper Cutter
              </label>
            </div>
          </section>

          {/* Store */}
          <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3.5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-teal-50 text-[#0F9D9A] flex items-center justify-center"><Store className="h-5 w-5" /></div>
              <h2 className="text-base font-extrabold">Café &amp; Receipt Footer</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input value={form.cafe_name || ''} onChange={(e) => setForm({ ...form, cafe_name: e.target.value })} placeholder="Café name" className="min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm font-semibold" />
              <input value={form.cafe_phone || ''} onChange={(e) => setForm({ ...form, cafe_phone: e.target.value })} placeholder="Phone (optional)" className="min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm" />
              <input value={form.cafe_address || ''} onChange={(e) => setForm({ ...form, cafe_address: e.target.value })} placeholder="Address (optional)" className="min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm sm:col-span-2" />
              <input value={form.cafe_gstin || ''} onChange={(e) => setForm({ ...form, cafe_gstin: e.target.value })} placeholder="GSTIN (optional)" className="min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm" />
              <input value={form.cafe_footer || ''} onChange={(e) => setForm({ ...form, cafe_footer: e.target.value })} placeholder="Receipt footer" className="min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm" />
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={form.sound_enabled !== 'false'} onChange={(e) => setForm({ ...form, sound_enabled: e.target.checked ? 'true' : 'false' })} className="h-4 w-4 accent-[#0F9D9A]" />
                QR order chime sound
              </label>
              <button type="button" onClick={playChime} className="min-h-[36px] px-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5" /> Test Chime
              </button>
            </div>
          </section>

          {/* Local DB */}
          <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center"><Database className="h-5 w-5" /></div>
                <div>
                  <h2 className="text-base font-extrabold">SQLite DB &amp; 40-Day Auto-Expiry</h2>
                  <p className="text-xs text-slate-500">Runs on every startup &amp; daily + VACUUM</p>
                </div>
              </div>
              <button onClick={cleanupNow} disabled={cleaning} className="min-h-[40px] px-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0">
                {cleaning ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} Clean Now
              </button>
            </div>
            {stats && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <Stat label="DB Size" val={formatBytes(stats.size_bytes)} />
                  <Stat label="Categories" val={stats.categories_count} />
                  <Stat label="Menu Items" val={stats.menu_items_count} />
                  <Stat label="Orders" val={stats.orders_count} />
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1 text-slate-600">
                  <p className="break-all"><strong>File:</strong> {stats.path}</p>
                  <p><strong>Last Cleanup:</strong> {stats.last_cleanup_at ? formatDateTime(stats.last_cleanup_at) : '—'}</p>
                  <p><strong>Result:</strong> {stats.last_cleanup_summary}</p>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right: 48-char ESC/POS Receipt Preview */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 sticky top-20 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold flex items-center gap-2"><ReceiptText className="h-5 w-5 text-[#0F9D9A]" /> 80mm Thermal Preview</h2>
              <button onClick={load} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400"><RefreshCw className="h-4 w-4" /></button>
            </div>
            {preview ? (
              <div className="space-y-2.5">
                <div className={`rounded-xl px-3 py-2 text-xs font-semibold flex items-start gap-2 border ${preview.printed ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                  {preview.printed ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" /> : <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />}
                  <div className="min-w-0">
                    <p className="font-bold">{preview.type} · {preview.via}</p>
                    <p className="text-[11px] break-words">{preview.message}</p>
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF8F4] border border-dashed border-slate-300 p-4 overflow-x-auto">
                  <pre className="font-mono text-[11px] leading-[1.38] text-slate-900 whitespace-pre">{preview.previewText}</pre>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                Click <strong>Test Print</strong> or print any KOT/Bill to preview the exact 48-character receipt layout.
              </div>
            )}
            {jobs.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1 max-h-40 overflow-y-auto">
                {jobs.map((j) => (
                  <button key={j.id} onClick={() => setPreview(j)} className={`w-full text-left rounded-lg px-3 py-1.5 text-xs flex justify-between ${preview?.id === j.id ? 'bg-teal-50 text-[#0B7E7B] font-bold' : 'text-slate-600 hover:bg-slate-50'}`}>
                    <span>{j.type} · {j.printed ? 'Printed' : 'Preview'}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(j.timestamp)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, val }) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-center">
      <p className="text-[10px] font-bold uppercase text-slate-400">{label}</p>
      <p className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">{val}</p>
    </div>
  );
}
