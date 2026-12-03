// Pure data types and helpers (no Firebase imports) so they can be unit-tested.

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'revoked' | 'cancelled';

export interface AccessRequest {
  uid: string;
  email: string; // Google sign-in email
  seatEmail: string; // email to invite into the ChatGPT Team workspace
  rank: string;
  firstName: string;
  lastName: string;
  position: string;
  department: string;
  phone: string;
  purpose: string;
  useCases: string[];
  frequency: string;
  policyVersion: number;
  status: RequestStatus;
  renewRequested?: boolean;
  createdAt: number; // ms epoch
  updatedAt: number;
  decidedAt?: number;
  decidedBy?: string;
  adminNote?: string;
  approvedAt?: number;
  expiresAt?: number;
  /** Set by the member when they confirm they still use their seat. */
  checkinRound?: string;
  checkinAt?: number;
  /** Added directly by an admin (no sign-in account behind it). */
  manual?: boolean;
}

/** Public-to-members roster entry. Holds only what other members may see. */
export interface RosterEntry {
  uid: string;
  rank: string;
  name: string;
  department: string;
  state: 'pending' | 'active';
  queuedAt: number;
  since?: number;
  expiresAt?: number;
}

export interface PublicSettings {
  totalSeats: number;
  activeCount: number;
  termMonths: number;
  policyVersion: number;
  departments: string[];
  contact: string;
  workspaceName: string;
  /** Open "still using it?" confirmation round, or null when none is running. */
  checkin?: CheckinRound | null;
  /** Site colour theme id (see src/themes.ts). */
  theme?: string;
}

export interface CheckinRound {
  round: string;
  openedAt: number;
  deadline: number;
}

/** ChatGPT workspace sync state, tracked by admins only. */
export type WsState = 'none' | 'invited' | 'removed';

/** Admin-only data per request (adminMeta/{uid}); never readable by members. */
export interface AdminMeta {
  id: string;
  note?: string;
  ws?: WsState;
  updatedAt?: number;
  updatedBy?: string;
}

export const DEFAULT_REJECT_REASONS = [
  'ที่นั่งเต็ม กรุณายื่นใหม่เมื่อมีที่นั่งว่าง',
  'ข้อมูลในแบบฟอร์มไม่ครบถ้วนหรือไม่ถูกต้อง',
  'ลักษณะงานยังไม่จำเป็นต้องใช้บัญชี Team ใช้บัญชีทั่วไปได้',
  'กรุณาให้ผู้บังคับบัญชารับรองความจำเป็นก่อน',
];

export interface Announcement {
  id: string;
  title: string;
  body: string;
  level: 'info' | 'warn' | 'success';
  pinned: boolean;
  active: boolean;
  createdAt: number;
}

export interface AuditEntry {
  id: string;
  at: number;
  by: string;
  action: string;
  target?: string;
  detail?: string;
}

export const DEFAULT_SETTINGS: PublicSettings = {
  totalSeats: 10,
  activeCount: 0,
  termMonths: 6,
  policyVersion: 1,
  departments: [
    'ฝ่ายอำนวยการ',
    'กองกำกับการ 1',
    'กองกำกับการ 2',
    'กองกำกับการ 3',
    'กองกำกับการ 4',
    'ศูนย์ฝึก',
    'อื่น ๆ',
  ],
  contact: 'ฝ่ายอำนวยการ บก.กฝ. บช.ตชด.',
  workspaceName: 'ChatGPT Team',
};

export const RANKS = [
  'ส.ต.ต.', 'ส.ต.ท.', 'ส.ต.อ.', 'จ.ส.ต.', 'ด.ต.',
  'ร.ต.ต.', 'ร.ต.ท.', 'ร.ต.อ.', 'พ.ต.ต.', 'พ.ต.ท.', 'พ.ต.อ.',
  'พล.ต.ต.', 'พล.ต.ท.',
  'นาย', 'นาง', 'นางสาว',
];

export const DAY = 86_400_000;
export const EXPIRING_SOON_DAYS = 14;

export function fullName(r: Pick<AccessRequest, 'rank' | 'firstName' | 'lastName'>): string {
  return `${r.rank} ${r.firstName} ${r.lastName}`.replace(/\s+/g, ' ').trim();
}

/** Adds calendar months, clamping to the last day of the target month. */
export function addMonths(ms: number, months: number): number {
  const d = new Date(ms);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return d.getTime();
}

export type SeatState = 'active' | 'expiring' | 'expired';

export function seatState(expiresAt: number | undefined, now: number): SeatState {
  if (!expiresAt) return 'active';
  if (expiresAt <= now) return 'expired';
  if (expiresAt - now <= EXPIRING_SOON_DAYS * DAY) return 'expiring';
  return 'active';
}

