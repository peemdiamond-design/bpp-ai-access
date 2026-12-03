import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { getDoc } from 'firebase/firestore';
import { FREQUENCIES, USE_CASES } from '../content';
import {
  addManualMember, approveRequest, closeCheckin, deleteAnnouncement, mergeSettings, openCheckin, queries, recountSeats,
  refs, rejectRequest, renewRequest, revokeRequest, saveAdmins, saveMeta, saveRejectReasons, saveSettings,
  upsertAnnouncement, type ManualMember,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { DEFAULT_THEME, THEMES } from '../themes';
import { useLiveDoc, useLiveQuery, useNow, useTitle } from '../lib/hooks';
import {
  dashboardStats, daysLeft, DEFAULT_REJECT_REASONS, formatThaiDate, formatThaiDateTime, fullName, needsCheckin, RANKS,
  seatState, STATUS_LABEL, toCsv,
  type AccessRequest, type AdminMeta, type Announcement, type AuditEntry, type PublicSettings, type RequestStatus,
} from '../lib/model';
import { Badge, errorText, Icon, Modal, Notice, SeatMeter, Spinner, toast } from '../components/ui';
import { TransparencyTab } from './AdminTransparency';

type Tab = 'dashboard' | 'requests' | 'members' | 'announcements' | 'transparency' | 'settings' | 'audit';
type MemberFilter = 'all' | 'attention' | 'notInvited' | 'unconfirmed' | 'toRemove';
type MetaMap = Record<string, AdminMeta | undefined>;

interface Ctx {
  settings: PublicSettings;
  admin: string;
  meta: MetaMap;
  reasons: string[];
}

export function AdminPage() {
  useTitle('ผู้ดูแลระบบ');
  const { user, isAdmin, loading } = useAuth();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
  const settings = mergeSettings(useLiveDoc<PublicSettings>(refs.settings, []).data ?? undefined);
  const reqs = useLiveQuery<AccessRequest>(isAdmin ? queries.allRequests : null, [isAdmin]);
  const metaRows = useLiveQuery<AdminMeta>(isAdmin ? queries.meta : null, [isAdmin]);
  const adminsDoc = useLiveDoc<{ rejectReasons?: string[]; exemptEmails?: string[] }>(isAdmin ? refs.admins : null, [isAdmin]);
  const meta = useMemo(() => Object.fromEntries(metaRows.data.map((m) => [m.id, m])) as MetaMap, [metaRows.data]);

  if (loading) return <div className="wrap section"><Spinner /></div>;
  if (!user || !isAdmin) return <Navigate to="/" replace />;

  const ctx: Ctx = {
    settings, admin: user.email!, meta,
    reasons: adminsDoc.data?.rejectReasons?.length ? adminsDoc.data.rejectReasons : DEFAULT_REJECT_REASONS,
  };
  const pending = reqs.data.filter((r) => r.status === 'pending').sort((a, b) => a.createdAt - b.createdAt);
  const approved = reqs.data.filter((r) => r.status === 'approved');
  const renewals = approved.filter((r) => r.renewRequested).length;
  const goMembers = (f: MemberFilter) => { setMemberFilter(f); setTab('members'); };

  const tabs: { id: Tab; label: string; icon: string; n?: number }[] = [
    { id: 'dashboard', label: 'ภาพรวม', icon: 'chart' },
    { id: 'requests', label: 'คำขอใหม่', icon: 'list', n: pending.length },
    { id: 'members', label: 'ผู้มีสิทธิ์', icon: 'users', n: renewals || undefined },
    { id: 'announcements', label: 'ประกาศ', icon: 'megaphone' },
    { id: 'transparency', label: 'ความโปร่งใส', icon: 'shield' },
    { id: 'settings', label: 'ตั้งค่า', icon: 'settings' },
    { id: 'audit', label: 'บันทึกการทำงาน', icon: 'clock' },
  ];

  return (
    <div className="wrap section">
      <header className="page-head row">
        <div>
          <p className="eyebrow dark">ผู้ดูแลระบบ</p>
          <h1>จัดการสิทธิ์ใช้งาน</h1>
        </div>
        <div className="card meter-mini"><SeatMeter compact total={settings.totalSeats} used={settings.activeCount} pending={pending.length} /></div>
      </header>

      <div className="admin-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={18} />{t.label}{t.n ? <span className="tab-n">{t.n}</span> : null}
          </button>
        ))}
      </div>

      {reqs.error && <Notice tone="bad" title="โหลดข้อมูลไม่สำเร็จ">{reqs.error}</Notice>}
      {metaRows.error && <Notice tone="warn" title="โหลดบันทึกภายในไม่สำเร็จ">{metaRows.error}</Notice>}
      {reqs.loading ? <Spinner /> : (
        <>
          {tab === 'dashboard' && <DashboardTab all={reqs.data} pending={pending} ctx={ctx} onGo={(t) => setTab(t)} onMembers={goMembers} />}
          {tab === 'requests' && <RequestsTab rows={pending} all={reqs.data} ctx={ctx} />}
          {tab === 'members' && <MembersTab rows={approved} all={reqs.data} ctx={ctx} filter={memberFilter} setFilter={setMemberFilter} />}
          {tab === 'announcements' && <AnnouncementsTab admin={user.email!} />}
          {tab === 'transparency' && <TransparencyTab approved={approved} admin={user.email!} exempt={adminsDoc.data?.exemptEmails ?? []} />}
          {tab === 'settings' && <SettingsTab settings={settings} admin={user.email!} reasons={ctx.reasons} />}
          {tab === 'audit' && <AuditTab />}
        </>
      )}
    </div>
  );
}

