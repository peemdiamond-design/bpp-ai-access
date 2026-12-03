import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, increment, onSnapshot, orderBy, query, limit,
  runTransaction, setDoc, updateDoc, where, writeBatch, type DocumentData, type Query,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  addMonths, DEFAULT_SETTINGS, fullName, type AccessRequest, type AdminMeta, type Announcement, type AuditEntry,
  type FormInput, type PublicSettings, type RosterCheck, type RosterEntry, type Transparency, type WsState,
} from './model';

export const refs = {
  settings: () => doc(db, 'config', 'public'),
  admins: () => doc(db, 'config', 'admins'),
  request: (uid: string) => doc(db, 'requests', uid),
  requests: () => collection(db, 'requests'),
  roster: (uid: string) => doc(db, 'roster', uid),
  rosterAll: () => collection(db, 'roster'),
  announcements: () => collection(db, 'announcements'),
  announcement: (id: string) => doc(db, 'announcements', id),
  audit: () => collection(db, 'audit'),
  meta: (id: string) => doc(db, 'adminMeta', id),
  metaAll: () => collection(db, 'adminMeta'),
  transparency: () => doc(db, 'config', 'transparency'),
};

export function watch<T>(q: Query<DocumentData>, cb: (rows: T[]) => void, onErr?: (e: Error) => void) {
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T)),
    (e) => onErr?.(e),
  );
}

export const queries = {
  // Single-field filter only (no composite index); callers sort by createdAt.
  activeAnnouncements: () => query(refs.announcements(), where('active', '==', true), limit(20)),
  allAnnouncements: () => query(refs.announcements(), orderBy('createdAt', 'desc')),
  allRequests: () => query(refs.requests(), orderBy('createdAt', 'desc')),
  roster: () => query(refs.rosterAll(), orderBy('queuedAt', 'asc')),
  audit: () => query(refs.audit(), orderBy('at', 'desc'), limit(200)),
  meta: () => query(refs.metaAll()),
};

export function mergeSettings(data?: Partial<PublicSettings>): PublicSettings {
  return { ...DEFAULT_SETTINGS, ...(data ?? {}) };
}

// ---------------------------------------------------------------- member actions

const ADMIN_FIELDS = ['decidedAt', 'decidedBy', 'adminNote', 'approvedAt', 'expiresAt'] as const;

export async function submitRequest(
  user: { uid: string; email: string },
  form: FormInput,
  policyVersion: number,
): Promise<void> {
  const existing = await getDoc(refs.request(user.uid));
  const prev = existing.exists() ? (existing.data() as AccessRequest) : null;
  if (prev && prev.status === 'approved') throw new Error('คุณได้รับสิทธิ์อยู่แล้ว');

  const now = Date.now();
  const keepQueue = prev?.status === 'pending';
  const data: Record<string, unknown> = {
    uid: user.uid,
    email: user.email,
    seatEmail: form.seatEmail.trim().toLowerCase(),
    rank: form.rank,
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    position: form.position.trim(),
    department: form.department.trim(),
    phone: form.phone.replace(/[\s-]/g, ''),
    purpose: form.purpose.trim(),
    useCases: form.useCases,
    frequency: form.frequency,
    policyVersion,
    status: 'pending',
    renewRequested: false,
    createdAt: keepQueue && prev ? prev.createdAt : now,
    updatedAt: now,
  };
  // Owner updates may not touch admin fields, so carry them over untouched.
  if (prev) for (const k of ADMIN_FIELDS) if (prev[k] !== undefined) data[k] = prev[k];

  const batch = writeBatch(db);
  batch.set(refs.request(user.uid), data);
  batch.set(refs.roster(user.uid), {
    uid: user.uid,
    rank: form.rank,
    name: `${form.firstName.trim()} ${form.lastName.trim()}`,
    department: form.department.trim(),
    state: 'pending',
    queuedAt: data.createdAt as number,
  } satisfies RosterEntry);
  await batch.commit();
}

export async function cancelRequest(uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(refs.request(uid), { status: 'cancelled', updatedAt: Date.now() });
  batch.delete(refs.roster(uid));
  await batch.commit();
}

export async function requestRenewal(uid: string): Promise<void> {
  await updateDoc(refs.request(uid), { renewRequested: true, updatedAt: Date.now() });
}

/** Member confirms they still use their seat for the open check-in round. */
export async function confirmCheckin(uid: string, round: string): Promise<void> {
  const now = Date.now();
  await updateDoc(refs.request(uid), { checkinRound: round, checkinAt: now, updatedAt: now });
}

// ---------------------------------------------------------------- admin actions

async function audit(by: string, action: string, target?: string, detail?: string) {
  await addDoc(refs.audit(), { at: Date.now(), by, action, target: target ?? '', detail: detail ?? '' });
}