export function daysLeft(expiresAt: number, now: number): number {
  return Math.ceil((expiresAt - now) / DAY);
}

export interface SeatSummary {
  total: number;
  used: number;
  free: number;
  pending: number;
  percent: number;
}

export function seatSummary(totalSeats: number, activeCount: number, pending: number): SeatSummary {
  const total = Math.max(0, Math.floor(totalSeats));
  const used = Math.max(0, Math.floor(activeCount));
  const free = Math.max(0, total - used);
  return { total, used, free, pending, percent: total ? Math.min(100, Math.round((used / total) * 100)) : 0 };
}

/** 1-based position of `uid` among pending roster entries, ordered by queue time. */
export function queuePosition(entries: RosterEntry[], uid: string): number | null {
  const q = entries.filter((e) => e.state === 'pending').sort((a, b) => a.queuedAt - b.queuedAt);
  const i = q.findIndex((e) => e.uid === uid);
  return i < 0 ? null : i + 1;
}

const PHONE_RE = /^0\d{8,9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface FormInput {
  rank: string;
  firstName: string;
  lastName: string;
  position: string;
  department: string;
  phone: string;
  seatEmail: string;
  purpose: string;
  useCases: string[];
  frequency: string;
  agreements: boolean[];
}

export function validateForm(f: FormInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (!RANKS.includes(f.rank)) e.rank = 'กรุณาเลือกยศ/คำนำหน้า';
  if (!f.firstName.trim()) e.firstName = 'กรุณากรอกชื่อ';
  if (!f.lastName.trim()) e.lastName = 'กรุณากรอกนามสกุล';
  if (!f.position.trim()) e.position = 'กรุณากรอกตำแหน่ง';
  if (!f.department.trim()) e.department = 'กรุณาเลือกสังกัด';
  const phone = f.phone.replace(/[\s-]/g, '');
  if (!PHONE_RE.test(phone)) e.phone = 'เบอร์โทรศัพท์ไม่ถูกต้อง (เช่น 0812345678)';
  if (!EMAIL_RE.test(f.seatEmail.trim())) e.seatEmail = 'อีเมลไม่ถูกต้อง';
  if (f.purpose.trim().length < 20) e.purpose = 'กรุณาอธิบายวัตถุประสงค์อย่างน้อย 20 ตัวอักษร';
  if (f.purpose.length > 1000) e.purpose = 'ไม่เกิน 1,000 ตัวอักษร';
  if (f.useCases.length === 0) e.useCases = 'เลือกลักษณะงานอย่างน้อย 1 ข้อ';
  if (!f.frequency) e.frequency = 'กรุณาเลือกความถี่';
  if (f.agreements.length === 0 || !f.agreements.every(Boolean)) e.agreements = 'ต้องยอมรับข้อตกลงทุกข้อ';
  return e;
}

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  // Neutralise spreadsheet formula injection, then quote.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function toCsv(rows: Record<string, unknown>[], columns: { key: string; label: string }[]): string {
  const head = columns.map((c) => csvCell(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => csvCell(r[c.key])).join(',')).join('\r\n');
  return '﻿' + head + (rows.length ? '\r\n' + body : '');
}

