import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import CustomBaseUrl, { PUBLIC_SERVER_URL } from '../hooks/CustomBaseUrl';
import Navbar from '../components/Navbar';
import { WfcSectionLoader } from '../components/WfcLoader';
import {
  CreditCard, Plus, Search, X, Filter, Mail, CheckCircle,
  AlertCircle, Clock, ChevronLeft, ChevronRight, Download,
  Wallet, TrendingUp, Users, RefreshCw, Send, Check, Edit3, Trash2, Save,
  FileText, Loader, Ban, DollarSign, UserX, ShieldOff, Unlock, FileSpreadsheet, MessageCircle
} from 'lucide-react';

import { calculateDurationFromDates, recalculatePackageName } from '../utils/dateUtils.js';
import { getPaymentPendingWhatsAppMessage, handleWhatsAppClick, formatPhoneNumber } from '../utils/whatsappUtils';
import { useImagePreview } from '../context/ImagePreviewContext';

const GYM_NAME = 'WFC – Wolverine Fitness Club';

// ── Script loader ─────────────────────────────────────────────────────────────
const loadScriptP = (src, globalVar) => new Promise((res, rej) => {
  if (globalVar && window[globalVar]) return res();
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing) {
    const check = setInterval(() => { if (!globalVar || window[globalVar]) { clearInterval(check); res(); } }, 50);
    return;
  }
  const s = document.createElement('script');
  s.src = src; 
  s.onload = () => {
    if (globalVar && !window[globalVar]) {
      const check = setInterval(() => { if (window[globalVar]) { clearInterval(check); res(); } }, 50);
    } else {
      res();
    }
  };
  s.onerror = rej;
  document.head.appendChild(s);
});

// ── Invoice PDF generator — same structure as AddPayment invoice ───────────────
const generatePaymentPDF = async (p) => {
  await loadScriptP('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'jspdf');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = 210, H = 297, pad = 15;
  const isPartly = p.paymentType === 'partly';

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '-';
  const fmtAmt  = (n) => `Rs. ${(n || 0).toLocaleString('en-IN')}`;

  const sdObj = p.startDate ? new Date(p.startDate) : null;
  const edObj = p.endDate   ? new Date(p.endDate)   : null;
  const sdStr = fmtDate(p.startDate);
  const edStr = fmtDate(p.endDate);

  let durationBadge = '';
  let durationLabel = '-';
  if (sdObj && edObj) {
    const months = Math.round((edObj - sdObj) / (1000 * 60 * 60 * 24 * 30.44));
    durationBadge = `${months} MONTH${months !== 1 ? 'S' : ''}`;
    const periodMap = { 1: 'Monthly', 3: 'Quarterly', 6: 'Half-Yearly', 12: 'Yearly' };
    durationLabel = `${months} Month${months !== 1 ? 's' : ''} (${periodMap[months] || 'Membership'})`;
  }

  const C = {
    dark:    [17, 17, 17],
    darkCard:[28, 28, 28],
    gold:    [210, 168, 45],
    white:   [255, 255, 255],
    light:   [248, 249, 250],
    border:  [218, 218, 218],
    textDk:  [20, 20, 20],
    textGy:  [110, 110, 110],
    green:   [46, 160, 67],
    red:     [210, 38, 38],
  };

  // White page background
  doc.setFillColor(...C.white); doc.rect(0, 0, W, H, 'F');

  // ── DARK HEADER ──────────────────────────────────────────────────────────────
  doc.setFillColor(...C.dark); doc.rect(0, 0, W, 43, 'F');

  doc.setFontSize(19); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.white);
  doc.text('WOLVERINE FITNESS CLUB', W / 2, 16, { align: 'center' });

  doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.gold);
  doc.text('YOUR ULTIMATE FITNESS DESTINATION', W / 2, 24, { align: 'center' });

  doc.setFontSize(7); doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.white);
  doc.text('GSTIN: 33BOAPH6375A1ZF', W / 2, 31, { align: 'center' });

  doc.setDrawColor(...C.gold); doc.setLineWidth(0.5);
  doc.line(pad + 28, 36, W - pad - 28, 36);

  doc.setDrawColor(...C.gold); doc.setLineWidth(1.2);
  doc.line(0, 43, W, 43);

  // ── INVOICE INFO ─────────────────────────────────────────────────────────────
  let y = 53;

  doc.setFontSize(15); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.textDk);
  doc.text('INVOICE', pad, y);
  y += 10;

  doc.setFontSize(8.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
  doc.text('Invoice No.', pad, y);
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.gold);
  doc.text(p.invoiceNo || '-', pad + 28, y);
  y += 8;

  doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
  doc.text('Issued On', pad, y);
  doc.setTextColor(...C.textDk);
  doc.text(fmtDate(p.createdAt || new Date()), pad + 28, y);
  y += 10;

  // Paid / Partial badge
  if (!isPartly) {
    doc.setFillColor(...C.green);
    doc.roundedRect(pad, y, 22, 8, 2, 2, 'F');
    doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.white);
    doc.text('PAID', pad + 11, y + 5.5, { align: 'center' });
  } else {
    doc.setFillColor(...C.red);
    doc.roundedRect(pad, y, 26, 8, 2, 2, 'F');
    doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.white);
    doc.text('PARTIAL', pad + 13, y + 5.5, { align: 'center' });
  }
  y += 16;

  // ── TWO COLUMN CARDS ─────────────────────────────────────────────────────────
  const colW = (W - pad * 2 - 5) / 2;
  const rightX = pad + colW + 5;
  const cardH = 52;

  // Left card — BILLED TO
  doc.setFillColor(245, 245, 245);
  doc.roundedRect(pad, y, colW, cardH, 2, 2, 'F');
  doc.setDrawColor(...C.border); doc.setLineWidth(0.3);
  doc.roundedRect(pad, y, colW, cardH, 2, 2, 'S');

  doc.setFontSize(6.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.gold);
  doc.text('BILLED TO', pad + 5, y + 8);

  doc.setFontSize(13); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.textDk);
  doc.text(p.memberName || '-', pad + 5, y + 18);

  doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
  if (p.memberPhone) doc.text(`- ${p.memberPhone}`, pad + 5, y + 27);
  doc.text('- Wolverine Fitness Club', pad + 5, y + 35);
  doc.text('  Member Portal', pad + 5, y + 42);

  // Right card — MEMBERSHIP PERIOD
  doc.setFillColor(...C.darkCard);
  doc.roundedRect(rightX, y, colW, cardH, 2, 2, 'F');

  doc.setFontSize(6.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.gold);
  doc.text('MEMBERSHIP PERIOD', rightX + 5, y + 8);

  doc.setFontSize(7); doc.setFont('helvetica', 'normal'); doc.setTextColor(170, 170, 170);
  doc.text('Start Date', rightX + 5, y + 15);

  doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.white);
  doc.text(sdStr, rightX + 5, y + 24);

  if (durationBadge) {
    const bdgW = 24; const bdgX = rightX + colW - 5 - bdgW;
    doc.setFillColor(...C.gold);
    doc.roundedRect(bdgX, y + 19, bdgW, 7, 2, 2, 'F');
    doc.setFontSize(6); doc.setFont('helvetica', 'bold'); doc.setTextColor(20, 20, 20);
    doc.text(durationBadge, bdgX + bdgW / 2, y + 24, { align: 'center' });
  }

  doc.setFontSize(7); doc.setFont('helvetica', 'normal'); doc.setTextColor(170, 170, 170);
  doc.text('End Date', rightX + 5, y + 33);

  doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.white);
  doc.text(edStr, rightX + 5, y + 42);

  y += cardH + 10;

  // ── DESCRIPTION TABLE ─────────────────────────────────────────────────────────
  const tableW = W - pad * 2;
  const rowH = 10;

  doc.setFillColor(...C.dark); doc.rect(pad, y, tableW, 10, 'F');
  doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.gold);
  doc.text('DESCRIPTION', pad + 5, y + 7);
  doc.text('DETAILS', W - pad - 5, y + 7, { align: 'right' });
  y += 10;

  const paymentMode = p.paymentMode
    ? p.paymentMode.charAt(0).toUpperCase() + p.paymentMode.slice(1)
    : '-';

  const tableRows = [
    ['Membership Package', `${p.package || '-'} Plan`],
    ['Payment Mode', paymentMode],
    ['Duration', durationLabel],
  ];

  tableRows.forEach(([label, value], i) => {
    doc.setFillColor(...(i % 2 === 0 ? C.white : C.light));
    doc.rect(pad, y, tableW, rowH, 'F');
    doc.setDrawColor(...C.border); doc.setLineWidth(0.2);
    doc.line(pad, y + rowH, W - pad, y + rowH);

    doc.setFontSize(8.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
    doc.text(label, pad + 5, y + 7);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.textDk);
    doc.text(value, W - pad - 5, y + 7, { align: 'right' });
    y += rowH;
  });

  y += 5;

  // ── TOTALS ────────────────────────────────────────────────────────────────────

  // Subtotal
  doc.setFontSize(8.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
  doc.text('Subtotal', pad + 5, y + 7);
  doc.setTextColor(...C.textDk);
  doc.text(fmtAmt(p.amount), W - pad - 5, y + 7, { align: 'right' });
  doc.setDrawColor(...C.border); doc.setLineWidth(0.2);
  doc.line(pad, y + rowH, W - pad, y + rowH);
  y += rowH;

  // Discount
  if ((p.discount || 0) > 0) {
    doc.setFillColor(...C.light); doc.rect(pad, y, tableW, rowH, 'F');
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
    doc.text('Discount Applied', pad + 5, y + 7);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.red);
    doc.text(`- ${fmtAmt(p.discount)}`, W - pad - 5, y + 7, { align: 'right' });
    doc.setDrawColor(...C.border); doc.setLineWidth(0.2);
    doc.line(pad, y + rowH, W - pad, y + rowH);
    y += rowH;
  }

  // Advance paid (partly)
  if (isPartly && (p.advanceAmount || 0) > 0) {
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
    doc.text('Advance Paid', pad + 5, y + 7);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.textDk);
    doc.text(fmtAmt(p.advanceAmount), W - pad - 5, y + 7, { align: 'right' });
    doc.setDrawColor(...C.border); doc.setLineWidth(0.2);
    doc.line(pad, y + rowH, W - pad, y + rowH);
    y += rowH;
  }

  // TOTAL PAID / BALANCE DUE
  const totalLabel = isPartly ? 'BALANCE DUE' : 'TOTAL PAID';
  const totalValue = isPartly ? (p.balanceAmount || 0) : (p.finalAmount || p.amount || 0);

  doc.setFillColor(...C.dark); doc.rect(pad, y, tableW, 13, 'F');
  doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.gold);
  doc.text(totalLabel, pad + 5, y + 9);
  doc.setFontSize(14); doc.setTextColor(...C.white);
  doc.text(fmtAmt(totalValue), W - pad - 5, y + 9.5, { align: 'right' });

  y += 24;

  // ── FOOTER ────────────────────────────────────────────────────────────────────
  doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.gold);
  doc.text('Thank you for choosing Wolverine Fitness Club!', W / 2, y, { align: 'center' });
  y += 7;
  doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
  doc.text('Keep pushing your limits  *  Stay strong  *  Stay consistent', W / 2, y, { align: 'center' });
  y += 6;
  doc.text('For queries: contact@wolverinefitnessclub.com  |  +91 97869 69711', W / 2, y, { align: 'center' });

  return doc;
};

