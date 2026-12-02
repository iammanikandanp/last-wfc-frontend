import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import CustomBaseUrl, { PUBLIC_SERVER_URL } from '../hooks/CustomBaseUrl';
import Navbar from '../components/Navbar';
import { isMemberBlocked } from '../utils/memberStatus';
import {
  parseLocalDate,
  toLocalDateStr,
  formatDisplayDate,
  addCalendarMonths,
  getDayAfter,
  getMemberRemainingMembership,
  calculateDurationFromDates,
} from '../utils/dateUtils';
import {
  Search, X, ChevronDown, Calendar, CreditCard, Smartphone,
  Banknote, Tag, Check, FileText, MessageCircle, Download,
  ArrowLeft, User, Clock, Zap, Star, Gift, Plus, Loader, Mail, RefreshCw, Pause
} from 'lucide-react';

// ─── Preset packages ────────────────────────────────────────────────────────
const PRESET_PACKAGES = [
  { id: 'basic', label: 'Basic', price: 1000, months: 1, color: 'bg-slate-100 border-slate-300 text-slate-700', accent: 'bg-slate-600', icon: Star },
  { id: 'standard', label: 'Standard', price: 2500, months: 3, color: 'bg-blue-50 border-blue-300 text-blue-700', accent: 'bg-blue-600', icon: Zap },
  { id: 'premium', label: 'Premium', price: 4500, months: 6, color: 'bg-amber-50 border-amber-300 text-amber-700', accent: 'bg-amber-500', icon: Star },
  { id: 'offer', label: 'Offer', price: 7500, months: 12, color: 'bg-red-50 border-red-300 text-red-700', accent: 'bg-red-600', icon: Gift },
  { id: 'custom', label: 'Custom', price: 0, months: 0, color: 'bg-violet-50 border-violet-300 text-violet-700', accent: 'bg-violet-600', icon: Plus },
];

