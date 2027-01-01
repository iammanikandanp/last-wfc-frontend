import React, { useState, useEffect, useRef } from 'react';
import CustomBaseUrl from '../hooks/CustomBaseUrl';
import Navbar from '../components/Navbar';
import toast from 'react-hot-toast';
import { Plus, Search, Box, Coffee, X, Filter, Calendar, Trash2, Edit, Wallet, MessageCircle } from 'lucide-react';
import { useImagePreview } from '../context/ImagePreviewContext';
import { WfcSectionLoader } from '../components/WfcLoader';
import Pagination from '../components/Pagination';
import { periodRange, inDateRange as inRange } from '../utils/dateUtils';
import { getCafeteriaUnpaidReminderMessage, handleWhatsAppClick, formatPhoneNumber } from '../utils/whatsappUtils';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const rupee = (value) => '₹' + Number(round2(value) || 0).toLocaleString('en-IN');
const fmtDate = (value) => value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const fmtTime = (value) => value ? new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—';
const sortNewestFirst = (a, b) =>
  (new Date(b.transactionDate || b.createdAt || 0) - new Date(a.transactionDate || a.createdAt || 0)) ||
  (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)) ||
  String(b._id || '').localeCompare(String(a._id || ''));
const makeReqId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const EMPTY_RECORD_FORM = {
  memberId: '',
  itemId: '',
  quantity: '',
  paidAmount: '',
  extraAmount: '',
  paymentStatus: 'Unpaid',
  paymentMode: 'GPay',
};

const getTodayLocalStr = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().split('T')[0];
};

const PERIODS = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'quarter', label: 'Quarter' },
  { key: 'half', label: '6 Mo' },
  { key: 'year', label: 'Year' },
  { key: 'all', label: 'All' },
  { key: 'custom', label: 'Custom' },
];
const PERIOD_FULL = {
  today: 'Today', week: 'This Week', month: 'This Month', quarter: 'This Quarter',
  half: '6 Months', year: 'This Year', all: 'All Time', custom: 'Custom',
};

const STATUS_TABS = [
  { key: 'All', label: 'All' },
  { key: 'Paid', label: 'Paid' },
  { key: 'Unpaid', label: 'Unpaid' },
  { key: 'Extra', label: 'Extra Amount' },
  { key: 'Admin', label: 'Admin' },
];

const PER_PAGE = 10;

// ── Add Stock Item Form (inside Stock Management modal)
const AddStockItemForm = ({ defaultThreshold = 5, onSaved = () => {} }) => {
  const [form, setForm] = useState({ itemName: '', unit: 'Piece', lowStockThreshold: defaultThreshold, costPerUnit: '' });
  const [loading, setLoading] = useState(false);
  const savingRef = useRef(false);
  const reqIdRef = useRef(makeReqId('stock_add'));

  useEffect(() => {
    setForm(f => ({ ...f, lowStockThreshold: defaultThreshold }));
  }, [defaultThreshold]);

  const save = async () => {
    if (savingRef.current || loading) return;
    const trimmedName = (form.itemName || '').trim();
    if (!trimmedName) return toast.error('Enter item name');
    const threshNum = form.lowStockThreshold !== '' ? Number(form.lowStockThreshold) : Number(defaultThreshold || 5);
    const costNum = form.costPerUnit !== '' ? Number(form.costPerUnit) : undefined;
    if (Number.isNaN(threshNum) || threshNum < 0) return toast.error('Min stock level cannot be negative');
    if (costNum !== undefined && (Number.isNaN(costNum) || costNum < 0)) return toast.error('Price per unit cannot be negative');

    savingRef.current = true;
    setLoading(true);
    try {
      await CustomBaseUrl.post('/cafeteria/stock', {
        itemName: trimmedName,
        unit: form.unit,
        quantity: 0,
        lowStockThreshold: threshNum,
        costPerUnit: costNum,
        clientRequestId: reqIdRef.current,
      });
      reqIdRef.current = makeReqId('stock_add');
      setForm({ itemName: '', unit: 'Piece', lowStockThreshold: defaultThreshold, costPerUnit: '' });
      onSaved();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to add stock item');
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      <input aria-label="Item Name" name="itemName" value={form.itemName} onChange={e => setForm(f => ({ ...f, itemName: e.target.value }))} placeholder="Item name (Egg, Bread)" className="rounded-2xl border border-slate-200 bg-white px-4 py-2" />
      <select aria-label="Unit" name="unit" value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))} className="rounded-2xl border border-slate-200 bg-white px-4 py-2">
        {['Piece', 'Gram', 'Kilogram', 'Milliliter', 'Liter', 'Scoop'].map(u => (<option key={u} value={u}>{u}</option>))}
      </select>
      <input aria-label="Low Stock Threshold" name="lowStockThreshold" value={form.lowStockThreshold} onChange={e => setForm(f => ({ ...f, lowStockThreshold: e.target.value }))} type="number" min="0" placeholder="Min stock level" className="rounded-2xl border border-slate-200 bg-white px-4 py-2" />
      <input aria-label="Cost Per Unit" name="costPerUnit" value={form.costPerUnit} onChange={e => setForm(f => ({ ...f, costPerUnit: e.target.value }))} type="number" min="0" step="any" placeholder="Cost per unit (optional)" className="rounded-2xl border border-slate-200 bg-white px-4 py-2" />
      <div className="flex items-center gap-2">
        <button type="button" onClick={save} disabled={loading} className="rounded-2xl bg-slate-900 px-4 py-2 text-white disabled:opacity-50">{loading ? 'Saving...' : 'Add Item'}</button>
      </div>
    </div>
  );
};