export async function approveRequest(req: AccessRequest, admin: string, months: number, note: string) {
  const now = Date.now();
  const expiresAt = addMonths(now, months);
  await runTransaction(db, async (tx) => {
    const cur = await tx.get(refs.request(req.uid));
    if (!cur.exists() || cur.data().status !== 'pending') throw new Error('คำขอนี้ถูกดำเนินการไปแล้ว');
    const settings = mergeSettings((await tx.get(refs.settings())).data() as Partial<PublicSettings>);
    if (settings.activeCount >= settings.totalSeats) throw new Error('ที่นั่งเต็มแล้ว — เพิ่มจำนวนที่นั่งในหน้าตั้งค่าก่อน');
    tx.update(refs.request(req.uid), {
      status: 'approved', approvedAt: now, expiresAt, decidedAt: now, decidedBy: admin,
      adminNote: note, renewRequested: false, updatedAt: now,
    });
    tx.set(refs.roster(req.uid), {
      uid: req.uid, rank: req.rank, name: `${req.firstName} ${req.lastName}`, department: req.department,
      state: 'active', queuedAt: req.createdAt, since: now, expiresAt,
    } satisfies RosterEntry);
    tx.set(refs.settings(), { activeCount: increment(1) }, { merge: true });
  });
  await audit(admin, 'approve', fullName(req), `${months} เดือน · ${req.seatEmail}`);
}

export async function rejectRequest(req: AccessRequest, admin: string, note: string) {
  const now = Date.now();
  const batch = writeBatch(db);
  batch.update(refs.request(req.uid), {
    status: 'rejected', decidedAt: now, decidedBy: admin, adminNote: note, updatedAt: now,
  });
  batch.delete(refs.roster(req.uid));
  await batch.commit();
  await audit(admin, 'reject', fullName(req), note);
}

export async function revokeRequest(req: AccessRequest, admin: string, note: string) {
  const now = Date.now();
  await runTransaction(db, async (tx) => {
    const cur = await tx.get(refs.request(req.uid));
    if (!cur.exists() || cur.data().status !== 'approved') throw new Error('สิทธิ์นี้ไม่ได้อยู่ในสถานะใช้งาน');
    tx.update(refs.request(req.uid), {
      status: 'revoked', decidedAt: now, decidedBy: admin, adminNote: note, renewRequested: false, updatedAt: now,
    });
    tx.delete(refs.roster(req.uid));
    tx.set(refs.settings(), { activeCount: increment(-1) }, { merge: true });
  });
  await audit(admin, 'revoke', fullName(req), note);
}

export async function renewRequest(req: AccessRequest, admin: string, months: number) {
  const now = Date.now();
  const expiresAt = addMonths(Math.max(now, req.expiresAt ?? now), months);
  const batch = writeBatch(db);
  batch.update(refs.request(req.uid), { expiresAt, renewRequested: false, updatedAt: now, decidedBy: admin });
  batch.update(refs.roster(req.uid), { expiresAt });
  await batch.commit();
  await audit(admin, 'renew', fullName(req), `+${months} เดือน`);
}

export async function saveSettings(s: PublicSettings, admin: string) {
  // activeCount and checkin have their own writers; never overwrite them from a stale form.
  const { activeCount: _a, checkin: _c, ...rest } = s;
  void _a; void _c;
  await setDoc(refs.settings(), rest, { merge: true });
  await audit(admin, 'settings', '', `ที่นั่ง ${s.totalSeats} · อายุสิทธิ์ ${s.termMonths} เดือน`);
}

/** Recomputes activeCount from the roster, in case it drifted. */
export async function recountSeats(admin: string): Promise<number> {
  const snap = await getDocs(query(refs.rosterAll(), where('state', '==', 'active')));
  await setDoc(refs.settings(), { activeCount: snap.size }, { merge: true });
  await audit(admin, 'recount', '', `${snap.size} ที่นั่ง`);
  return snap.size;
}

export async function saveAdmins(emails: string[], admin: string) {
  const clean = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (!clean.includes(admin.toLowerCase())) throw new Error('ห้ามลบตัวเองออกจากผู้ดูแลระบบ');
  await setDoc(refs.admins(), { emails: clean }, { merge: true });
  await audit(admin, 'admins', '', `${clean.length} คน`);
}

export async function upsertAnnouncement(a: Omit<Announcement, 'id'> & { id?: string }, admin: string) {
  const { id, ...data } = a;
  if (id) await setDoc(refs.announcement(id), data);
  else await addDoc(refs.announcements(), data);
  await audit(admin, id ? 'announcement-edit' : 'announcement-add', a.title);
}

export async function deleteAnnouncement(a: Announcement, admin: string) {
  await deleteDoc(refs.announcement(a.id));
  await audit(admin, 'announcement-delete', a.title);
}

export type { AuditEntry };

// ---------------------------------------------------------------- admin extras

export async function saveRejectReasons(reasons: string[], admin: string) {
  const clean = [...new Set(reasons.map((r) => r.trim()).filter(Boolean))].slice(0, 20);
  await setDoc(refs.admins(), { rejectReasons: clean }, { merge: true });
  await audit(admin, 'reject-reasons', '', `${clean.length} รายการ`);
}