const label = (list: { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;

function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const CSV_COLS = [
  { key: 'name', label: 'ยศ ชื่อ-สกุล' }, { key: 'position', label: 'ตำแหน่ง' }, { key: 'department', label: 'สังกัด' },
  { key: 'seatEmail', label: 'อีเมลรับสิทธิ์' }, { key: 'email', label: 'อีเมลเข้าระบบ' }, { key: 'phone', label: 'โทรศัพท์' },
  { key: 'status', label: 'สถานะ' }, { key: 'createdAt', label: 'วันที่ยื่น' }, { key: 'approvedAt', label: 'วันที่อนุมัติ' },
  { key: 'expiresAt', label: 'วันหมดอายุ' }, { key: 'purpose', label: 'วัตถุประสงค์' },
];
function exportRequests(rows: AccessRequest[], name: string) {
  downloadCsv(name, toCsv(rows.map((r) => ({
    ...r, name: fullName(r), status: STATUS_LABEL[r.status],
    createdAt: formatThaiDate(r.createdAt), approvedAt: formatThaiDate(r.approvedAt), expiresAt: formatThaiDate(r.expiresAt),
  })), CSV_COLS));
}

function RequestDetail({ r }: { r: AccessRequest }) {
  return (
    <dl className="kv detail">
      <div><dt>ตำแหน่ง</dt><dd>{r.position}</dd></div>
      <div><dt>สังกัด</dt><dd>{r.department}</dd></div>
      <div><dt>โทรศัพท์</dt><dd>{r.phone ? <a href={`tel:${r.phone}`}>{r.phone}</a> : '-'}</dd></div>
      <div><dt>อีเมลรับสิทธิ์</dt><dd>{r.seatEmail}</dd></div>
      <div><dt>อีเมลเข้าระบบ</dt><dd>{r.email || (r.manual ? 'เพิ่มโดยผู้ดูแล' : '-')}</dd></div>
      <div><dt>ความถี่</dt><dd>{label(FREQUENCIES, r.frequency) || '-'}</dd></div>
      {r.useCases.length > 0 && <div className="wide"><dt>ลักษณะงาน</dt><dd>{r.useCases.map((u) => <Badge key={u} tone="muted">{label(USE_CASES, u)}</Badge>)}</dd></div>}
      <div className="wide"><dt>วัตถุประสงค์</dt><dd className="pre">{r.purpose}</dd></div>
    </dl>
  );
}

type Action = { kind: 'approve' | 'reject' | 'revoke' | 'renew'; req: AccessRequest } | null;

function ReasonChips({ reasons, onPick }: { reasons: string[]; onPick: (r: string) => void }) {
  return (
    <div className="chips" aria-label="เหตุผลสำเร็จรูป">
      {reasons.map((r) => <button type="button" key={r} className="chip" onClick={() => onPick(r)}>{r}</button>)}
    </div>
  );
}

function ActionModal({ action, ctx, onClose }: { action: Action; ctx: Ctx; onClose: () => void }) {
  const { settings, admin } = ctx;
  const [months, setMonths] = useState(settings.termMonths);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setMonths(settings.termMonths); setNote(''); }, [action, settings.termMonths]);
  if (!action) return <Modal open={false} title="" onClose={onClose}>{null}</Modal>;
  const { kind, req } = action;
  const titles = { approve: 'อนุมัติสิทธิ์', reject: 'ไม่อนุมัติคำขอ', revoke: 'ถอนสิทธิ์ใช้งาน', renew: 'ต่ออายุสิทธิ์' };
  const needsNote = kind === 'reject' || kind === 'revoke';

  async function run() {
    if (!action) return;
    if (needsNote && !note.trim()) { toast('กรุณาระบุเหตุผล', 'bad'); return; }
    setBusy(true);
    try {
      if (kind === 'approve') await approveRequest(req, admin, months, note.trim());
      if (kind === 'reject') await rejectRequest(req, admin, note.trim());
      if (kind === 'revoke') await revokeRequest(req, admin, note.trim());
      if (kind === 'renew') await renewRequest(req, admin, months);
      toast(`${titles[kind]}: ${fullName(req)} เรียบร้อย`);
      onClose();
    } catch (e) {
      toast(errorText(e), 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={titles[kind]} onClose={onClose}>
      <p><strong>{fullName(req)}</strong> · {req.department}<br /><span className="muted">{req.seatEmail}</span></p>
      {(kind === 'approve' || kind === 'renew') && (
        <div className="field">
          <label htmlFor="m-months">อายุสิทธิ์ (เดือน)</label>
          <select id="m-months" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            {[1, 3, 6, 12].map((m) => <option key={m} value={m}>{m} เดือน</option>)}
          </select>
        </div>
      )}
      {kind !== 'renew' && (
        <div className="field">
          <label htmlFor="m-note">{needsNote ? 'เหตุผล (ผู้ขอจะเห็นข้อความนี้)' : 'หมายเหตุถึงผู้ขอ (ไม่บังคับ)'}</label>
          <textarea id="m-note" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          {kind === 'reject' && <ReasonChips reasons={ctx.reasons} onPick={setNote} />}
        </div>
      )}
      {kind === 'approve' && (
        <Notice tone="info" title="อย่าลืม">ส่งคำเชิญเข้า Workspace ที่ <a href="https://chatgpt.com/admin/members" target="_blank" rel="noreferrer">หน้า Members ของ ChatGPT</a> ไปที่ <strong>{req.seatEmail}</strong> แล้วกด "เชิญแล้ว" ในแท็บผู้มีสิทธิ์</Notice>
      )}
      {kind === 'revoke' && (
        <Notice tone="warn" title="อย่าลืม">นำ <strong>{req.seatEmail}</strong> ออกจาก Workspace ในหน้า Members ของ ChatGPT ด้วย</Notice>
      )}
      <div className="actions end">
        <button className="btn btn-ghost" onClick={onClose}>ยกเลิก</button>
        <button className={`btn ${kind === 'reject' || kind === 'revoke' ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={run}>
          {busy ? 'กำลังบันทึก…' : titles[kind]}
        </button>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- dashboard

function DashboardTab({ all, pending, ctx, onGo, onMembers }: {
  all: AccessRequest[]; pending: AccessRequest[]; ctx: Ctx; onGo: (t: Tab) => void; onMembers: (f: MemberFilter) => void;
}) {
  const now = useNow();
  const st = dashboardStats(all, ctx.meta, ctx.settings, now);
  const maxDept = Math.max(1, ...st.byDept.map((d) => d.active + d.pending));
  const todo: { n: number; label: string; tone: 'warn' | 'bad' | 'info'; go: () => void }[] = [
    { n: st.pending, label: 'คำขอรอพิจารณา', tone: 'info', go: () => onGo('requests') },
    { n: st.notInvited, label: 'อนุมัติแล้ว แต่ยังไม่ได้เชิญเข้า ChatGPT', tone: 'warn', go: () => onMembers('notInvited') },
    { n: st.toRemove, label: 'ถอนสิทธิ์แล้ว แต่ยังไม่ได้นำออกจาก ChatGPT', tone: 'bad', go: () => onMembers('toRemove') },
    { n: st.renewals, label: 'ขอต่ออายุ', tone: 'info', go: () => onMembers('attention') },
    { n: st.expiring + st.expired, label: 'หมดอายุแล้ว / ใกล้หมดใน 14 วัน', tone: 'warn', go: () => onMembers('attention') },
    { n: st.unconfirmed, label: 'ยังไม่ยืนยันว่ายังใช้งานอยู่', tone: 'warn', go: () => onMembers('unconfirmed') },
  ];
  const open = todo.filter((t) => t.n > 0);

  return (
    <section className="dash">
      <div className="stat-grid">
        <div className="card stat"><span>ใช้งานอยู่</span><strong>{st.active}<small> / {ctx.settings.totalSeats}</small></strong></div>
        <div className="card stat"><span>ที่นั่งว่าง</span><strong>{st.free}</strong></div>
        <div className="card stat"><span>รอพิจารณา</span><strong>{st.pending}</strong></div>
        <div className="card stat"><span>อัตราอนุมัติ</span><strong>{st.approvalRate === null ? '-' : `${st.approvalRate}%`}</strong></div>
        <div className="card stat"><span>เวลาเฉลี่ยยื่น→อนุมัติ</span><strong>{st.avgDecisionDays === null ? '-' : <>{st.avgDecisionDays}<small> วัน</small></>}</strong></div>
      </div>

      <NextInQueue pending={pending} ctx={ctx} />

      <div className="grid-2">
        <div className="card">
          <h3>งานที่ต้องทำ</h3>
          {open.length === 0 ? <p className="empty">ไม่มีงานค้าง 🎉</p> : (
            <ul className="todo">
              {open.map((t) => (
                <li key={t.label}>
                  <button onClick={t.go}><Badge tone={t.tone}>{t.n}</Badge><span>{t.label}</span><Icon name="arrow" size={16} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card">
          <h3>แยกตามสังกัด</h3>
          {st.byDept.length === 0 ? <p className="empty">ยังไม่มีข้อมูล</p> : (
            <ul className="dept-bars">
              {st.byDept.map((d) => (
                <li key={d.dept}>
                  <span className="dept-name">{d.dept}</span>
                  <span className="dept-track" aria-hidden>
                    <span className="dept-active" style={{ width: `${(d.active / maxDept) * 100}%` }} />
                    <span className="dept-pending" style={{ width: `${(d.pending / maxDept) * 100}%` }} />
                  </span>
                  <span className="dept-n">{d.active}{d.pending ? <small> +{d.pending} รอ</small> : null}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="legend"><i className="dept-active" /> ใช้งานอยู่ <i className="dept-pending" /> รอพิจารณา</p>
        </div>
      </div>
    </section>
  );
}

/** When seats are free and people are queued, offers the next person in line. */
function NextInQueue({ pending, ctx }: { pending: AccessRequest[]; ctx: Ctx }) {
  const [action, setAction] = useState<Action>(null);
  const free = ctx.settings.totalSeats - ctx.settings.activeCount;
  const next = pending[0];
  if (free <= 0 || !next) return null;
  return (
    <div className="next-q card">
      <Icon name="users" size={22} />
      <p>
        ที่นั่งว่าง <strong>{free}</strong> ที่ · คิวถัดไป: <strong>{fullName(next)}</strong>
        <small className="muted"> · {next.department} · รอมา {Math.max(0, Math.floor((Date.now() - next.createdAt) / 86_400_000))} วัน</small>
      </p>
      <button className="btn btn-primary btn-sm" onClick={() => setAction({ kind: 'approve', req: next })}>อนุมัติ</button>
      <ActionModal action={action} ctx={ctx} onClose={() => setAction(null)} />
    </div>
  );
}

// ---------------------------------------------------------------- admin note + ChatGPT sync

const WS_LABEL = { none: 'ยังไม่เชิญ', invited: 'เชิญแล้ว', removed: 'นำออกแล้ว' } as const;

function NoteModal({ req, ctx, onClose }: { req: AccessRequest | null; ctx: Ctx; onClose: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setNote(req ? ctx.meta[req.uid]?.note ?? '' : ''); }, [req, ctx.meta]);
  if (!req) return <Modal open={false} title="" onClose={onClose}>{null}</Modal>;
  return (
    <Modal open title="บันทึกภายใน" onClose={onClose}>
      <p><strong>{fullName(req)}</strong> · {req.department}</p>
      <div className="field">
        <label htmlFor="n-note">บันทึก (เห็นเฉพาะผู้ดูแล ผู้ขอไม่เห็น)</label>
        <textarea id="n-note" rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {ctx.meta[req.uid]?.updatedBy && <p className="muted small">แก้ล่าสุด {formatThaiDateTime(ctx.meta[req.uid]?.updatedAt)} โดย {ctx.meta[req.uid]?.updatedBy}</p>}
      <div className="actions end">
        <button className="btn btn-ghost" onClick={onClose}>ยกเลิก</button>
        <button className="btn btn-primary" disabled={busy} onClick={async () => {
          setBusy(true);
          try { await saveMeta(req.uid, { note: note.trim() }, ctx.admin); toast('บันทึกแล้ว'); onClose(); } catch (e) { toast(errorText(e), 'bad'); }
          setBusy(false);
        }}>บันทึก</button>
      </div>
    </Modal>
  );
}

function WsToggle({ req, ctx }: { req: AccessRequest; ctx: Ctx }) {
  const ws = ctx.meta[req.uid]?.ws ?? 'none';
  const [busy, setBusy] = useState(false);
  const approved = req.status === 'approved';
  const nextWs = approved ? (ws === 'invited' ? 'none' : 'invited') : (ws === 'invited' ? 'removed' : 'invited');
  const done = approved ? ws === 'invited' : ws !== 'invited';
  return (
    <button
      className={`ws-toggle ${done ? 'done' : ''}`} disabled={busy}
      title={approved ? 'คลิกเมื่อส่งคำเชิญใน ChatGPT แล้ว' : 'คลิกเมื่อนำออกจาก ChatGPT แล้ว'}
      onClick={async () => {
        setBusy(true);
        try { await saveMeta(req.uid, { ws: nextWs }, ctx.admin, fullName(req)); } catch (e) { toast(errorText(e), 'bad'); }
        setBusy(false);
      }}
    >
      <Icon name={done ? 'check' : 'x'} size={14} /> {WS_LABEL[ws]}
    </button>
  );
}

function NoteMark({ req, ctx, onOpen }: { req: AccessRequest; ctx: Ctx; onOpen: () => void }) {
  const has = !!ctx.meta[req.uid]?.note;
  return (
    <button className={`btn btn-ghost btn-sm note-btn ${has ? 'has' : ''}`} onClick={onOpen} title={has ? ctx.meta[req.uid]?.note : 'เพิ่มบันทึกภายใน'}>
      <Icon name="doc" size={16} /><span className="sr-only">บันทึกภายใน</span>{has && <span className="dot" />}
    </button>
  );
}

// ---------------------------------------------------------------- bulk actions

type Bulk = { kind: 'approve' | 'reject' | 'renew'; reqs: AccessRequest[] } | null;

function BulkModal({ bulk, ctx, onClose, onDone }: { bulk: Bulk; ctx: Ctx; onClose: () => void; onDone: () => void }) {
  const [months, setMonths] = useState(ctx.settings.termMonths);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => { setMonths(ctx.settings.termMonths); setNote(''); setProgress(0); }, [bulk, ctx.settings.termMonths]);
  if (!bulk) return <Modal open={false} title="" onClose={onClose}>{null}</Modal>;
  const { kind, reqs } = bulk;
  const titles = { approve: 'อนุมัติหลายรายการ', reject: 'ไม่อนุมัติหลายรายการ', renew: 'ต่ออายุหลายรายการ' };
  const free = ctx.settings.totalSeats - ctx.settings.activeCount;

  async function run() {
    if (kind === 'reject' && !note.trim()) { toast('กรุณาระบุเหตุผล', 'bad'); return; }
    setBusy(true);
    let ok = 0;
    const failed: string[] = [];
    // Sequential: each approval re-checks seats inside its own transaction.
    for (const r of reqs) {
      try {
        if (kind === 'approve') await approveRequest(r, ctx.admin, months, note.trim());
        if (kind === 'reject') await rejectRequest(r, ctx.admin, note.trim());
        if (kind === 'renew') await renewRequest(r, ctx.admin, months);
        ok++;
      } catch (e) {
        failed.push(`${fullName(r)}: ${errorText(e)}`);
        if (kind === 'approve' && errorText(e).includes('ที่นั่งเต็ม')) break;
      }
      setProgress(ok + failed.length);
    }
    setBusy(false);
    toast(`${titles[kind]}: สำเร็จ ${ok} รายการ${failed.length ? ` · ไม่สำเร็จ ${failed.length}` : ''}`, failed.length ? 'bad' : 'ok');
    if (failed.length) console.warn(failed);
    onDone();
    onClose();
  }

  return (
    <Modal open title={titles[kind]} onClose={onClose}>
      <ul className="bulk-names">{reqs.map((r) => <li key={r.uid}>{fullName(r)} <span className="muted">· {r.department}</span></li>)}</ul>
      {kind === 'approve' && reqs.length > free && (
        <Notice tone="warn" title={`ที่นั่งว่างเหลือ ${Math.max(0, free)} ที่`}>ระบบจะอนุมัติตามลำดับคิวจนกว่าที่นั่งจะเต็ม รายการที่เหลือจะยังรอพิจารณา</Notice>
      )}
      {(kind === 'approve' || kind === 'renew') && (
        <div className="field">
          <label htmlFor="b-months">อายุสิทธิ์ (เดือน)</label>
          <select id="b-months" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            {[1, 3, 6, 12].map((m) => <option key={m} value={m}>{m} เดือน</option>)}
          </select>
        </div>
      )}
      {kind !== 'renew' && (
        <div className="field">
          <label htmlFor="b-note">{kind === 'reject' ? 'เหตุผล (ผู้ขอทุกคนจะเห็นข้อความนี้)' : 'หมายเหตุถึงผู้ขอ (ไม่บังคับ)'}</label>
          <textarea id="b-note" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          {kind === 'reject' && <ReasonChips reasons={ctx.reasons} onPick={setNote} />}
        </div>
      )}
      {kind === 'approve' && <Notice tone="info" title="อย่าลืม">ส่งคำเชิญใน <a href="https://chatgpt.com/admin/members" target="_blank" rel="noreferrer">หน้า Members ของ ChatGPT</a> แล้วกด "เชิญแล้ว" ในแท็บผู้มีสิทธิ์</Notice>}
      <div className="actions end">
        <button className="btn btn-ghost" onClick={onClose} disabled={busy}>ยกเลิก</button>
        <button className={`btn ${kind === 'reject' ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={run}>
          {busy ? `กำลังดำเนินการ ${progress}/${reqs.length}…` : `${titles[kind]} (${reqs.length})`}
        </button>
      </div>
    </Modal>
  );
}

function useSelection(ids: string[]) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const key = ids.join(',');
  // Drop selections that are no longer visible (approved elsewhere, filtered out…).
  useEffect(() => { setSel((s) => new Set([...s].filter((id) => ids.includes(id)))); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = ids.length > 0 && ids.every((id) => sel.has(id));
  return {
    sel, all,
    toggle: (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }),
    toggleAll: () => setSel(all ? new Set() : new Set(ids)),
    clear: () => setSel(new Set()),
  };
}

// ---------------------------------------------------------------- requests

function RequestsTab({ rows, all, ctx }: { rows: AccessRequest[]; all: AccessRequest[]; ctx: Ctx }) {
  const [action, setAction] = useState<Action>(null);
  const [bulk, setBulk] = useState<Bulk>(null);
  const [noteFor, setNoteFor] = useState<AccessRequest | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<RequestStatus | 'all'>('pending');
  const free = ctx.settings.totalSeats - ctx.settings.activeCount;
  const shown = filter === 'pending' ? rows : filter === 'all' ? all : all.filter((r) => r.status === filter);
  const selectable = shown.filter((r) => r.status === 'pending');
  const s = useSelection(selectable.map((r) => r.uid));
  // Keep queue order for bulk approval.
  const picked = rows.filter((r) => s.sel.has(r.uid));

  return (
    <section>
      <div className="toolbar">
        <select value={filter} onChange={(e) => setFilter(e.target.value as RequestStatus | 'all')} aria-label="กรองสถานะ">
          <option value="pending">รอพิจารณา ({rows.length})</option>
          <option value="all">ทั้งหมด ({all.length})</option>
          {(['approved', 'rejected', 'revoked', 'cancelled'] as RequestStatus[]).map((st) => <option key={st} value={st}>{STATUS_LABEL[st]}</option>)}
        </select>
        <button className="btn btn-outline btn-sm" onClick={() => exportRequests(shown, `requests-${new Date().toISOString().slice(0, 10)}.csv`)}>
          <Icon name="download" size={16} /> ส่งออก CSV
        </button>
      </div>
      {filter === 'pending' && <NextInQueue pending={rows} ctx={ctx} />}
      {filter === 'pending' && free <= 0 && rows.length > 0 && (
        <Notice tone="warn" title="ที่นั่งเต็ม">ต้องเพิ่มจำนวนที่นั่งในแท็บ "ตั้งค่า" หรือถอนสิทธิ์ผู้ที่ไม่ได้ใช้ก่อนจึงจะอนุมัติได้</Notice>
      )}
      {selectable.length > 0 && (
        <div className="bulk-bar">
          <label className="agree"><input type="checkbox" checked={s.all} onChange={s.toggleAll} /><span>เลือกทั้งหมด</span></label>
          {s.sel.size > 0 && (
            <>
              <span className="muted">เลือก {s.sel.size} รายการ</span>
              <button className="btn btn-primary btn-sm" disabled={free <= 0} onClick={() => setBulk({ kind: 'approve', reqs: picked })}>อนุมัติที่เลือก</button>
              <button className="btn btn-danger-ghost btn-sm" onClick={() => setBulk({ kind: 'reject', reqs: picked })}>ไม่อนุมัติที่เลือก</button>
            </>
          )}
        </div>
      )}
      {shown.length === 0 ? <p className="empty">ไม่มีรายการ</p> : (
        <ul className="req-list">
          {shown.map((r, i) => (
            <li key={r.uid} className="card req-item">
              <div className="req-row">
                {r.status === 'pending' && (
                  <input type="checkbox" className="row-check" aria-label={`เลือก ${fullName(r)}`} checked={s.sel.has(r.uid)} onChange={() => s.toggle(r.uid)} />
                )}
                {filter === 'pending' && <span className="q-no">{i + 1}</span>}
                <button className="req-main" onClick={() => setOpen(open === r.uid ? null : r.uid)} aria-expanded={open === r.uid}>
                  <strong>{fullName(r)}</strong>
                  <small>{r.position} · {r.department} · ยื่น {formatThaiDateTime(r.createdAt)}</small>
                </button>
                <NoteMark req={r} ctx={ctx} onOpen={() => setNoteFor(r)} />
                {r.status === 'pending' ? (
                  <div className="req-actions">
                    <button className="btn btn-primary btn-sm" disabled={free <= 0} onClick={() => setAction({ kind: 'approve', req: r })}>อนุมัติ</button>
                    <button className="btn btn-danger-ghost btn-sm" onClick={() => setAction({ kind: 'reject', req: r })}>ไม่อนุมัติ</button>
                  </div>
                ) : <Badge tone={r.status === 'approved' ? 'ok' : 'muted'}>{STATUS_LABEL[r.status]}</Badge>}
              </div>
              {open === r.uid && <RequestDetail r={r} />}
              {open === r.uid && ctx.meta[r.uid]?.note && <p className="admin-note private"><strong>บันทึกภายใน:</strong> {ctx.meta[r.uid]?.note}</p>}
              {open === r.uid && r.adminNote && <p className="admin-note"><strong>หมายเหตุถึงผู้ขอ:</strong> {r.adminNote} {r.decidedBy && <span className="muted">— {r.decidedBy}</span>}</p>}
            </li>
          ))}
        </ul>
      )}
      <ActionModal action={action} ctx={ctx} onClose={() => setAction(null)} />
      <BulkModal bulk={bulk} ctx={ctx} onClose={() => setBulk(null)} onDone={s.clear} />
      <NoteModal req={noteFor} ctx={ctx} onClose={() => setNoteFor(null)} />
    </section>
  );
}

// ---------------------------------------------------------------- members

function CheckinCard({ rows, ctx }: { rows: AccessRequest[]; ctx: Ctx }) {
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const c = ctx.settings.checkin;
  const confirmed = rows.filter((r) => !needsCheckin(r, c)).length;
  const run = async (fn: () => Promise<void>, msg: string) => {
    setBusy(true);
    try { await fn(); toast(msg); } catch (e) { toast(errorText(e), 'bad'); }
    setBusy(false);
  };
  return (
    <div className="card checkin-card">
      <div>
        <h3>ยืนยันการใช้งาน</h3>
        {c ? (
          <p>รอบปัจจุบันเปิดถึง <strong>{formatThaiDate(c.deadline)}</strong>{c.deadline < Date.now() && <Badge tone="bad">เลยกำหนด</Badge>} · ยืนยันแล้ว <strong>{confirmed}/{rows.length}</strong> คน</p>
        ) : (
          <p className="muted">ให้ผู้มีสิทธิ์กดยืนยันว่ายังใช้งานอยู่ แล้วพิจารณาถอนสิทธิ์คนที่ไม่ยืนยันเพื่อคืนที่นั่ง</p>
        )}
      </div>
      {c ? (
        <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => run(() => closeCheckin(ctx.admin), 'ปิดรอบยืนยันแล้ว')}>ปิดรอบ</button>
      ) : (
        <div className="inline-form">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="ระยะเวลา">
            {[3, 7, 14, 30].map((d) => <option key={d} value={d}>ภายใน {d} วัน</option>)}
          </select>
          <button className="btn btn-primary btn-sm" disabled={busy || rows.length === 0} onClick={() => run(() => openCheckin(days, ctx.admin), 'เปิดรอบยืนยันแล้ว ผู้มีสิทธิ์จะเห็นแถบแจ้งเตือนบนเว็บ')}>เปิดรอบยืนยัน</button>
        </div>
      )}
    </div>
  );
}

const EMPTY_MANUAL: ManualMember = { rank: '', firstName: '', lastName: '', position: '', department: '', seatEmail: '' };

function ManualAddModal({ open, ctx, onClose }: { open: boolean; ctx: Ctx; onClose: () => void }) {
  const [m, setM] = useState<ManualMember>(EMPTY_MANUAL);
  const [months, setMonths] = useState(ctx.settings.termMonths);
  const [inWs, setInWs] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setM(EMPTY_MANUAL); setMonths(ctx.settings.termMonths); setInWs(true); } }, [open, ctx.settings.termMonths]);
  const set = (k: keyof ManualMember) => (e: { target: { value: string } }) => setM({ ...m, [k]: e.target.value });

  async function save() {
    if (!m.rank || !m.firstName.trim() || !m.lastName.trim() || !m.department) { toast('กรุณากรอกยศ ชื่อ นามสกุล และสังกัด', 'bad'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.seatEmail.trim())) { toast('อีเมลไม่ถูกต้อง', 'bad'); return; }
    setBusy(true);
    try { await addManualMember(m, ctx.admin, months, inWs); toast(`เพิ่ม ${fullName(m)} แล้ว`); onClose(); } catch (e) { toast(errorText(e), 'bad'); }
    setBusy(false);
  }

  return (
    <Modal open={open} title="เพิ่มสมาชิกเอง" onClose={onClose}>
      <p className="muted">สำหรับผู้ที่มีสิทธิ์ใน ChatGPT อยู่แล้วก่อนเปิดใช้ระบบ ไม่ต้องให้เจ้าตัวกรอกฟอร์ม</p>
      <div className="form-grid">
        <div className="field"><label htmlFor="ma-rank">ยศ/คำนำหน้า</label>
          <select id="ma-rank" value={m.rank} onChange={set('rank')}><option value="">เลือก</option>{RANKS.map((r) => <option key={r}>{r}</option>)}</select></div>
        <div className="field"><label htmlFor="ma-first">ชื่อ</label><input id="ma-first" maxLength={60} value={m.firstName} onChange={set('firstName')} /></div>
        <div className="field"><label htmlFor="ma-last">นามสกุล</label><input id="ma-last" maxLength={60} value={m.lastName} onChange={set('lastName')} /></div>
        <div className="field"><label htmlFor="ma-pos">ตำแหน่ง</label><input id="ma-pos" maxLength={80} value={m.position} onChange={set('position')} /></div>
        <div className="field"><label htmlFor="ma-dept">สังกัด</label>
          <select id="ma-dept" value={m.department} onChange={set('department')}><option value="">เลือก</option>{ctx.settings.departments.map((d) => <option key={d}>{d}</option>)}</select></div>
        <div className="field"><label htmlFor="ma-email">อีเมลที่ใช้ใน ChatGPT</label><input id="ma-email" type="email" maxLength={120} value={m.seatEmail} onChange={set('seatEmail')} /></div>
        <div className="field"><label htmlFor="ma-months">อายุสิทธิ์</label>
          <select id="ma-months" value={months} onChange={(e) => setMonths(Number(e.target.value))}>{[1, 3, 6, 12].map((x) => <option key={x} value={x}>{x} เดือน</option>)}</select></div>
      </div>
      <label className="agree"><input type="checkbox" checked={inWs} onChange={(e) => setInWs(e.target.checked)} /><span>อยู่ใน Workspace ของ ChatGPT แล้ว</span></label>
      <div className="actions end">
        <button className="btn btn-ghost" onClick={onClose}>ยกเลิก</button>
        <button className="btn btn-primary" disabled={busy} onClick={save}>เพิ่มสมาชิก</button>
      </div>
    </Modal>
  );
}

