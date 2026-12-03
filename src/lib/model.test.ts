import { describe, expect, it } from 'vitest';
import {
  addMonths, compareRoster, DAY, DEFAULT_SETTINGS, dashboardStats, needsCheckin, parseEmails, paymentSummary, queuePosition,
  seatState, seatSummary, toCsv, validateForm,
  type AccessRequest, type FormInput, type RosterEntry,
} from './model';

const validForm: FormInput = {
  rank: 'ร.ต.อ.', firstName: 'สมชาย', lastName: 'ใจดี', position: 'สว.', department: 'ฝ่ายอำนวยการ',
  phone: '081-234-5678', seatEmail: 'a@b.co', purpose: 'ร่างหนังสือราชการและสรุปรายงานการฝึกประจำเดือน',
  useCases: ['docs'], frequency: 'daily', agreements: [true, true, true],
};

describe('validateForm', () => {
  it('accepts a complete form', () => expect(validateForm(validForm)).toEqual({}));
  it('flags bad phone, short purpose and unaccepted policy', () => {
    const e = validateForm({ ...validForm, phone: '12', purpose: 'สั้น', agreements: [true, false] });
    expect(Object.keys(e).sort()).toEqual(['agreements', 'phone', 'purpose']);
  });
  it('rejects unknown rank', () => expect(validateForm({ ...validForm, rank: 'X' }).rank).toBeTruthy());
});

describe('addMonths', () => {
  it('clamps to end of month', () => {
    const d = new Date(addMonths(new Date(2026, 7, 31).getTime(), 6));
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2027, 1, 28]);
  });
});

describe('seatState', () => {
  const now = Date.UTC(2026, 0, 1);
  it('handles all states', () => {
    expect(seatState(undefined, now)).toBe('active');
    expect(seatState(now - 1, now)).toBe('expired');
    expect(seatState(now + 3 * DAY, now)).toBe('expiring');
    expect(seatState(now + 60 * DAY, now)).toBe('active');
  });
});

describe('seatSummary', () => {
  it('never goes negative or over 100%', () => {
    expect(seatSummary(10, 12, 3)).toEqual({ total: 10, used: 12, free: 0, pending: 3, percent: 100 });
    expect(seatSummary(0, 0, 0).percent).toBe(0);
  });
});

describe('queuePosition', () => {
  const e = (uid: string, queuedAt: number, state: RosterEntry['state'] = 'pending'): RosterEntry =>
    ({ uid, rank: '', name: '', department: '', state, queuedAt });
  it('orders pending entries by queue time', () => {
    const list = [e('c', 30), e('a', 10), e('x', 5, 'active'), e('b', 20)];
    expect(queuePosition(list, 'b')).toBe(2);
    expect(queuePosition(list, 'x')).toBeNull();
  });
});

describe('toCsv', () => {
  it('quotes, escapes and neutralises formulas', () => {
    const csv = toCsv([{ a: '=1+1', b: 'say "hi"' }], [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]);
    expect(csv).toBe('﻿"A","B"\r\n"\'=1+1","say ""hi"""');
  });
});

describe('dashboardStats', () => {
  const base = {
    uid: '', email: '', seatEmail: '', rank: 'ด.ต.', firstName: 'a', lastName: 'b', position: 'p', department: 'D1',
    phone: '', purpose: '', useCases: [], frequency: '', policyVersion: 1, createdAt: 0, updatedAt: 0,
  };
  const now = 100 * DAY;
  const reqs: AccessRequest[] = [
    { ...base, uid: 'a', status: 'approved', createdAt: 0, approvedAt: 2 * DAY, decidedAt: 2 * DAY, expiresAt: now + 5 * DAY, checkinRound: 'r1' },
    { ...base, uid: 'b', status: 'approved', createdAt: 0, approvedAt: 4 * DAY, decidedAt: 4 * DAY, expiresAt: now - DAY, department: 'D2', renewRequested: true },
    { ...base, uid: 'c', status: 'pending', department: 'D2' },
    { ...base, uid: 'd', status: 'rejected', decidedAt: DAY },
    { ...base, uid: 'e', status: 'revoked', decidedAt: DAY, approvedAt: DAY },
  ];
  const meta = { a: { id: 'a', ws: 'invited' as const }, e: { id: 'e', ws: 'invited' as const } };
  const s = dashboardStats(reqs, meta, { ...DEFAULT_SETTINGS, totalSeats: 3, activeCount: 2, checkin: { round: 'r1', openedAt: 0, deadline: now } }, now);
  it('counts queue, seats and attention items', () => {
    expect(s).toMatchObject({ pending: 1, active: 2, free: 1, expiring: 1, expired: 1, renewals: 1, notInvited: 1, toRemove: 1, unconfirmed: 1 });
  });
  it('computes approval rate and average days to approve', () => {
    expect(s.approvalRate).toBe(75);
    expect(s.avgDecisionDays).toBe(2.3);
  });
  it('groups by department, busiest first', () => {
    expect(s.byDept).toEqual([{ dept: 'D2', active: 1, pending: 1 }, { dept: 'D1', active: 1, pending: 0 }]);
  });
  it('needsCheckin only when a round is open', () => {
    expect(needsCheckin({ status: 'approved' }, null)).toBe(false);
    expect(needsCheckin({ status: 'approved', checkinRound: 'r1' }, { round: 'r1', openedAt: 0, deadline: 0 })).toBe(false);
    expect(needsCheckin({ status: 'approved', checkinRound: 'r0' }, { round: 'r1', openedAt: 0, deadline: 0 })).toBe(true);
  });
});

describe('transparency helpers', () => {
  const a = (first: string, email: string) => ({ rank: 'ร.ต.อ.', firstName: first, lastName: 'ทดสอบ', seatEmail: email });

  it('parses e-mails from messy pasted text', () => {
    expect(parseEmails('Name\tA@x.com\nb@y.co.th, a@x.com; Owner <c@z.org>')).toEqual(['a@x.com', 'b@y.co.th', 'c@z.org']);
  });

  it('finds approved seats missing from the workspace and unapproved extras', () => {
    const d = compareRoster([a('หนึ่ง', 'One@x.com'), a('สอง', 'two@x.com')], 'one@x.com\nstranger@x.com\nowner@x.com', ['owner@x.com']);
    expect(d.matched).toBe(1);
    expect(d.missing).toEqual([{ name: 'ร.ต.อ. สอง ทดสอบ', email: 'two@x.com' }]);
    expect(d.extra).toEqual(['stranger@x.com']);
    expect(d.workspace).toBe(2);
  });

  it('sums payments against the budget', () => {
    const p = paymentSummary([{ id: '1', month: '2026-10', amount: 48535.2, ref: 'INV-1' }], 58523.2);
    expect(p.paid).toBe(48535.2);
    expect(p.remaining).toBe(9988);
    expect(Math.round(p.pct)).toBe(83);
  });
});