/**
 * Download an invoice PDF for a payment record, preferring the stored cloud PDF URL
 * and falling back to client-side jsPDF generation.
 */
export const downloadPaymentInvoicePDF = async (p) => {
  const safeName = `WFC-Invoice-${p.invoiceNo || 'INV'}-${(p.memberName || 'member').replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '-')}.pdf`;
  let usedCloud = false;
  try {
    if (p.pdfUrl) {
      const res = await fetch(p.pdfUrl);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('pdf')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = safeName;
        a.click();
        URL.revokeObjectURL(blobUrl);
        usedCloud = true;
      }
    }
    if (!usedCloud) {
      const doc = await generatePaymentPDF(p);
      doc.save(safeName);
    }
  } catch {
    const doc = await generatePaymentPDF(p);
    doc.save(safeName);
  }
};

// ── Export column definitions — shared by the Export modal, CSV and PDF ────────
const paymentStatus = (p) => p.writtenOff ? 'Written Off' : (p.balanceAmount > 0 ? 'Pending' : 'Paid');

const EXPORT_COLUMNS = [
  { key: 'sno',      label: 'S.No',         get: (p, i) => i + 1 },
  { key: 'date',     label: 'Date',         get: (p) => p.createdAt ? new Date(p.createdAt).toLocaleDateString('en-IN') : '—' },
  { key: 'invoice',  label: 'Invoice No',   get: (p) => p.invoiceNo || '—' },
  { key: 'amount',   label: 'Amount',       get: (p) => Math.round((p.finalAmount || p.amount || 0) / 1.05), money: true },
  { key: 'gst',      label: 'GST (5%)',     get: (p) => { const t = p.finalAmount || p.amount || 0; return Math.round(t - (t / 1.05)); }, money: true },
  { key: 'total',    label: 'Total',        get: (p) => p.finalAmount || p.amount || 0, money: true },
  { key: 'member',   label: 'Member',       get: (p) => p.memberName || '—' },
  { key: 'phone',    label: 'Phone',        get: (p) => p.memberPhone || '—' },
  { key: 'package',  label: 'Package',      get: (p) => p.package || '—' },
  { key: 'status',   label: 'Status',       get: (p) => paymentStatus(p) },
  { key: 'mode',     label: 'Payment Mode', get: (p) => p.paymentMode || '—' },
];