function MembersTab({ rows, all, ctx, filter, setFilter }: {
  rows: AccessRequest[]; all: AccessRequest[]; ctx: Ctx; filter: MemberFilter; setFilter: (f: MemberFilter) => void;
}) {
  const now = useNow();
  const [action, setAction] = useState<Action>(null);
  const [bulk, setBulk] = useState<Bulk>(null);
  const [noteFor, setNoteFor] = useState<AccessRequest | null>(null);
  const [adding, setAdding] = useState(false);
  const { meta, settings } = ctx;
  const sorted = useMemo(() => [...rows].sort((a, b) => (a.expiresAt ?? 0) - (b.expiresAt ?? 0)), [rows]);
  const toRemove = all.filter((r) => r.status !== 'approved' && meta[r.uid]?.ws === 'invited');
  const tests: Record<Exclude<MemberFilter, 'toRemove'>, (r: AccessRequest) => boolean> = {
    all: () => true,
    attention: (r) => !!r.renewRequested || seatState(r.expiresAt, now) !== 'active',
    notInvited: (r) => meta[r.uid]?.ws !== 'invited',
    unconfirmed: (r) => needsCheckin(r, settings.checkin),
  };
  const shown = filter === 'toRemove' ? toRemove : sorted.filter(tests[filter]);
  const s = useSelection(filter === 'toRemove' ? [] : shown.map((r) => r.uid));
  const picked = shown.filter((r) => s.sel.has(r.uid));
  const pills: { id: MemberFilter; label: string; n: number }[] = [
    { id: 'all', label: 'ทั้งหมด', n: rows.length },
    { id: 'attention', label: 'ต้องดำเนินการ', n: sorted.filter(tests.attention).length },
    { id: 'notInvited', label: 'ยังไม่เชิญเข้า ChatGPT', n: sorted.filter(tests.notInvited).length },
    ...(settings.checkin ? [{ id: 'unconfirmed' as const, label: 'ยังไม่ยืนยัน', n: sorted.filter(tests.unconfirmed).length }] : []),
    { id: 'toRemove', label: 'รอนำออกจาก ChatGPT', n: toRemove.length },
  ];

  async function markInvited(list: AccessRequest[]) {
    try {
      for (const r of list) await saveMeta(r.uid, { ws: 'invited' }, ctx.admin, fullName(r));
      toast(`ทำเครื่องหมายเชิญแล้ว ${list.length} รายการ`); s.clear();
    } catch (e) { toast(errorText(e), 'bad'); }
  }

  return (
    <section>
      <CheckinCard rows={rows} ctx={ctx} />
      <div className="toolbar">
        <div className="pill-row">
          {pills.map((p) => (
            <button key={p.id} className={`pill ${filter === p.id ? 'on' : ''}`} onClick={() => setFilter(p.id)}>{p.label} ({p.n})</button>
          ))}
        </div>
        <div className="toolbar-actions">
          <button className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>+ เพิ่มสมาชิกเอง</button>
          <button className="btn btn-outline btn-sm" onClick={() => exportRequests(sorted, `members-${new Date().toISOString().slice(0, 10)}.csv`)}>
            <Icon name="download" size={16} /> ส่งออก CSV
          </button>
        </div>
      </div>

      {filter === 'toRemove' && toRemove.length > 0 && (
        <Notice tone="warn" title="นำรายชื่อเหล่านี้ออกจาก ChatGPT">
          ไปที่ <a href="https://chatgpt.com/admin/members" target="_blank" rel="noreferrer">หน้า Members ของ ChatGPT</a> นำอีเมลออก แล้วกดปุ่มสถานะเพื่อบันทึกว่านำออกแล้ว
        </Notice>
      )}
      {filter !== 'toRemove' && shown.length > 0 && (
        <div className="bulk-bar">
          <label className="agree"><input type="checkbox" checked={s.all} onChange={s.toggleAll} /><span>เลือกทั้งหมด</span></label>
          {s.sel.size > 0 && (
            <>
              <span className="muted">เลือก {s.sel.size} รายการ</span>
              <button className="btn btn-outline btn-sm" onClick={() => setBulk({ kind: 'renew', reqs: picked })}>ต่ออายุที่เลือก</button>
              <button className="btn btn-outline btn-sm" onClick={() => markInvited(picked)}>ทำเครื่องหมายว่าเชิญแล้ว</button>
            </>
          )}
        </div>
      )}

      {shown.length === 0 ? <p className="empty">ไม่มีรายการ</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr>
              {filter !== 'toRemove' && <th><span className="sr-only">เลือก</span></th>}
              <th>ยศ ชื่อ–สกุล</th><th>สังกัด</th><th>อีเมลรับสิทธิ์</th><th>{filter === 'toRemove' ? 'สถานะคำขอ' : 'หมดอายุ'}</th><th>สถานะ</th><th>ChatGPT</th><th><span className="sr-only">จัดการ</span></th>
            </tr></thead>
            <tbody>
              {shown.map((r) => {
                const st = seatState(r.expiresAt, now);
                return (
                  <tr key={r.uid}>
                    {filter !== 'toRemove' && <td className="check-cell"><input type="checkbox" aria-label={`เลือก ${fullName(r)}`} checked={s.sel.has(r.uid)} onChange={() => s.toggle(r.uid)} /></td>}
                    <td data-label="ชื่อ"><strong>{fullName(r)}</strong>{r.manual && <small className="muted"> (เพิ่มเอง)</small>}</td>
                    <td data-label="สังกัด">{r.department}</td>
                    <td data-label="อีเมล" className="mono">{r.seatEmail}</td>
                    {filter === 'toRemove' ? (
                      <td data-label="สถานะคำขอ"><Badge tone="muted">{STATUS_LABEL[r.status]}</Badge></td>
                    ) : (
                      <td data-label="หมดอายุ">{formatThaiDate(r.expiresAt)}{r.expiresAt && st !== 'expired' && <small className="muted"> ({daysLeft(r.expiresAt, now)} วัน)</small>}</td>
                    )}
                    <td data-label="สถานะ">
                      {r.status !== 'approved' ? <Badge tone="bad">ไม่มีสิทธิ์แล้ว</Badge>
                        : st === 'expired' ? <Badge tone="bad">หมดอายุ</Badge> : st === 'expiring' ? <Badge tone="warn">ใกล้หมด</Badge> : <Badge tone="ok">ใช้งาน</Badge>}
                      {r.renewRequested && <Badge tone="info">ขอต่ออายุ</Badge>}
                      {settings.checkin && r.status === 'approved' && (needsCheckin(r, settings.checkin) ? <Badge tone="warn">ยังไม่ยืนยัน</Badge> : <Badge tone="ok">ยืนยันแล้ว</Badge>)}
                    </td>
                    <td data-label="ChatGPT"><WsToggle req={r} ctx={ctx} /></td>
                    <td className="row-actions">
                      <NoteMark req={r} ctx={ctx} onOpen={() => setNoteFor(r)} />
                      {r.status === 'approved' && (
                        <>
                          <button className="btn btn-outline btn-sm" onClick={() => setAction({ kind: 'renew', req: r })}>ต่ออายุ</button>
                          <button className="btn btn-danger-ghost btn-sm" onClick={() => setAction({ kind: 'revoke', req: r })}>ถอนสิทธิ์</button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ActionModal action={action} ctx={ctx} onClose={() => setAction(null)} />
      <BulkModal bulk={bulk} ctx={ctx} onClose={() => setBulk(null)} onDone={s.clear} />
      <NoteModal req={noteFor} ctx={ctx} onClose={() => setNoteFor(null)} />
      <ManualAddModal open={adding} ctx={ctx} onClose={() => setAdding(false)} />
    </section>
  );
}

function AnnouncementsTab({ admin }: { admin: string }) {
  const { data } = useLiveQuery<Announcement>(queries.allAnnouncements, []);
  const blank = { title: '', body: '', level: 'info' as Announcement['level'], pinned: false, active: true };
  const [edit, setEdit] = useState<(typeof blank & { id?: string; createdAt?: number }) | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!edit || !edit.title.trim()) { toast('กรุณาใส่หัวข้อ', 'bad'); return; }
    setBusy(true);
    try {
      await upsertAnnouncement({ ...edit, title: edit.title.trim(), body: edit.body.trim(), createdAt: edit.createdAt ?? Date.now() }, admin);
      toast('บันทึกประกาศแล้ว'); setEdit(null);
    } catch (e) { toast(errorText(e), 'bad'); }
    setBusy(false);
  }

  return (
    <section>
      <div className="toolbar"><span /><button className="btn btn-primary btn-sm" onClick={() => setEdit({ ...blank })}>+ เพิ่มประกาศ</button></div>
      {data.length === 0 ? <p className="empty">ยังไม่มีประกาศ</p> : (
        <ul className="req-list">
          {data.map((a) => (
            <li key={a.id} className="card req-item">
              <div className="req-row">
                <div className="req-main static">
                  <strong>{a.title}</strong>
                  <small>{formatThaiDate(a.createdAt)} · {a.body}</small>
                </div>
                <div className="req-actions">
                  {a.pinned && <Badge tone="info">แถบด้านบน</Badge>}
                  <Badge tone={a.active ? 'ok' : 'muted'}>{a.active ? 'แสดง' : 'ซ่อน'}</Badge>
                  <button className="btn btn-outline btn-sm" onClick={() => setEdit({ ...a })}>แก้ไข</button>
                  <button className="btn btn-danger-ghost btn-sm" onClick={async () => {
                    try { await deleteAnnouncement(a, admin); toast('ลบประกาศแล้ว'); } catch (e) { toast(errorText(e), 'bad'); }
                  }}>ลบ</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!edit} title={edit?.id ? 'แก้ไขประกาศ' : 'เพิ่มประกาศ'} onClose={() => setEdit(null)}>
        {edit && (
          <>
            <div className="field"><label htmlFor="a-t">หัวข้อ</label><input id="a-t" maxLength={100} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
            <div className="field"><label htmlFor="a-b">รายละเอียด</label><textarea id="a-b" rows={3} maxLength={500} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></div>
            <div className="field"><label htmlFor="a-l">ระดับ</label>
              <select id="a-l" value={edit.level} onChange={(e) => setEdit({ ...edit, level: e.target.value as Announcement['level'] })}>
                <option value="info">ทั่วไป</option><option value="success">ข่าวดี</option><option value="warn">สำคัญ</option>
              </select>
            </div>
            <label className="agree"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /><span>แสดงบนหน้าเว็บ</span></label>
            <label className="agree"><input type="checkbox" checked={edit.pinned} onChange={(e) => setEdit({ ...edit, pinned: e.target.checked })} /><span>ปักเป็นแถบประกาศด้านบนทุกหน้า</span></label>
            <div className="actions end">
              <button className="btn btn-ghost" onClick={() => setEdit(null)}>ยกเลิก</button>
              <button className="btn btn-primary" disabled={busy} onClick={save}>บันทึก</button>
            </div>
          </>
        )}
      </Modal>
    </section>
  );
}

function SettingsTab({ settings, admin, reasons }: { settings: PublicSettings; admin: string; reasons: string[] }) {
  const [reasonText, setReasonText] = useState(reasons.join('\n'));
  useEffect(() => { setReasonText(reasons.join('\n')); }, [reasons]);
  const [s, setS] = useState(settings);
  const [depts, setDepts] = useState(settings.departments.join('\n'));
  const [admins, setAdmins] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setS(settings); setDepts(settings.departments.join('\n')); }, [settings]);
  useEffect(() => {
    getDoc(refs.admins()).then((d) => setAdmins(((d.data()?.emails as string[]) ?? []).join('\n'))).catch(() => undefined);
  }, []);

  async function save() {
    if (s.totalSeats < 0 || s.totalSeats > 1000) { toast('จำนวนที่นั่งไม่ถูกต้อง', 'bad'); return; }
    setBusy(true);
    try {
      const { activeCount: _ignored, ...rest } = s;
      void _ignored;
      await saveSettings({ ...rest, activeCount: settings.activeCount, departments: depts.split('\n').map((d) => d.trim()).filter(Boolean) }, admin);
      toast('บันทึกการตั้งค่าแล้ว');
    } catch (e) { toast(errorText(e), 'bad'); }
    setBusy(false);
  }

  return (
    <section className="grid-2 settings">
      <div className="card">
        <h3>ที่นั่งและอายุสิทธิ์</h3>
        <div className="field"><label htmlFor="s-seats">จำนวนที่นั่ง ChatGPT Team ที่หน่วยมี</label>
          <input id="s-seats" type="number" min={0} max={1000} value={s.totalSeats} onChange={(e) => setS({ ...s, totalSeats: Number(e.target.value) })} /></div>
        <div className="field"><label htmlFor="s-term">อายุสิทธิ์เริ่มต้น (เดือน)</label>
          <select id="s-term" value={s.termMonths} onChange={(e) => setS({ ...s, termMonths: Number(e.target.value) })}>
            {[1, 3, 6, 12].map((m) => <option key={m} value={m}>{m} เดือน</option>)}
          </select></div>
        <div className="field"><label htmlFor="s-ws">ชื่อพื้นที่ทำงาน</label>
          <input id="s-ws" value={s.workspaceName} maxLength={60} onChange={(e) => setS({ ...s, workspaceName: e.target.value })} /></div>
        <div className="field"><label htmlFor="s-contact">ผู้ประสานงาน</label>
          <input id="s-contact" value={s.contact} maxLength={120} onChange={(e) => setS({ ...s, contact: e.target.value })} /></div>
        <fieldset className="field theme-pick">
          <legend className="label">ธีมสีของเว็บไซต์</legend>
          <div className="theme-options">
            {THEMES.map((t) => (
              <label key={t.id} className={`theme-opt ${(s.theme ?? DEFAULT_THEME) === t.id ? 'on' : ''}`}>
                <input type="radio" name="theme" value={t.id} checked={(s.theme ?? DEFAULT_THEME) === t.id} onChange={() => setS({ ...s, theme: t.id })} />
                <span className="swatch" style={{ background: `linear-gradient(135deg, ${t.swatch[0]} 60%, ${t.swatch[1]} 60%)` }} />
                <span><strong>{t.name}</strong><small>{t.desc}</small></span>
                <a href={`/?theme=${t.id}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>ดูตัวอย่าง</a>
              </label>
            ))}
          </div>
          <small className="muted">กด "บันทึกการตั้งค่า" เพื่อใช้กับทุกคน · ลิงก์ดูตัวอย่างเปลี่ยนเฉพาะแท็บนั้น (เปิด <code>/?theme=reset</code> เพื่อกลับ)</small>
        </fieldset>
        <div className="field"><label htmlFor="s-depts">รายชื่อสังกัด (บรรทัดละ 1 รายการ)</label>
          <textarea id="s-depts" rows={6} value={depts} onChange={(e) => setDepts(e.target.value)} /></div>
        <div className="actions">
          <button className="btn btn-primary" disabled={busy} onClick={save}>บันทึกการตั้งค่า</button>
          <button className="btn btn-ghost" onClick={async () => {
            try { const n = await recountSeats(admin); toast(`นับที่นั่งใหม่: ใช้งาน ${n} ที่นั่ง`); } catch (e) { toast(errorText(e), 'bad'); }
          }}><Icon name="refresh" size={16} /> นับที่นั่งใหม่</button>
        </div>
      </div>
      <div className="card">
        <h3>ผู้ดูแลระบบ</h3>
        <p className="muted">อีเมล Google ของผู้ที่จัดการคำขอได้ บรรทัดละ 1 อีเมล</p>
        <div className="field"><label htmlFor="s-admins" className="sr-only">อีเมลผู้ดูแล</label>
          <textarea id="s-admins" rows={6} className="mono" value={admins} onChange={(e) => setAdmins(e.target.value)} /></div>
        <button className="btn btn-outline" onClick={async () => {
          try { await saveAdmins(admins.split('\n'), admin); toast('บันทึกรายชื่อผู้ดูแลแล้ว'); } catch (e) { toast(errorText(e), 'bad'); }
        }}>บันทึกผู้ดูแล</button>
      </div>
      <div className="card">
        <h3>เหตุผลไม่อนุมัติสำเร็จรูป</h3>
        <p className="muted">แสดงเป็นปุ่มให้กดเลือกตอนไม่อนุมัติคำขอ บรรทัดละ 1 เหตุผล</p>
        <div className="field"><label htmlFor="s-reasons" className="sr-only">เหตุผลสำเร็จรูป</label>
          <textarea id="s-reasons" rows={6} value={reasonText} onChange={(e) => setReasonText(e.target.value)} /></div>
        <button className="btn btn-outline" onClick={async () => {
          try { await saveRejectReasons(reasonText.split('\n'), admin); toast('บันทึกเหตุผลสำเร็จรูปแล้ว'); } catch (e) { toast(errorText(e), 'bad'); }
        }}>บันทึกเหตุผล</button>
      </div>
    </section>
  );
}

function AuditTab() {
  const { data, loading } = useLiveQuery<AuditEntry>(queries.audit, []);
  const names: Record<string, string> = {
    approve: 'อนุมัติ', reject: 'ไม่อนุมัติ', revoke: 'ถอนสิทธิ์', renew: 'ต่ออายุ', settings: 'แก้การตั้งค่า',
    recount: 'นับที่นั่งใหม่', admins: 'แก้ผู้ดูแล', 'announcement-add': 'เพิ่มประกาศ', 'announcement-edit': 'แก้ประกาศ', 'announcement-delete': 'ลบประกาศ',
    'manual-add': 'เพิ่มสมาชิกเอง', workspace: 'สถานะ ChatGPT', 'checkin-open': 'เปิดรอบยืนยัน', 'checkin-close': 'ปิดรอบยืนยัน',
    'reject-reasons': 'แก้เหตุผลสำเร็จรูป', transparency: 'แก้ข้อมูลความโปร่งใส', payment: 'รายการชำระเงิน',
    'roster-check': 'ตรวจรายชื่อ ChatGPT', exempt: 'แก้รายการยกเว้น',
  };
  if (loading) return <Spinner />;
  return data.length === 0 ? <p className="empty">ยังไม่มีบันทึก</p> : (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>เวลา</th><th>ผู้ดำเนินการ</th><th>การกระทำ</th><th>รายการ</th><th>รายละเอียด</th></tr></thead>
        <tbody>
          {data.map((a) => (
            <tr key={a.id}>
              <td data-label="เวลา">{formatThaiDateTime(a.at)}</td>
              <td data-label="ผู้ดำเนินการ" className="mono">{a.by}</td>
              <td data-label="การกระทำ"><Badge tone="muted">{names[a.action] ?? a.action}</Badge></td>
              <td data-label="รายการ">{a.target}</td>
              <td data-label="รายละเอียด">{a.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