// ─── UPI QR ─────────────────────────────────────────────────────────────────
// GPay/PhonePe require: upi://pay?pa=UPI_ID&pn=NAME&am=AMOUNT&cu=INR
// The data passed to QR must NOT be double-encoded — encode it once cleanly
const UpiQR = ({ amount, upiId, name }) => {
  // Build UPI deep link — spaces in name replaced with %20, no extra encoding
  const pa = upiId.trim();
  const pn = name.replace(/\s+/g, '%20');
  const am = parseFloat(amount).toFixed(2); // GPay needs 2 decimal places
  const upiString = `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=WFC%20Gym%20Payment`;

  // Pass the raw UPI string directly to QR API — do NOT encodeURIComponent here
  // because the QR API will handle encoding internally
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=10&data=${encodeURIComponent(upiString)}`;

  return (
    <div className="flex flex-col items-center gap-3 p-4 bg-white rounded-2xl border-2 border-violet-200 shadow-md w-full max-w-xs mx-auto">
      {/* QR Image */}
      <div className="bg-white p-2 rounded-xl border border-slate-100">
        <img
          src={qrUrl}
          alt="UPI QR Code"
          className="w-44 h-44 rounded-lg"
          onError={e => { e.target.style.display = 'none'; }}
        />
      </div>

      {/* UPI details */}
      <div className="text-center">
        <p className="text-sm font-bold text-slate-800">{name}</p>
        <p className="text-xs text-violet-600 font-mono mt-0.5">{upiId}</p>
      </div>

      {/* Amount badge */}
      <div className="bg-violet-600 text-white px-5 py-1.5 rounded-full text-sm font-black">
        ₹{parseFloat(amount).toLocaleString('en-IN')}
      </div>

      {/* Instructions */}
      <div className="text-center space-y-0.5">
        <p className="text-xs text-slate-500 font-medium">Scan with GPay · PhonePe · Paytm</p>
        <p className="text-[10px] text-slate-400">Amount is pre-filled · Confirm in your app</p>
      </div>

      {/* Debug: show raw UPI string so you can verify */}
      <details className="w-full">
        <summary className="text-[10px] text-slate-300 cursor-pointer text-center">View UPI link</summary>
        <p className="text-[9px] text-slate-400 break-all mt-1 bg-slate-50 p-2 rounded-lg font-mono">{upiString}</p>
      </details>
    </div>
  );
};

// ─── Shared script loader ─────────────────────────────────────────────────────
const loadScript = (src, globalVar) => new Promise((res, rej) => {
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

// ─── Invoice PDF — Wolverine Fitness Club branded style ──────────────────────
const generateInvoicePDF = async (invoiceData) => {
  const { member, pkg, amount, discount, finalAmount, paymentMethod, startDate, endDate, issuedDate, invoiceNo, paymentType, advanceAmount: advPaid, balanceAmount: balAmt } = invoiceData;
  const isPartly = paymentType === 'partly';

  await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'jspdf');

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = 210, H = 297, pad = 15;

  const fmtDate = (d) => d ? parseLocalDate(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '-';
  const fmtAmt  = (n) => `Rs. ${(n || 0).toLocaleString('en-IN')}`;

  const sdObj = startDate ? parseLocalDate(startDate) : null;
  const edObj = endDate   ? parseLocalDate(endDate)   : null;
  const sdStr = fmtDate(startDate);
  const edStr = fmtDate(endDate);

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
  doc.text(invoiceNo || '-', pad + 28, y);
  y += 8;

  doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
  doc.text('Issued On', pad, y);
  doc.setTextColor(...C.textDk);
  doc.text(issuedDate ? fmtDate(issuedDate) : fmtDate(new Date()), pad + 28, y);
  y += 10;

  // PAID badge (new payments are always paid or partial)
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
  doc.text(member.name || '-', pad + 5, y + 18);

  doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
  if (member.phone) doc.text(`- ${member.phone}`, pad + 5, y + 27);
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

  const tableRows = [
    ['Membership Package', `${pkg || '-'} Plan`],
    ['Payment Mode',        paymentMethod || '-'],
    ['Duration',            durationLabel],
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
  doc.text(fmtAmt(amount), W - pad - 5, y + 7, { align: 'right' });
  doc.setDrawColor(...C.border); doc.setLineWidth(0.2);
  doc.line(pad, y + rowH, W - pad, y + rowH);
  y += rowH;

  // Discount
  if ((discount || 0) > 0) {
    doc.setFillColor(...C.light); doc.rect(pad, y, tableW, rowH, 'F');
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
    doc.text('Discount Applied', pad + 5, y + 7);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.red);
    doc.text(`- ${fmtAmt(discount)}`, W - pad - 5, y + 7, { align: 'right' });
    doc.setDrawColor(...C.border); doc.setLineWidth(0.2);
    doc.line(pad, y + rowH, W - pad, y + rowH);
    y += rowH;
  }

  // Advance paid (partly)
  if (isPartly && (advPaid || 0) > 0) {
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.textGy);
    doc.text('Advance Paid', pad + 5, y + 7);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.textDk);
    doc.text(fmtAmt(advPaid), W - pad - 5, y + 7, { align: 'right' });
    doc.setDrawColor(...C.border); doc.setLineWidth(0.2);
    doc.line(pad, y + rowH, W - pad, y + rowH);
    y += rowH;
  }

  // TOTAL PAID / BALANCE DUE
  const totalLabel = isPartly ? 'BALANCE DUE' : 'TOTAL PAID';
  const totalValue = isPartly ? (balAmt || 0) : finalAmount;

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

// ─── Upload PDF via backend (signed Cloudinary upload — no preset needed) ────
const uploadPdfToCloudinary = async (pdfBlob, fileName) => {
  const formData = new FormData();
  formData.append('file', pdfBlob, fileName);
  formData.append('fileName', fileName);

  const res = await CustomBaseUrl.post('/upload-pdf', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

  if (!res.data?.url) throw new Error('PDF upload failed');
  return res.data.url;
};

// ─── Invoice Modal ───────────────────────────────────────────────────────────
const InvoiceModal = ({ data, onClose }) => {
  const { member, pkg, amount, discount, finalAmount, paymentType, advanceAmount: advPaid, balanceAmount: balAmt, paymentMethod, startDate, endDate, issuedDate, invoiceNo } = data;

  // stages: 'generating' | 'uploading' | 'ready' | 'error'
  const [stage, setStage] = useState('generating');
  const [pdfLocalUrl, setPdfLocalUrl] = useState(null);
  const [cloudUrl, setCloudUrl] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [sharingImg, setSharingImg] = useState(false);
  const invoiceRef = React.useRef(null);

  const fileName = `WFC-Invoice-${invoiceNo}-${(member.name || 'member').replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '-')}.pdf`;

  useEffect(() => {
    initPdf();
  }, []);

  const initPdf = async () => {
    try {
      // 1. Generate PDF
      setStage('generating');
      const doc = await generateInvoicePDF(data);
      const pdfBytes = doc.output('arraybuffer');
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const localUrl = URL.createObjectURL(blob);
      setPdfLocalUrl(localUrl);

      // 2. Upload to Cloudinary
      setStage('uploading');
      const url = await uploadPdfToCloudinary(blob, fileName);
      setCloudUrl(url);

      // Patch the saved payment with the PDF URL
      if (data.savedPaymentId && url) {
        try {
          await CustomBaseUrl.patch(`/reg-payments/pdf/${data.savedPaymentId}`, { pdfUrl: url });
        } catch (patchErr) {
          console.warn('Could not update PDF URL on server:', patchErr);
        }
      }

      setStage('ready');
    } catch (e) {
      console.error('PDF/upload error:', e);
      setErrorMsg(e.message || 'Something went wrong');
      setStage('error');
    }
  };

  const savePDF = () => {
    if (!pdfLocalUrl) return;
    const a = document.createElement('a');
    a.href = pdfLocalUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // ── Share Invoice as PDF via WhatsApp ────────────────────
  const shareInvoiceAsPDF = async () => {
    const phone = member.phone?.replace(/\D/g, '');
    if (!phone) { alert('No phone number for this member.'); return; }

    setSharingImg(true);
    try {
      if (!pdfLocalUrl) {
        alert('PDF not ready yet. Please wait.');
        return;
      }
      
      const a = document.createElement('a');
      a.href = pdfLocalUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      const message = `Hello ${member.name || 'Member'}, your payment invoice from WFC Enterprises is attached. Thank you.`;

      window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(message)}`, '_blank');

      const div = document.createElement('div');
      div.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#25D366;color:#fff;padding:14px 22px;border-radius:14px;font-size:14px;font-weight:600;z-index:99999;box-shadow:0 4px 20px rgba(0,0,0,.2);text-align:center;max-width:320px';
      div.innerHTML = '✅ Invoice PDF downloaded!<br><span style="font-weight:400;font-size:12px">Go to WhatsApp → click 📎 (Attach) → select Document → send the downloaded PDF</span>';
      document.body.appendChild(div);
      setTimeout(() => div.remove(), 7000);

    } catch (e) {
      console.error('PDF sharing error:', e);
      alert('Could not share invoice PDF. Please use Save PDF instead.');
    } finally {
      setSharingImg(false);
    }
  };

  const sendWhatsApp = () => {
    const phone = member.phone?.replace(/\D/g, '');

    const paymentLine = isPartly
      ? `💵 *Advance Paid:* ₹${(advPaid||0).toLocaleString('en-IN')}\n` +
        `⏳ *Balance Due:* ₹${(balAmt||0).toLocaleString('en-IN')}\n` +
        `_Please clear the balance at your earliest convenience._`
      : `✅ *Amount Paid:* ₹${finalAmount.toLocaleString('en-IN')} _(Full Payment)_`;

    const invoiceViewUrl = data.savedPaymentId
      ? `${PUBLIC_SERVER_URL}/api/v1/invoice/${data.savedPaymentId}`
      : cloudUrl || null;
    const pdfSection = invoiceViewUrl
      ? `🧾 *View Invoice:*\n${invoiceViewUrl}\n\n`
      : ``;

    const msg =
      `🏋️‍♂️ *WFC – Wolverine Fitness Club*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Dear *${member.name}*,\n\n` +
      `Thank you for your payment. Your membership has been successfully confirmed.\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `🧾 *PAYMENT RECEIPT*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📋 *Invoice No:*  ${invoiceNo}\n` +
      `🏢 *GSTIN:*  33BOAPH6375A1ZF\n` +
      `📦 *Package:*  ${pkg}\n` +
      `💳 *Payment Mode:*  ${paymentMethod.toUpperCase()}\n` +
      `💰 *Original Amount:*  ₹${amount.toLocaleString('en-IN')}\n` +
      (discount > 0 ? `🏷️ *Discount Applied:*  ₹${discount.toLocaleString('en-IN')}\n` : ``) +
      `${paymentLine}\n\n` +
      `📅 *Membership Start:*  ${parseLocalDate(startDate).toLocaleDateString('en-IN')}\n` +
      `📅 *Membership End:*  ${parseLocalDate(endDate).toLocaleDateString('en-IN')}\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `${pdfSection}` +
      `We look forward to supporting your fitness journey! 💪\n\n` +
      `📍 *Wolverine Fitness Club, Coimbatore*\n` +
      `_Reply to this message for any queries._`;

    window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  // ── Send Email ───────────────────────────────────────────────────────────────
  const [emailSending, setEmailSending] = React.useState(false);
  const [emailSent,    setEmailSent]    = React.useState(false);
  const [emailError,   setEmailError]   = React.useState('');

  const sendEmail = async () => {
    const email = member?.emails;
    if (!email) {
      setEmailError('This member has no email address on record.');
      return;
    }
    setEmailSending(true);
    setEmailError('');
    try {
      const res = await CustomBaseUrl.post(`/send-email`, {
        to:            email,
        memberName:    member.name,
        invoiceNo,
        amount:        amount,
        finalAmount:   finalAmount,
        balanceAmount: isPartly ? balAmt : 0,
        packageName:   pkg,
        startDate,
        endDate,
        paymentMode:   paymentMethod,
        pdfUrl:        cloudUrl || '',
        isReminder:    false,
      });
      if (res.data.success) {
        setEmailSent(true);
      } else {
        setEmailError(res.data.message || 'Email failed to send.');
      }
    } catch (e) {
      setEmailError('Network error — could not reach server.');
    } finally {
      setEmailSending(false);
    }
  };

  const isPartly = paymentType === 'partly';
  const rows = [
    ['Invoice No', invoiceNo],
    ['Member', member.name],
    ['Phone', member.phone || '—'],
    ['Package', pkg],
    ['Payment Mode', paymentMethod.toUpperCase()],
    ['Payment Type', isPartly ? '⚡ Partly (Advance)' : '✅ Full Payment'],
    ['Amount', `₹${amount.toLocaleString('en-IN')}`],
    ['Discount', discount > 0 ? `₹${discount.toLocaleString('en-IN')}` : '—'],
    ['Total Payable', `₹${finalAmount.toLocaleString('en-IN')}`],
    ...(isPartly ? [
      ['Advance Paid', `₹${(advPaid || 0).toLocaleString('en-IN')}`],
      ['Balance Due',  `₹${(balAmt  || 0).toLocaleString('en-IN')}`],
    ] : []),
    ['Start Date', parseLocalDate(startDate).toLocaleDateString('en-IN')],
    ['End Date', parseLocalDate(endDate).toLocaleDateString('en-IN')],
    ['Issued On', issuedDate ? parseLocalDate(issuedDate).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN')],
  ];

  const stageLabel = {
    generating: 'Generating PDF…',
    uploading: 'Uploading to cloud…',
    ready: 'Ready to send!',
    error: 'Something went wrong',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden" style={{ animation: 'popIn .2s ease' }}>

        {/* Header */}
        <div className="relative bg-gradient-to-br from-slate-900 to-red-900 text-white p-6 text-center">
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 bg-white/10 hover:bg-white/20 rounded-full transition-colors"
          >
            <X size={18} />
          </button>
          <img src="/logo.jpeg" alt="WFC logo" className="w-16 h-16 rounded-full object-cover mx-auto mb-1 border-2 border-white/80" />
          <h2 className="text-lg font-black tracking-wide">WFC – Wolverine Fitness Club</h2>
          <p className="text-slate-300 text-xs mt-1">Excellence in Fitness | Coimbatore</p>
          <p className="text-slate-400 text-[11px] mt-0.5">GSTIN: 33BOAPH6375A1ZF</p>
          <div className="mt-3 inline-block bg-white/10 px-3 py-1 rounded-full text-xs font-mono">{invoiceNo}</div>
        </div>

<div className="p-5 max-h-[65vh] overflow-y-auto">

          {/* Success badge */}
          <div className="flex items-center justify-center gap-2 bg-emerald-50 text-emerald-700 py-2 rounded-xl mb-4">
            <Check size={14} />
            <span className="text-xs font-semibold">Payment Successful</span>
          </div>

          {/* Invoice rows */}
          <div className="bg-slate-50 rounded-xl divide-y divide-slate-100 mb-4">
            {rows.map(([label, val]) => (
              <div key={label} className="flex justify-between items-center px-4 py-2.5">
                <span className="text-xs text-slate-500">{label}</span>
                <span className="text-xs font-semibold text-slate-800">{val}</span>
              </div>
            ))}
          </div>

          {/* Total / Advance / Balance */}
          {isPartly ? (
            <div className="mb-5 space-y-2">
              <div className="flex justify-between items-center bg-slate-100 rounded-xl px-4 py-2.5">
                <span className="text-xs text-slate-500">Total Payable</span>
                <span className="text-sm font-bold text-slate-800">₹{finalAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between items-center bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
                <span className="text-xs font-semibold text-amber-700">⚡ Advance Paid Now</span>
                <span className="text-lg font-black text-amber-700">₹{(advPaid || 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between items-center bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
                <span className="text-xs font-semibold text-red-600">⏳ Balance Due</span>
                <span className="text-lg font-black text-red-600">₹{(balAmt || 0).toLocaleString('en-IN')}</span>
              </div>
            </div>
          ) : (
            <div className="bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl px-4 py-3 flex justify-between items-center mb-5">
              <span className="text-sm font-medium">Total Paid</span>
              <span className="text-xl font-black">₹{finalAmount.toLocaleString('en-IN')}</span>
            </div>
          )}

          {/* Stage status bar */}
          <div className={`flex items-center gap-3 px-4 py-3 rounded-xl mb-4 text-xs font-medium ${
            stage === 'ready' ? 'bg-emerald-50 text-emerald-700' :
            stage === 'error' ? 'bg-red-50 text-red-700' :
            'bg-blue-50 text-blue-700'
          }`}>
            {(stage === 'generating' || stage === 'uploading') && (
              <Loader size={14} className="animate-spin flex-shrink-0" />
            )}
            {stage === 'ready' && <Check size={14} className="flex-shrink-0" />}
            {stage === 'error' && <span className="flex-shrink-0">⚠️</span>}
            <div>
              <p className="font-semibold">{stageLabel[stage]}</p>
              {stage === 'uploading' && <p className="text-[10px] opacity-70">Uploading PDF to cloud for WhatsApp link…</p>}
              {stage === 'ready' && cloudUrl && <p className="text-[10px] opacity-70 truncate">PDF hosted · tap WhatsApp to send link</p>}
              {stage === 'error' && <p className="text-[10px]">{errorMsg}</p>}
            </div>
          </div>

          {/* Retry upload if failed */}
          {stage === 'error' && pdfLocalUrl && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800 mb-4 flex items-center justify-between gap-3">
              <p className="font-medium">⚠️ Cloud upload failed. You can still save the PDF locally and send WhatsApp without the link.</p>
              <button onClick={initPdf}
                className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-semibold hover:bg-amber-700 transition whitespace-nowrap">
                Retry Upload
              </button>
            </div>
          )}

          {/* Buttons */}
          <div className="grid grid-cols-2 gap-3 mb-3">
            <button
              onClick={savePDF}
              disabled={!pdfLocalUrl}
              className="flex items-center justify-center gap-2 bg-slate-800 text-white py-3 rounded-xl text-sm font-semibold hover:bg-slate-700 active:scale-95 transition-all shadow disabled:opacity-40"
            >
              <Download size={15} />
              Save PDF
            </button>

            <button
              onClick={sendWhatsApp}
              disabled={stage === 'generating' || stage === 'uploading'}
              className="flex items-center justify-center gap-2 bg-[#25D366] text-white py-3 rounded-xl text-sm font-semibold hover:bg-[#1ebe5d] active:scale-95 transition-all shadow disabled:opacity-40"
            >
              {(stage === 'generating' || stage === 'uploading')
                ? <Loader size={15} className="animate-spin" />
                : <MessageCircle size={15} />
              }
              {stage === 'ready' ? 'WhatsApp Text' : stage === 'error' ? 'WhatsApp Text' : 'Please wait…'}
            </button>
          </div>

          {/* Send Invoice as PDF button */}
          <button
            onClick={shareInvoiceAsPDF}
            disabled={sharingImg || !pdfLocalUrl}
            className="w-full flex items-center justify-center gap-2 bg-[#25D366] text-white py-3 rounded-xl text-sm font-semibold hover:bg-[#1ebe5d] active:scale-95 transition-all shadow mb-3 disabled:opacity-50"
          >
            {sharingImg
              ? <><Loader size={15} className="animate-spin" /> Preparing PDF…</>
              : <><MessageCircle size={15} /> Send Invoice as PDF (WhatsApp)</>
            }
          </button>

{/* Email button */}
          <button
            onClick={sendEmail}
            disabled={emailSending || emailSent || !member?.emails}
            className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold active:scale-95 transition-all shadow ${
              emailSent
                ? 'bg-emerald-100 text-emerald-700 cursor-default'
                : !member?.emails
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
          >
            {emailSending
              ? <><Loader size={15} className="animate-spin" /> Sending Email…</>
              : emailSent
              ? <><Check size={15} /> Email Sent to {member.emails}</>
              : !member?.emails
              ? <><Mail size={15} /> No Email on Record</>
              : <><Mail size={15} /> Send Invoice by Email</>
            }
          </button>
          {emailError && (
            <p className="mt-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{emailError}</p>
          )}

          {stage === 'ready' && data.savedPaymentId && (
            <div className="mt-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-xs text-emerald-800">
              ✅ WhatsApp message will include a <strong>tap-to-view invoice link</strong> — opens in any browser.
            </div>
          )}

          <button onClick={onClose} className="mt-4 w-full text-slate-400 text-xs hover:text-slate-600 transition py-1">
            Close
          </button>
        </div>
      </div>
      <style>{`@keyframes popIn { from{opacity:0;transform:scale(.9)} to{opacity:1;transform:scale(1)} }`}</style>
    </div>
  );
};

// ─── Main AddPayment Page ────────────────────────────────────────────────────
const AddPayment = ({ editMember = null, embedded = false, onEditSuccess = null } = {}) => {
  const navigate  = useNavigate();
  const location  = useLocation();
  const renewal   = location.state || {};
  const isEditMode = !!editMember;

  const todayStr = toLocalDateStr(new Date());

  // Member search
  const [members, setMembers] = useState([]);
  const [blockEntries, setBlockEntries] = useState([]);
  const [search, setSearch] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedMember, setSelectedMember] = useState(editMember || null);

  // Existing payment edit state
  const [memberPayments, setMemberPayments] = useState([]);
  const [editingPayment, setEditingPayment] = useState(null);
  const [loadingExisting, setLoadingExisting] = useState(false);

  // Package
  const [selectedPkg, setSelectedPkg] = useState(null);
  const [customPkgName, setCustomPkgName] = useState('');
  const [durationType, setDurationType] = useState('months'); // months | custom
  const [durationMonths, setDurationMonths] = useState(1);
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(addCalendarMonths(todayStr, 1));
  const [isStartDateModified, setIsStartDateModified] = useState(false);
  const [membershipInfo, setMembershipInfo] = useState({
    hasActive: false,
    remainingDays: 0,
    endDate: null,
    suggestedStart: todayStr,
  });
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [issuedDate, setIssuedDate] = useState(todayStr);

  // Payment
  const [amount, setAmount] = useState('');
  const [discount, setDiscount] = useState('');
  const [paymentType, setPaymentType] = useState('full');   // 'full' | 'partly'
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [nextDueDate, setNextDueDate] = useState('');

  // UI state
  const [loading, setLoading] = useState(false);
  const [invoiceData, setInvoiceData] = useState(null);
  const searchRef = useRef(null);

  const isRenewal = !isEditMode && !!renewal.isRenewal;

  const pickCurrentPayment = (payments, member) => {
    if (!Array.isArray(payments) || payments.length === 0) return null;
    const memberEndStr = member?.endDate ? toLocalDateStr(member.endDate) : '';
    if (memberEndStr) {
      const exact = payments.find(p => p.endDate && toLocalDateStr(p.endDate) === memberEndStr);
      if (exact) return exact;
    }
    return [...payments].sort((a, b) => {
      const aEnd = a.endDate ? new Date(a.endDate).getTime() : 0;
      const bEnd = b.endDate ? new Date(b.endDate).getTime() : 0;
      if (bEnd !== aEnd) return bEnd - aEnd;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    })[0];
  };

  const populateFormFromPayment = (payment, member) => {
    setEditingPayment(payment || null);
    setSelectedMember(member);
    setSearch(member?.name || '');

    const startStr = payment?.startDate
      ? toLocalDateStr(payment.startDate)
      : (member?.startDate ? toLocalDateStr(member.startDate) : todayStr);
    const endStr = payment?.endDate
      ? toLocalDateStr(payment.endDate)
      : (member?.endDate ? toLocalDateStr(member.endDate) : addCalendarMonths(startStr, 1));

    const rawPkg = (payment?.package || member?.packages || '').trim();
    const pkgLower = rawPkg.toLowerCase();
    const matchedPreset = PRESET_PACKAGES.find(
      p => p.id !== 'custom' && (pkgLower === p.label.toLowerCase() || pkgLower.startsWith(`${p.label.toLowerCase()} (`))
    );

    const dur = calculateDurationFromDates(startStr, endStr);
    const exactMonthMatch =
      matchedPreset &&
      dur.months >= 1 &&
      dur.months <= 12 &&
      addCalendarMonths(startStr, dur.months) === endStr;

    if (exactMonthMatch) {
      setSelectedPkg(matchedPreset.id);
      setDurationType('months');
      setDurationMonths(dur.months);
      setStartDate(startStr);
      setEndDate(endStr);
      setCustomStart(startStr);
      setCustomEnd(endStr);
      setCustomPkgName('');
    } else if (rawPkg || payment) {
      setSelectedPkg('custom');
      setCustomPkgName(rawPkg || 'Custom');
      setDurationType('custom');
      setDurationMonths(dur.months >= 1 && dur.months <= 12 ? dur.months : (matchedPreset?.months || 1));
      setStartDate(startStr);
      setEndDate(endStr);
      setCustomStart(startStr);
      setCustomEnd(endStr);
    }

    setIssuedDate(
      payment?.issuedDate
        ? toLocalDateStr(payment.issuedDate)
        : (payment?.createdAt ? toLocalDateStr(payment.createdAt) : todayStr)
    );
    setAmount(payment?.amount !== undefined && payment?.amount !== null ? String(payment.amount) : '');
    setDiscount(payment?.discount ? String(payment.discount) : '');

    const pType = payment?.paymentType || 'full';
    setPaymentType(pType);
    setAdvanceAmount(pType === 'partly' && payment?.advanceAmount !== undefined ? String(payment.advanceAmount) : '');
    const due = payment?.nextDueDate || payment?.dueDate;
    setNextDueDate(due ? toLocalDateStr(due) : '');
    setPaymentMethod(payment?.paymentMode || 'cash');
    setIsStartDateModified(false);
  };

  const loadMemberForEdit = async (memberToLoad) => {
    if (!memberToLoad?._id) return;
    setLoadingExisting(true);
    try {
      const [memberRes, paymentsRes] = await Promise.allSettled([
        CustomBaseUrl.get(`/fetchone/${memberToLoad._id}`),
        CustomBaseUrl.get(`/reg-payments/member/${memberToLoad._id}`),
      ]);
      const freshMember = memberRes.status === 'fulfilled' && memberRes.value.data?.data
        ? memberRes.value.data.data
        : memberToLoad;
      const payments = paymentsRes.status === 'fulfilled'
        ? (paymentsRes.value.data?.payments || [])
        : [];

      setMemberPayments(payments);
      setMembershipInfo(getMemberRemainingMembership(freshMember, payments));
      const currentPayment = pickCurrentPayment(payments, freshMember);
      populateFormFromPayment(currentPayment, freshMember);
    } catch (e) {
      console.error('Failed to load member payment for editing:', e);
      populateFormFromPayment(null, memberToLoad);
    } finally {
      setLoadingExisting(false);
    }
  };

  useEffect(() => {
    if (isEditMode) {
      loadMemberForEdit(editMember);
    } else {
      fetchMembers();
    }
  // eslint-disable-next-line
  }, [editMember?._id]);

  const updateMembershipAndDates = async (member, months = durationMonths) => {
    const effectiveMonths = Number(months) || 1;
    if (!member) {
      const fallbackInfo = {
        hasActive: false,
        remainingDays: 0,
        endDate: null,
        suggestedStart: todayStr,
      };
      setMembershipInfo(fallbackInfo);
      setStartDate(todayStr);
      setIsStartDateModified(false);
      setEndDate(addCalendarMonths(todayStr, effectiveMonths));
      setCustomStart(todayStr);
      return;
    }

    let payments = [];
    try {
      const res = await CustomBaseUrl.get(`/reg-payments/member/${member._id}`);
      payments = res.data?.payments || [];
    } catch (e) {
      // Fallback to member.endDate
    }

    const info = getMemberRemainingMembership(member, payments);
    setMembershipInfo(info);

    const targetStart = info.hasActive ? info.suggestedStart : todayStr;
    setStartDate(targetStart);
    setIsStartDateModified(false);
    setEndDate(addCalendarMonths(targetStart, effectiveMonths));
    setCustomStart(targetStart);
  };

  // Pre-fill from renewal state after members list loads
  useEffect(() => {
    if (isEditMode || !renewal.renewMember) return;
    const m = renewal.renewMember;
    setSelectedMember(m);
    setSearch(m.name);
    let initialMonths = 1;
    if (renewal.renewPackage) {
      setSelectedPkg(renewal.renewPackage);
      if (renewal.renewPackage === 'custom') {
        setDurationType('custom');
        setCustomPkgName(renewal.renewPkgLabel || '');
      } else {
        setDurationType('months');
      }
    }
    if (renewal.renewMonths) {
      setDurationMonths(renewal.renewMonths);
      initialMonths = renewal.renewMonths;
    }
    if (renewal.renewAmount) {
      setAmount(String(renewal.renewAmount));
    }
    updateMembershipAndDates(m, initialMonths);
  // eslint-disable-next-line
  }, []);

  const fetchMembers = async () => {
    try {
      const [membersRes, blockRes] = await Promise.allSettled([
        CustomBaseUrl.get('/fetch'),
        CustomBaseUrl.get('/block-list'),
      ]);
      if (membersRes.status === 'fulfilled') setMembers(membersRes.value.data?.data || []);
      if (blockRes.status === 'fulfilled') setBlockEntries(blockRes.value.data?.data || []);
    } catch (e) { console.error(e); }
  };

  // Filtered members for dropdown
  const filtered = members.filter(m => {
    if (isMemberBlocked(m, blockEntries)) return false;
    return m.name?.toLowerCase().includes(search.toLowerCase()) || m.phone?.includes(search);
  }).slice(0, 8);

  const selectMember = (m) => {
    setSelectedMember(m);
    setSearch(m.name);
    setShowDropdown(false);
    updateMembershipAndDates(m, durationMonths);
  };

  const clearMember = () => {
    setSelectedMember(null);
    setSearch('');
    updateMembershipAndDates(null, durationMonths);
  };

  // When package selected, auto-fill amount and recalculate end date
  const handlePkgSelect = (pkg) => {
    setSelectedPkg(pkg.id);
    if (pkg.id !== 'custom') {
      setDurationType('months');
      const months = pkg.months || 1;
      setDurationMonths(months);
      setAmount(String(pkg.price));
      const activeStart = startDate || (membershipInfo.hasActive && !isEditMode ? membershipInfo.suggestedStart : todayStr);
      setEndDate(addCalendarMonths(activeStart, months));
    } else {
      setDurationType('custom');
      if (!isEditMode) {
        setAmount('');
      }
      if (!customStart) {
        setCustomStart(startDate || (membershipInfo.hasActive && !isEditMode ? membershipInfo.suggestedStart : todayStr));
      }
      if (isEditMode && !customEnd && endDate) {
        setCustomEnd(endDate);
      }
    }
  };

  const handleDurationChange = (m) => {
    setDurationMonths(m);
    const activeStart = startDate || (membershipInfo.hasActive ? membershipInfo.suggestedStart : todayStr);
    setEndDate(addCalendarMonths(activeStart, m));
  };

  const handleStartDateChange = (newDateStr) => {
    setStartDate(newDateStr);
    setIsStartDateModified(true);
    if (newDateStr) {
      setEndDate(addCalendarMonths(newDateStr, durationMonths));
    } else {
      setEndDate('');
    }
  };

  const resetToSuggestedDate = () => {
    const suggested = membershipInfo.hasActive ? membershipInfo.suggestedStart : todayStr;
    setStartDate(suggested);
    setIsStartDateModified(false);
    setEndDate(addCalendarMonths(suggested, durationMonths));
  };

  // Compute dates
  const getDateRange = () => {
    if (selectedPkg === 'custom') {
      return { startDate: customStart, endDate: customEnd };
    }
    const finalStart = startDate || (membershipInfo.hasActive ? membershipInfo.suggestedStart : todayStr);
    const finalEnd   = endDate   || addCalendarMonths(finalStart, durationMonths);
    return {
      startDate: finalStart,
      endDate:   finalEnd,
    };
  };

  const totalAfterDiscount = Math.max(0, (parseFloat(amount) || 0) - (parseFloat(discount) || 0));
  const finalAmount = totalAfterDiscount; // total payable (used for UPI QR)
  const advancePaid = paymentType === 'partly' ? Math.max(0, parseFloat(advanceAmount) || 0) : totalAfterDiscount;
  const balanceAmount = paymentType === 'partly' ? Math.max(0, totalAfterDiscount - advancePaid) : 0;

  const handlePayment = async () => {
    if (!selectedMember) return alert('Please select a member');
    if (!selectedPkg) return alert('Please select a package');
    if (!amount || parseFloat(amount) <= 0) return alert('Please enter amount');
    if (selectedPkg === 'custom' && !customPkgName) return alert('Enter custom package name');
    if (selectedPkg === 'custom' && (!customStart || !customEnd)) return alert('Select date range');
    if (selectedPkg === 'custom' && new Date(customEnd) <= new Date(customStart)) return alert('End date must be after start date');
    if (selectedPkg !== 'custom' && (!startDate || !endDate)) return alert('Start date and end date are required');
    if (selectedPkg !== 'custom' && new Date(endDate) <= new Date(startDate)) return alert('End date must be after start date');
    if (paymentType === 'partly' && (!isEditMode || balanceAmount > 0) && !nextDueDate) return alert('Please select the next due date');

    setLoading(true);
    try {
      const { startDate: finalStartDate, endDate: finalEndDate } = getDateRange();
      const pkgLabel = selectedPkg === 'custom'
        ? customPkgName
        : PRESET_PACKAGES.find(p => p.id === selectedPkg)?.label;

      // ── Save payment to MongoDB via backend ─────────────────────────────────
      const totalAftDiscount = Math.max(0, parseFloat(amount) - (parseFloat(discount) || 0));
      const advPaid = paymentType === 'partly' ? Math.max(0, parseFloat(advanceAmount) || 0) : totalAftDiscount;
      const balAmt  = paymentType === 'partly' ? Math.max(0, totalAftDiscount - advPaid) : 0;

      if (isEditMode && editingPayment?._id) {
        const updatePayload = {
          package:       pkgLabel,
          amount:        parseFloat(amount),
          discount:      parseFloat(discount) || 0,
          finalAmount:   totalAftDiscount,
          paymentType,
          advanceAmount: advPaid,
          balanceAmount: balAmt,
          nextDueDate:   paymentType === 'partly' ? (nextDueDate || null) : null,
          dueDate:       paymentType === 'partly' ? (nextDueDate || null) : null,
          paymentMode:   paymentMethod,
          startDate:     finalStartDate,
          endDate:       finalEndDate,
          issuedDate,
          duration:      selectedPkg === 'custom' ? null : Number(durationMonths),
          paymentStatus: 'completed',
          ...(balAmt === 0 ? { writtenOff: false, writtenOffAt: null } : {}),
        };

        const res = await CustomBaseUrl.put(`/reg-payments/${editingPayment._id}`, updatePayload);
        if (!res.data.success) {
          throw new Error(res.data.message || 'Failed to update payment');
        }

        const updatedPayment = res.data.payment;
        const updatedMember = res.data.member || selectedMember;
        setEditingPayment(updatedPayment);
        setMemberPayments(prev => prev.map(p => p._id === updatedPayment._id ? updatedPayment : p));
        if (updatedMember) setSelectedMember(updatedMember);

        if (onEditSuccess) {
          onEditSuccess(updatedMember, updatedPayment);
        }
        return;
      }

      const payload = {
        registrationId: selectedMember._id,
        package:        pkgLabel,
        amount:         parseFloat(amount),
        discount:       parseFloat(discount) || 0,
        finalAmount:    totalAftDiscount,
        paymentType,                    // 'full' | 'partly'
        isRenewal:      isRenewal || membershipInfo.hasActive,
        advanceAmount:  advPaid,        // amount paid now
        balanceAmount:  balAmt,         // remaining due
        nextDueDate:    paymentType === 'partly' ? nextDueDate : null,
        paymentMode:    paymentMethod,
        startDate:      finalStartDate,
        endDate:        finalEndDate,
        issuedDate,
        renewalDate:    new Date().toISOString(),
        duration:       selectedPkg === 'custom' ? null : Number(durationMonths),
        paymentStatus:  'completed',
        pdfUrl:         '',
      };

      const res = await CustomBaseUrl.post(`/reg-payments`, payload);

      if (!res.data.success) {
        throw new Error(res.data.message || 'Failed to save payment');
      }

      if (isEditMode) {
        let syncedMember = selectedMember;
        try {
          const mRes = await CustomBaseUrl.get(`/fetchone/${selectedMember._id}`);
          if (mRes.data?.data) syncedMember = mRes.data.data;
        } catch (err) { /* fallback to existing member */ }
        setEditingPayment(res.data.payment);
        setMemberPayments(prev => [res.data.payment, ...prev]);
        setSelectedMember(syncedMember);
        if (onEditSuccess) {
          onEditSuccess(syncedMember, res.data.payment);
        }
        return;
      }

      // Note: the backend automatically records the collected amount as
      // Income → Admission when the reg-payment is created (see
      // regPaymentController.js#createRegPayment).

      const invoiceNo = res.data.payment.invoiceNo;

      // ── Show invoice modal ──────────────────────────────────────────────────
      setInvoiceData({
        member: selectedMember,
        pkg: pkgLabel,
        amount: parseFloat(amount),
        discount: parseFloat(discount) || 0,
        finalAmount: payload.finalAmount,
        paymentType,
        advanceAmount: advPaid,
        balanceAmount: balAmt,
        paymentMethod,
        startDate: finalStartDate,
        endDate: finalEndDate,
        issuedDate,
        invoiceNo,
        savedPaymentId: res.data.payment._id,
      });
    } catch (e) {
      console.error('Payment error:', e);
      alert('Payment failed: ' + (e.response?.data?.message || e.message));
    } finally {
      setLoading(false);
    }
  };

  const pkgNameForDisplay = selectedPkg === 'custom'
    ? (customPkgName || 'Custom')
    : PRESET_PACKAGES.find(p => p.id === selectedPkg)?.label || '';

  if (isEditMode && loadingExisting) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader size={24} className="animate-spin text-red-600" />
        <p className="text-sm font-medium">Loading member payment details…</p>
      </div>
    );
  }

  return (
    <div className={embedded ? "w-full" : "min-h-screen bg-slate-300 "}>
      {!embedded && <Navbar />}

      <div className={embedded ? "w-full" : "max-w-2xl mx-auto px-4 py-8"}>

        {/* Header */}
        {!embedded && (
          <div className="flex items-center gap-3 mb-7">
            <button type="button" onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-slate-200 transition">
              <ArrowLeft size={18} className="text-slate-600" />
            </button>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900">{isEditMode ? 'Edit Payment' : isRenewal ? 'Renew Membership' : 'New Payment'}</h1>
                {isRenewal && (
                  <span className="text-xs bg-violet-100 text-violet-700 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                    <RefreshCw size={10} /> Renewal
                  </span>
                )}
              </div>
              <p className="text-slate-500 text-sm">{isEditMode ? `Updating payment for ${selectedMember?.name || ''}` : isRenewal ? `Renewing plan for ${renewal.renewMember?.name || ''}` : 'Create a membership payment'}</p>
            </div>
          </div>
        )}

        {/* ── STEP 1: Member ── */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 mb-4">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">1 · Member</p>

          {!isEditMode && (
            <div className="relative" ref={searchRef}>
              <div className="flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-red-400 focus-within:border-transparent bg-slate-50">
                <Search size={15} className="text-slate-400 flex-shrink-0" />
                <input
                  value={search}
                  onChange={e => { setSearch(e.target.value); setShowDropdown(true); setSelectedMember(null); }}
                  onFocus={() => setShowDropdown(true)}
                  placeholder="Search member by name or phone…"
                  className="flex-1 bg-transparent text-sm outline-none text-slate-800 placeholder-slate-400"
                />
                {search && (
                  <button type="button" onClick={clearMember}><X size={14} className="text-slate-400" /></button>
                )}
              </div>

              {/* Dropdown */}
              {showDropdown && search && filtered.length > 0 && !selectedMember && (
                <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white rounded-xl shadow-xl border border-slate-100 overflow-hidden">
                  {filtered.map(m => (
                    <button
                      type="button"
                      key={m._id}
                      onClick={() => selectMember(m)}
                      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 text-left transition"
                    >
                      {m.images?.profileImage ? (
                        <img src={m.images.profileImage} alt={m.name} className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center text-red-600 font-bold text-xs flex-shrink-0">
                          {m.name?.[0]?.toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{m.name}</p>
                        <p className="text-xs text-slate-400">{m.phone} · {m.packages || 'No plan'}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Selected member chip */}
          {selectedMember && (
            <div className={`${isEditMode ? '' : 'mt-3 '}flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3`}>
              {selectedMember.images?.profileImage ? (
                <img src={selectedMember.images.profileImage} alt={selectedMember.name} className="w-10 h-10 rounded-full object-cover flex-shrink-0" />
              ) : (
                <div className="w-10 h-10 rounded-full bg-red-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                  {selectedMember.name?.[0]?.toUpperCase()}
                </div>
              )}
              <div className="flex-1">
                <p className="font-semibold text-slate-900 text-sm">{selectedMember.name}</p>
                <p className="text-xs text-slate-500">{selectedMember.phone} · Age {selectedMember.age}</p>
              </div>
              <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded-full">Selected</span>
            </div>
          )}

          {/* Existing payment info in Edit mode */}
          {isEditMode && editingPayment && (
            <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <FileText size={14} className="text-slate-500 flex-shrink-0" />
                <span className="font-semibold text-slate-700">Editing Invoice:</span>
                <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">{editingPayment.invoiceNo}</span>
                {editingPayment.paymentHistory?.length > 0 && (
                  <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-medium">
                    {editingPayment.paymentHistory.length} transaction{editingPayment.paymentHistory.length > 1 ? 's' : ''} preserved
                  </span>
                )}
              </div>
              {memberPayments.length > 1 && (
                <select
                  value={editingPayment._id}
                  onChange={(e) => {
                    const chosen = memberPayments.find(p => p._id === e.target.value);
                    if (chosen) populateFormFromPayment(chosen, selectedMember);
                  }}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-red-400"
                >
                  {memberPayments.map(p => (
                    <option key={p._id} value={p._id}>
                      {p.invoiceNo} · {p.package} ({p.startDate ? formatDisplayDate(p.startDate) : '—'})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {isEditMode && !loadingExisting && !editingPayment && (
            <div className="mt-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-800">
              No previous payment record found for this member. Saving will create their initial payment record.
            </div>
          )}

          {selectedMember && (selectedMember.isOnHold || selectedMember.status === 'hold') && (
            <div className="mt-2.5 flex items-start gap-2.5 bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 text-xs text-blue-800">
              <Pause size={14} className="text-blue-600 mt-0.5 shrink-0" />
              <div>
                <p className="font-bold text-blue-900">Member package is currently ON HOLD</p>
                <p className="text-[11px] text-blue-700 mt-0.5">
                  Remaining membership days ({selectedMember.frozenRemainingDays ?? 0} days) are frozen. Auto-resume date: {selectedMember.scheduledResumeDate ? new Date(selectedMember.scheduledResumeDate).toLocaleDateString('en-IN') : 'within 30 days'}. Adding a package will schedule it after the current held package period.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* ── STEP 2: Package ── */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 mb-4">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">2 · Package</p>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {PRESET_PACKAGES.map(pkg => {
              const Icon = pkg.icon;
              const active = selectedPkg === pkg.id;
              return (
                <button
                  type="button"
                  key={pkg.id}
                  onClick={() => handlePkgSelect(pkg)}
                  className={`flex flex-col items-center gap-1 p-2.5 rounded-xl border-2 transition-all text-center ${
                    active ? 'border-red-500 bg-red-50 shadow-sm scale-[1.03]' : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <Icon size={16} className={active ? 'text-red-600' : 'text-slate-400'} />
                  <span className={`text-xs font-bold ${active ? 'text-red-700' : 'text-slate-600'}`}>{pkg.label}</span>
                  {pkg.price > 0 && (
                    <span className={`text-[10px] ${active ? 'text-red-500' : 'text-slate-400'}`}>₹{(pkg.price/100).toFixed(0)}k</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Custom package name */}
          {selectedPkg === 'custom' && (
            <input
              value={customPkgName}
              onChange={e => setCustomPkgName(e.target.value)}
              placeholder="Enter custom package name…"
              className="mt-3 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
            />
          )}

          {/* Duration & Dates */}
          {selectedPkg && (
            <div className="mt-4 space-y-4">
              {selectedPkg !== 'custom' ? (
                <>
                  {/* Duration (Months) */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-semibold text-slate-500">Duration (Months)</p>
                      <span className="text-xs font-bold text-red-600 bg-red-50 px-2.5 py-0.5 rounded-md border border-red-100">
                        {durationMonths} Month{durationMonths > 1 ? 's' : ''}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
                      {[1,2,3,4,5,6,7,8,9,10,11,12].map(m => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => handleDurationChange(m)}
                          className={`py-2 rounded-lg text-xs font-bold border transition ${
                            durationMonths === m
                              ? 'bg-red-600 text-white border-red-600 shadow-sm'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-red-300 hover:bg-slate-100'
                          }`}
                        >
                          {m}mo
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Start Date & Auto End Date */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {/* Start Date */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                          <Calendar size={13} className="text-red-500" /> Start Date
                        </label>
                        {isStartDateModified && (
                          <span className="text-[10px] text-amber-600 font-semibold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                            Modified
                          </span>
                        )}
                      </div>
                      <input
                        type="date"
                        value={startDate}
                        onChange={e => handleStartDateChange(e.target.value)}
                        className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-400 bg-white"
                      />
                    </div>

                    {/* Calculated End Date */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                          <Calendar size={13} className="text-emerald-500" /> End Date
                        </label>
                        <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Auto-calculated
                        </span>
                      </div>
                      <div className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 bg-slate-50 flex items-center justify-between">
                        <span>{endDate ? formatDisplayDate(endDate) : '—'}</span>
                        <span className="text-xs font-medium text-slate-400">
                          +{durationMonths}mo
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Distinguished notification when effective start date differs from today */}
                  {!isEditMode && membershipInfo.hasActive && membershipInfo.suggestedStart !== todayStr && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1.5">
                      <div className="flex items-center justify-between flex-wrap gap-1 font-semibold">
                        <span className="flex items-center gap-1.5 text-amber-800 font-bold">
                          <Clock size={14} className="text-amber-600" />
                          Existing Membership Active · {membershipInfo.remainingDays} day{membershipInfo.remainingDays === 1 ? '' : 's'} remaining
                        </span>
                        <span className="text-[11px] text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full font-medium">
                          Today: {formatDisplayDate(todayStr)}
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        Package automatically starts on <strong>{formatDisplayDate(membershipInfo.suggestedStart)}</strong> (day after current plan ends on {formatDisplayDate(membershipInfo.endDate)}).
                      </p>
                      {isStartDateModified ? (
                        <div className="pt-1 flex items-center gap-2">
                          <span className="text-[11px] text-amber-700 font-medium">Start Date was manually adjusted.</span>
                          <button
                            type="button"
                            onClick={resetToSuggestedDate}
                            className="text-[11px] font-bold text-red-600 hover:text-red-700 underline"
                          >
                            Reset to suggested date ({formatDisplayDate(membershipInfo.suggestedStart)})
                          </button>
                        </div>
                      ) : (
                        <p className="text-[10px] text-amber-600 italic">
                          You can manually modify the Start Date above if you wish to begin on a different date.
                        </p>
                      )}
                    </div>
                  )}

                  {!isEditMode && !membershipInfo.hasActive && (
                    <p className="text-[11px] text-slate-400">
                      Start Date defaults to today ({formatDisplayDate(todayStr)}). End Date is calculated automatically.
                    </p>
                  )}
                </>
              ) : (
                /* Custom Package: manual From/To date range */
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-slate-500">Custom Date Range</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-500 mb-1 block">From Date</label>
                      <input
                        type="date"
                        value={customStart}
                        onChange={e => setCustomStart(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 mb-1 block">To Date</label>
                      <input
                        type="date"
                        value={customEnd}
                        onChange={e => setCustomEnd(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
                      />
                    </div>
                  </div>
                  {!isEditMode && membershipInfo.hasActive && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                      Member has {membershipInfo.remainingDays} days remaining (expires {formatDisplayDate(membershipInfo.endDate)}). Suggested From Date: {formatDisplayDate(membershipInfo.suggestedStart)}.
                    </p>
                  )}
                </div>
              )}

              {/* Issued Date */}
              <div className="pt-2 border-t border-slate-100">
                <label className="text-xs text-slate-500 mb-1 block">Issued Date</label>
                <input
                  type="date"
                  value={issuedDate}
                  onChange={e => setIssuedDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
                />
              </div>
            </div>
          )}
        </div>

        {/* ── STEP 3: Amount ── */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 mb-4">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">3 · Amount</p>

          {/* Amount + Discount */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <div>
              <label className="text-xs text-slate-500 mb-1.5 block">Amount (₹)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">₹</span>
                <input
                  type="number"
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  placeholder="0"
                  className="w-full pl-7 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-red-400"
                />
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1.5 block">Discount (₹)</label>
              <div className="relative">
                <Tag size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="number"
                  value={discount}
                  onChange={e => setDiscount(e.target.value)}
                  placeholder="0"
                  className="w-full pl-8 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
                />
              </div>
            </div>
          </div>

          {/* Total after discount */}
          {amount && (
            <div className="bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl px-4 py-3 flex justify-between items-center mb-4">
              <span className="text-sm font-medium opacity-90">Total Payable</span>
              <span className="text-xl font-black">₹{totalAfterDiscount.toLocaleString('en-IN')}</span>
            </div>
          )}

          {/* Payment Type toggle */}
          <div className="mb-4">
            <p className="text-xs font-semibold text-slate-500 mb-2">Payment Type</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setPaymentType('full'); setAdvanceAmount(''); }}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 text-sm font-semibold transition-all ${
                  paymentType === 'full'
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <Check size={15} />
                Full Payment
              </button>
              <button
                type="button"
                onClick={() => setPaymentType('partly')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 text-sm font-semibold transition-all ${
                  paymentType === 'partly'
                    ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <Clock size={15} />
                Partly (Advance)
              </button>
            </div>
          </div>

          {/* Partly payment fields */}
          {paymentType === 'partly' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
              {/* Advance Amount */}
              <div>
                <label className="text-xs font-semibold text-amber-700 mb-1.5 block">Advance Paid (₹)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-500 text-sm font-bold">₹</span>
                  <input
                    type="number"
                    value={advanceAmount}
                    onChange={e => setAdvanceAmount(e.target.value)}
                    placeholder="0"
                    max={totalAfterDiscount}
                    className="w-full pl-7 pr-3 py-2.5 border border-amber-300 rounded-xl text-sm font-bold text-amber-800 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>

              {/* Balance Amount — readonly */}
              <div>
                <label className="text-xs font-semibold text-red-600 mb-1.5 block">Balance Due (₹)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-red-400 text-sm font-bold">₹</span>
                  <input
                    type="number"
                    value={balanceAmount || ''}
                    readOnly
                    placeholder="0"
                    className="w-full pl-7 pr-3 py-2.5 border border-red-200 rounded-xl text-sm font-bold text-red-600 bg-red-50 cursor-not-allowed focus:outline-none"
                  />
                </div>
              </div>

              {/* Summary row */}
              {advanceAmount && (
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between bg-white rounded-lg px-3 py-2 border border-amber-200 text-xs">
                  <span className="text-slate-500">Total <span className="font-bold text-slate-800">₹{totalAfterDiscount.toLocaleString('en-IN')}</span></span>
                  <span className="text-slate-300">−</span>
                  <span className="text-slate-500">Advance <span className="font-bold text-amber-700">₹{advancePaid.toLocaleString('en-IN')}</span></span>
                  <span className="text-slate-300">=</span>
                  <span className="text-slate-500">Balance <span className="font-bold text-red-600">₹{balanceAmount.toLocaleString('en-IN')}</span></span>
                </div>
              )}

              {/* Next Due Date */}
              <div className="sm:col-span-2 mt-2">
                <label className="text-xs font-semibold text-amber-700 mb-1.5 block">Next Due Date</label>
                <input
                  type="date"
                  value={nextDueDate}
                  onChange={e => setNextDueDate(e.target.value)}
                  className="w-full px-3 py-2.5 border border-amber-300 rounded-xl text-sm text-amber-800 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            </div>
          )}
        </div>

        {/* ── STEP 4: Payment Method ── */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 mb-6">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">4 · Payment Method</p>

          <div className="grid grid-cols-3 gap-3">
            {[
              { id: 'cash', label: 'Cash', Icon: Banknote, color: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
              { id: 'upi', label: 'UPI', Icon: Smartphone, color: 'text-violet-600 bg-violet-50 border-violet-200' },
              { id: 'card', label: 'Card', Icon: CreditCard, color: 'text-blue-600 bg-blue-50 border-blue-200' },
            ].map(({ id, label, Icon, color }) => (
              <button
                type="button"
                key={id}
                onClick={() => setPaymentMethod(id)}
                className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border-2 transition-all ${
                  paymentMethod === id
                    ? `${color} border-current shadow-sm scale-[1.03]`
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300'
                }`}
              >
                <Icon size={20} />
                <span className="text-xs font-bold">{label}</span>
              </button>
            ))}
          </div>

          {/* UPI QR */}
          {paymentMethod === 'upi' && (paymentType === 'partly' ? advancePaid : finalAmount) > 0 && (
            <div className="mt-4">
              <UpiQR
                amount={paymentType === 'partly' ? advancePaid : finalAmount}
                upiId="hari38918@okaxis"
                name="Harish R"
              />
            </div>
          )}
          {paymentMethod === 'upi' && (paymentType === 'partly' ? advancePaid : finalAmount) === 0 && (
            <p className="mt-3 text-center text-xs text-slate-400">Enter amount above to show QR code</p>
          )}
        </div>

        {/* ── Summary preview ── */}
        {selectedMember && selectedPkg && amount && (
          <div className="bg-slate-800 text-white rounded-2xl p-4 mb-5 text-sm">
            <p className="text-slate-400 text-xs uppercase tracking-widest mb-2">Summary</p>
            <div className="grid grid-cols-2 gap-y-1.5 text-xs">
              <span className="text-slate-400">Member</span><span className="font-semibold">{selectedMember.name}</span>
              <span className="text-slate-400">Package</span><span className="font-semibold">{pkgNameForDisplay}</span>
              <span className="text-slate-400">Duration</span>
              <span className="font-semibold">
                {durationType === 'months' ? `${durationMonths} month${durationMonths > 1 ? 's' : ''}` : `${customStart} → ${customEnd}`}
              </span>
              <span className="text-slate-400">Mode</span><span className="font-semibold capitalize">{paymentMethod}</span>
              <span className="text-slate-400">Total</span><span className="font-black text-red-400 text-sm">₹{totalAfterDiscount.toLocaleString('en-IN')}</span>
              <span className="text-slate-400">Payment</span>
              <span className={`font-bold text-sm ${paymentType === 'full' ? 'text-emerald-400' : 'text-amber-400'}`}>
                {paymentType === 'full' ? 'Full Payment' : 'Partly (Advance)'}
              </span>
              {paymentType === 'partly' && advanceAmount && <>
                <span className="text-slate-400">Advance</span><span className="font-bold text-amber-400">₹{advancePaid.toLocaleString('en-IN')}</span>
                <span className="text-slate-400">Balance</span><span className="font-bold text-red-400">₹{balanceAmount.toLocaleString('en-IN')}</span>
              </>}
            </div>
          </div>
        )}

        {/* ── Pay Button ── */}
        <button
          type="button"
          onClick={handlePayment}
          disabled={loading || !selectedMember || !selectedPkg || !amount}
          className="w-full bg-red-600 text-white py-4 rounded-2xl font-bold text-base hover:bg-red-700 active:scale-[.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-lg shadow-red-200"
        >
          {loading
            ? (isEditMode ? 'Updating…' : 'Processing…')
            : isEditMode && editingPayment
              ? (paymentType === 'full'
                  ? `Update Full Payment${totalAfterDiscount ? ` · ₹${totalAfterDiscount.toLocaleString('en-IN')}` : ''}`
                  : `Update Advance Payment${advancePaid ? ` · ₹${advancePaid.toLocaleString('en-IN')}` : ''}`)
              : (paymentType === 'full'
                  ? `Confirm Full Payment${totalAfterDiscount ? ` · ₹${totalAfterDiscount.toLocaleString('en-IN')}` : ''}`
                  : `Confirm Advance Payment${advancePaid ? ` · ₹${advancePaid.toLocaleString('en-IN')}` : ''}`)
          }
        </button>
      </div>

      {/* Invoice Modal */}
      {invoiceData && (
        <InvoiceModal data={invoiceData} onClose={() => { setInvoiceData(null); navigate('/payments'); }} />
      )}
    </div>
  );
};

export default AddPayment;