// ── CSV export of the payment list ─────────────────────────────────────────────
const csvEscape = (val) => {
  const s = val === null || val === undefined ? '' : String(val);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const exportPaymentsCSV = (rows, columns, rangeLabel) => {
  const headers = columns.map(c => c.label);
  const lines = rows.map((p, i) => columns.map(c => csvEscape(c.get(p, i))).join(','));
  const csv = [headers.map(csvEscape).join(','), ...lines].join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `payments${rangeLabel ? `_${rangeLabel}` : ''}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

// ── PDF export of the payment list (table) ─────────────────────────────────────
const exportPaymentsPDF = async (rows, columns, rangeLabel) => {
  await loadScriptP('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'jspdf');
  await loadScriptP('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(14); doc.setFont('helvetica', 'bold'); doc.setTextColor(15, 23, 42);
  doc.text(GYM_NAME, 14, 14);
  doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(15, 23, 42);
  doc.text('SAC Code : 999722', 297 - 14, 14, { align: 'right' });
  doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(100, 116, 139);
  doc.text(`Payment Report${rangeLabel ? ` — ${rangeLabel}` : ''}  |  Generated ${new Date().toLocaleDateString('en-IN')}  |  ${rows.length} records`, 14, 20);

  const head = [columns.map(c => c.label)];
  const body = rows.map((p, i) => columns.map(c => {
    const v = c.get(p, i);
    return c.money ? `Rs. ${Number(v).toLocaleString('en-IN')}` : v;
  }));

  const footRow = columns.map((c, idx) => {
    if (idx === 0) return 'Grand Total';
    if (c.money) {
      const sum = rows.reduce((acc, p, i) => acc + Number(c.get(p, i) || 0), 0);
      return `Rs. ${sum.toLocaleString('en-IN')}`;
    }
    return '';
  });

  doc.autoTable({
    head, body, foot: [footRow], startY: 25, styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`payments${rangeLabel ? `_${rangeLabel}` : ''}.pdf`);
};

// ── Export Modal — choose status, date range & columns before exporting ────────
const EXPORT_STATUSES = [
  { key: 'paid',       label: 'Paid' },
  { key: 'pending',    label: 'Pending' },
  { key: 'writtenoff', label: 'Written Off' },
];

const ExportModal = ({ allRows, onClose }) => {
  const [statuses, setStatuses] = useState(['paid', 'pending', 'writtenoff']);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [columns, setColumns] = useState(() => ['sno', 'date', 'invoice', 'amount', 'gst', 'total']);
  const [exportingPdf, setExportingPdf] = useState(false);

  const toggleStatus = (key) => setStatuses(prev => prev.includes(key) ? prev.filter(s => s !== key) : [...prev, key]);
  const toggleColumn = (key) => setColumns(prev => prev.includes(key) ? prev.filter(c => c !== key) : [...prev, key]);

  const rows = allRows
    .filter(p => statuses.includes(paymentStatus(p) === 'Paid' ? 'paid' : paymentStatus(p) === 'Pending' ? 'pending' : 'writtenoff'))
    .filter(p => {
      if (!dateFrom && !dateTo) return true;
      if (!p.createdAt) return false;
      const d = new Date(p.createdAt);
      if (dateFrom && d < new Date(`${dateFrom}T00:00:00`)) return false;
      if (dateTo && d > new Date(`${dateTo}T23:59:59.999`)) return false;
      return true;
    });

  const selectedColumns = EXPORT_COLUMNS.filter(c => columns.includes(c.key));
  const rangeLabel = dateFrom || dateTo ? `${dateFrom || 'start'}_to_${dateTo || 'today'}` : '';
  const canExport = rows.length > 0 && selectedColumns.length > 0;

  const handleExportCSV = () => {
    if (!canExport) return;
    exportPaymentsCSV(rows, selectedColumns, rangeLabel);
    onClose();
  };

  const handleExportPDF = async () => {
    if (!canExport) return;
    setExportingPdf(true);
    try {
      await exportPaymentsPDF(rows, selectedColumns, rangeLabel);
      onClose();
    } catch (e) {
      alert('PDF export failed: ' + e.message);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-slate-800 to-red-900 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2"><Download size={15}/> Export Payments</h3>
          <button onClick={onClose}><X size={16} className="text-white/70 hover:text-white"/></button>
        </div>

        <div className="p-5 space-y-5 max-h-[70vh] overflow-y-auto">
          {/* Status */}
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-2">Status</p>
            <div className="flex flex-wrap gap-2">
              {EXPORT_STATUSES.map(s => (
                <label key={s.key} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${statuses.includes(s.key) ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}`}>
                  <input type="checkbox" className="hidden" checked={statuses.includes(s.key)} onChange={() => toggleStatus(s.key)}/>
                  {s.label}
                </label>
              ))}
            </div>
          </div>

          {/* Date range */}
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-2">Custom Date Range</p>
            <div className="flex items-center gap-2">
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} max={dateTo || undefined}
                className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-300"/>
              <span className="text-slate-300 text-xs">to</span>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} min={dateFrom || undefined}
                className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-300"/>
              {(dateFrom || dateTo) && (
                <button onClick={() => { setDateFrom(''); setDateTo(''); }} title="Clear"><X size={13} className="text-slate-400 hover:text-slate-600"/></button>
              )}
            </div>
          </div>

          {/* Columns */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Columns</p>
              <button onClick={() => setColumns(columns.length === EXPORT_COLUMNS.length ? [] : EXPORT_COLUMNS.map(c => c.key))}
                className="text-[11px] font-semibold text-red-600 hover:text-red-700">
                {columns.length === EXPORT_COLUMNS.length ? 'Uncheck all' : 'Check all'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5">
              {EXPORT_COLUMNS.map(c => (
                <label key={c.key} className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={columns.includes(c.key)} onChange={() => toggleColumn(c.key)}
                    className="rounded border-slate-300 text-red-600 focus:ring-red-400"/>
                  {c.label}
                </label>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-400">{rows.length} record{rows.length === 1 ? '' : 's'} match the selected filters.</p>
        </div>

        <div className="px-5 py-4 border-t border-slate-100 flex items-center gap-2">
          <button onClick={handleExportCSV} disabled={!canExport}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-bold hover:bg-emerald-100 transition disabled:opacity-40 disabled:cursor-not-allowed">
            <FileSpreadsheet size={13}/> Export CSV
          </button>
          <button onClick={handleExportPDF} disabled={!canExport || exportingPdf}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 transition disabled:opacity-40 disabled:cursor-not-allowed">
            {exportingPdf ? <Loader size={13} className="animate-spin"/> : <FileText size={13}/>} Export PDF
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Invoice List Modal — opens all invoices for a member ──────────────────────
const InvoiceListModal = ({ payment, allPayments, onClose }) => {
  const memberPayments = allPayments
    .filter(p => String(p.registrationId) === String(payment.registrationId))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const [downloading, setDownloading] = useState(new Set());
  const [downloadingAll, setDownloadingAll] = useState(false);

  const downloadSingle = async (p) => {
    if (downloading.has(p._id)) return;
    setDownloading(prev => new Set([...prev, p._id]));
    try {
      await downloadPaymentInvoicePDF(p);
    } catch (e2) {
      alert('Could not generate PDF: ' + e2.message);
    } finally {
      setDownloading(prev => { const s = new Set(prev); s.delete(p._id); return s; });
    }
  };

  const downloadAll = async () => {
    setDownloadingAll(true);
    for (const p of memberPayments) {
      try {
        const safeName = `WFC-Invoice-${p.invoiceNo}-${(p.memberName||'member').replace(/[^a-zA-Z0-9\s]/g,'').replace(/\s+/g,'-')}.pdf`;
        let usedCloud = false;
        if (p.pdfUrl) {
          try {
            const res = await fetch(p.pdfUrl);
            const contentType = res.headers.get('content-type') || '';
            if (res.ok && contentType.includes('pdf')) {
              const blob = await res.blob();
              const blobUrl = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = blobUrl;
              a.download = safeName;
              a.click();
              URL.revokeObjectURL(blobUrl);
              usedCloud = true;
            }
          } catch { /* fall through to generate */ }
        }
        if (!usedCloud) {
          const doc = await generatePaymentPDF(p);
          doc.save(safeName);
        }
        await new Promise(r => setTimeout(r, 400));
      } catch(e) { console.warn('Skip', p.invoiceNo, e.message); }
    }
    setDownloadingAll(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={e => e.stopPropagation()} style={{animation:'su .2s ease'}}>
        <div className="bg-gradient-to-r from-slate-900 to-slate-700 px-5 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-3">
            {payment.profileImage ? (
              <img
                src={payment.profileImage}
                alt={payment.memberName}
                className="w-10 h-10 rounded-full object-cover flex-shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-300 flex-shrink-0">
                {payment.memberName ? payment.memberName.charAt(0).toUpperCase() : '?'}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <FileText size={16}/>
                <p className="font-bold text-sm">Invoices</p>
              </div>
              <p className="text-xs opacity-60 mt-0.5">{payment.memberName} · {memberPayments.length} payment{memberPayments.length !== 1 ? 's' : ''}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {memberPayments.length > 1 && (
              <button onClick={downloadAll} disabled={downloadingAll}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-xs font-semibold transition disabled:opacity-50">
                {downloadingAll ? <Loader size={12} className="animate-spin"/> : <Download size={12}/>}
                Download All
              </button>
            )}
            <button onClick={onClose}><X size={16} className="opacity-60 hover:opacity-100"/></button>
          </div>
        </div>
        <div className="overflow-y-auto divide-y divide-slate-50">
          {memberPayments.length === 0 ? (
            <p className="text-center py-10 text-slate-400 text-sm">No invoices found</p>
          ) : memberPayments.map((p) => {
            const isPending = p.balanceAmount > 0;
            const isLoading = downloading.has(p._id);
            return (
              <div key={p._id} className={`px-5 py-3.5 flex items-center gap-3 hover:bg-slate-50 transition ${isPending ? 'bg-amber-50/40' : ''}`}>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${isPending ? 'bg-amber-100' : 'bg-emerald-100'}`}>
                  <FileText size={16} className={isPending ? 'text-amber-600' : 'text-emerald-600'}/>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-slate-800 font-mono">{p.invoiceNo}</p>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${isPending ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                      {isPending ? 'Pending' : 'Paid'}
                    </span>
                    {p.pdfUrl && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700">Cloud</span>}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {p.package} · {p.createdAt ? new Date(p.createdAt).toLocaleDateString('en-IN') : '—'}
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-sm font-black text-slate-800">₹{(p.finalAmount||p.amount||0).toLocaleString('en-IN')}</p>
                  {isPending && <p className="text-[10px] text-red-500 font-semibold">Due ₹{p.balanceAmount.toLocaleString('en-IN')}</p>}
                </div>
                <button onClick={() => downloadSingle(p)} disabled={isLoading}
                  title={p.pdfUrl ? 'Open invoice PDF' : 'Generate & download invoice'}
                  className="p-2 rounded-lg bg-slate-800 text-white hover:bg-slate-700 transition disabled:opacity-50 flex-shrink-0">
                  {isLoading ? <Loader size={13} className="animate-spin"/> : <Download size={13}/>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <p className="text-[11px] text-slate-400">
            {memberPayments.filter(p => p.pdfUrl).length} cloud-hosted · {memberPayments.filter(p => !p.pdfUrl).length} will be generated
          </p>
          <button onClick={onClose} className="px-4 py-1.5 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-white transition">Close</button>
        </div>
      </div>
    </div>
  );
};

// ── Email Reminder Modal ──────────────────────────────────────────────────────
const EmailModal = ({ payment, onClose }) => {
  const [status, setStatus] = useState('idle');
  const [errMsg, setErrMsg] = useState('');
  const [pdfFound, setPdfFound] = useState(null);
  const noEmail = !payment.memberEmail;

  const handleSend = async () => {
    if (noEmail) return;
    setStatus('sending'); setErrMsg('');
    try {
      const res = await CustomBaseUrl.post(`/send-email`, {
        to: payment.memberEmail, memberName: payment.memberName, invoiceNo: payment.invoiceNo,
        amount: payment.amount, finalAmount: payment.finalAmount, balanceAmount: payment.balanceAmount || 0,
        packageName: payment.package, startDate: payment.startDate, endDate: payment.endDate,
        paymentMode: payment.paymentMode, pdfUrl: payment.pdfUrl || '', isReminder: true,
      });
      if (res.data.success) { setPdfFound(res.data.pdfIncluded); setStatus('success'); }
      else { setErrMsg(res.data.message || 'Failed to send email'); setStatus('error'); }
    } catch (e) { setErrMsg(e.response?.data?.message || e.message || 'Network error'); setStatus('error'); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden" onClick={e => e.stopPropagation()} style={{animation:'su .2s ease'}}>
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-white"><Mail size={18}/><p className="font-bold text-sm">Send Balance Reminder</p></div>
          <button onClick={onClose}><X size={16} className="text-white/70 hover:text-white"/></button>
        </div>
        {status === 'success' && (
          <div className="p-8 text-center">
            <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3"><Check size={24} className="text-green-600"/></div>
            <p className="font-bold text-slate-800 mb-1">Reminder Sent!</p>
            <p className="text-xs text-slate-500 mb-1">Email delivered to <strong>{payment.memberEmail}</strong></p>
            {pdfFound !== null && (
              <p className={`text-xs mb-4 font-medium ${pdfFound ? 'text-emerald-600' : 'text-amber-600'}`}>
                {pdfFound ? '📄 Invoice PDF link included in email' : '⚠️ No PDF found — email sent without invoice link'}
              </p>
            )}
            <button onClick={onClose} className="px-6 py-2 bg-slate-800 text-white rounded-xl text-sm font-semibold hover:bg-slate-700 transition">Done</button>
          </div>
        )}
        {status !== 'success' && (
          <div className="p-5">
            <div className="bg-slate-50 rounded-xl p-4 mb-4 border border-slate-100 text-xs text-slate-600 leading-relaxed">
              <p className="font-bold text-slate-500 uppercase tracking-wide text-[10px] mb-2">Email Preview</p>
              <p><strong>To:</strong> {payment.memberEmail || <span className="text-red-500">No email on file</span>}</p>
              <p className="mt-1"><strong>Subject:</strong> Balance Reminder – {GYM_NAME}</p>
              <div className="mt-3 pt-3 border-t border-slate-200 space-y-1 text-slate-500">
                <p>Dear <strong className="text-slate-700">{payment.memberName}</strong>,</p>
                <p>Pending balance of <strong className="text-red-600">₹{(payment.balanceAmount||0).toLocaleString('en-IN')}</strong> on your membership.</p>
                <div className="bg-white rounded-lg p-2.5 border border-slate-200 my-2 space-y-0.5">
                  <p>Invoice: <strong>{payment.invoiceNo}</strong></p>
                  <p>Package: <strong>{payment.package}</strong></p>
                  <p>Due: <strong className="text-red-600">₹{(payment.balanceAmount||0).toLocaleString('en-IN')}</strong></p>
                </div>
              </div>
            </div>
            {noEmail && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-4 flex items-center gap-2">
                <AlertCircle size={13} className="text-amber-600 flex-shrink-0"/>
                <p className="text-xs text-amber-700">No email address on file.</p>
              </div>
            )}
            {status === 'error' && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-4">
                <p className="text-xs text-red-700 font-medium">{errMsg}</p>
              </div>
            )}
            <div className="flex gap-2">
              <button onClick={onClose} className="flex-1 py-2.5 border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 transition">Cancel</button>
              <button onClick={handleSend} disabled={noEmail || status === 'sending'}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-40">
                {status === 'sending' ? <><span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"/> Sending…</> : <><Send size={14}/> Send Reminder Now</>}
              </button>
            </div>
          </div>
        )}
      </div>
      <style>{`@keyframes su{from{opacity:0;transform:scale(.95)}to{opacity:1;transform:scale(1)}}`}</style>
    </div>
  );
};

// ── WhatsApp icon ─────────────────────────────────────────────────────────────
const WhatsAppIcon = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
  </svg>
);

// shareInvoiceAsPDF — generates invoice PDF, downloads it + opens member's WhatsApp chat
const shareInvoiceAsPDF = async (p, setSharingWa) => {
  const phone = (p.memberPhone || '').replace(/\D/g, '');
  if (!phone) { alert('No phone number for this member.'); return; }

  setSharingWa(true);
  try {
    const doc = await generatePaymentPDF(p);
    const safeName = `WFC-Invoice-${p.invoiceNo || 'INV'}-${(p.memberName||'member').replace(/[^a-zA-Z0-9\s]/g,'').replace(/\s+/g,'-')}.pdf`;
    
    doc.save(safeName);

    const message = `Hello ${p.memberName || 'Member'}, your payment invoice from WFC Enterprises is attached. Thank you.`;

    window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(message)}`, '_blank');

    const div = document.createElement('div');
    div.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#25D366;color:#fff;padding:14px 22px;border-radius:14px;font-size:14px;font-weight:600;z-index:99999;box-shadow:0 4px 20px rgba(0,0,0,.2);text-align:center;max-width:320px';
    div.innerHTML = '✅ Invoice PDF downloaded!<br><span style="font-weight:400;font-size:12px">Go to WhatsApp → click 📎 (Attach) → select Document → send the downloaded PDF</span>';
    document.body.appendChild(div);
    setTimeout(() => div.remove(), 7000);
  } catch (e) {
    console.error('PDF generation error:', e);
    alert('Could not generate invoice PDF.');
  } finally {
    setSharingWa(false);
  }
};

// ── Stable field component ─────────────────────────────────────────────────────
const PaymentField = ({ label, name, type = 'text', options, form, onChange }) => (
  <div>
    <label className="block text-xs font-semibold text-slate-500 mb-1">{label}</label>
    {options ? (
      <select name={name} value={form[name]} onChange={onChange}
        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400">
        {options.map(o => <option key={o.val} value={o.val}>{o.label}</option>)}
      </select>
    ) : (
      <input name={name} type={type} value={form[name]} onChange={onChange}
        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"/>
    )}
  </div>
);

// ── Edit Payment Modal ─────────────────────────────────────────────────────────
export const EditPaymentModal = ({ payment, onSave, onClose }) => {
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [form, setForm] = useState({
    paymentMode: payment.paymentMode || 'cash', paymentType: payment.paymentType || 'full',
    amount: payment.amount || 0, finalAmount: payment.finalAmount || 0,
    discount: payment.discount || 0, advanceAmount: payment.advanceAmount || 0,
    balanceAmount: payment.balanceAmount || 0,
    startDate: payment.startDate?.split('T')[0] || '', endDate: payment.endDate?.split('T')[0] || '',
    dueDate: payment.dueDate?.split('T')[0] || '',
    package: payment.package || '',
    duration: payment.duration || null,
    nextDueDate: payment.nextDueDate?.split('T')[0] || '',
  });

  // Calculate live duration from current form dates
  const currentDuration = calculateDurationFromDates(form.startDate, form.endDate);

  const handleChange = e => {
    const { name, value } = e.target;
    setForm(f => {
      const upd = { ...f, [name]: value };
      if (name === 'advanceAmount') upd.balanceAmount = Math.max(0, (upd.finalAmount || 0) - parseFloat(value || 0));
      if (name === 'finalAmount') upd.balanceAmount = Math.max(0, parseFloat(value||0) - (upd.advanceAmount||0));
      if (name === 'paymentType' && value === 'full') { upd.advanceAmount = upd.finalAmount; upd.balanceAmount = 0; upd.dueDate = ''; }

      // Auto-recalculate duration and package name when End Date or Start Date changes
      if (name === 'startDate' || name === 'endDate') {
        const start = name === 'startDate' ? value : upd.startDate;
        const end = name === 'endDate' ? value : upd.endDate;
        if (start && end) {
          const dur = calculateDurationFromDates(start, end);
          if (dur.months > 0) {
            upd.duration = dur.months;
            upd.package = recalculatePackageName(upd.package || payment.package, dur.months, dur.durationStr);
          } else if (dur.days > 0) {
            upd.duration = dur.durationNumber;
            upd.package = recalculatePackageName(upd.package || payment.package, 0, dur.durationStr);
          }
        }
      }
      return upd;
    });
  };

  const handleSave = async () => {
    setSaving(true); setErrMsg('');
    try {
      const dur = calculateDurationFromDates(form.startDate, form.endDate);
      const payload = {
        ...form,
        duration: dur.durationNumber || form.duration,
        package: dur.months > 0
          ? recalculatePackageName(form.package, dur.months, dur.durationStr)
          : form.package,
      };
      await CustomBaseUrl.put(`/reg-payments/${payment._id}`, payload);
      onSave();
      onClose();
    }
    catch(e) { setErrMsg(e.response?.data?.message || e.message || 'Update failed'); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()} style={{animation:'su .2s ease'}}>
        <div className="bg-gradient-to-r from-slate-800 to-slate-900 px-5 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-2.5">
            {payment.profileImage ? (
              <img
                src={payment.profileImage}
                alt={payment.memberName}
                className="w-9 h-9 rounded-full object-cover flex-shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-300 flex-shrink-0">
                {payment.memberName ? payment.memberName.charAt(0).toUpperCase() : '?'}
              </div>
            )}
            <div>
              <p className="font-bold text-sm">Edit Payment</p>
              <p className="text-xs opacity-60">{payment.memberName} · {payment.invoiceNo}</p>
            </div>
          </div>
          <button onClick={onClose}><X size={16} className="opacity-60 hover:opacity-100"/></button>
        </div>
        <div className="p-5 overflow-y-auto space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PaymentField label="Payment Mode" name="paymentMode" form={form} onChange={handleChange} options={[{val:'cash',label:'Cash'},{val:'upi',label:'UPI'},{val:'card',label:'Card'}]}/>
            <PaymentField label="Payment Type" name="paymentType" form={form} onChange={handleChange} options={[{val:'full',label:'Full'},{val:'partly',label:'Partly'}]}/>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PaymentField label="Total Amount (₹)" name="amount" type="number" form={form} onChange={handleChange}/>
            <PaymentField label="Discount (₹)" name="discount" type="number" form={form} onChange={handleChange}/>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PaymentField label="Final Amount (₹)" name="finalAmount" type="number" form={form} onChange={handleChange}/>
            <PaymentField label="Advance Paid (₹)" name="advanceAmount" type="number" form={form} onChange={handleChange}/>
          </div>
          <div className="bg-slate-50 rounded-xl px-4 py-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-600">Balance Due</span>
            <span className={`text-xl font-black ${form.balanceAmount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>₹{Number(form.balanceAmount||0).toLocaleString('en-IN')}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PaymentField label="Start Date" name="startDate" type="date" form={form} onChange={handleChange}/>
            <PaymentField label="End Date" name="endDate" type="date" form={form} onChange={handleChange}/>
          </div>
          {currentDuration && currentDuration.durationStr && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl px-3.5 py-2 flex items-center justify-between text-xs">
              <span className="text-blue-700 font-semibold flex items-center gap-1.5">
                <Clock size={13} /> Membership Duration:
              </span>
              <span className="font-bold text-blue-900 bg-white px-2.5 py-0.5 rounded-lg border border-blue-200 shadow-xs">
                {currentDuration.durationStr}
              </span>
            </div>
          )}
          <PaymentField label="Package" name="package" form={form} onChange={handleChange}/>
          {errMsg && <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-700">{errMsg}</div>}
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 transition">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-slate-800 text-white rounded-xl text-sm font-semibold hover:bg-slate-700 transition disabled:opacity-40">
            {saving ? <><span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"/> Saving…</> : <><Save size={14}/> Save Changes</>}
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Delete Confirm Modal ───────────────────────────────────────────────────────
const DeletePaymentModal = ({ payment, onConfirm, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center" onClick={e => e.stopPropagation()} style={{animation:'su .2s ease'}}>
      <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4"><Trash2 size={24} className="text-red-600"/></div>
      <h3 className="font-bold text-slate-900 text-lg mb-1">Delete Payment?</h3>
      <p className="text-slate-500 text-sm mb-1"><strong>{payment.memberName}</strong> · {payment.invoiceNo}</p>
      <p className="text-slate-400 text-xs mb-5">₹{(payment.finalAmount||payment.amount||0).toLocaleString('en-IN')} · This cannot be undone.</p>
      <div className="flex gap-3">
        <button onClick={onClose} className="flex-1 py-2.5 border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 transition">Cancel</button>
        <button onClick={onConfirm} className="flex-1 py-2.5 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 transition">Delete</button>
      </div>
    </div>
  </div>
);

// ── Write-Off Confirm Modal ───────────────────────────────────────────────────
const WriteOffModal = ({ payment, onConfirm, onClose }) => {
  const [saving, setSaving] = useState(false);
  const handleConfirm = async () => {
    setSaving(true);
    await onConfirm();
    setSaving(false);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center" onClick={e => e.stopPropagation()} style={{animation:'su .2s ease'}}>
        <div className="w-14 h-14 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-4"><Ban size={24} className="text-orange-600"/></div>
        <h3 className="font-bold text-slate-900 text-lg mb-1">Write Off Balance?</h3>
        <p className="text-slate-500 text-sm mb-1"><strong>{payment.memberName}</strong> · {payment.invoiceNo}</p>
        <p className="text-slate-400 text-xs mb-2">Pending balance: <strong className="text-red-600">₹{(payment.balanceAmount||0).toLocaleString('en-IN')}</strong></p>
        <p className="text-slate-400 text-xs mb-5 bg-orange-50 border border-orange-100 rounded-xl px-3 py-2">
          This marks the balance as <strong>never to be collected</strong>. It will be removed from all pending totals and reports. The member can still pay later using the "Pay Now" button.
        </p>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 transition">Cancel</button>
          <button onClick={handleConfirm} disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-orange-600 text-white rounded-xl text-sm font-semibold hover:bg-orange-700 transition disabled:opacity-40">
            {saving ? <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"/> : <Ban size={14}/>}
            Write Off
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Quick Update / Collect Payment Modal ──────────────────────────────────────
export const QuickPaymentUpdateModal = ({ payment, isWriteOff = false, onSave, onClose }) => {
  const loggedInUser = JSON.parse(localStorage.getItem('user') || '{}');
  const isTrainer = loggedInUser?.role === 'trainer';
  const isWriteOffRecord = Boolean(isWriteOff || payment.writtenOff);
  const total = Number(payment.finalAmount || payment.amount || 0);
  const alreadyPaid = Number(payment.advanceAmount || 0);
  const remaining = Math.max(
    0,
    payment.balanceAmount !== undefined && payment.balanceAmount !== null
      ? Number(payment.balanceAmount)
      : total - alreadyPaid
  );
  const originalWrittenOff = Number(payment.writtenOffAmount) > 0 ? Number(payment.writtenOffAmount) : remaining;

  const [amount, setAmount] = useState(remaining > 0 ? String(remaining) : '');
  const [mode, setMode] = useState(
    payment.paymentMode === 'upi' ? 'GPay' : payment.paymentMode === 'card' ? 'Card' : 'Cash'
  );
  const [paymentDate, setPaymentDate] = useState(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  });
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const numAmount = Number(amount || 0);
  const newAlreadyPaid = alreadyPaid + numAmount;
  const newRemaining = Math.max(0, remaining - numAmount);

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (numAmount <= 0) {
      setErrMsg('Please enter a valid payment amount greater than ₹0');
      return;
    }
    if (remaining > 0 && numAmount > remaining) {
      setErrMsg(`Amount cannot exceed the remaining balance of ₹${remaining.toLocaleString('en-IN')}`);
      return;
    }

    setSaving(true);
    setErrMsg('');
    try {
      await CustomBaseUrl.post(`/reg-payments/${payment._id}/collect`, {
        amount: numAmount,
        paymentMode: mode.toLowerCase() === 'gpay' ? 'upi' : mode.toLowerCase(),
        paymentDate,
        note: isWriteOffRecord
          ? `Collected ₹${numAmount.toLocaleString('en-IN')} from write-off`
          : `Quick payment update: ₹${numAmount.toLocaleString('en-IN')}`
      });
      await onSave();
      onClose();
    } catch (err) {
      setErrMsg(err.response?.data?.message || err.message || 'Payment collection failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden" onClick={e => e.stopPropagation()} style={{animation:'su .2s ease'}}>
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 px-5 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-2">
            {isWriteOffRecord ? <DollarSign size={18}/> : <Wallet size={18}/>}
            <div>
              <p className="font-bold text-sm">{isWriteOffRecord ? 'Collect Payment' : 'Update Payment'}</p>
              <p className="text-[10px] text-emerald-100">{isWriteOffRecord ? 'Restore & collect written-off balance' : 'Collect member payment'}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/20 transition cursor-pointer">
            <X size={16} className="opacity-80 hover:opacity-100"/>
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          {/* Member & Package Info */}
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
            <div className="flex justify-between items-start mb-1">
              <div className="flex items-center gap-2.5">
                {payment.profileImage ? (
                  <img
                    src={payment.profileImage}
                    alt={payment.memberName}
                    className="w-10 h-10 rounded-full object-cover flex-shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-500 flex-shrink-0">
                    {payment.memberName ? payment.memberName.charAt(0).toUpperCase() : '?'}
                  </div>
                )}
                <div>
                  <p className="font-bold text-slate-800 text-sm">{payment.memberName}</p>
                  <p className="text-[11px] text-slate-400">{(!isTrainer && payment.memberPhone) || payment.invoiceNo}</p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-700">
                {payment.package || 'Membership'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-200/70 text-center">
              <div>
                <p className="text-[10px] text-slate-400 font-semibold uppercase">Total</p>
                <p className="text-xs font-bold text-slate-700">₹{total.toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-semibold uppercase">Already Paid</p>
                <p className="text-xs font-bold text-emerald-600">₹{alreadyPaid.toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-semibold uppercase">{isWriteOffRecord ? 'Outstanding' : 'Remaining'}</p>
                <p className={`text-xs font-bold ${remaining > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                  ₹{remaining.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {isWriteOffRecord && (
              <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 flex items-center justify-between text-[11px] bg-orange-50/80 border border-orange-100 rounded-lg px-2.5 py-1.5">
                <span className="text-orange-700 font-semibold">Original Written-Off Amount</span>
                <span className="font-black text-orange-700">₹{originalWrittenOff.toLocaleString('en-IN')}</span>
              </div>
            )}
          </div>

          {remaining === 0 ? (
            <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-center text-xs font-semibold text-emerald-700">
              ✅ This membership is fully paid (₹0 balance remaining).
            </div>
          ) : (
            <>
              {/* Amount Being Paid Now */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-bold text-slate-700">Paying Now (₹)</label>
                  {remaining > 0 && (
                    <button
                      type="button"
                      onClick={() => setAmount(String(remaining))}
                      className="text-[10px] text-emerald-600 hover:text-emerald-700 font-bold hover:underline"
                    >
                      Pay Full Balance
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                  <input
                    type="number"
                    min="1"
                    max={remaining > 0 ? remaining : undefined}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Enter amount"
                    required
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
                  />
                </div>
              </div>

              {/* Real-time Calculation Badge */}
              {numAmount > 0 && (
                <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-2.5 text-xs">
                  <div className="flex justify-between items-center text-slate-600 mb-1">
                    <span>New Total Paid:</span>
                    <span className="font-bold text-emerald-700">₹{newAlreadyPaid.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>New Remaining Balance:</span>
                    <span className={`font-bold ${newRemaining === 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                      {newRemaining === 0
                        ? '₹0 (Fully Paid ✅)'
                        : `₹${newRemaining.toLocaleString('en-IN')}${isWriteOffRecord ? ' (Restored to Pending)' : ''}`}
                    </span>
                  </div>
                </div>
              )}

              {/* Payment Mode & Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Payment Mode</label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
                  >
                    <option value="Cash">Cash</option>
                    <option value="GPay">GPay (UPI)</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
                  />
                </div>
              </div>
            </>
          )}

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
            {remaining > 0 && (
              <button
                type="submit"
                disabled={saving || numAmount <= 0 || numAmount > remaining}
                className="flex-1 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition disabled:opacity-40 flex items-center justify-center gap-1 shadow-sm"
              >
                {saving ? (
                  <>
                    <Loader size={12} className="animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>{isWriteOffRecord ? `Collect ₹${numAmount > 0 ? numAmount.toLocaleString('en-IN') : '0'}` : 'Save Payment'}</span>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

// ── Pay Now Modal (collect written-off balance) ───────────────────────────────
const PayNowModal = ({ payment, onSave, onClose }) => (
  <QuickPaymentUpdateModal payment={payment} isWriteOff={true} onSave={onSave} onClose={onClose} />
);

// ── Main Payments Page ────────────────────────────────────────────────────────
const Payments = () => {
  const navigate = useNavigate();
  const loggedInUser = JSON.parse(localStorage.getItem('user') || '{}');
  const isTrainer = loggedInUser?.role === 'trainer';
  const [payments, setPayments] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [filter, setFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState(() => sessionStorage.getItem('wfc_payments_mode') === 'Online' ? 'Online' : 'Offline');
  const [search, setSearch] = useState('');
  const [dateFrom] = useState('');
  const [dateTo] = useState('');
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [writeOffTarget, setWriteOffTarget] = useState(null);

  const [quickUpdateTarget, setQuickUpdateTarget] = useState(null);
  const [sharingWa, setSharingWa] = useState(false);
  const { openImagePreview } = useImagePreview();

  const [payNowTarget, setPayNowTarget] = useState(null);

  const PER_PAGE = 20;

  useEffect(() => { fetchAll(); }, []);





  const handleShareAsPDF = async (p) => {
    await shareInvoiceAsPDF(p, setSharingWa);
  };

  const getPaymentWhatsAppMessage = (p) => {
    if (p.balanceAmount > 0 && !p.writtenOff) {
      return getPaymentPendingWhatsAppMessage(p.memberName, p.balanceAmount, p.nextDueDate || p.dueDate);
    }
    const amt = (p.finalAmount || p.amount || 0).toLocaleString('en-IN');
    return `Hi ${p.memberName || 'Member'} 👋\n\nThank you for your payment of ₹${amt} for the ${p.package || 'Membership'} plan at ${GYM_NAME}.\n\nInvoice No: ${p.invoiceNo || '—'}\nStay strong! 💪`;
  };

  const fetchAll = async () => {
    setLoading(true); setFetchError('');
    try {
      const [pRes, mRes] = await Promise.allSettled([
        CustomBaseUrl.get(`/reg-payments`),
        CustomBaseUrl.get(`/fetch`),
      ]);
      if (pRes.status === 'fulfilled') {
        const data = pRes.value.data;
        const list = data?.payments || data?.data || [];
        setPayments(list);
      } else {
        const errMsg = pRes.reason?.response?.data?.message || pRes.reason?.message || 'API error';
        setFetchError(`Could not load payments: ${errMsg}`);
      }
      if (mRes.status === 'fulfilled') setMembers(mRes.value.data?.data || []);
    } catch(e) { setFetchError(e.message); }
    finally { setLoading(false); }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await CustomBaseUrl.delete(`/reg-payments/${deleteTarget._id}`);
      setPayments(prev => prev.filter(p => p._id !== deleteTarget._id));
      setDeleteTarget(null);
    } catch(e) { alert('Delete failed: ' + (e.response?.data?.message || e.message)); }
  };

  const handleWriteOffConfirm = async () => {
    if (!writeOffTarget) return;
    try {
      const res = await CustomBaseUrl.put(`/reg-payments/${writeOffTarget._id}`, {
        writtenOff: true,
        writtenOffAt: new Date(),
      });
      const updated = res.data?.payment || res.data?.data;
      if (updated) {
        setPayments(prev => prev.map(p => (p._id === writeOffTarget._id ? updated : p)));
      } else {
        await fetchAll();
      }
      setWriteOffTarget(null);
    } catch (e) {
      alert('Write-off failed: ' + (e.response?.data?.message || e.message));
    }
  };

  const cleanPhone = (p) => (p || '').toString().replace(/\D/g, '').slice(-10);

  const enriched = payments.map(p => {
    const pRegId = p.registrationId?._id ? String(p.registrationId._id) : (p.registrationId ? String(p.registrationId) : null);
    const pPhone = cleanPhone(p.memberPhone);
    const member = members.find(m => 
      (pRegId && String(m._id) === pRegId) ||
      (pPhone && cleanPhone(m.phone) === pPhone) ||
      (p.memberName && m.name && m.name.trim().toLowerCase() === p.memberName.trim().toLowerCase())
    );
    return { 
      ...p, 
      memberEmail: member?.emails || p.memberEmail || '',
      profileImage: member?.images?.profileImage || p.registrationId?.images?.profileImage || null,
      membershipMode: (member?.membershipMode || p.membershipMode) === 'Online' ? 'Online' : 'Offline',
    };
  });

  const modeEnriched = enriched.filter(p => p.membershipMode === modeFilter);

  const renewalCount   = modeEnriched.filter(p => p.isRenewal).length;
  const writtenOffCount = modeEnriched.filter(p => p.writtenOff).length;

  const filtered = modeEnriched
    .filter(p => {
      if (filter === 'full')      return !p.balanceAmount || p.balanceAmount <= 0 || p.writtenOff;
      if (filter === 'pending')   return !p.writtenOff && p.balanceAmount > 0;
      if (filter === 'writtenoff') return !!p.writtenOff;
      if (filter === 'renewal')   return !!p.isRenewal;
      return true;
    })
    .filter(p => {
      if (!search) return true;
      const q = search.toLowerCase();
      return p.memberName?.toLowerCase().includes(q) || (!isTrainer && p.memberPhone?.includes(q)) ||
             p.invoiceNo?.toLowerCase().includes(q) || p.package?.toLowerCase().includes(q);
    })
    .filter(p => {
      if (!dateFrom && !dateTo) return true;
      if (!p.createdAt) return false;
      const d = new Date(p.createdAt);
      if (dateFrom && d < new Date(`${dateFrom}T00:00:00`)) return false;
      if (dateTo && d > new Date(`${dateTo}T23:59:59.999`)) return false;
      return true;
    });

  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const paginated = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  useEffect(() => { sessionStorage.setItem('wfc_payments_mode', modeFilter); }, [modeFilter]);
  useEffect(() => setPage(1), [modeFilter, filter, search, dateFrom, dateTo]);

  const memberPendingMap = {};
  modeEnriched.forEach(p => {
    if (!p.writtenOff) {
      memberPendingMap[p.registrationId] = (memberPendingMap[p.registrationId] || 0) + (p.balanceAmount || 0);
    }
  });
  
  let totalPending = 0;
  let pendingMembersCount = 0;
  for (const regId in memberPendingMap) {
    if (memberPendingMap[regId] > 0) {
      totalPending += memberPendingMap[regId];
      pendingMembersCount++;
    }
  }

  const fullCount    = modeEnriched.filter(p => !p.balanceAmount || p.balanceAmount <= 0 || p.writtenOff).length;

  const modeColor = (m) => ({
    cash: 'bg-emerald-100 text-emerald-700', upi: 'bg-violet-100 text-violet-700',
    card: 'bg-blue-100 text-blue-700', online: 'bg-indigo-100 text-indigo-700',
  }[(m||'').toLowerCase()] || 'bg-slate-100 text-slate-600');

  const FILTERS = [
    { key:'all',        label:`All (${modeEnriched.length})`,           icon: CreditCard },
    { key:'full',       label:`Full Paid (${fullCount})`,            icon: CheckCircle },
    { key:'pending',    label:`Pending (${modeEnriched.filter(p => !p.writtenOff && p.balanceAmount > 0).length})`,           icon: AlertCircle },
    { key:'writtenoff', label:`Written Off (${writtenOffCount})`,    icon: Ban },
    { key:'renewal',    label:`Renewals (${renewalCount})`,          icon: RefreshCw },
  ];

  return (
    <div className="min-h-screen bg-slate-300 ">
      <Navbar/>
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-6">
        {/* Centered Offline | Online Toggle */}
        <div className="flex justify-center mb-4">
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-full p-1 shadow-sm">
            {['Offline', 'Online'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setModeFilter(mode)}
                className={`px-5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  modeFilter === mode
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-5 gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Payments</h1>
            <p className="text-xs text-slate-400 mt-0.5">{modeFilter} transactions · {modeEnriched.length} records</p>
          </div>
          <div className="flex items-center gap-2 sm:w-auto">
            <button onClick={fetchAll} className="flex justify-center items-center p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 transition shadow-sm">
              <RefreshCw size={14} className={`text-slate-500 ${loading?'animate-spin':''}`}/>
            </button>
            <button onClick={() => navigate('/payments/new')}
              className="flex-1 sm:flex-none flex justify-center items-center gap-1.5 px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 transition shadow-sm">
              <Plus size={14}/> New Payment
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="flex gap-4 mb-5">
          {[
            { label:'Pending Members', val:pendingMembersCount, c:'text-amber-600' },
            { label:'Total Pending Amount', val:`₹${totalPending.toLocaleString('en-IN')}`, c:'text-red-600' },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-lg border border-slate-200 shadow-sm px-4 py-2 flex flex-col justify-center min-w-[140px]">
              <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">{s.label}</p>
              <p className={`text-lg font-black ${s.c} mt-0.5`}>{s.val}</p>
            </div>
          ))}
        </div>

        {/* Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
          <div className="flex gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-sm flex-wrap w-full">
            {FILTERS.map((f) => (
              <button key={f.key} onClick={() => setFilter(f.key)}
                className={`flex-1 sm:flex-none flex justify-center items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${filter===f.key ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                {React.createElement(f.icon, {size: 11})} <span className="hidden sm:inline">{f.label}</span>
              </button>
            ))}
          </div>
          <div className="relative ml-auto">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"/>
            <input name="search" aria-label="Search" value={search} onChange={e => setSearch(e.target.value)} placeholder={isTrainer ? "Name / invoice…" : "Name / phone / invoice…"}
              className="w-full pl-7 pr-7 py-1.5 border border-slate-200 rounded-xl bg-white text-xs focus:outline-none focus:ring-2 focus:ring-slate-300 sm:w-48 shadow-sm"/>
            {search && <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2"><X size={11} className="text-slate-400"/></button>}
          </div>

          <button onClick={() => setExportModalOpen(true)} disabled={modeEnriched.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 transition shadow-sm disabled:opacity-40">
            <Download size={12}/> Export
          </button>
        </div>

        {fetchError && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4 flex items-center gap-2">
            <AlertCircle size={14} className="text-red-500 flex-shrink-0"/>
            <p className="text-sm text-red-700 font-medium">{fetchError}</p>
            <button onClick={fetchAll} className="ml-auto text-xs text-red-600 underline hover:text-red-800">Retry</button>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-8">
            <WfcSectionLoader label="Loading payments…" className="py-10"/>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-50 flex items-center justify-between">
              <p className="text-xs font-bold text-slate-700">
                {{ all: 'All Payments', full: 'Full Payments', pending: 'Pending Payments', writtenoff: 'Written-Off Payments', renewal: 'Renewal Payments' }[filter]} · {filtered.length} records
              </p>
              <p className="text-xs text-slate-400">Page {page} of {totalPages||1}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[640px]">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr>
                    {['Member','Package','Start Date','End Date','Amount','Advance','Balance','Due Date','Status','Mode','Type','Actions'].map(h => (
                      <th key={h} className="px-3 py-2.5 text-left text-[10px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {paginated.length === 0 ? (
                    <tr><td colSpan={10} className="text-center py-10 text-slate-400">No records found</td></tr>
                  ) : paginated.map((p) => {
                    const isPending   = !p.writtenOff && p.balanceAmount > 0;
                    const isWrittenOff = !!p.writtenOff;
                    return (
                      <tr key={p._id} className={`hover:bg-slate-50 transition ${isWrittenOff ? 'bg-slate-50/60 opacity-70' : isPending ? 'bg-amber-50/40' : ''}`}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            {p.profileImage ? (
                              <img
                                src={p.profileImage}
                                alt={p.memberName}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openImagePreview(p.profileImage, p.memberName);
                                }}
                                className="w-8 h-8 rounded-full object-cover flex-shrink-0 cursor-pointer hover:ring-2 hover:ring-emerald-400 transition"
                                title="Click to view full photo"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-500 flex-shrink-0">
                                {p.memberName ? p.memberName.charAt(0).toUpperCase() : '?'}
                              </div>
                            )}
                            <div>
                              <p className="font-semibold text-slate-800 whitespace-nowrap">{p.memberName || '—'}</p>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                {!isTrainer && p.memberPhone && <span>{p.memberPhone}</span>}
                                {!isTrainer && p.memberPhone && p.invoiceNo && <span>·</span>}
                                {p.invoiceNo && <span className="font-mono">{p.invoiceNo}</span>}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{p.package || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">{p.startDate ? new Date(p.startDate).toLocaleDateString('en-IN') : '—'}</td>
                        <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">{p.endDate ? new Date(p.endDate).toLocaleDateString('en-IN') : '—'}</td>
                        <td className="px-3 py-2.5 font-bold text-slate-700 whitespace-nowrap">₹{(p.finalAmount || p.amount || 0).toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2.5 font-bold text-emerald-600 whitespace-nowrap">₹{(p.advanceAmount || 0).toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2.5">
                          {isPending
                            ? <span className="font-bold text-red-600 whitespace-nowrap">₹{p.balanceAmount.toLocaleString('en-IN')}</span>
                            : isWrittenOff && p.balanceAmount > 0
                              ? <span className="font-bold text-orange-600 whitespace-nowrap">₹{p.balanceAmount.toLocaleString('en-IN')}</span>
                              : <span className="text-slate-400 font-semibold">—</span>}
                        </td>
                        <td className="px-3 py-2.5 text-amber-600 font-semibold whitespace-nowrap">
                          {isPending && (p.nextDueDate || p.dueDate) ? new Date(p.nextDueDate || p.dueDate).toLocaleDateString('en-IN') : '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          {isWrittenOff
                            ? <span className="flex items-center gap-1 text-slate-400 font-semibold whitespace-nowrap"><Ban size={11}/> Written Off</span>
                            : isPending
                              ? <span className="flex items-center gap-1 text-red-600 font-semibold whitespace-nowrap"><AlertCircle size={11}/> Pending</span>
                              : <span className="flex items-center gap-1 text-emerald-600 font-semibold"><CheckCircle size={11}/> Paid</span>}
                        </td>
                        <td className="px-3 py-2.5"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${modeColor(p.paymentMode)}`}>{p.paymentMode || '—'}</span></td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.paymentType === 'partly' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{p.paymentType === 'partly' ? 'Part' : 'Full'}</span>
                            {p.isRenewal && <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-700">🔄 Renew</span>}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1">
                            {isWrittenOff || filter === 'writtenoff' ? (
                              p.balanceAmount > 0 ? (
                                <button
                                  onClick={() => setPayNowTarget(p)}
                                  title="Collect Payment"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold transition whitespace-nowrap"
                                >
                                  <DollarSign size={13}/> Collect Payment
                                </button>
                              ) : null
                            ) : filter === 'pending' ? (
                              <>
                                <button onClick={() => setQuickUpdateTarget(p)} title="Update Payment" className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 transition"><Wallet size={13}/></button>
                                {!isTrainer && (
                                  <button onClick={() => handleShareAsPDF(p)} disabled={sharingWa} title="Send invoice PDF via WhatsApp" className="p-1.5 rounded-lg bg-green-50 text-green-600 hover:bg-green-100 hover:text-green-700 transition disabled:opacity-40">{sharingWa ? <Loader size={13} className="animate-spin"/> : <WhatsAppIcon size={13}/>}</button>
                                )}
                                <button onClick={() => setEditTarget(p)} title="Edit payment" className="p-1.5 rounded-lg bg-blue-50 text-blue-500 hover:bg-blue-100 hover:text-blue-700 transition"><Edit3 size={13}/></button>
                                <button onClick={() => setDeleteTarget(p)} title="Delete payment" className="p-1.5 rounded-lg bg-red-50 text-red-400 hover:bg-red-100 hover:text-red-600 transition"><Trash2 size={13}/></button>
                                <button onClick={() => setWriteOffTarget(p)} title="Write Off" className="p-1.5 rounded-lg bg-orange-50 text-orange-600 hover:bg-orange-100 hover:text-orange-700 transition"><Ban size={13}/></button>
                                {!isTrainer && (() => {
                                  const waMessage = getPaymentPendingWhatsAppMessage(p.memberName, p.balanceAmount, p.nextDueDate || p.dueDate);
                                  const isValidPhone = !!formatPhoneNumber(p.memberPhone);
                                  if (waMessage) {
                                    return (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleWhatsAppClick(p.memberPhone, waMessage);
                                        }}
                                        disabled={!isValidPhone}
                                        className={`p-1.5 rounded-lg transition ${isValidPhone ? 'bg-green-50 text-green-600 hover:bg-green-100 hover:text-green-700' : 'bg-slate-50 text-slate-300 cursor-not-allowed'}`}
                                        title={isValidPhone ? "Send WhatsApp Reminder Message" : "No valid phone number"}
                                      >
                                        <MessageCircle size={13} />
                                      </button>
                                    );
                                  }
                                  return null;
                                })()}
                              </>
                            ) : (
                              <>
                                <button onClick={() => setEditTarget(p)} title="Edit payment" className="p-1.5 rounded-lg bg-blue-50 text-blue-500 hover:bg-blue-100 hover:text-blue-700 transition"><Edit3 size={13}/></button>
                                <button onClick={() => setDeleteTarget(p)} title="Delete payment" className="p-1.5 rounded-lg bg-red-50 text-red-400 hover:bg-red-100 hover:text-red-600 transition"><Trash2 size={13}/></button>
                                {!isTrainer && (() => {
                                  const waMessage = getPaymentWhatsAppMessage(p);
                                  const isValidPhone = !!formatPhoneNumber(p.memberPhone);
                                  return (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleWhatsAppClick(p.memberPhone, waMessage);
                                      }}
                                      disabled={!isValidPhone}
                                      className={`p-1.5 rounded-lg transition ${isValidPhone ? 'bg-green-50 text-green-600 hover:bg-green-100 hover:text-green-700' : 'bg-slate-50 text-slate-300 cursor-not-allowed'}`}
                                      title={isValidPhone ? "Send WhatsApp Message" : "No valid phone number"}
                                    >
                                      <MessageCircle size={13} />
                                    </button>
                                  );
                                })()}
                                {!isTrainer && (
                                  <button onClick={() => handleShareAsPDF(p)} disabled={sharingWa} title="Send invoice PDF via WhatsApp" className="p-1.5 rounded-lg bg-green-50 text-green-600 hover:bg-green-100 hover:text-green-700 transition disabled:opacity-40">{sharingWa ? <Loader size={13} className="animate-spin"/> : <WhatsAppIcon size={13}/>}</button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-50 flex items-center justify-between">
                <p className="text-xs text-slate-400">Showing {(page-1)*PER_PAGE+1}–{Math.min(page*PER_PAGE, filtered.length)} of {filtered.length}</p>
                <div className="flex items-center gap-1">
                  <button onClick={() => setPage(p => Math.max(1, p-1))} disabled={page===1} className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-30 hover:bg-slate-50 transition"><ChevronLeft size={14} className="text-slate-600"/></button>
                  {Array.from({length: totalPages}, (_, i) => i+1)
                    .filter(n => n===1 || n===totalPages || Math.abs(n-page)<=1)
                    .reduce((acc, n, idx, arr) => { if (idx > 0 && n - arr[idx-1] > 1) acc.push('…'); acc.push(n); return acc; }, [])
                    .map((n, i) => (
                      n === '…'
                        ? <span key={`e${i}`} className="px-1 text-slate-400 text-xs">…</span>
                        : <button key={n} onClick={() => setPage(n)} className={`w-7 h-7 rounded-lg text-xs font-semibold transition ${page===n ? 'bg-slate-800 text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{n}</button>
                    ))
                  }
                  <button onClick={() => setPage(p => Math.min(totalPages, p+1))} disabled={page===totalPages} className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-30 hover:bg-slate-50 transition"><ChevronRight size={14} className="text-slate-600"/></button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {quickUpdateTarget && <QuickPaymentUpdateModal payment={quickUpdateTarget} onSave={fetchAll} onClose={() => setQuickUpdateTarget(null)}/>}
      {editTarget && <EditPaymentModal payment={editTarget} onSave={fetchAll} onClose={() => setEditTarget(null)}/>}
      {deleteTarget && <DeletePaymentModal payment={deleteTarget} onConfirm={handleDeleteConfirm} onClose={() => setDeleteTarget(null)}/>}
      {writeOffTarget && <WriteOffModal payment={writeOffTarget} onConfirm={handleWriteOffConfirm} onClose={() => setWriteOffTarget(null)}/>}
      {payNowTarget && <PayNowModal payment={payNowTarget} onSave={fetchAll} onClose={() => setPayNowTarget(null)}/>}
      {exportModalOpen && <ExportModal allRows={modeEnriched} onClose={() => setExportModalOpen(false)}/>}

    </div>
  );
};

export default Payments;
