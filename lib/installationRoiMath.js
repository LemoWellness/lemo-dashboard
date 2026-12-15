// Simplified calculators for Installation ROI. Separate from Deployment Risk.

export const MODELS = ['Corporate Wellness', 'Revenue Sharing', 'Shopping Center — Fixed Monthly Payment'];

export function isShoppingCenter(m) {
  return m === 'Shopping Center — Fixed Monthly Payment';
}

function n(v) {
  if (v === '' || v === undefined || v === null) return 0;
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

export function sumItems(items) {
  return (items || []).reduce((s, i) => s + n(i.amount), 0);
}

export const UPFRONT_KEYS = [
  ['chairCost', 'Chair / equipment cost'],
  ['logistics', 'Logistics / freight'],
  ['travel', 'Travel / installation travel'],
  ['otherUpfront', 'Other upfront costs'],
];

export const OPEX_KEYS = [
  ['rent', 'Site rent / space fee'],
  ['cleaning', 'Cleaning'],
  ['maintenance', 'Maintenance'],
  ['otherMonthly', 'Other monthly costs'],
];

export function emptyRoi() {
  const line = (key, label) => ({ key, label, amount: '' });
  return {
    name: '',
    businessModel: 'Revenue Sharing',
    chairQty: '',
    targetPaybackMonths: '12',
    upfrontItems: UPFRONT_KEYS.map(([k, l]) => line(k, l)),
    opexItems: OPEX_KEYS.map(([k, l]) => line(k, l)),
    processingPct: '',
    rs: { price10: '', price15: '', price25: '', mix10: '', mix15: '', mix25: '', lemoPct: 70, venuePct: 20, bdPct: 10 },
    spdExpected: '',
    daysPerMonth: 30,
    cwFeePerChair: '',
    cwTotalMonthlyFee: '',
    scAvgRevenuePerSession: '',
    scFixedMonthlyPayment: '',
    scConsultantPct: 0,
    notes: '',
  };
}

function mixOk(rs) {
  const t = n(rs.mix10) + n(rs.mix15) + n(rs.mix25);
  return Math.abs(t - 100) < 0.05;
}

function weightedTicket(rs) {
  if (!mixOk(rs)) return null;
  return n(rs.price10) * n(rs.mix10) / 100 + n(rs.price15) * n(rs.mix15) / 100 + n(rs.price25) * n(rs.mix25) / 100;
}

function paybackMonths(upfront, monthlyNet) {
  if (monthlyNet <= 0) return null;
  return upfront / monthlyNet;
}

export function compute(a) {
  const qty = n(a.chairQty);
  const days = n(a.daysPerMonth) || 30;
  const upfront = sumItems(a.upfrontItems);
  const opexAll = sumItems(a.opexItems);
  const otherOpex = sumItems((a.opexItems || []).filter(i => i.key !== 'rent'));
  const processingPct = n(a.processingPct);
  const M = n(a.targetPaybackMonths);
  const model = a.businessModel;

  const out = {
    upfront,
    opex: isShoppingCenter(model) ? otherOpex + (n((a.opexItems || []).find(i => i.key === 'rent')?.amount) || n(a.scFixedMonthlyPayment)) : opexAll,
    gross: 0,
    processing: 0,
    commission: 0,
    fixedPayment: 0,
    netOperatingCash: 0,
    paybackMonths: null,
    required: null,
  };

  if (model === 'Corporate Wellness') {
    const C = n(a.cwTotalMonthlyFee) > 0 ? n(a.cwTotalMonthlyFee) : qty * n(a.cwFeePerChair);
    const net = C - opexAll;
    out.gross = C;
    out.netOperatingCash = net;
    out.paybackMonths = paybackMonths(upfront, net);
    if (M > 0) {
      out.required = { monthlyFee: opexAll + upfront / M };
    }
    return out;
  }

  if (isShoppingCenter(model)) {
    const spd = n(a.spdExpected);
    const avgRev = n(a.scAvgRevenuePerSession);
    const rentItem = (a.opexItems || []).find(i => i.key === 'rent');
    const monthlyRent = n(rentItem?.amount) || n(a.scFixedMonthlyPayment);
    const consultPct = n(a.scConsultantPct);
    const gross = qty * spd * avgRev * days;
    const processing = gross * processingPct / 100;
    const commission = gross * consultPct / 100;
    const net = gross - processing - commission - monthlyRent - otherOpex;
    out.gross = gross;
    out.processing = processing;
    out.commission = commission;
    out.fixedPayment = monthlyRent;
    out.netOperatingCash = net;
    out.paybackMonths = paybackMonths(upfront, net);
    if (M > 0 && avgRev > 0 && qty > 0 && days > 0) {
      const r = 1 - processingPct / 100 - consultPct / 100;
      if (r > 0) {
        const requiredNet = upfront / M;
        const requiredGross = (requiredNet + monthlyRent + otherOpex) / r;
        out.required = { sessionsChairDay: requiredGross / (qty * avgRev * days) };
      }
    }
    return out;
  }

  const T = weightedTicket(a.rs || {});
  const spd = n(a.spdExpected);
  if (T && mixOk(a.rs || {}) && qty && days) {
    const sessionsMonth = qty * spd * days;
    const gross = sessionsMonth * T;
    const venue = gross * n(a.rs.venuePct) / 100;
    const bd = gross * n(a.rs.bdPct) / 100;
    const processing = gross * processingPct / 100;
    const net = gross - venue - bd - processing - opexAll;
    out.gross = gross;
    out.processing = processing;
    out.venueShare = venue;
    out.bdShare = bd;
    out.netOperatingCash = net;
    out.paybackMonths = paybackMonths(upfront, net);
    if (M > 0) {
      const recovery = upfront / M;
      const reqNetBefore = opexAll + recovery;
      const denom = 1 - n(a.rs.venuePct) / 100 - n(a.rs.bdPct) / 100 - processingPct / 100;
      const reqGross = denom > 0 ? reqNetBefore / denom : null;
      const reqSpd = reqGross != null && T > 0 && qty && days ? reqGross / (T * qty * days) : null;
      out.required = { sessionsChairDay: reqSpd };
    }
  }
  return out;
}
