import React, { useMemo, useState } from 'react';
import { Check, Edit3, Plus, Search, Trash2, Utensils, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { formatINR } from '../lib/format.js';
import { VegDot } from '../components/Badges.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { useToast } from '../components/Toast.jsx';

export function MenuManagerView({ menu, onMenuChange }) {
  const toast = useToast();
  const cats = menu || [];
  const [catFilter, setCatFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '', category_id: '', new_category_name: '', use_new: false, price: '', description: '', is_veg: true, is_addon: false, in_stock: true,
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out = [];
    for (const c of cats) {
      if (catFilter !== 'all' && c.id !== catFilter) continue;
      for (const it of c.items || []) {
        if (q && !`${it.name} ${c.name} ${it.description || ''}`.toLowerCase().includes(q)) continue;
        out.push({ ...it, category_name: c.name });
      }
    }
    return out;
  }, [cats, catFilter, search]);

  const totalItems = cats.reduce((s, c) => s + (c.items?.length || 0), 0);

  const openAdd = () => {
    setEditing(null);
    setForm({
      name: '', category_id: cats[0] ? String(cats[0].id) : '', new_category_name: '', use_new: false,
      price: '', description: '', is_veg: true, is_addon: false, in_stock: true,
    });
    setModalOpen(true);
  };

  const openEdit = (it) => {
    setEditing(it);
    setForm({
      name: it.name, category_id: String(it.category_id), new_category_name: '', use_new: false,
      price: String(it.price), description: it.description || '',
      is_veg: Boolean(it.is_veg), is_addon: Boolean(it.is_addon), in_stock: Boolean(it.in_stock),
    });
    setModalOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        price: Number(form.price),
        description: form.description.trim(),
        is_veg: form.is_veg ? 1 : 0,
        is_addon: form.is_addon ? 1 : 0,
        in_stock: form.in_stock ? 1 : 0,
      };
      if (form.use_new && form.new_category_name.trim()) {
        if (editing) {
          const nc = await api.createCategory({ name: form.new_category_name.trim() });
          payload.category_id = nc.id;
        } else {
          payload.new_category_name = form.new_category_name.trim();
        }
      } else {
        payload.category_id = Number(form.category_id);
      }

      if (editing) {
        await api.updateMenuItem(editing.id, payload);
        toast.success('Updated', `${payload.name} saved.`);
      } else {
        await api.createMenuItem(payload);
        toast.success('Added', `${payload.name} added to POS & QR menu.`);
      }
      setModalOpen(false);
      await onMenuChange();
    } catch (err) { toast.error('Save failed', err.message); }
    finally { setSaving(false); }
  };

  const toggleStock = async (it) => {
    try {
      await api.updateMenuItem(it.id, { in_stock: it.in_stock ? 0 : 1 });
      toast.success(it.in_stock ? 'Out of Stock' : 'In Stock', `${it.name} synced live.`);
      await onMenuChange();
    } catch (e) { toast.error('Update failed', e.message); }
  };

  const remove = async () => {
    try {
      await api.deleteMenuItem(deleteItem.id);
      setDeleteItem(null);
      toast.info('Item deleted', `${deleteItem.name} removed.`);
      await onMenuChange();
    } catch (e) { toast.error('Delete failed', e.message); }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Menu Manager</h1>
          <p className="text-sm text-slate-500 mt-0.5">{cats.length} sections · {totalItems} items (permanently preserved past 40 days).</p>
        </div>
        <button onClick={openAdd} className="min-h-[44px] px-5 rounded-xl bg-[#0F9D9A] hover:bg-[#0B7E7B] text-white text-sm font-bold inline-flex items-center gap-2">
          <Plus className="h-4 w-4 stroke-[2.5]" /> Add Menu Item
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search menu items..." className="w-full min-h-[42px] rounded-xl bg-slate-50 border border-slate-200 pl-10 pr-4 text-sm focus:bg-white focus:border-[#0F9D9A] focus:outline-none" />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="min-h-[42px] rounded-xl bg-slate-50 border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 md:min-w-[260px]"
        >
          <option value="all">All Categories ({cats.length})</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.items?.length || 0})</option>)}
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Item</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Price (₹)</th>
                <th className="py-3 px-4 text-center">Stock</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((it) => (
                <tr key={it.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-1"><VegDot /></div>
                      <div>
                        <p className={`text-sm font-bold ${it.in_stock ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                          {it.name} {it.is_addon === 1 && <span className="ml-1 text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded uppercase">Add-on</span>}
                        </p>
                        {it.description && <p className="text-xs text-slate-500">{it.description}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4"><span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg whitespace-nowrap">{it.category_name}</span></td>
                  <td className="py-3 px-4 text-right text-sm font-extrabold tabular-nums">{formatINR(it.price)}</td>
                  <td className="py-3 px-4 text-center">
                    <button onClick={() => toggleStock(it)} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${it.in_stock ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
                      <span className={`h-2 w-2 rounded-full ${it.in_stock ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      {it.in_stock ? 'In Stock' : 'Out of Stock'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button onClick={() => openEdit(it)} className="p-2 rounded-lg text-slate-500 hover:text-[#0F9D9A] hover:bg-teal-50"><Edit3 className="h-4 w-4" /></button>
                    <button onClick={() => setDeleteItem(it)} className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <form onSubmit={save} className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2"><Utensils className="h-5 w-5 text-[#0F9D9A]" /><h3 className="text-base font-extrabold">{editing ? 'Edit Menu Item' : 'Add Menu Item'}</h3></div>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Item Name *</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm font-medium focus:border-[#0F9D9A] focus:outline-none" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex justify-between mb-1">
                    <label className="text-xs font-bold uppercase text-slate-500">Category *</label>
                    <button type="button" onClick={() => setForm({ ...form, use_new: !form.use_new })} className="text-[11px] font-bold text-[#0F9D9A]">{form.use_new ? 'Pick existing' : '+ New'}</button>
                  </div>
                  {form.use_new ? (
                    <input required value={form.new_category_name} onChange={(e) => setForm({ ...form, new_category_name: e.target.value })} placeholder="CATEGORY NAME" className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm" />
                  ) : (
                    <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm bg-white">
                      {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Price (₹) *</label>
                  <input required type="number" min="0" step="1" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm font-bold tabular-nums" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Description (Optional)</label>
                <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm" />
              </div>
              <div className="flex flex-wrap gap-4 text-sm font-semibold text-slate-700">
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.is_veg} onChange={(e) => setForm({ ...form, is_veg: e.target.checked })} className="accent-[#0F9D9A]" /> Veg</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.is_addon} onChange={(e) => setForm({ ...form, is_addon: e.target.checked })} className="accent-amber-500" /> Add-on</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.in_stock} onChange={(e) => setForm({ ...form, in_stock: e.target.checked })} className="accent-emerald-600" /> In Stock</label>
              </div>
            </div>
            <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-bold">Cancel</button>
              <button type="submit" disabled={saving} className="min-h-[42px] px-5 rounded-xl bg-[#0F9D9A] text-white text-sm font-extrabold inline-flex items-center gap-1.5">
                <Check className="h-4 w-4" /> {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal open={Boolean(deleteItem)} title={`Delete "${deleteItem?.name}"?`} message="Removes this item from both Staff POS and Customer QR menu. Past bills stay unaffected." confirmLabel="Delete" onConfirm={remove} onCancel={() => setDeleteItem(null)} />
    </div>
  );
}
