// Utility functions for consistent calendar date calculations and membership extensions

/**
 * Parses a date into a local Date object (year, month, day at 00:00:00 local time).
 * Avoids UTC offset rollback bugs caused by new Date('YYYY-MM-DD').
 */
export const parseLocalDate = (d) => {
  if (!d) return null;
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split('-').map(Number);
    return new Date(y, m - 1, day);
  }
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return null;
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
};

/**
 * Formats a Date object or date string into local 'YYYY-MM-DD'.
 */
export const toLocalDateStr = (dt) => {
  if (!dt) return '';
  const d = dt instanceof Date ? dt : new Date(dt);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/**
 * Formats a date for UI display (e.g. '18 Nov 2026').
 */
export const formatDisplayDate = (d) => {
  if (!d) return '—';
  const dt = parseLocalDate(d);
  if (!dt || isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

/**
 * Adds exact calendar months to a start date.
 * Properly handles month-end clamping (e.g. Jan 31 + 1mo -> Feb 28/29)
 * and leap years without month skipping.
 */
export const addCalendarMonths = (dateInput, months) => {
  const d = parseLocalDate(dateInput);
  if (!d || isNaN(d.getTime())) return '';
  const numMonths = Number(months);
  if (isNaN(numMonths) || numMonths <= 0) return toLocalDateStr(d);

  const startDay = d.getDate();
  const startMonth = d.getMonth();
  const startYear = d.getFullYear();

  const totalMonths = startMonth + numMonths;
  const targetYear = startYear + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;

  // Maximum days in target month (handles 28, 29, 30, 31)
  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const targetDay = Math.min(startDay, daysInTargetMonth);

  return toLocalDateStr(new Date(targetYear, targetMonth, targetDay));
};

/**
 * Returns the day immediately after the given date as 'YYYY-MM-DD'.
 */
export const getDayAfter = (dateInput) => {
  const d = parseLocalDate(dateInput);
  if (!d || isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + 1);
  return toLocalDateStr(d);
};

/**
 * Returns difference in whole calendar days (endDate - referenceDate).
 * Positive = remaining days. 0 = ends today. Negative = expired.
 */
export const getCalendarDiffDays = (endDate, referenceDate = new Date()) => {
  if (!endDate) return null;
  const end = parseLocalDate(endDate);
  const ref = parseLocalDate(toLocalDateStr(referenceDate));
  if (!end || !ref || isNaN(end.getTime()) || isNaN(ref.getTime())) return null;
  return Math.round((end.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
};

/**
 * Evaluates a member's active membership based on actual End Date and payment history.
 * If active / remaining days exist, returns the suggested start date (day after current expiry).
 * If expired or no membership, returns today as start date.
 */
export const getMemberRemainingMembership = (member, payments = [], referenceDate = new Date()) => {
  const todayStr = toLocalDateStr(referenceDate);
  const today = parseLocalDate(todayStr);

  if (!member) {
    return {
      hasActive: false,
      isOnHold: false,
      remainingDays: 0,
      endDate: null,
      suggestedStart: todayStr,
    };
  }

  if (member.isOnHold || member.status === 'hold') {
    return {
      hasActive: false,
      isOnHold: true,
      remainingDays: member.frozenRemainingDays || 0,
      endDate: member.endDate ? toLocalDateStr(member.endDate) : null,
      suggestedStart: todayStr,
    };
  }

  // Find latest end date between member record and any payment records
  let latestEnd = member.endDate ? parseLocalDate(member.endDate) : null;

  if (Array.isArray(payments) && payments.length > 0) {
    payments.forEach(p => {
      if (p && p.endDate) {
        const pEnd = parseLocalDate(p.endDate);
        if (pEnd && (!latestEnd || pEnd > latestEnd)) {
          latestEnd = pEnd;
        }
      }
    });
  }

  if (!latestEnd || member.status === 'blocked') {
    return {
      hasActive: false,
      remainingDays: 0,
      endDate: latestEnd ? toLocalDateStr(latestEnd) : null,
      suggestedStart: todayStr,
    };
  }

  const diffMs = latestEnd.getTime() - today.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  // If end date is today or in future (diffDays >= 0):
  // The member still has active membership time remaining.
  // The new package must start the day after current membership End Date.
  if (diffDays >= 0) {
    return {
      hasActive: true,
      remainingDays: diffDays,
      endDate: toLocalDateStr(latestEnd),
      suggestedStart: getDayAfter(latestEnd),
    };
  }

  // End date is in the past: membership expired
  return {
    hasActive: false,
    remainingDays: 0,
    endDate: toLocalDateStr(latestEnd),
    suggestedStart: todayStr,
  };
};

/**
 * Calculates effective membership duration from start and end dates.
 */
export const calculateDurationFromDates = (startDateInput, endDateInput) => {
  const start = parseLocalDate(startDateInput);
  const end = parseLocalDate(endDateInput);
  if (!start || !end || isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
    return {
      months: 0,
      days: 0,
      durationStr: "0 Months",
      durationNumber: 0,
    };
  }

  const startStr = toLocalDateStr(start);
  const endStr = toLocalDateStr(end);

  const diffMs = end.getTime() - start.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  // 1. Check exact calendar months match using addCalendarMonths
  const rawMonths = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  let matchedMonths = null;

  for (let m = Math.max(1, rawMonths - 1); m <= rawMonths + 2; m++) {
    if (addCalendarMonths(startStr, m) === endStr) {
      matchedMonths = m;
      break;
    }
  }

  // 2. If not exact day match, check within 1 day (e.g. month-end variations or leap years)
  if (matchedMonths === null) {
    for (let m = Math.max(1, rawMonths - 1); m <= rawMonths + 2; m++) {
      const targetStr = addCalendarMonths(startStr, m);
      const target = parseLocalDate(targetStr);
      if (target) {
        const dDiff = Math.abs(Math.round((end.getTime() - target.getTime()) / (1000 * 60 * 60 * 24)));
        if (dDiff <= 1) {
          matchedMonths = m;
          break;
        }
      }
    }
  }

  // 3. Approximate based on average calendar month length (30.4375)
  if (matchedMonths === null && diffDays >= 25) {
    const approx = Math.round(diffDays / 30.4375);
    if (approx >= 1 && Math.abs(diffDays - Math.round(approx * 30.4375)) <= 3) {
      matchedMonths = approx;
    }
  }

  if (matchedMonths !== null && matchedMonths > 0) {
    return {
      months: matchedMonths,
      days: diffDays,
      durationStr: `${matchedMonths} Month${matchedMonths !== 1 ? "s" : ""}`,
      durationNumber: matchedMonths,
    };
  }

  return {
    months: 0,
    days: diffDays,
    durationStr: `${diffDays} Day${diffDays !== 1 ? "s" : ""}`,
    durationNumber: Math.max(1, Math.round(diffDays / 30)),
  };
};

/**
 * Automatically adjusts package name when duration changes.
 */
export const recalculatePackageName = (existingPackage, newMonths, newDurationStr) => {
  const pkg = (existingPackage || "").trim();
  if (!pkg) return newDurationStr;

  // If the package contains a pattern like "4 Months", "4 Month", "4months", "3 months", etc.
  if (/\b\d+\s*months?\b/i.test(pkg)) {
    return pkg.replace(/\b\d+\s*months?\b/i, newDurationStr);
  }

  // If the package is just a number e.g. "4"
  if (/^\d+$/.test(pkg)) {
    return newDurationStr;
  }

  // If it was a preset package label whose duration was changed:
  const presetMonths = {
    basic: 1,
    standard: 3,
    premium: 6,
    offer: 12,
  };
  const lower = pkg.toLowerCase();
  if (presetMonths[lower] !== undefined) {
    if (newMonths === 1) return "Basic";
    if (newMonths === 3) return "Standard";
    if (newMonths === 6) return "Premium";
    if (newMonths === 12) return "Offer";
    return `${pkg} (${newDurationStr})`;
  }

  return pkg;
};

/**
 * Computes a local { start, end } Date range for standard filter periods.
 */
export const periodRange = (key, customStart = '', customEnd = '') => {
  if (key === 'custom') {
    return {
      start: customStart ? new Date(customStart + 'T00:00:00') : new Date(2000, 0, 1),
      end: customEnd ? new Date(customEnd + 'T23:59:59.999') : new Date(new Date().setHours(23, 59, 59, 999)),
    };
  }
  const end = new Date();
  const start = new Date();
  if (key === 'today') {
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }
  if (key === 'week') start.setDate(start.getDate() - 7);
  else if (key === 'month') { start.setMonth(start.getMonth() - 1); start.setDate(1); }
  else if (key === 'quarter') { start.setMonth(start.getMonth() - 3); start.setDate(1); }
  else if (key === 'half') { start.setMonth(start.getMonth() - 6); start.setDate(1); }
  else if (key === 'year') { start.setFullYear(start.getFullYear() - 1); start.setDate(1); }
  else start.setFullYear(2000);
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  return { start, end };
};

/**
 * Checks whether a date string/Date falls inclusively inside { start, end }.
 */
export const inDateRange = (dateStr, { start, end }) => {
  const d = new Date(dateStr);
  return d >= start && d <= end;
};

/**
 * Parses DOB ('YYYY-MM-DD', 'DD/MM/YYYY', or ISO) into validated calendar { year, month, day }.
 */
export const parseDobParts = (dobInput) => {
  if (!dobInput) return null;
  const raw = String(dobInput).trim();
  if (!raw) return null;

  let year, month, day;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const [y, m, d] = raw.slice(0, 10).split('-').map(Number);
    year = y; month = m; day = d;
  } else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(raw)) {
    const [d, m, y] = raw.split('/').map(Number);
    year = y; month = m; day = d;
  } else {
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    year = parsed.getFullYear();
    month = parsed.getMonth() + 1;
    day = parsed.getDate();
  }

  if (!year || !month || !day || year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const check = new Date(year, month - 1, day);
  if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) {
    return null;
  }
  return { year, month, day };
};

export const isFutureDob = (dobInput, referenceDate = new Date()) => {
  const parts = parseDobParts(dobInput);
  if (!parts) return false;
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();
  if (parts.year > refYear) return true;
  if (parts.year === refYear && parts.month > refMonth) return true;
  if (parts.year === refYear && parts.month === refMonth && parts.day > refDay) return true;
  return false;
};

export const calculateAgeFromDOB = (dobInput, referenceDate = new Date()) => {
  const parts = parseDobParts(dobInput);
  if (!parts || isFutureDob(dobInput, referenceDate)) return null;
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();
  let age = refYear - parts.year;
  if (refMonth < parts.month || (refMonth === parts.month && refDay < parts.day)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
};

export const getDisplayAge = (member, referenceDate = new Date()) => {
  if (!member) return null;
  if (member.dateOfBirth) {
    const computed = calculateAgeFromDOB(member.dateOfBirth, referenceDate);
    if (computed !== null) return computed;
  }
  return member.age !== undefined && member.age !== null && member.age !== '' ? member.age : null;
};