// ── Modify / Refill Stock Modal
const ModifyStockModal = ({ stock, onSaved, onClose }) => {
  const [form, setForm] = useState({ itemName: stock.itemName, unit: stock.unit || 'Piece', quantity: stock.quantity, lowStockThreshold: stock.lowStockThreshold ?? 5, costPerUnit: stock.costPerUnit ?? 0 });
  const [refillQty, setRefillQty] = useState('');
  const [totalRefillCost, setTotalRefillCost] = useState('');
  const [loading, setLoading] = useState(false);
  const savingRef = useRef(false);
  const refillReqIdRef = useRef(makeReqId('stock_refill'));

  const save = async () => {
    if (savingRef.current || loading) return;
    const qtyNum = Number(form.quantity);
    const costNum = Number(form.costPerUnit);
    const threshNum = form.lowStockThreshold !== '' ? Number(form.lowStockThreshold) : 0;
    const rQty = refillQty !== '' ? Number(refillQty) : 0;
    const rCost = totalRefillCost !== '' ? Number(totalRefillCost) : NaN;

    if (!form.itemName?.trim()) return toast.error('Item name is required');
    if (Number.isNaN(qtyNum) || qtyNum < 0) return toast.error('Quantity cannot be negative');
    if (Number.isNaN(costNum) || costNum < 0) return toast.error('Price per unit cannot be negative');
    if (Number.isNaN(threshNum) || threshNum < 0) return toast.error('Min stock level cannot be negative');
    if (rQty < 0 || Number.isNaN(rQty)) return toast.error('Refill quantity cannot be negative');
    if (rQty > 0 && (Number.isNaN(rCost) || rCost < 0)) {
      return toast.error('Enter a valid Total Refill Amount (₹)');
    }

    savingRef.current = true;
    setLoading(true);
    try {
      const metaChanged =
        form.itemName.trim() !== String(stock.itemName || '').trim() ||
        form.unit !== (stock.unit || 'Piece') ||
        threshNum !== Number(stock.lowStockThreshold ?? 5) ||
        costNum !== Number(stock.costPerUnit ?? 0) ||
        qtyNum !== Number(stock.quantity);

      if (metaChanged) {
        const putPayload = {
          itemName: form.itemName.trim(),
          unit: form.unit,
          lowStockThreshold: threshNum,
          costPerUnit: costNum,
        };
        if (qtyNum !== Number(stock.quantity)) {
          putPayload.quantity = qtyNum;
        }
        await CustomBaseUrl.put(`/cafeteria/stock/${stock._id}`, putPayload);
      }

      if (rQty > 0) {
        await CustomBaseUrl.post(`/cafeteria/stock/${stock._id}/refill`, {
          quantity: rQty,
          totalRefillAmount: rCost,
          clientRequestId: refillReqIdRef.current,
        });
        refillReqIdRef.current = makeReqId('stock_refill');
      }
      toast.success('Stock updated');
      onSaved();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to update stock');
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4 py-6" onClick={onClose}>
      <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold">Refill Stock — {stock.itemName}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label htmlFor="modItemName" className="text-sm text-slate-600">Item Name</label>
            <input id="modItemName" name="itemName" value={form.itemName} onChange={e => setForm(f => ({ ...f, itemName: e.target.value }))} className="w-full mt-2 rounded-2xl border border-slate-200 px-4 py-2" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="modUnit" className="text-sm text-slate-600">Unit</label>
              <select id="modUnit" name="unit" value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))} className="w-full mt-2 rounded-2xl border border-slate-200 px-4 py-2">
                {['Piece', 'Gram', 'Kilogram', 'Milliliter', 'Liter', 'Scoop'].map(u => (<option key={u} value={u}>{u}</option>))}
              </select>
            </div>
            <div>
              <label htmlFor="modMinStock" className="text-sm text-slate-600">Min stock level</label>
              <input id="modMinStock" name="lowStockThreshold" type="number" min="0" value={form.lowStockThreshold} onChange={e => setForm(f => ({ ...f, lowStockThreshold: e.target.value }))} className="w-full mt-2 rounded-2xl border border-slate-200 px-4 py-2" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="modQuantity" className="text-sm text-slate-600">Set Quantity (current: {stock.quantity})</label>
              <input id="modQuantity" name="quantity" type="number" min="0" step="any" value={form.quantity} onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))} className="w-full mt-2 rounded-2xl border border-slate-200 px-4 py-2" />
            </div>
            <div>
              <label htmlFor="modCost" className="text-sm text-slate-600">Price per unit</label>
              <input id="modCost" name="costPerUnit" type="number" min="0" step="any" value={form.costPerUnit} onChange={e => setForm(f => ({ ...f, costPerUnit: e.target.value }))} className="w-full mt-2 rounded-2xl border border-slate-200 px-4 py-2" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="modRefill" className="text-sm text-slate-600">Refill Quantity (add)</label>
              <input id="modRefill" name="refillQty" type="number" min="1" step="any" value={refillQty} onChange={e => setRefillQty(e.target.value)} placeholder="Qty to add" className="w-full mt-2 rounded-2xl border border-slate-200 px-4 py-2" />
            </div>
            <div>
              <label htmlFor="modTotalCost" className="text-sm text-slate-600">Total Refill Amount (₹)</label>
              <input id="modTotalCost" name="totalRefillCost" type="number" min="0" step="any" value={totalRefillCost} onChange={e => setTotalRefillCost(e.target.value)} placeholder="Total price" className="w-full mt-2 rounded-2xl border border-slate-200 px-4 py-2" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-2xl border border-slate-200 px-4 py-2">Cancel</button>
            <button type="button" onClick={save} disabled={loading} className="rounded-2xl bg-slate-900 px-4 py-2 text-white disabled:opacity-50">{loading ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Stock History Modal
const StockHistoryModal = ({ stock, onClose }) => {
  const [refills, setRefills] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRefills = async () => {
      try {
        const res = await CustomBaseUrl.get(`/cafeteria/stock/refill-history?stockId=${stock._id}`);
        setRefills(res.data?.data || []);
      } catch {
        toast.error('Failed to load refill history');
      } finally {
        setLoading(false);
      }
    };
    fetchRefills();
  }, [stock._id]);

  const refillHistory = refills.map(r => ({ ...r, date: r.createdAt || r.updatedAt })).sort((a, b) => new Date(b.date) - new Date(a.date));

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/40 px-4 py-6" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-3xl bg-white border border-slate-200 p-6 shadow-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold">Refill History — {stock.itemName}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto pr-2">
          {loading ? (
            <WfcSectionLoader label="Loading refill history…" className="py-10" />
          ) : refillHistory.length === 0 ? (
            <p className="text-center text-slate-500 py-8">No refill history found for this item.</p>
          ) : (
            <div className="space-y-3">
              {refillHistory.map((item, i) => (
                <div key={item._id || i} className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50">
                  <div>
                    <p className="font-semibold text-slate-800">Refill <span className="text-emerald-600 text-sm">(+{item.quantity})</span></p>
                    <p className="text-xs text-slate-500">{fmtDate(item.date)} at {fmtTime(item.date)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-700">Cost: {rupee(item.totalRefillAmount ?? item.totalCost ?? 0)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ── Quick Cafeteria Payment Modal (collect member balance)
const QuickCafeteriaPaymentModal = ({ target, openImagePreview, onSave, onClose }) => {
  const memberName = target?.memberName || 'Member';
  const currentBalance = round2(Number(target?.unpaidBalance || 0));

  const [amount, setAmount] = useState(currentBalance > 0 ? String(currentBalance) : '');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [paymentDate, setPaymentDate] = useState(getTodayLocalStr);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const submittingRef = useRef(false);
  const reqIdRef = useRef(makeReqId(`pay_${target?.memberId || 'm'}`));

  const numAmount = round2(Number(amount || 0));
  const newRemaining = round2(Math.max(0, currentBalance - numAmount));
  const extraAdvance = round2(Math.max(0, numAmount - currentBalance));

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    if (numAmount <= 0) {
      setErrMsg('Please enter a valid payment amount greater than ₹0');
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    setErrMsg('');
    const todayLocalStr = getTodayLocalStr();
    const payDatePayload = paymentDate === todayLocalStr ? new Date().toISOString() : paymentDate;
    try {
      await CustomBaseUrl.post(`/cafeteria/member-payment/${target.memberId}`, {
        amount: numAmount,
        paymentMode,
        date: payDatePayload,
        clientRequestId: reqIdRef.current,
      });
      reqIdRef.current = makeReqId(`pay_${target.memberId}`);
      toast.success(
        extraAdvance > 0
          ? `₹${numAmount.toLocaleString('en-IN')} recorded (₹${extraAdvance.toLocaleString('en-IN')} saved as Advance Balance)`
          : `₹${numAmount.toLocaleString('en-IN')} cafeteria payment recorded`
      );
      await onSave();
      onClose();
    } catch (err) {
      setErrMsg(err.response?.data?.message || err.message || 'Failed to record cafeteria payment');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden" onClick={e => e.stopPropagation()} style={{ animation: 'su .2s ease' }}>
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-2">
            <Wallet size={18} className="text-emerald-400" />
            <div>
              <p className="font-bold text-sm">Update Payment</p>
              <p className="text-[10px] text-slate-300">Clear outstanding cafeteria bill</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-white/20 transition cursor-pointer">
            <X size={16} className="opacity-80 hover:opacity-100" />
          </button>
        </div>

        <form onSubmit={handleUpdate} className="p-5 space-y-4">
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
            <div className="flex justify-between items-center mb-1">
              <div className="flex items-center gap-2.5">
                {target?.profileImage ? (
                  <img
                    src={target.profileImage}
                    alt={memberName}
                    onClick={(e) => {
                      e.stopPropagation();
                      openImagePreview(target.profileImage, memberName);
                    }}
                    className="w-10 h-10 rounded-full object-cover cursor-pointer hover:ring-2 hover:ring-emerald-400 transition flex-shrink-0"
                    title="Click to view full photo"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-600 flex-shrink-0">
                    {memberName ? memberName.charAt(0).toUpperCase() : '?'}
                  </div>
                )}
                <div>
                  <p className="font-bold text-slate-800 text-sm">{memberName}</p>
                  <p className="text-[10px] text-slate-400">Cafeteria Member</p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                Cafeteria Balance
              </span>
            </div>
            <div className="flex justify-between items-center mt-2 pt-2 border-t border-slate-200/70">
              <span className="text-xs text-slate-500 font-semibold">Total Pending Amount:</span>
              <span className="text-sm font-black text-rose-600">₹{currentBalance.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-bold text-slate-700">Received Amount (₹)</label>
              {currentBalance > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount(String(currentBalance))}
                  className="text-[10px] text-emerald-600 hover:text-emerald-700 font-bold hover:underline"
                >
                  Pay Full
                </button>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
              <input
                type="number"
                min="0.01"
                step="any"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="0"
                required
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
              />
            </div>
          </div>

          <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-2.5 text-xs space-y-1">
            <div className="flex justify-between items-center text-slate-600">
              <span>Total Pending Amount:</span>
              <span className="font-bold text-slate-800">₹{currentBalance.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Received Amount:</span>
              <span className="font-bold text-emerald-700">₹{numAmount.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Remaining Pending Amount:</span>
              <span className={`font-bold ${newRemaining === 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {newRemaining === 0 ? '₹0 (All Cleared ✅)' : `₹${newRemaining.toLocaleString('en-IN')}`}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600 pt-1 border-t border-emerald-100">
              <span>Extra Amount / Advance Balance:</span>
              <span className={`font-bold ${extraAdvance > 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                {extraAdvance > 0 ? `+ ₹${extraAdvance.toLocaleString('en-IN')}` : '₹0'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={e => setPaymentMode(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
              >
                <option value="Cash">Cash</option>
                <option value="GPay">GPay (UPI)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Payment Date</label>
              <input
                type="date"
                value={paymentDate}
                onChange={e => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
              />
            </div>
          </div>

          {errMsg && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg p-2 font-medium">
              {errMsg}
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || numAmount <= 0}
              className="flex-1 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition disabled:opacity-40 flex items-center justify-center gap-1 shadow-sm"
            >
              {loading ? 'Saving...' : 'Save Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ── Edit Record Modal
const EditRecordModal = ({ record, stockItems, onSaved, onClose }) => {
  const isAdminRec = record.transactionType === 'admin' || record.paymentStatus === 'Admin';
  const initialItems = (Array.isArray(record.items) && record.items.length > 0)
    ? record.items.map(it => {
        const id = String(it.itemId?._id || it.itemId || '');
        const origQty = Number(it.quantity || 1);
        const unitPrice = origQty > 0 ? round2((it.amount || 0) / origQty) : 0;
        return { itemId: id, itemName: it.itemName, quantity: String(origQty), origQty, unitPrice };
      })
    : (record.item
      ? [{
          itemId: String(record.item?._id || record.item),
          itemName: record.itemName || record.item?.itemName || 'Item',
          quantity: String(record.quantity || 1),
          origQty: Number(record.quantity || 1),
          unitPrice: (record.quantity || 1) > 0 ? round2((record.itemAmount ?? record.totalAmount ?? 0) / Number(record.quantity || 1)) : 0,
        }]
      : []);

  const [editedItems, setEditedItems] = useState(initialItems);
  const [additionalPayment, setAdditionalPayment] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [paymentDate, setPaymentDate] = useState(getTodayLocalStr);
  const [loading, setLoading] = useState(false);
  const savingEditRef = useRef(false);
  const reqIdRef = useRef(makeReqId(`edit_${record._id}`));

  const total = isAdminRec ? 0 : round2(editedItems.reduce((s, it) => s + round2((Number(it.quantity) || 0) * it.unitPrice), 0));
  const currentPaid = round2(record.paidAmount || 0);
  const addedNum = round2(Number(additionalPayment || 0));
  const newPaid = round2(currentPaid + addedNum);
  const newRemaining = round2(Math.max(0, total - newPaid));
  const newExtra = round2(Math.max(0, newPaid - total));

  const itemsChanged = editedItems.some(it => Number(it.quantity) !== it.origQty);

  const handleUpdate = async () => {
    if (savingEditRef.current || loading) return;
    if (itemsChanged) {
      for (const it of editedItems) {
        const q = Number(it.quantity);
        if (!q || Number.isNaN(q) || q <= 0) {
          return toast.error(`Enter a valid quantity (> 0) for ${it.itemName}`);
        }
        const stockDoc = stockItems.find(s => String(s._id) === String(it.itemId));
        const delta = q - it.origQty;
        if (stockDoc && delta > stockDoc.quantity) {
          return toast.error(`Only ${stockDoc.quantity + it.origQty} ${stockDoc.unit || 'units'} of ${it.itemName} available`);
        }
      }
    }
    if (!isAdminRec && addedNum < 0) return toast.error('Payment amount cannot be negative');
    if (!isAdminRec && addedNum > 0 && !paymentMode) return toast.error('Select a payment mode');
    if (!itemsChanged && (isAdminRec || addedNum <= 0)) {
      return toast.error('No changes to save');
    }

    const todayLocalStr = getTodayLocalStr();
    const payDatePayload = paymentDate === todayLocalStr ? new Date().toISOString() : paymentDate;

    savingEditRef.current = true;
    setLoading(true);
    try {
      const payload = {
        clientRequestId: reqIdRef.current,
        ...(itemsChanged ? { items: editedItems.map(it => ({ itemId: it.itemId, quantity: Number(it.quantity) })) } : {}),
        ...(!isAdminRec && addedNum > 0 ? { additionalPayment: addedNum, paymentMode, paymentDate: payDatePayload } : {}),
      };
      await CustomBaseUrl.put(`/cafeteria/transactions/${record._id}`, payload);
      reqIdRef.current = makeReqId(`edit_${record._id}`);
      toast.success('Transaction updated successfully');
      await onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update transaction');
    } finally {
      savingEditRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4 py-6 overflow-y-auto" onClick={onClose}>
      <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 shadow-2xl my-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold">{isAdminRec ? 'Edit Consumption Record' : 'Edit / Add Payment'}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
        </div>
        <div className="space-y-4">
          <div>
            <p className="text-sm font-semibold text-slate-800">{isAdminRec ? 'Admin Self Consumption' : record.memberName}</p>
            <p className="text-xs text-slate-400">{fmtDate(record.transactionDate)} · {fmtTime(record.transactionDate)} · #{String(record._id).slice(-6).toUpperCase()}</p>
          </div>

          {editedItems.length > 0 && (
            <div className="space-y-2 bg-slate-50 p-3 rounded-2xl border border-slate-100">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Items & Quantities</p>
              {editedItems.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-slate-100">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800 truncate">{it.itemName}</p>
                    {!isAdminRec && <p className="text-[11px] text-slate-400">{rupee(it.unitPrice)} / unit</p>}
                  </div>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={it.quantity}
                    onChange={e => setEditedItems(prev => prev.map((row, rIdx) => rIdx === idx ? { ...row, quantity: e.target.value } : row))}
                    className="w-20 rounded-xl border border-slate-200 px-2.5 py-1.5 text-sm font-bold text-slate-800 text-center outline-none focus:border-slate-400"
                  />
                  {!isAdminRec && (
                    <span className="text-sm font-bold text-slate-700 w-16 text-right">{rupee((Number(it.quantity) || 0) * it.unitPrice)}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {!isAdminRec && (
            <>
              <div className="bg-slate-50 p-3 rounded-2xl flex flex-col gap-1 text-sm text-slate-600">
                <div className="flex justify-between"><span>Total Bill:</span> <span className="font-bold text-slate-800">{rupee(total)}</span></div>
                <div className="flex justify-between"><span>Paid from Previous Balance:</span> <span>{rupee(record.previousBalanceUsed || 0)}</span></div>
                <div className="flex justify-between"><span>Direct Cash/GPay Paid:</span> <span>{rupee(record.newPaymentAmount !== undefined ? record.newPaymentAmount : Math.max(0, currentPaid - (record.previousBalanceUsed || 0)))}</span></div>
                {(record.settledByLater || 0) > 0 && (
                  <div className="flex justify-between"><span>Settled by Later Payment:</span> <span>{rupee(record.settledByLater)}</span></div>
                )}
                <div className="flex justify-between font-bold text-slate-900 mt-1 pt-1 border-t border-slate-200"><span>Total Covered:</span> <span>{rupee(currentPaid)}</span></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Additional Payment (₹)</label>
                  <input type="number" min="0" step="any" value={additionalPayment} onChange={e => setAdditionalPayment(e.target.value)} className="w-full rounded-2xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-300" placeholder="0" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Payment Date</label>
                  <input type="date" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} className="w-full rounded-2xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-300" />
                </div>
              </div>
              {addedNum > 0 && (
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Payment Mode</label>
                  <select value={paymentMode} onChange={e => setPaymentMode(e.target.value)} className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-slate-300">
                    <option value="Cash">Cash</option>
                    <option value="GPay">GPay</option>
                  </select>
                </div>
              )}
              <div className="bg-emerald-50 p-3 rounded-2xl flex flex-col gap-1 text-sm text-slate-600 border border-emerald-100">
                <div className="flex justify-between">
                  <span>New Remaining:</span>
                  <span className="font-bold text-rose-600">{newRemaining > 0 ? rupee(newRemaining) : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span>New Extra/Credit:</span>
                  <span className="font-bold text-emerald-600">{newExtra > 0 ? `+ ${rupee(newExtra)}` : '—'}</span>
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 mt-2">
            <button type="button" onClick={onClose} className="rounded-2xl border border-slate-200 px-4 py-2 text-sm text-slate-700">Cancel</button>
            <button type="button" onClick={handleUpdate} disabled={loading} className="rounded-2xl bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">{loading ? 'Saving...' : 'Save Changes'}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function Cafeteria() {

  const [transactions, setTransactions] = useState([]);
  const [txLoading, setTxLoading] = useState(true);
  const [cafeteriaPayments, setCafeteriaPayments] = useState([]);
  const [members, setMembers] = useState([]);
  const [activeTab, setActiveTab] = useState('All');
  const [page, setPage] = useState(1);
  const [recordLoading, setRecordLoading] = useState(false);
  const savingTxRef = useRef(false);
  const [isSelfMode, setIsSelfMode] = useState(false);
  const [formError, setFormError] = useState('');
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showStockModal, setShowStockModal] = useState(false);
  const [stockItems, setStockItems] = useState([]);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockDefaultThreshold, setStockDefaultThreshold] = useState(5);
  const [editingStock, setEditingStock] = useState(null);
  const [recordForm, setRecordForm] = useState(EMPTY_RECORD_FORM);
  const [memberBalance, setMemberBalance] = useState(0);
  const [period, setPeriod] = useState('today');
  const [custStart, setCustStart] = useState('');
  const [custEnd, setCustEnd] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [billItems, setBillItems] = useState([]);
  const [showMemberDropdown, setShowMemberDropdown] = useState(false);
  const [showItemDropdown, setShowItemDropdown] = useState(false);
  const [selectedHistoryMember, setSelectedHistoryMember] = useState(null);
  const [selectedHistoryStock, setSelectedHistoryStock] = useState(null);
  const [stockSearch, setStockSearch] = useState('');
  const [editingRecord, setEditingRecord] = useState(null);
  const [quickUpdateCafeteriaTarget, setQuickUpdateCafeteriaTarget] = useState(null);
  const { openImagePreview } = useImagePreview();
  const txReqIdRef = useRef(makeReqId('tx'));

  const [globalTxDate, setGlobalTxDate] = useState(getTodayLocalStr);

  const selectedItem = stockItems.find((item) => item._id === recordForm.itemId);
  const selectedMember = members.find((member) => member._id === recordForm.memberId);

  // Calculate bill total and FIFO-accurate status preview
  const currentBillTotal = round2(billItems.reduce((sum, item) => sum + item.amount, 0));
  const paidAmount = round2(Number(recordForm.paidAmount || 0));
  const resultingBalance = round2(memberBalance + paidAmount - currentBillTotal);
  const priorDue = memberBalance < 0 ? round2(-memberBalance) : 0;
  const creditAvail = memberBalance > 0 ? round2(memberBalance) : 0;
  const cashAfterPrior = round2(Math.max(0, paidAmount - priorDue));
  const previewCovered = round2(creditAvail + cashAfterPrior);
  const previewStatus = previewCovered >= currentBillTotal
    ? (resultingBalance > 0.009 ? 'Extra Amount' : 'Paid')
    : (previewCovered > 0 ? 'Partially Paid' : 'Unpaid');

  const resetRecordModalState = () => {
    setRecordForm(EMPTY_RECORD_FORM);
    setMemberBalance(0);
    setMemberSearch('');
    setItemSearch('');
    setBillItems([]);
    setIsSelfMode(false);
    setFormError('');
    setShowMemberDropdown(false);
    setShowItemDropdown(false);
    txReqIdRef.current = makeReqId('tx');
  };

  const openRecordModal = () => {
    resetRecordModalState();
    setShowRecordModal(true);
  };

  const closeRecordModal = () => {
    setShowRecordModal(false);
    resetRecordModalState();
  };





  const filteredMembers = members.filter((member) => {
    const term = (memberSearch || '').trim().toLowerCase();
    if (!term) return false;
    return member.name?.toLowerCase().includes(term) || member.phone?.includes(term);
  }).slice(0, 8);

  const filteredItems = (stockItems || []).filter((item) => {
    const term = (itemSearch || '').trim().toLowerCase();
    if (!term) return true;
    return item.itemName?.toLowerCase().includes(term);
  });



  useEffect(() => {
    // ensure current stock is available for Add Record dropdown
    fetchStockItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchStockItems = async () => {
    setStockLoading(true);
    try {
      const res = await CustomBaseUrl.get('/cafeteria/stock');
      setStockItems(res.data?.data || []);
    } catch {
      toast.error('Failed to load stock items');
    } finally { setStockLoading(false); }
  };

  const fetchTransactions = async () => {
    setTxLoading(true);
    try {
      const res = await CustomBaseUrl.get(`/cafeteria/transactions`);
      const list = (res.data?.data || []).slice().sort(sortNewestFirst);
      setTransactions(list);
      setCafeteriaPayments(res.data?.payments || []);
    } catch (err) {
      console.error('Failed to load cafeteria transactions:', err);
    } finally {
      setTxLoading(false);
    }
  };

  const handleDeleteStock = async (id) => {
    if (!window.confirm('Are you sure you want to delete this stock item?')) return;
    try {
      await CustomBaseUrl.delete(`/cafeteria/stock/${id}`);
      toast.success('Stock item deleted');
      fetchStockItems();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to delete stock item');
    }
  };

  const handleDeleteTransaction = async (id) => {
    if (!window.confirm('Are you sure you want to delete this transaction? Stock will be refunded.')) return;
    try {
      await CustomBaseUrl.delete(`/cafeteria/transactions/${id}`);
      toast.success('Transaction deleted');
      await Promise.all([fetchTransactions(), fetchStockItems(), fetchMemberBalance(recordForm.memberId)]);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to delete transaction');
    }
  };



  const fetchMembers = async () => {
    try {
      const res = await CustomBaseUrl.get('/fetch');
      const active = (res.data?.data || []).filter((member) => {
        if (member?.isOnHold || member?.status === 'hold') return false;
        if (!member?.endDate) return false;
        const diff = Math.ceil((new Date(member.endDate) - new Date()) / (1000 * 60 * 60 * 24));
        return member.status !== 'blocked' && diff > 0;
      });
      setMembers(active);
    } catch {
      toast.error('Failed to load members');
    }
  };

  const fetchMemberBalance = async (memberId) => {
    if (!memberId) {
      setMemberBalance(0);
      return;
    }
    try {
      const res = await CustomBaseUrl.get(`/cafeteria/member-balance/${memberId}`);
      setMemberBalance(res.data?.balance || 0);
    } catch {
      toast.error('Failed to load member balance');
    }
  };

  useEffect(() => {
    fetchMemberBalance(recordForm.memberId);
  }, [recordForm.memberId]);

  useEffect(() => {
    fetchMembers();
    fetchTransactions();
  }, []);

  const range = periodRange(period, custStart, custEnd);
  const txInRange = transactions.filter((tx) => inRange(tx.transactionDate, range)).sort(sortNewestFirst);

  const visibleTransactions = txInRange.filter((tx) => {
    const term = searchTerm.trim().toLowerCase();

    // Status tab filter
    const isAdmin = tx.transactionType === 'admin' || tx.paymentStatus === 'Admin';
    if (activeTab === 'Admin') {
      if (!isAdmin) return false;
    } else {
      if (isAdmin) return false;
      if (activeTab !== 'All') {
        if (activeTab === 'Extra' && (tx.extraAmount || 0) <= 0) return false;
        if (activeTab !== 'Extra' && tx.paymentStatus !== activeTab) return false;
      }
    }

    if (!term) return true;
    const itemNames = (tx.items || []).map(i => (i.itemName || '').toLowerCase()).join(' ');
    const shortId = String(tx._id || '').slice(-6).toLowerCase();
    return (tx.memberName || '').toLowerCase().includes(term)
      || (tx.itemName || '').toLowerCase().includes(term)
      || itemNames.includes(term)
      || shortId.includes(term)
      || (tx.paymentStatus || '').toLowerCase().includes(term);
  });

  const memberBalanceMap = {};
  transactions.forEach(tx => {
    if (tx.transactionType === 'admin' || tx.paymentStatus === 'Admin') return;
    const memId = tx.member?._id || tx.member;
    if (!memId) return;
    const memDoc = members.find(m => String(m._id) === String(memId));
    const pImg = tx.member?.images?.profileImage || memDoc?.images?.profileImage || null;
    const pPhone = tx.member?.phone || memDoc?.phone || '';
    if (!memberBalanceMap[memId]) {
      memberBalanceMap[memId] = {
        memberId: memId,
        memberName: tx.memberName || tx.member?.name || memDoc?.name || 'Unknown',
        memberPhone: pPhone,
        profileImage: pImg,
        balance: 0,
        unpaidBalance: 0,
        extraBalance: 0,
        history: []
      };
    } else {
      if (!memberBalanceMap[memId].profileImage && pImg) {
        memberBalanceMap[memId].profileImage = pImg;
      }
      if (!memberBalanceMap[memId].memberPhone && pPhone) {
        memberBalanceMap[memId].memberPhone = pPhone;
      }
    }
    memberBalanceMap[memId].balance = round2(
      memberBalanceMap[memId].balance + (tx.paidAmount || 0) - (tx.previousBalanceUsed || 0) - (tx.totalAmount || 0)
    );
    if (Math.abs(memberBalanceMap[memId].balance) < 0.01) {
      memberBalanceMap[memId].balance = 0;
    }
    memberBalanceMap[memId].unpaidBalance = memberBalanceMap[memId].balance < -0.009 ? round2(-memberBalanceMap[memId].balance) : 0;
    memberBalanceMap[memId].extraBalance = memberBalanceMap[memId].balance > 0.009 ? round2(memberBalanceMap[memId].balance) : 0;
    memberBalanceMap[memId].history.push(tx);
  });

  Object.values(memberBalanceMap).forEach(m => {
    m.history.sort(sortNewestFirst);
  });

  const activeHistoryMember = selectedHistoryMember
    ? (memberBalanceMap[selectedHistoryMember.memberId] || null)
    : null;

  const unpaidMembers = Object.values(memberBalanceMap).filter(m => m.unpaidBalance > 0);
  const extraMembers = Object.values(memberBalanceMap).filter(m => m.extraBalance > 0);

  const termLower = searchTerm.trim().toLowerCase();
  const visibleUnpaid = unpaidMembers.filter(m => !termLower || m.memberName.toLowerCase().includes(termLower));
  const visibleExtra = extraMembers.filter(m => !termLower || m.memberName.toLowerCase().includes(termLower));




  const refreshData = async () => {
    await fetchTransactions();
  };



  const handleAddBillItem = () => {
    if (!recordForm.itemId) return toast.error('Select an item');
    const qty = Number(recordForm.quantity);
    if (!qty || Number.isNaN(qty) || qty <= 0) return toast.error('Enter a valid quantity');

    const alreadyInBill = billItems
      .filter(bi => String(bi.itemId) === String(selectedItem._id))
      .reduce((s, bi) => s + Number(bi.quantity || 0), 0);

    if (selectedItem && (alreadyInBill + qty) > selectedItem.quantity) {
      return toast.error(`Only ${Math.max(0, selectedItem.quantity - alreadyInBill)} more ${selectedItem.unit || 'units'} of ${selectedItem.itemName} available in stock`);
    }

    const itemCost = Number(selectedItem.costPerUnit || 0);
    const amount = round2(itemCost * qty);

    setBillItems(prev => [...prev, {
      itemId: selectedItem._id,
      itemName: selectedItem.itemName,
      quantity: qty,
      amount
    }]);

    // Reset item selection fields
    setRecordForm(prev => ({ ...prev, itemId: '', quantity: '1' }));
    setItemSearch('');
  };

  const saveTransaction = async () => {
    if (savingTxRef.current || recordLoading) return;
    setFormError('');
    if (!isSelfMode && !recordForm.memberId) {
      setFormError('Please select a member');
      return;
    }
    if (billItems.length === 0) {
      setFormError('Please select an item and add it to the bill');
      return;
    }
    if (!isSelfMode && recordForm.paidAmount !== '' && (Number.isNaN(Number(recordForm.paidAmount)) || Number(recordForm.paidAmount) < 0)) {
      setFormError('Please enter a valid amount paid');
      return;
    }

    const todayLocalStr = getTodayLocalStr();
    const txTimestampPayload = globalTxDate === todayLocalStr ? new Date().toISOString() : globalTxDate;

    savingTxRef.current = true;
    setRecordLoading(true);
    try {
      await CustomBaseUrl.post('/cafeteria/transactions', {
        transactionType: isSelfMode ? 'admin' : 'member',
        memberId: isSelfMode ? undefined : recordForm.memberId,
        items: billItems.map(item => ({
          itemId: item.itemId,
          quantity: Number(item.quantity)
        })),
        paidAmount: isSelfMode ? 0 : Number(recordForm.paidAmount || 0),
        paymentMode: isSelfMode ? undefined : recordForm.paymentMode,
        transactionDate: txTimestampPayload,
        clientRequestId: txReqIdRef.current,
      });

      toast.success('Transaction saved successfully');
      closeRecordModal();
      await Promise.all([refreshData(), fetchStockItems()]);
    } catch (err) {
      console.error('Save transaction error:', err?.response || err);
      setFormError(err?.response?.data?.message || err.message || 'Failed to save transaction');
    } finally {
      savingTxRef.current = false;
      setRecordLoading(false);
    }
  };


  const memberTxInRange = txInRange.filter(t => t.transactionType !== 'admin');
  const totalUnpaidAllTime = round2(unpaidMembers.reduce((s, m) => s + (m.unpaidBalance || 0), 0));
  const summary = {
    totalTransactions: txInRange.length,
    paidCount: memberTxInRange.filter(t => t.paymentStatus === "Paid").length,
    partiallyPaidCount: memberTxInRange.filter(t => t.paymentStatus === "Partially Paid").length,
    unpaidCount: memberTxInRange.filter(t => t.paymentStatus === "Unpaid").length,
    totalAmount: round2(memberTxInRange.reduce((sum, t) => sum + (t.totalAmount || 0), 0)),
    totalCollected: round2(
      cafeteriaPayments.filter(p => (p.amount || 0) > 0 && inRange(p.date, range)).reduce((sum, p) => sum + (p.amount || 0), 0)
    ),
    totalPending: period === 'all'
      ? totalUnpaidAllTime
      : round2(memberTxInRange.reduce((sum, t) => sum + Math.max(0, (t.totalAmount || 0) - (t.paidAmount || 0)), 0)),
    totalExtraAmount: round2(extraMembers.reduce((sum, m) => sum + (m.extraBalance || 0), 0)),
  };

  
  // Pagination calculations
  const listToPaginate = (activeTab === 'Unpaid' || activeTab === 'Extra')
    ? (activeTab === 'Unpaid' ? visibleUnpaid : visibleExtra)
    : visibleTransactions;
    
  const totalPages = Math.ceil(listToPaginate.length / PER_PAGE);
  const paginatedList = listToPaginate.slice((page-1)*PER_PAGE, page*PER_PAGE);

  return (
    <div className="min-h-screen bg-slate-300 ">
      <Navbar />
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <Coffee size={22} className="text-amber-600" />
              <h1 className="text-2xl font-bold text-slate-900">Cafeteria</h1>
            </div>
            <p className="text-sm text-slate-500">Food consumption, stock and payment management for admins.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button type="button" onClick={openRecordModal}
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 transition">
              <Plus size={16} /> New Record
            </button>
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50">
              <span className="text-slate-500 whitespace-nowrap">Date:</span>
              <input
                aria-label="Transaction Date"
                type="date"
                value={globalTxDate}
                onChange={e => setGlobalTxDate(e.target.value)}
                className="border-none outline-none bg-transparent cursor-pointer text-slate-900 font-bold"
              />
            </div>
            <button type="button" onClick={async () => { setShowStockModal(true); await fetchStockItems(); }}
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
              <Box size={16} /> Stock Management
            </button>
          </div>
        </div>

        {/* Date Filter Bar */}
        <div className="flex items-center gap-1.5 flex-wrap mb-4">
          <div className="flex gap-4 flex-wrap">
            {PERIODS.map(p => (
              <button key={p.key} onClick={() => { setPage(1); setPeriod(p.key) }}
                className={`py-1.5 text-xs font-semibold transition-all ${
                  period === p.key 
                    ? 'text-slate-900 border-b border-slate-900' 
                    : 'text-slate-500 hover:text-slate-800'
                }`}>
                {p.label}
              </button>
            ))}
          </div>
          {period === 'custom' && (
            <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-3 py-1.5 shadow-sm">
              <Calendar size={12} className="text-slate-400" />
              <input aria-label="Custom Start Date" name="customStart" type="date" value={custStart} onChange={e => setCustStart(e.target.value)}
                className="text-xs text-slate-700 border-none outline-none bg-transparent cursor-pointer" />
              <span className="text-slate-300 text-xs">→</span>
              <input aria-label="Custom End Date" name="customEnd" type="date" value={custEnd} onChange={e => setCustEnd(e.target.value)}
                className="text-xs text-slate-700 border-none outline-none bg-transparent cursor-pointer" />
            </div>
          )}
        </div>

        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-400 mb-3">Total Transactions</p>
            <p className="text-3xl font-black text-slate-900">{summary.totalTransactions}</p>
          </div>
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-400 mb-3">Total Amount</p>
            <p className="text-3xl font-black text-slate-900">{rupee(summary.totalAmount)}</p>
          </div>
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-400 mb-3">Total Collected</p>
            <p className="text-3xl font-black text-emerald-700">{rupee(summary.totalCollected)}</p>
          </div>
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-400 mb-3">Pending Amount</p>
            <p className="text-3xl font-black text-rose-600">{rupee(summary.totalPending)}</p>
          </div>
        </div>

        <div className="mt-6 bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Transaction history</p>
              <h2 className="text-lg font-bold text-slate-900">All cafeteria records</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => { setPage(1); setActiveTab(tab.key) }}
                  className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${activeTab === tab.key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <p className="text-sm text-slate-500">Showing {listToPaginate.length} records</p>
            <div className="relative w-full md:w-[320px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="text" value={searchTerm} placeholder="Search member, item or status…"
                onChange={(e) => { setPage(1); setSearchTerm(e.target.value); }}
                aria-label="Search" name="searchTerm"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-3 text-sm text-slate-800 outline-none focus:border-slate-300 focus:ring-2 focus:ring-slate-200"
              />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            {txLoading ? (
              <WfcSectionLoader label="Loading cafeteria records…" className="py-12" />
            ) : activeTab === 'Unpaid' || activeTab === 'Extra' ? (
              <table className="w-full text-sm text-left border-separate border-spacing-y-3 min-w-[600px]">
                <thead>
                  <tr className="text-[11px] uppercase tracking-[0.24em] text-slate-400">
                    <th className="pb-3 pr-3 pl-3">Member Name</th>
                    <th className="pb-3 pr-3 text-right">{activeTab === 'Unpaid' ? 'Remaining Balance' : 'Extra/Credit Balance'}</th>
                    <th className="pb-3 pr-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(activeTab === 'Unpaid' ? visibleUnpaid : visibleExtra).length === 0 ? (
                    <tr><td colSpan="3" className="py-12 text-center text-slate-400">No members found for this filter.</td></tr>
                  ) : paginatedList.map((m) => (
                    <tr key={m.memberId} className="bg-slate-50 cursor-pointer hover:bg-slate-100 transition shadow-sm" onClick={() => setSelectedHistoryMember(m)}>
                      <td className="py-4 pr-3 pl-4 rounded-l-2xl font-semibold text-slate-900">
                        <div className="flex items-center gap-3">
                          {m.profileImage ? (
                            <img
                              src={m.profileImage}
                              alt={m.memberName}
                              onClick={(e) => {
                                e.stopPropagation();
                                openImagePreview(m.profileImage, m.memberName);
                              }}
                              className="w-9 h-9 rounded-full object-cover flex-shrink-0 cursor-pointer hover:ring-2 hover:ring-emerald-400 transition"
                              title="Click to view full photo"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-600 flex-shrink-0">
                              {m.memberName ? m.memberName.charAt(0).toUpperCase() : '?'}
                            </div>
                          )}
                          <span className="font-semibold text-slate-900">{m.memberName}</span>
                        </div>
                      </td>
                      <td className={`py-4 pr-3 text-right font-black ${activeTab === 'Unpaid' ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {activeTab === 'Unpaid' ? `- ${rupee(m.unpaidBalance)}` : `+ ${rupee(m.extraBalance)}`}
                      </td>
                      <td className="py-4 pr-4 rounded-r-2xl text-right">
                        <div className="flex items-center justify-end gap-2" onClick={e => e.stopPropagation()}>
                          {activeTab === 'Unpaid' && m.unpaidBalance > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  const phone = formatPhoneNumber(m.memberPhone);
                                  if (!phone) {
                                    toast.error('Registered mobile number is not available for this member');
                                    return;
                                  }
                                  const msg = getCafeteriaUnpaidReminderMessage(m.memberName, m.unpaidBalance);
                                  if (msg) handleWhatsAppClick(m.memberPhone, msg);
                                }}
                                title="Send WhatsApp Reminder"
                                className="p-2 text-green-700 hover:text-green-800 bg-green-50 hover:bg-green-100 border border-green-200 rounded-xl shadow-sm transition flex items-center justify-center cursor-pointer"
                              >
                                <MessageCircle size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setQuickUpdateCafeteriaTarget(m)}
                                title="Update Payment"
                                className="p-2 text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl shadow-sm transition flex items-center justify-center cursor-pointer"
                              >
                                <Wallet size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-sm text-left min-w-[700px] border-separate border-spacing-y-3">
                <thead>
                  <tr className="text-[11px] uppercase tracking-[0.24em] text-slate-400">
                    <th className="pb-3 pr-3 pl-3">Member</th>
                    <th className="pb-3 pr-3">Date</th>
                    <th className="pb-3 pr-3">Item</th>
                    <th className="pb-3 pr-3">Qty</th>
                    {activeTab !== 'Admin' && (
                      <>
                        <th className="pb-3 pr-3">Total</th>
                        <th className="pb-3 pr-3">Paid</th>
                        <th className="pb-3 pr-3">Remaining</th>
                        <th className="pb-3 pr-3">Extra</th>
                        <th className="pb-3 pr-3">Status</th>
                        <th className="pb-3 pr-3">Mode</th>
                      </>
                    )}
                    <th className="pb-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTransactions.length === 0 ? (
                    <tr><td colSpan="11" className="py-12 text-center text-slate-400">No transactions found for this filter.</td></tr>
                  ) : paginatedList.map((tx) => {
                    const remaining = round2(Math.max(0, (tx.totalAmount || 0) - (tx.paidAmount || 0)));
                    const extra = round2(tx.extraAmount !== undefined ? tx.extraAmount : Math.max(0, (tx.paidAmount || 0) - (tx.totalAmount || 0)));
                    const isAdmin = tx.transactionType === 'admin' || tx.paymentStatus === 'Admin';
                    const statusBadgeClass = isAdmin
                      ? 'bg-indigo-100 text-indigo-700'
                      : tx.paymentStatus === 'Paid'
                      ? 'bg-emerald-100 text-emerald-700'
                      : tx.paymentStatus === 'Partially Paid'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-rose-100 text-rose-700';
                    const directPaid = tx.newPaymentAmount !== undefined ? tx.newPaymentAmount : Math.max(0, (tx.paidAmount || 0) - (tx.previousBalanceUsed || 0));
                    return (
                    <tr key={tx._id} className="bg-slate-50">
                      <td className="py-3 pr-3 pl-3 rounded-l-2xl font-semibold text-slate-800 align-top">
                        {isAdmin ? (
                          <span className="text-slate-400 italic">Self Consumption</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            {tx.member?.images?.profileImage ? (
                              <img
                                src={tx.member.images.profileImage}
                                alt={tx.memberName}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openImagePreview(tx.member.images.profileImage, tx.memberName);
                                }}
                                className="w-8 h-8 rounded-full object-cover cursor-pointer hover:ring-2 hover:ring-emerald-400 transition"
                                title="Click to view full photo"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-500">
                                {tx.memberName ? tx.memberName.charAt(0).toUpperCase() : '?'}
                              </div>
                            )}
                            <span>{tx.memberName}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-slate-500 align-top whitespace-nowrap">
                        <div>{fmtDate(tx.transactionDate)}</div>
                        <div className="text-[10px] text-slate-400">{fmtTime(tx.transactionDate)} · #{String(tx._id).slice(-6).toUpperCase()}</div>
                      </td>
                      <td className="py-3 pr-3 text-slate-600 align-top">
                        {tx.items && tx.items.length > 0 
                          ? tx.items.map((i, idx) => <div key={idx} className="whitespace-nowrap">{i.itemName}</div>)
                          : tx.itemName}
                      </td>
                      <td className="py-3 pr-3 text-slate-600 align-top">
                        {tx.items && tx.items.length > 0 
                          ? tx.items.map((i, idx) => <div key={idx} className="whitespace-nowrap">{i.quantity}</div>)
                          : tx.quantity}
                      </td>
                      {activeTab !== 'Admin' && (
                        <>
                          <td className="py-3 pr-3 text-slate-600 align-top">{isAdmin ? '—' : (tx.totalAmount === 0 ? '—' : rupee(tx.totalAmount))}</td>
                          <td className={`py-3 pr-3 font-semibold align-top ${tx.paidAmount > 0 ? 'text-emerald-600' : 'text-slate-600'}`}>
                            {isAdmin ? '—' : (tx.paidAmount === 0 ? '—' : rupee(tx.paidAmount))}
                            {!isAdmin && tx.previousBalanceUsed > 0 && (
                              <span className="block text-[10px] text-emerald-600 font-semibold mt-0.5 whitespace-nowrap">
                                ({rupee(tx.previousBalanceUsed)} from balance)
                              </span>
                            )}
                            {!isAdmin && (tx.appliedToPriorDues || 0) > 0 && (
                              <span className="block text-[10px] text-slate-500 font-medium mt-0.5 whitespace-nowrap">
                                ({rupee(tx.newPaymentAmount)} paid · {rupee(tx.appliedToPriorDues)} cleared dues)
                              </span>
                            )}
                            {!isAdmin && (tx.settledByLater || 0) > 0 && (
                              <span className="block text-[10px] text-slate-500 font-medium mt-0.5 whitespace-nowrap">
                                ({rupee(tx.settledByLater)} settled later)
                              </span>
                            )}
                          </td>
                          <td className={`py-3 pr-3 align-top ${remaining > 0 ? 'text-rose-600 font-semibold' : 'text-slate-600'}`}>{isAdmin ? '—' : (remaining === 0 ? '—' : rupee(remaining))}</td>
                          <td className={`py-3 pr-3 align-top ${extra > 0 ? 'text-amber-500 font-semibold' : 'text-slate-600'}`}>{isAdmin ? '—' : (extra === 0 ? '—' : rupee(extra))}</td>
                          <td className="py-3 pr-3 align-top">
                            <span className={`inline-flex rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap ${statusBadgeClass}`}>{isAdmin ? 'Admin / Self' : tx.paymentStatus}</span>
                          </td>
                          <td className="py-3 pr-3 text-slate-500 align-top">{isAdmin || (!(directPaid > 0) && !((tx.settledByLater || 0) > 0)) ? '—' : (tx.paymentMode || '—')}</td>
                        </>
                      )}
                      <td className="py-3 rounded-r-2xl align-top">
                        <button type="button" onClick={() => setEditingRecord(tx)} className="text-slate-400 hover:text-slate-900 transition p-1 mr-1 cursor-pointer" title={isAdmin ? "Edit Quantity" : "Edit / Add Payment"}><Edit size={16}/></button>
                        <button type="button" onClick={() => handleDeleteTransaction(tx._id)} className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer" title="Delete"><Trash2 size={16}/></button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            <Pagination page={page} totalPages={totalPages} filtered={listToPaginate.length} onPage={setPage} />
          </div>
        </div>
      </div>

      {showStockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6">
          <div className="w-full max-w-4xl rounded-3xl bg-white border border-slate-200 p-6 shadow-2xl max-h-[90vh] overflow-auto">
            <div className="flex items-start justify-between gap-3 mb-5">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Stock Management</h2>
                <p className="text-sm text-slate-500">View, refill and add stock items. All changes are saved to the database.</p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="defaultStockThreshold" className="text-sm text-slate-500">Default min stock</label>
                <input id="defaultStockThreshold" name="defaultStockThreshold" type="number" value={stockDefaultThreshold} onChange={e => setStockDefaultThreshold(Number(e.target.value || 0))} className="w-20 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
                <button onClick={() => { setShowStockModal(false); setEditingStock(null); }} className="text-slate-400 hover:text-slate-700"><X size={20} /></button>
              </div>
            </div>

            <div className="space-y-4">
              <div className="pb-4 border-b border-slate-100">
                <p className="text-sm font-semibold mb-2">Add New Stock Item</p>
                <AddStockItemForm defaultThreshold={stockDefaultThreshold} onSaved={async () => { await fetchStockItems(); toast.success('Item added'); }} />
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-semibold">Current Stock Items</p>
                  <div className="flex items-center gap-2">
                    <input aria-label="Search Stock" name="searchStock" placeholder="Search stock item…" value={stockSearch} onChange={(e) => setStockSearch(e.target.value)} className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700" />
                  </div>
                </div>
                {stockLoading ? <WfcSectionLoader label="Loading stock items…" className="py-8" /> : (
                  <div className="grid gap-3">
                    {stockItems.filter(it => !stockSearch.trim() || it.itemName?.toLowerCase().includes(stockSearch.trim().toLowerCase())).length === 0 ? <div className="text-slate-400">No stock items found.</div> : stockItems.filter(it => !stockSearch.trim() || it.itemName?.toLowerCase().includes(stockSearch.trim().toLowerCase())).map(it => {
                      const status = it.quantity <= 0 ? 'Out of Stock' : (it.quantity <= it.lowStockThreshold ? 'Low Stock' : 'Normal');
                      const stockValue = round2((it.quantity || 0) * (it.costPerUnit || 0));
                      return (
                        <div key={it._id} className="rounded-xl border border-slate-100 p-3 flex items-center justify-between">
                          <div>
                            <p className="font-semibold text-slate-900">{it.itemName} <span className="text-xs text-slate-500">· {it.unit}</span></p>
                            <p className="text-sm text-slate-600">Qty: <strong>{it.quantity}</strong> · Min: {it.lowStockThreshold} · Price: {rupee(it.costPerUnit || 0)} · Value: <strong>{rupee(stockValue)}</strong></p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className={`px-2 py-1 rounded-full text-xs ${status === 'Normal' ? 'bg-emerald-100 text-emerald-700' : status === 'Low Stock' ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'}`}>{status}</span>
                            <button onClick={() => setSelectedHistoryStock(it)} className="text-sm px-3 py-2 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 transition">History</button>
                            <button onClick={() => setEditingStock(it)} className="text-sm px-3 py-2 bg-slate-900 text-white rounded-xl">Refill Stock</button>
                            <button onClick={() => handleDeleteStock(it._id)} className="text-sm px-3 py-2 bg-rose-100 text-rose-700 rounded-xl hover:bg-rose-200 transition"><Trash2 size={16}/></button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {editingStock && (
        <ModifyStockModal
          stock={editingStock}
          onSaved={async () => {
            setEditingStock(null);
            await fetchStockItems();
          }}
          onClose={() => setEditingStock(null)}
        />
      )}

      {selectedHistoryStock && (
        <StockHistoryModal stock={selectedHistoryStock} onClose={() => setSelectedHistoryStock(null)} />
      )}

      {showRecordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6 sm:p-6 overflow-y-auto">
          <div className="relative w-full max-w-4xl rounded-3xl bg-white border border-slate-200 shadow-2xl my-auto flex flex-col md:flex-row max-h-[90vh]">
            {/* LEFT COLUMN */}
            <div className="w-full md:w-1/2 flex flex-col border-b md:border-b-0 md:border-r border-slate-100 p-6 overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-slate-900">New Cafeteria Record</h2>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer bg-slate-100 px-3 py-1.5 rounded-full hover:bg-slate-200 transition">
                    <input type="checkbox" checked={isSelfMode} onChange={(e) => {setIsSelfMode(e.target.checked); setFormError('');}} className="w-4 h-4 rounded text-slate-900 focus:ring-slate-900" />
                    <span className="text-sm font-bold text-slate-700">Self Mode</span>
                  </label>
                  <button type="button" onClick={closeRecordModal} className="md:hidden text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-full p-2 transition">
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="space-y-5">
                {!isSelfMode && (
                <div className="relative">
                  <label htmlFor="memberSearch" className="text-sm font-semibold text-slate-700">Select Member</label>
                  <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <Search size={16} className="text-slate-400" />
                    <input id="memberSearch" name="memberSearch" type="text" value={memberSearch || ''}
                      onFocus={() => setShowMemberDropdown(true)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMemberSearch(val);
                        setShowMemberDropdown(true);
                        if (recordForm.memberId && selectedMember?.name !== val) {
                          setRecordForm((prev) => ({ ...prev, memberId: '' }));
                          setMemberBalance(0);
                        }
                      }}
                      onBlur={() => setTimeout(() => setShowMemberDropdown(false), 200)}
                      placeholder="Search member..." className="w-full bg-transparent text-sm text-slate-900 outline-none" />
                  </div>
                  {showMemberDropdown && filteredMembers.length > 0 && (
                    <div className="absolute top-full left-0 right-0 z-40 mt-1 max-h-48 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
                      {filteredMembers.map((member) => (
                        <button type="button" key={member._id} onMouseDown={(e) => { e.preventDefault(); setRecordForm((prev) => ({ ...prev, memberId: member._id })); setMemberSearch(member.name); setShowMemberDropdown(false); }}
                          className="w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-100 flex items-center gap-3">
                          {member.images?.profileImage ? <img src={member.images.profileImage} alt={member.name} className="w-8 h-8 rounded-full object-cover" /> : <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-500">{member.name.charAt(0).toUpperCase()}</div>}
                          <div className="font-semibold">{member.name}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                )}

                <div className="flex gap-2 items-start">
                  <div className="relative flex-1">
                    <label htmlFor="itemSearch" className="text-sm font-semibold text-slate-700">Select Item</label>
                    <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                      <Filter size={16} className="text-slate-400" />
                      <input id="itemSearch" name="itemSearch" type="text" value={itemSearch || ''}
                        onFocus={() => setShowItemDropdown(true)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setItemSearch(val);
                          setShowItemDropdown(true);
                          if (recordForm.itemId && selectedItem?.itemName !== val) {
                            setRecordForm((prev) => ({ ...prev, itemId: '' }));
                          }
                        }}
                        onBlur={() => setTimeout(() => setShowItemDropdown(false), 200)}
                        placeholder="Search item..." className="w-full bg-transparent text-sm text-slate-900 outline-none" />
                    </div>
                    {showItemDropdown && filteredItems.length > 0 && (
                      <div className="absolute top-full left-0 right-0 z-40 mt-1 max-h-48 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
                        {filteredItems.map((item) => (
                          <button type="button" key={item._id} onMouseDown={(e) => { e.preventDefault(); setRecordForm((prev) => ({ ...prev, itemId: item._id, quantity: '1' })); setItemSearch(item.itemName); setShowItemDropdown(false); }}
                            className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-100">
                            <div className="font-semibold">{item.itemName}</div>
                            <div className="text-xs text-slate-400">₹{item.costPerUnit || 0} · {item.quantity} {item.unit || 'units'} left</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="w-24 relative">
                    <label htmlFor="recordQuantity" className="text-sm font-semibold text-slate-700">Qty</label>
                    <input id="recordQuantity" name="recordQuantity" type="number" min="1" step="any" value={recordForm.quantity} onChange={(e) => setRecordForm((prev) => ({ ...prev, quantity: e.target.value }))}
                      onFocus={(e) => { if (e.target.value === '1') e.target.select(); }}
                      placeholder="1" className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-300 focus:ring-2 focus:ring-slate-200" />
                    {selectedItem && Number(recordForm.quantity || 0) > selectedItem.quantity && (
                      <p className="text-[10px] font-bold text-rose-600 mt-1 absolute whitespace-nowrap">Low Stock — Only {selectedItem.quantity} available</p>
                    )}
                  </div>
                  <button type="button" onClick={handleAddBillItem} className="mt-1.5 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:bg-slate-800 transition-all flex items-center justify-center">
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN */}
            <div className="w-full md:w-1/2 flex flex-col p-6 overflow-y-auto bg-slate-50 rounded-b-3xl md:rounded-r-3xl md:rounded-bl-none">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-900">{isSelfMode ? 'Admin Consumption' : (selectedMember ? selectedMember.name : 'Billing Details')}</h3>
                <button type="button" onClick={closeRecordModal} className="hidden md:block text-slate-400 hover:text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-full p-2 transition">
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto mb-4 border border-slate-200 rounded-2xl bg-white p-3 space-y-2 min-h-[150px]">
                {billItems.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center mt-10">No items added yet</p>
                ) : (
                  billItems.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2 hover:bg-slate-50 rounded-lg border border-transparent hover:border-slate-100">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{item.itemName}</p>
                        <p className="text-xs text-slate-500">Qty: {item.quantity}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-700">{rupee(item.amount)}</span>
                        <button onClick={() => setBillItems(prev => prev.filter((_, i) => i !== idx))} className="text-rose-400 hover:text-rose-600 transition">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {!isSelfMode && selectedMember && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 mb-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Previous Balance</p>
                    <p className={`text-sm font-black ${memberBalance < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {memberBalance < 0 ? `- ${rupee(Math.abs(memberBalance))}` : memberBalance > 0 ? `+ ${rupee(memberBalance)}` : '₹0'}
                    </p>
                  </div>
                </div>
              )}

              <div className="border-t border-slate-200 pt-4 space-y-4">
                {!isSelfMode && (
                  <>
                    <div className="flex items-center justify-between text-base font-bold text-slate-900">
                      <span>Total Payable</span>
                      <span>{rupee(currentBillTotal)}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="paidAmount" className="text-sm font-semibold text-slate-700">Amount Paid</label>
                        <input id="paidAmount" name="paidAmount" type="number" min="0" step="any" value={recordForm.paidAmount} onChange={(e) => setRecordForm((prev) => ({ ...prev, paidAmount: e.target.value }))}
                          placeholder="0" className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-slate-300 focus:ring-2 focus:ring-slate-200" />
                      </div>
                      {billItems.length > 0 && (
                        <div>
                          <span className="text-sm font-semibold text-slate-700">Status</span>
                          <p className={`mt-2 text-sm font-black ${previewStatus === 'Unpaid' ? 'text-rose-600' : previewStatus === 'Partially Paid' ? 'text-amber-600' : 'text-emerald-600'}`}>
                            {previewStatus}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-slate-200 bg-white p-2.5 flex flex-col justify-center">
                        <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">
                          {resultingBalance > 0 ? 'Extra Credit' : resultingBalance < 0 ? 'Remaining Due' : 'Balance'}
                        </span>
                        <span className={`text-sm font-black ${resultingBalance > 0 ? 'text-emerald-600' : resultingBalance < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                          {resultingBalance > 0 ? `+ ${rupee(resultingBalance)}` : resultingBalance < 0 ? `- ${rupee(Math.abs(resultingBalance))}` : '₹0'}
                        </span>
                      </div>
                      {Number(recordForm.paidAmount || 0) > 0 && (
                        <div>
                          <label htmlFor="paymentMode" className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block mb-0.5">Mode</label>
                          <select id="paymentMode" name="paymentMode" value={recordForm.paymentMode} onChange={(e) => setRecordForm((prev) => ({ ...prev, paymentMode: e.target.value }))}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-slate-300 focus:ring-2 focus:ring-slate-200 appearance-none">
                            <option value="Cash">Cash</option>
                            <option value="GPay">GPay</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {formError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl">
                    <p className="text-sm font-semibold text-red-600">{formError}</p>
                  </div>
                )}

                <button type="button" onClick={saveTransaction} disabled={recordLoading}
                  className="w-full mt-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-slate-800 disabled:opacity-50 transition-all flex items-center justify-center gap-2">
                  {recordLoading ? 'Saving...' : (isSelfMode ? 'Save Admin Consumption' : 'Save Transaction')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeHistoryMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6 sm:p-6 overflow-y-auto">
          <div className="relative w-full max-w-4xl rounded-3xl bg-white border border-slate-200 shadow-2xl my-auto flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 rounded-t-3xl bg-slate-50/80 backdrop-blur-sm">
              <div className="flex items-center gap-3">
                {activeHistoryMember.profileImage ? (
                  <img
                    src={activeHistoryMember.profileImage}
                    alt={activeHistoryMember.memberName}
                    onClick={() => openImagePreview(activeHistoryMember.profileImage, activeHistoryMember.memberName)}
                    className="w-11 h-11 rounded-full object-cover cursor-pointer hover:ring-2 hover:ring-emerald-400 transition flex-shrink-0"
                    title="Click to view full photo"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-slate-200 flex items-center justify-center text-sm font-bold text-slate-600 flex-shrink-0">
                    {activeHistoryMember.memberName ? activeHistoryMember.memberName.charAt(0).toUpperCase() : '?'}
                  </div>
                )}
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{activeHistoryMember.memberName}</h2>
                  <p className="text-sm text-slate-500 mt-0.5">Detailed cafeteria transaction history</p>
                </div>
              </div>
              <div className="flex items-center gap-5">
                <div className="text-right">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">
                    {activeHistoryMember.balance > 0 ? 'Advance Balance' : activeHistoryMember.balance < 0 ? 'Pending Balance' : 'Current Balance'}
                  </p>
                  <p className={`text-xl font-black ${activeHistoryMember.balance < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {activeHistoryMember.balance < 0 ? `- ${rupee(Math.abs(activeHistoryMember.balance))}` : activeHistoryMember.balance > 0 ? `+ ${rupee(activeHistoryMember.balance)}` : '₹0'}
                  </p>
                </div>
                {activeHistoryMember.balance < 0 && (
                  <button
                    onClick={() => {
                      setQuickUpdateCafeteriaTarget({
                        memberId: activeHistoryMember.memberId,
                        memberName: activeHistoryMember.memberName,
                        unpaidBalance: Math.abs(activeHistoryMember.balance),
                        profileImage: activeHistoryMember.profileImage,
                      });
                    }}
                    className="p-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition flex items-center justify-center shadow-sm cursor-pointer"
                    title="Update Payment"
                  >
                    <Wallet size={16} />
                  </button>
                )}
                <div className="h-10 w-px bg-slate-200"></div>
                <button onClick={() => setSelectedHistoryMember(null)} className="text-slate-400 hover:text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-full p-2.5 transition">
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-auto">
              <table className="w-full text-sm text-left min-w-[800px] border-separate border-spacing-y-2">
                <thead>
                  <tr className="text-[11px] uppercase tracking-[0.24em] text-slate-400">
                    <th className="pb-2 pr-3 pl-3">Date</th>
                    <th className="pb-2 pr-3">Item</th>
                    <th className="pb-2 pr-3">Qty</th>
                    <th className="pb-2 pr-3">Total Cost</th>
                    <th className="pb-2 pr-3">Paid</th>
                    <th className="pb-2 pr-3">Remaining Due</th>
                    <th className="pb-2 pr-3">Extra Generated</th>
                    <th className="pb-2 pr-3">Status</th>
                    <th className="pb-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {[...activeHistoryMember.history].sort(sortNewestFirst).map((tx) => {
                    const txRemaining = round2(Math.max(0, (tx.totalAmount || 0) - (tx.paidAmount || 0)));
                    const txExtra = round2(tx.extraAmount || 0);
                    const badgeCls = tx.paymentStatus === 'Paid'
                      ? 'bg-emerald-100 text-emerald-700'
                      : tx.paymentStatus === 'Partially Paid'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-rose-100 text-rose-700';
                    return (
                    <tr key={tx._id} className="bg-slate-50">
                      <td className="py-3 pr-3 pl-3 rounded-l-xl text-slate-500 align-top whitespace-nowrap">
                        <div>{fmtDate(tx.transactionDate)}</div>
                        <div className="text-[10px] text-slate-400">{fmtTime(tx.transactionDate)} · #{String(tx._id).slice(-6).toUpperCase()}</div>
                      </td>
                      <td className="py-3 pr-3 font-medium text-slate-700 align-top">
                        {tx.items && tx.items.length > 0 
                          ? tx.items.map((i, idx) => <div key={idx} className="whitespace-nowrap">{i.itemName}</div>)
                          : tx.itemName}
                      </td>
                      <td className="py-3 pr-3 text-slate-600 align-top">
                        {tx.items && tx.items.length > 0 
                          ? tx.items.map((i, idx) => <div key={idx} className="whitespace-nowrap">{i.quantity}</div>)
                          : tx.quantity}
                      </td>
                      <td className="py-3 pr-3 text-slate-600 align-top">{rupee(tx.totalAmount)}</td>
                      <td className="py-3 pr-3 text-emerald-600 font-medium align-top">
                        {rupee(tx.paidAmount)}
                        {(tx.previousBalanceUsed || 0) > 0 && (
                          <span className="block text-[10px] text-emerald-600 font-semibold mt-0.5 whitespace-nowrap">
                            ({rupee(tx.previousBalanceUsed)} from advance)
                          </span>
                        )}
                        {(tx.settledByLater || 0) > 0 && (
                          <span className="block text-[10px] text-slate-500 font-medium mt-0.5 whitespace-nowrap">
                            ({rupee(tx.settledByLater)} settled later)
                          </span>
                        )}
                      </td>
                      <td className={`py-3 pr-3 font-medium align-top ${txRemaining > 0 ? 'text-rose-600' : 'text-slate-600'}`}>
                        {txRemaining > 0 ? `- ${rupee(txRemaining)}` : '₹0'}
                      </td>
                      <td className={`py-3 pr-3 font-medium align-top ${txExtra > 0 ? 'text-emerald-600' : 'text-slate-600'}`}>
                        {txExtra > 0 ? `+ ${rupee(txExtra)}` : '₹0'}
                      </td>
                      <td className="py-3 align-top">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold whitespace-nowrap ${badgeCls}`}>{tx.paymentStatus}</span>
                      </td>
                      <td className="py-3 rounded-r-xl align-top">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingRecord(tx)}
                            className="text-slate-400 hover:text-slate-900 transition p-1 cursor-pointer"
                            title="Edit Record"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTransaction(tx._id)}
                            className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {editingRecord && (
        <EditRecordModal
          record={editingRecord}
          stockItems={stockItems}
          onSaved={async () => {
            setEditingRecord(null);
            await Promise.all([refreshData(), fetchStockItems()]);
          }}
          onClose={() => setEditingRecord(null)}
        />
      )}
      {quickUpdateCafeteriaTarget && (
        <QuickCafeteriaPaymentModal
          target={quickUpdateCafeteriaTarget}
          openImagePreview={openImagePreview}
          onSave={async () => {
            await Promise.all([refreshData(), fetchStockItems()]);
            setSelectedHistoryMember(null);
          }}
          onClose={() => setQuickUpdateCafeteriaTarget(null)}
        />
      )}
    </div>
  );
}