/** Admin-only note / ChatGPT-sync state for one request. */
export async function saveMeta(id: string, patch: Partial<Omit<AdminMeta, 'id'>>, admin: string, target?: string) {
  await setDoc(refs.meta(id), { ...patch, updatedAt: Date.now(), updatedBy: admin }, { merge: true });
  if (patch.ws) {
    const label: Record<WsState, string> = { invited: 'เชิญเข้า ChatGPT แล้ว', removed: 'นำออกจาก ChatGPT แล้ว', none: 'ยังไม่เชิญ' };
    await audit(admin, 'workspace', target ?? id, label[patch.ws]);
  }
}

export interface ManualMember {
  rank: string;
  firstName: string;
  lastName: string;
  position: string;
  department: string;
  seatEmail: string;
}

/** Adds someone who already holds a seat (e.g. from before this system existed). */
export async function addManualMember(m: ManualMember, admin: string, months: number, inWorkspace: boolean) {
  const now = Date.now();
  const id = `manual-${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const expiresAt = addMonths(now, months);
  const req = {
    uid: id, email: '', seatEmail: m.seatEmail.trim().toLowerCase(), rank: m.rank,
    firstName: m.firstName.trim(), lastName: m.lastName.trim(), position: m.position.trim(), department: m.department.trim(),
    phone: '', purpose: 'เพิ่มโดยผู้ดูแลระบบ (มีสิทธิ์อยู่ก่อนแล้ว)', useCases: [] as string[], frequency: '',
    status: 'approved' as const, renewRequested: false, manual: true,
    createdAt: now, updatedAt: now, approvedAt: now, expiresAt, decidedAt: now, decidedBy: admin, adminNote: '',
  };
  await runTransaction(db, async (tx) => {
    const settings = mergeSettings((await tx.get(refs.settings())).data() as Partial<PublicSettings>);
    if (settings.activeCount >= settings.totalSeats) throw new Error('ที่นั่งเต็มแล้ว — เพิ่มจำนวนที่นั่งในหน้าตั้งค่าก่อน');
    tx.set(refs.request(id), { ...req, policyVersion: settings.policyVersion });
    tx.set(refs.roster(id), {
      uid: id, rank: req.rank, name: `${req.firstName} ${req.lastName}`, department: req.department,
      state: 'active', queuedAt: now, since: now, expiresAt,
    } satisfies RosterEntry);
    tx.set(refs.settings(), { activeCount: increment(1) }, { merge: true });
    if (inWorkspace) tx.set(refs.meta(id), { ws: 'invited', updatedAt: now, updatedBy: admin }, { merge: true });
  });
  await audit(admin, 'manual-add', fullName(req), `${months} เดือน · ${req.seatEmail}`);
}

export async function openCheckin(days: number, admin: string) {
  const now = Date.now();
  await setDoc(refs.settings(), { checkin: { round: now.toString(36), openedAt: now, deadline: now + days * 86_400_000 } }, { merge: true });
  await audit(admin, 'checkin-open', '', `${days} วัน`);
}

export async function closeCheckin(admin: string) {
  await setDoc(refs.settings(), { checkin: null }, { merge: true });
  await audit(admin, 'checkin-close');
}

// ---------------------------------------------------------------- transparency

/** Saves the ownership / billing part of config/transparency (payments and checks have their own writers). */
export async function saveTransparency(t: Partial<Transparency>, admin: string, what: string) {
  const { payments: _p, checks: _c, ...rest } = t;
  void _p; void _c;
  await setDoc(refs.transparency(), { ...rest, updatedAt: Date.now() }, { merge: true });
  await audit(admin, 'transparency', '', what);
}

export async function savePayments(payments: Transparency['payments'], admin: string, what: string) {
  await setDoc(refs.transparency(), { payments, updatedAt: Date.now() }, { merge: true });
  await audit(admin, 'payment', '', what);
}

/** Appends a roster check (keeps the latest 24) and logs the full detail in the admin-only audit log. */
export async function saveRosterCheck(check: RosterCheck, admin: string, detail: string) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(refs.transparency());
    const prev = ((snap.data()?.checks as RosterCheck[] | undefined) ?? []);
    tx.set(refs.transparency(), { checks: [check, ...prev].slice(0, 24), updatedAt: Date.now() }, { merge: true });
  });
  await audit(admin, 'roster-check', check.ok ? 'ตรงกัน' : 'ไม่ตรงกัน', detail);
}

/** E-mails in the workspace that never need an approval (e.g. the owner account). Admin-only. */
export async function saveExemptEmails(emails: string[], admin: string) {
  const clean = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  await setDoc(refs.admins(), { exemptEmails: clean }, { merge: true });
  await audit(admin, 'exempt', '', `${clean.length} อีเมล`);
}