export function formatThaiDate(ms?: number): string {
  if (!ms) return '-';
  return new Date(ms).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatThaiDateTime(ms?: number): string {
  if (!ms) return '-';
  return new Date(ms).toLocaleString('th-TH', {
    day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}

export const STATUS_LABEL: Record<RequestStatus, string> = {
  pending: 'รอพิจารณา',
  approved: 'อนุมัติแล้ว',
  rejected: 'ไม่อนุมัติ',
  revoked: 'ถอนสิทธิ์แล้ว',
  cancelled: 'ยกเลิกคำขอ',
};

// ---------------------------------------------------------------- admin dashboard

export function needsCheckin(r: Pick<AccessRequest, 'status' | 'checkinRound'>, checkin?: CheckinRound | null): boolean {
  return r.status === 'approved' && !!checkin && r.checkinRound !== checkin.round;
}

export interface DashboardStats {
  pending: number;
  active: number;
  free: number;
  expiring: number;
  expired: number;
  renewals: number;
  notInvited: number;
  toRemove: number;
  unconfirmed: number;
  avgDecisionDays: number | null;
  approvalRate: number | null;
  byDept: { dept: string; active: number; pending: number }[];
}

export function dashboardStats(
  reqs: AccessRequest[], meta: Record<string, AdminMeta | undefined>, settings: PublicSettings, now: number,
): DashboardStats {
  const approved = reqs.filter((r) => r.status === 'approved');
  const pending = reqs.filter((r) => r.status === 'pending');
  const decided = reqs.filter((r) => r.decidedAt && !r.manual && (r.status === 'approved' || r.status === 'rejected' || r.status === 'revoked'));
  const everApproved = decided.filter((r) => r.approvedAt).length;
  const timed = reqs.filter((r) => r.approvedAt && !r.manual);
  const avg = timed.length
    ? timed.reduce((sum, r) => sum + ((r.approvedAt as number) - r.createdAt), 0) / timed.length / DAY
    : null;
  const depts = new Map<string, { active: number; pending: number }>();
  for (const r of [...approved, ...pending]) {
    const d = depts.get(r.department) ?? { active: 0, pending: 0 };
    if (r.status === 'approved') d.active++; else d.pending++;
    depts.set(r.department, d);
  }
  return {
    pending: pending.length,
    active: approved.length,
    free: Math.max(0, settings.totalSeats - settings.activeCount),
    expiring: approved.filter((r) => seatState(r.expiresAt, now) === 'expiring').length,
    expired: approved.filter((r) => seatState(r.expiresAt, now) === 'expired').length,
    renewals: approved.filter((r) => r.renewRequested).length,
    notInvited: approved.filter((r) => meta[r.uid]?.ws !== 'invited').length,
    toRemove: reqs.filter((r) => r.status !== 'approved' && meta[r.uid]?.ws === 'invited').length,
    unconfirmed: approved.filter((r) => needsCheckin(r, settings.checkin)).length,
    avgDecisionDays: avg === null ? null : Math.round(avg * 10) / 10,
    approvalRate: decided.length ? Math.round((everApproved / decided.length) * 100) : null,
    byDept: [...depts.entries()]
      .map(([dept, v]) => ({ dept, ...v }))
      .sort((a, b) => b.active + b.pending - (a.active + a.pending) || a.dept.localeCompare(b.dept, 'th')),
  };
}

// ---------------------------------------------------------------- transparency (ChatGPT workspace ownership)

export interface Payment {
  id: string;
  month: string; // YYYY-MM
  amount: number; // บาท รวม VAT
  ref: string; // เลขใบแจ้งหนี้ / ใบเสร็จ
  note?: string;
}

/** Result of comparing the ChatGPT workspace member list with approved seats. */
export interface RosterCheck {
  at: number;
  ok: boolean;
  approved: number;
  workspace: number;
  missing: number; // approved here but not in the workspace
  extra: number; // in the workspace without approval
}

/** config/transparency — readable by signed-in members, written by admins. */
export interface Transparency {
  ownerName: string;
  ownerPosition: string;
  accountType: 'personal' | 'unit';
  orderRef: string;
  handoverDays: number;
  coAdmins: string[];
  plan: 'annual' | 'monthly';
  pricePerSeat: number;
  budget: number;
  budgetPeriod: string;
  payments: Payment[];
  checks: RosterCheck[];
  updatedAt?: number;
}

export const DEFAULT_TRANSPARENCY: Transparency = {
  ownerName: '',
  ownerPosition: '',
  accountType: 'personal',
  orderRef: '',
  handoverDays: 7,
  coAdmins: [],
  plan: 'annual',
  pricePerSeat: 630,
  budget: 0,
  budgetPeriod: '',
  payments: [],
  checks: [],
};

export function mergeTransparency(d?: Partial<Transparency> | null): Transparency {
  return { ...DEFAULT_TRANSPARENCY, ...(d ?? {}) };
}

/** Pulls every e-mail address out of pasted text (any separators), lower-cased and de-duplicated. */
export function parseEmails(text: string): string[] {
  const found = text.toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) ?? [];
  return [...new Set(found)];
}

export interface RosterDiff {
  matched: number;
  missing: { name: string; email: string }[];
  extra: string[];
  workspace: number;
}

/** Compares approved seats with the e-mails found in the ChatGPT workspace member list. */
export function compareRoster(
  approved: Pick<AccessRequest, 'rank' | 'firstName' | 'lastName' | 'seatEmail'>[],
  workspaceText: string,
  exempt: string[] = [],
): RosterDiff {
  const ws = parseEmails(workspaceText);
  const skip = new Set(exempt.map((e) => e.trim().toLowerCase()).filter(Boolean));
  const wsSet = new Set(ws);
  const approvedSet = new Set(approved.map((r) => r.seatEmail.trim().toLowerCase()));
  const missing = approved
    .filter((r) => !wsSet.has(r.seatEmail.trim().toLowerCase()))
    .map((r) => ({ name: fullName(r), email: r.seatEmail }));
  const extra = ws.filter((e) => !approvedSet.has(e) && !skip.has(e));
  return { matched: approved.length - missing.length, missing, extra, workspace: ws.filter((e) => !skip.has(e)).length };
}

export function paymentSummary(payments: Payment[], budget: number) {
  const paid = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  return { paid, remaining: Math.round((budget - paid) * 100) / 100, pct: budget > 0 ? Math.min(100, (paid / budget) * 100) : 0 };
}
