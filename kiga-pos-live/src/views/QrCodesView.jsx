import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, ExternalLink, Globe, Printer, QrCode, Save } from 'lucide-react';
import { api } from '../lib/api.js';
import { BrandMark } from '../components/BrandMark.jsx';
import { useToast } from '../components/Toast.jsx';

export function QrCodesView() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [url, setUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const r = await api.getQrCodes();
      setData(r);
      setUrl(r.public_base_url || '');
    } catch (e) { toast.error('QR load failed', e.message); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const saveUrl = async (e) => {
    e.preventDefault();
    const cleaned = url.trim().replace(/\/+$/, '');
    if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
      return toast.warning('Invalid URL', 'Start with https:// (e.g. https://kiga-icecream-pos.onrender.com)');
    }
    setSaving(true);
    try {
      await api.updateSettings({ public_base_url: cleaned });
      await load();
      toast.success('QR Codes Updated', 'All 7 table cards regenerated.');
    } catch (e) { toast.error('Save failed', e.message); }
    finally { setSaving(false); }
  };

  const downloadPng = (card) => {
    const a = document.createElement('a');
    a.href = card.qr_data_url;
    a.download = `kiga-table-${card.table_number}-qr.png`;
    a.click();
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <QrCode className="h-6 w-6 text-[#0F9D9A]" /> Table QR Codes (Tables 1–7)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">Printable stand cards for indoor tables only. Works over customer mobile data (4G/5G).</p>
        </div>
        <button onClick={() => window.print()} className="min-h-[44px] px-5 rounded-xl bg-[#1E293B] text-white text-sm font-bold inline-flex items-center gap-2">
          <Printer className="h-4 w-4" /> Print QR Stand Cards
        </button>
      </div>

      {data?.is_local_warning ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 no-print">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950 leading-relaxed">
            <p className="font-extrabold text-sm">Mobile Data Warning: Public URL is still local</p>
            <p className="mt-1">Customers on 4G/5G cannot reach <code>{data.public_base_url}</code>. Paste your live Render or Cloudflare Tunnel HTTPS URL below before printing table cards.</p>
          </div>
        </div>
      ) : data && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 flex items-center gap-2 text-xs font-semibold text-emerald-900 no-print">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          Mobile data ready — QR codes point to <strong>{data.public_base_url}</strong>
        </div>
      )}

      <form onSubmit={saveUrl} className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-end gap-3 no-print">
        <div className="flex-1">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1.5">
            <Globe className="h-3.5 w-3.5 text-[#0F9D9A]" /> Public Base URL (HTTPS)
          </label>
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://order.kigaicecream.in" className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold focus:bg-white focus:border-[#0F9D9A] focus:outline-none" />
        </div>
        <button type="submit" disabled={saving} className="min-h-[44px] px-5 rounded-xl bg-[#0F9D9A] hover:bg-[#0B7E7B] text-white text-sm font-bold inline-flex items-center justify-center gap-2">
          <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save & Regenerate'}
        </button>
      </form>

      <div id="qr-print-area" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {(data?.cards || []).map((c) => (
          <div key={c.table_number} className="qr-card-break rounded-3xl bg-white border-2 border-slate-200 p-5 flex flex-col items-center text-center shadow-sm">
            <BrandMark compact subtitle="Scan to Order" />
            <span className="mt-4 mb-3 rounded-full bg-amber-100 border border-amber-300 text-amber-950 px-4 py-1 text-sm font-extrabold">{c.table_label}</span>
            <div className="p-2.5 rounded-2xl border border-slate-200 bg-white">
              <img src={c.qr_data_url} alt={`QR ${c.table_label}`} className="w-44 h-44 object-contain" />
            </div>
            <p className="text-[11px] text-slate-500 mt-3 break-all">{c.url}</p>
            <p className="text-[10px] font-semibold text-slate-400 mt-1">Works on 4G / 5G · No app needed</p>
            <div className="mt-4 pt-3 border-t border-slate-100 w-full flex gap-2 no-print">
              <button onClick={() => downloadPng(c)} className="flex-1 min-h-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1"><Download className="h-3.5 w-3.5" /> PNG</button>
              <a href={`/order/${c.table_number}`} target="_blank" rel="noreferrer" className="flex-1 min-h-[38px] rounded-xl bg-teal-50 hover:bg-teal-100 text-[#0B7E7B] text-xs font-bold inline-flex items-center justify-center gap-1"><ExternalLink className="h-3.5 w-3.5" /> Test</a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
