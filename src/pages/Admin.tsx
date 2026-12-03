import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { getDoc } from 'firebase/firestore';
import { FREQUENCIES, USE_CASES } from '../content';
import {
  approveRequest, deleteAnnouncement, mergeSettings, queries, recountSeats, refs, rejectRequest, renewRequest,
  revokeRequest, saveAdmins, saveSettings, upsertAnnouncement,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLiveDoc, useLiveQuery, useNow, useTitle } from '../lib/hooks';
import {
  daysLeft, formatThaiDate, formatThaiDateTime, fullName, seatState, STATUS_LABEL, toCsv,
  type AccessRequest, type Announcement, type AuditEntry, type PublicSettings, type RequestStatus,
} from '../lib/model';
import { Badge, errorText, Icon, Modal, Notice, SeatMeter, Spinner, toast } from '../components/ui';

type Tab = 'requests' | 'members' | 'announcements' | 'settings' | 'audit';

export function AdminPage() {
  useTitle('ผู้ดูแลระบบ');
  const { user, isAdmin, loading } = useAuth();
  const [tab, setTab] = useState<Tab>('requests');
  const settings = mergeSettings(useLiveDoc<PublicSettings>(refs.settings, []).data ?? undefined);
  const reqs = useLiveQuery<AccessRequest>(isAdmin ? queries.allRequests : null, [isAdmin]);

  if (loading) return <div className="wrap section"><Spinner /></div>;
  if (!user || !isAdmin) return <Navigate to="/" replace />;

  const pending = reqs.data.filter((r) => r.status === 'pending').sort((a, b) => a.createdAt - b.createdAt);
  const approved = reqs.data.filter((r) => r.status === 'approved');
  const renewals = approved.filter((r) => r.renewRequested).length;

  const tabs: { id: Tab; label: string; icon: string; n?: number }[] = [
    { id: 'requests', label: 'คำขอใหม่', icon: 'list', n: pending.length },
    { id: 'members', label: 'ผู้มีสิทธิ์', icon: 'users', n: renewals || undefined },
    { id: 'announcements', label: 'ประกาศ', icon: 'megaphone' },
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
      {reqs.loading ? <Spinner /> : (
        <>
          {tab === 'requests' && <RequestsTab rows={pending} all={reqs.data} settings={settings} admin={user.email!} />}
          {tab === 'members' && <MembersTab rows={approved} settings={settings} admin={user.email!} />}
          {tab === 'announcements' && <AnnouncementsTab admin={user.email!} />}
          {tab === 'settings' && <SettingsTab settings={settings} admin={user.email!} />}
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
      <div><dt>โทรศัพท์</dt><dd><a href={`tel:${r.phone}`}>{r.phone}</a></dd></div>
      <div><dt>อีเมลรับสิทธิ์</dt><dd>{r.seatEmail}</dd></div>
      <div><dt>อีเมลเข้าระบบ</dt><dd>{r.email}</dd></div>
      <div><dt>ความถี่</dt><dd>{label(FREQUENCIES, r.frequency)}</dd></div>
      <div className="wide"><dt>ลักษณะงาน</dt><dd>{r.useCases.map((u) => <Badge key={u} tone="muted">{label(USE_CASES, u)}</Badge>)}</dd></div>
      <div className="wide"><dt>วัตถุประสงค์</dt><dd className="pre">{r.purpose}</dd></div>
    </dl>
  );
}

type Action = { kind: 'approve' | 'reject' | 'revoke' | 'renew'; req: AccessRequest } | null;

function ActionModal({ action, settings, admin, onClose }: { action: Action; settings: PublicSettings; admin: string; onClose: () => void }) {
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
        </div>
      )}
      {kind === 'approve' && (
        <Notice tone="info" title="อย่าลืม">ส่งคำเชิญเข้า Workspace ที่ <a href="https://chatgpt.com/admin/members" target="_blank" rel="noreferrer">หน้า Members ของ ChatGPT</a> ไปที่ <strong>{req.seatEmail}</strong></Notice>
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

function RequestsTab({ rows, all, settings, admin }: { rows: AccessRequest[]; all: AccessRequest[]; settings: PublicSettings; admin: string }) {
  const [action, setAction] = useState<Action>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<RequestStatus | 'all'>('pending');
  const free = settings.totalSeats - settings.activeCount;
  const shown = filter === 'pending' ? rows : filter === 'all' ? all : all.filter((r) => r.status === filter);

  return (
    <section>
      <div className="toolbar">
        <select value={filter} onChange={(e) => setFilter(e.target.value as RequestStatus | 'all')} aria-label="กรองสถานะ">
          <option value="pending">รอพิจารณา ({rows.length})</option>
          <option value="all">ทั้งหมด ({all.length})</option>
          {(['approved', 'rejected', 'revoked', 'cancelled'] as RequestStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <button className="btn btn-outline btn-sm" onClick={() => exportRequests(shown, `requests-${new Date().toISOString().slice(0, 10)}.csv`)}>
          <Icon name="download" size={16} /> ส่งออก CSV
        </button>
      </div>
      {filter === 'pending' && free <= 0 && rows.length > 0 && (
        <Notice tone="warn" title="ที่นั่งเต็ม">ต้องเพิ่มจำนวนที่นั่งในแท็บ "ตั้งค่า" หรือถอนสิทธิ์ผู้ที่ไม่ได้ใช้ก่อนจึงจะอนุมัติได้</Notice>
      )}
      {shown.length === 0 ? <p className="empty">ไม่มีรายการ</p> : (
        <ul className="req-list">
          {shown.map((r, i) => (
            <li key={r.uid} className="card req-item">
              <div className="req-row">
                {filter === 'pending' && <span className="q-no">{i + 1}</span>}
                <button className="req-main" onClick={() => setOpen(open === r.uid ? null : r.uid)} aria-expanded={open === r.uid}>
                  <strong>{fullName(r)}</strong>
                  <small>{r.position} · {r.department} · ยื่น {formatThaiDateTime(r.createdAt)}</small>
                </button>
                {r.status === 'pending' ? (
                  <div className="req-actions">
                    <button className="btn btn-primary btn-sm" disabled={free <= 0} onClick={() => setAction({ kind: 'approve', req: r })}>อนุมัติ</button>
                    <button className="btn btn-danger-ghost btn-sm" onClick={() => setAction({ kind: 'reject', req: r })}>ไม่อนุมัติ</button>
                  </div>
                ) : <Badge tone={r.status === 'approved' ? 'ok' : 'muted'}>{STATUS_LABEL[r.status]}</Badge>}
              </div>
              {open === r.uid && <RequestDetail r={r} />}
              {open === r.uid && r.adminNote && <p className="admin-note"><strong>หมายเหตุ:</strong> {r.adminNote} {r.decidedBy && <span className="muted">— {r.decidedBy}</span>}</p>}
            </li>
          ))}
        </ul>
      )}
      <ActionModal action={action} settings={settings} admin={admin} onClose={() => setAction(null)} />
    </section>
  );
}

function MembersTab({ rows, settings, admin }: { rows: AccessRequest[]; settings: PublicSettings; admin: string }) {
  const now = useNow();
  const [action, setAction] = useState<Action>(null);
  const [only, setOnly] = useState<'all' | 'attention'>('all');
  const sorted = useMemo(() => [...rows].sort((a, b) => (a.expiresAt ?? 0) - (b.expiresAt ?? 0)), [rows]);
  const needs = (r: AccessRequest) => r.renewRequested || seatState(r.expiresAt, now) !== 'active';
  const shown = only === 'attention' ? sorted.filter(needs) : sorted;

  return (
    <section>
      <div className="toolbar">
        <div className="pill-row">
          <button className={`pill ${only === 'all' ? 'on' : ''}`} onClick={() => setOnly('all')}>ทั้งหมด ({rows.length})</button>
          <button className={`pill ${only === 'attention' ? 'on' : ''}`} onClick={() => setOnly('attention')}>ต้องดำเนินการ ({sorted.filter(needs).length})</button>
        </div>
        <button className="btn btn-outline btn-sm" onClick={() => exportRequests(sorted, `members-${new Date().toISOString().slice(0, 10)}.csv`)}>
          <Icon name="download" size={16} /> ส่งออก CSV
        </button>
      </div>
      {shown.length === 0 ? <p className="empty">ไม่มีรายการ</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>ยศ ชื่อ–สกุล</th><th>สังกัด</th><th>อีเมลรับสิทธิ์</th><th>หมดอายุ</th><th>สถานะ</th><th><span className="sr-only">จัดการ</span></th></tr></thead>
            <tbody>
              {shown.map((r) => {
                const st = seatState(r.expiresAt, now);
                return (
                  <tr key={r.uid}>
                    <td data-label="ชื่อ"><strong>{fullName(r)}</strong></td>
                    <td data-label="สังกัด">{r.department}</td>
                    <td data-label="อีเมล" className="mono">{r.seatEmail}</td>
                    <td data-label="หมดอายุ">{formatThaiDate(r.expiresAt)}{r.expiresAt && st !== 'expired' && <small className="muted"> ({daysLeft(r.expiresAt, now)} วัน)</small>}</td>
                    <td data-label="สถานะ">
                      {st === 'expired' ? <Badge tone="bad">หมดอายุ</Badge> : st === 'expiring' ? <Badge tone="warn">ใกล้หมด</Badge> : <Badge tone="ok">ใช้งาน</Badge>}
                      {r.renewRequested && <Badge tone="info">ขอต่ออายุ</Badge>}
                    </td>
                    <td className="row-actions">
                      <button className="btn btn-outline btn-sm" onClick={() => setAction({ kind: 'renew', req: r })}>ต่ออายุ</button>
                      <button className="btn btn-danger-ghost btn-sm" onClick={() => setAction({ kind: 'revoke', req: r })}>ถอนสิทธิ์</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ActionModal action={action} settings={settings} admin={admin} onClose={() => setAction(null)} />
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

function SettingsTab({ settings, admin }: { settings: PublicSettings; admin: string }) {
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
    </section>
  );
}

function AuditTab() {
  const { data, loading } = useLiveQuery<AuditEntry>(queries.audit, []);
  const names: Record<string, string> = {
    approve: 'อนุมัติ', reject: 'ไม่อนุมัติ', revoke: 'ถอนสิทธิ์', renew: 'ต่ออายุ', settings: 'แก้การตั้งค่า',
    recount: 'นับที่นั่งใหม่', admins: 'แก้ผู้ดูแล', 'announcement-add': 'เพิ่มประกาศ', 'announcement-edit': 'แก้ประกาศ', 'announcement-delete': 'ลบประกาศ',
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
