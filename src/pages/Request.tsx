import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AGREEMENTS, FREQUENCIES, USE_CASES } from '../content';
import { cancelRequest, mergeSettings, queries, refs, requestRenewal, submitRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLiveDoc, useLiveQuery, useNow, useTitle } from '../lib/hooks';
import {
  daysLeft, formatThaiDate, formatThaiDateTime, queuePosition, RANKS, seatState, STATUS_LABEL, validateForm,
  type AccessRequest, type FormInput, type PublicSettings, type RosterEntry,
} from '../lib/model';
import { Badge, errorText, Icon, Modal, Notice, Spinner, toast } from '../components/ui';
import { CheckinNotice } from '../components/Checkin';

export function SignInGate({ title, children }: { title: string; children?: React.ReactNode }) {
  const { signIn } = useAuth();
  return (
    <div className="gate card">
      <Icon name="lock" size={36} />
      <h2>{title}</h2>
      <p>{children ?? 'กรุณาเข้าสู่ระบบด้วยบัญชี Google ก่อน'}</p>
      <button className="btn btn-primary" onClick={() => signIn().catch((e) => toast(errorText(e), 'bad'))}>
        <Icon name="google" size={18} /> เข้าสู่ระบบด้วย Google
      </button>
    </div>
  );
}

export function RequestPage() {
  useTitle('ขอสิทธิ์ใช้งาน');
  const { user, loading } = useAuth();
  const uid = user?.uid;
  const mine = useLiveDoc<AccessRequest>(uid ? () => refs.request(uid) : null, [uid]);
  const [editing, setEditing] = useState(false);

  if (loading) return <div className="wrap section"><Spinner /></div>;

  return (
    <div className="wrap section narrow">
      <header className="page-head">
        <p className="eyebrow dark">แบบฟอร์ม</p>
        <h1>ขอสิทธิ์ใช้งาน ChatGPT Team</h1>
        <p>กรอกข้อมูลให้ครบถ้วนตามจริง ผู้ดูแลจะพิจารณาตามลำดับคิวและความจำเป็นของงาน</p>
      </header>
      {!user ? (
        <SignInGate title="เข้าสู่ระบบเพื่อขอสิทธิ์" />
      ) : mine.loading ? (
        <Spinner />
      ) : mine.data && !editing && mine.data.status !== 'cancelled' ? (
        <MyStatus req={mine.data} onEdit={() => setEditing(true)} />
      ) : (
        <RequestForm initial={mine.data} onDone={() => setEditing(false)} />
      )}
    </div>
  );
}

function MyStatus({ req, onEdit }: { req: AccessRequest; onEdit: () => void }) {
  const now = useNow();
  const settings = mergeSettings(useLiveDoc<PublicSettings>(refs.settings, []).data ?? undefined);
  const roster = useLiveQuery<RosterEntry>(req.status === 'pending' ? queries.roster : null, [req.status]);
  const pos = queuePosition(roster.data, req.uid);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const state = seatState(req.expiresAt, now);

  const tone = req.status === 'approved' ? (state === 'active' ? 'ok' : 'warn') : req.status === 'pending' ? 'info' : 'bad';

  return (
    <div className="card status-card">
      <div className="status-top">
        <div>
          <p className="muted">สถานะคำขอของท่าน</p>
          <h2>{req.rank} {req.firstName} {req.lastName}</h2>
          <p className="muted">{req.position} · {req.department}</p>
        </div>
        <Badge tone={tone}>{STATUS_LABEL[req.status]}</Badge>
      </div>

      <ol className="timeline">
        <li className="done"><span />ส่งคำขอ <time>{formatThaiDateTime(req.createdAt)}</time></li>
        <li className={req.status === 'pending' ? 'current' : 'done'}>
          <span />พิจารณา {req.decidedAt && <time>{formatThaiDateTime(req.decidedAt)}</time>}
        </li>
        <li className={req.status === 'approved' ? 'done' : ''}><span />ได้รับคำเชิญเข้าพื้นที่ทำงาน</li>
      </ol>

      {req.status === 'pending' && (
        <Notice tone="info" title={pos ? `ท่านอยู่ลำดับคิวที่ ${pos}` : 'อยู่ระหว่างรอพิจารณา'}>
          ที่นั่งว่างตอนนี้ {Math.max(0, settings.totalSeats - settings.activeCount)} จาก {settings.totalSeats} ที่นั่ง
          · คำเชิญจะส่งไปที่ <strong>{req.seatEmail}</strong>
        </Notice>
      )}
      {req.status === 'approved' && (
        <>
          <CheckinNotice req={req} settings={settings} />
          {state === 'expired' ? (
            <Notice tone="bad" title="สิทธิ์หมดอายุแล้ว">กดขอต่ออายุ หรือรอผู้ดูแลพิจารณา</Notice>
          ) : state === 'expiring' && req.expiresAt ? (
            <Notice tone="warn" title={`สิทธิ์จะหมดอายุในอีก ${daysLeft(req.expiresAt, now)} วัน`}>กดขอต่ออายุได้เลย</Notice>
          ) : (
            <Notice tone="ok" title="ท่านได้รับสิทธิ์แล้ว">
              ตรวจอีเมล <strong>{req.seatEmail}</strong> เพื่อรับคำเชิญเข้า {settings.workspaceName} แล้วเข้าใช้งานที่{' '}
              <a href="https://chatgpt.com" target="_blank" rel="noreferrer">chatgpt.com</a>
            </Notice>
          )}
          <dl className="kv">
            <div><dt>วันที่ได้รับสิทธิ์</dt><dd>{formatThaiDate(req.approvedAt)}</dd></div>
            <div><dt>หมดอายุ</dt><dd>{formatThaiDate(req.expiresAt)}</dd></div>
          </dl>
        </>
      )}
      {(req.status === 'rejected' || req.status === 'revoked') && (
        <Notice tone="bad" title={req.status === 'rejected' ? 'คำขอไม่ได้รับอนุมัติ' : 'สิทธิ์ถูกถอนแล้ว'}>
          {req.adminNote || 'ติดต่อผู้ดูแลระบบเพื่อสอบถามรายละเอียด'} · ท่านสามารถยื่นคำขอใหม่ได้
        </Notice>
      )}
      {req.adminNote && req.status !== 'rejected' && req.status !== 'revoked' && (
        <p className="admin-note"><strong>หมายเหตุจากผู้ดูแล:</strong> {req.adminNote}</p>
      )}

      <div className="actions">
        {req.status === 'pending' && (
          <>
            <button className="btn btn-outline" onClick={onEdit}>แก้ไขคำขอ</button>
            <button className="btn btn-danger-ghost" onClick={() => setConfirm(true)}>ยกเลิกคำขอ</button>
          </>
        )}
        {req.status === 'approved' && state !== 'active' && (
          req.renewRequested ? <Badge tone="info">ส่งคำขอต่ออายุแล้ว</Badge> : (
            <button className="btn btn-primary" disabled={busy} onClick={async () => {
              setBusy(true);
              try { await requestRenewal(req.uid); toast('ส่งคำขอต่ออายุแล้ว'); } catch (e) { toast(errorText(e), 'bad'); }
              setBusy(false);
            }}>ขอต่ออายุสิทธิ์</button>
          )
        )}
        {(req.status === 'rejected' || req.status === 'revoked') && (
          <button className="btn btn-primary" onClick={onEdit}>ยื่นคำขอใหม่</button>
        )}
        <Link to="/guide" className="btn btn-ghost">อ่านคู่มือการใช้งาน</Link>
      </div>

      <Modal open={confirm} title="ยืนยันยกเลิกคำขอ" onClose={() => setConfirm(false)}>
        <p>คำขอของท่านจะถูกนำออกจากคิว หากต้องการใช้งานภายหลังต้องยื่นใหม่และต่อคิวท้ายสุด</p>
        <div className="actions">
          <button className="btn btn-ghost" onClick={() => setConfirm(false)}>กลับ</button>
          <button className="btn btn-danger" disabled={busy} onClick={async () => {
            setBusy(true);
            try { await cancelRequest(req.uid); toast('ยกเลิกคำขอแล้ว'); setConfirm(false); } catch (e) { toast(errorText(e), 'bad'); }
            setBusy(false);
          }}>ยกเลิกคำขอ</button>
        </div>
      </Modal>
    </div>
  );
}

function RequestForm({ initial, onDone }: { initial: AccessRequest | null; onDone: () => void }) {
  const { user } = useAuth();
  const settings = mergeSettings(useLiveDoc<PublicSettings>(refs.settings, []).data ?? undefined);
  const [f, setF] = useState<FormInput>(() => ({
    rank: initial?.rank ?? '',
    firstName: initial?.firstName ?? '',
    lastName: initial?.lastName ?? '',
    position: initial?.position ?? '',
    department: initial?.department ?? '',
    phone: initial?.phone ?? '',
    seatEmail: initial?.seatEmail ?? user?.email ?? '',
    purpose: initial?.purpose ?? '',
    useCases: initial?.useCases ?? [],
    frequency: initial?.frequency ?? '',
    agreements: AGREEMENTS.map(() => false),
  }));
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const errors = useMemo(() => validateForm(f), [f]);
  const show = (k: string) => (touched ? errors[k] : undefined);
  const set = <K extends keyof FormInput>(k: K, v: FormInput[K]) => setF((p) => ({ ...p, [k]: v }));

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length || !user?.email) {
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setBusy(true);
    try {
      await submitRequest({ uid: user.uid, email: user.email }, f, settings.policyVersion);
      toast('ส่งคำขอเรียบร้อยแล้ว');
      onDone();
    } catch (e) {
      toast(errorText(e), 'bad');
    } finally {
      setBusy(false);
    }
  }

  const field = (k: keyof FormInput, label: string, input: React.ReactNode, hint?: string) => (
    <div className={`field ${show(k) ? 'has-error' : ''}`}>
      <label htmlFor={`f-${k}`}>{label} <span className="req" aria-hidden="true">*</span></label>
      {input}
      {show(k) ? <p className="err" id={`e-${k}`}>{show(k)}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
  const aria = (k: string) => ({ id: `f-${k}`, 'aria-invalid': !!show(k), 'aria-describedby': show(k) ? `e-${k}` : undefined });

  return (
    <form className="card form" onSubmit={onSubmit} noValidate>
      <fieldset>
        <legend><span className="legend-no">1</span> ข้อมูลกำลังพล</legend>
        <div className="grid-form">
          {field('rank', 'ยศ / คำนำหน้า', (
            <select {...aria('rank')} value={f.rank} onChange={(e) => set('rank', e.target.value)}>
              <option value="">— เลือก —</option>
              {RANKS.map((r) => <option key={r}>{r}</option>)}
            </select>
          ))}
          {field('firstName', 'ชื่อ', <input {...aria('firstName')} autoComplete="given-name" value={f.firstName} maxLength={60} onChange={(e) => set('firstName', e.target.value)} />)}
          {field('lastName', 'นามสกุล', <input {...aria('lastName')} autoComplete="family-name" value={f.lastName} maxLength={60} onChange={(e) => set('lastName', e.target.value)} />)}
          {field('position', 'ตำแหน่ง', <input {...aria('position')} placeholder="เช่น สว.ฝอ., ครูฝึก" value={f.position} maxLength={80} onChange={(e) => set('position', e.target.value)} />)}
          {field('department', 'สังกัด / ฝ่าย', (
            <>
              <input {...aria('department')} list="dept-list" value={f.department} maxLength={80} onChange={(e) => set('department', e.target.value)} placeholder="เลือกหรือพิมพ์" />
              <datalist id="dept-list">{settings.departments.map((d) => <option key={d} value={d} />)}</datalist>
            </>
          ))}
          {field('phone', 'เบอร์โทรศัพท์', <input {...aria('phone')} type="tel" inputMode="tel" autoComplete="tel" value={f.phone} maxLength={12} onChange={(e) => set('phone', e.target.value)} />, 'ใช้ติดต่อกลับเท่านั้น ไม่แสดงต่อผู้อื่น')}
        </div>
      </fieldset>

      <fieldset>
        <legend><span className="legend-no">2</span> บัญชีที่ต้องการรับสิทธิ์</legend>
        {field('seatEmail', 'อีเมลสำหรับรับคำเชิญ ChatGPT Team', (
          <input {...aria('seatEmail')} type="email" inputMode="email" autoComplete="email" value={f.seatEmail} maxLength={120} onChange={(e) => set('seatEmail', e.target.value)} />
        ), 'ระบบจะส่งคำเชิญเข้าพื้นที่ทำงานไปที่อีเมลนี้')}
      </fieldset>

      <fieldset>
        <legend><span className="legend-no">3</span> ความจำเป็นในการใช้งาน</legend>
        <div className={`field ${show('useCases') ? 'has-error' : ''}`}>
          <span className="label">ลักษณะงานที่จะใช้ <span className="req">*</span></span>
          <div className="chips" role="group" aria-label="ลักษณะงานที่จะใช้">
            {USE_CASES.map((u) => {
              const on = f.useCases.includes(u.id);
              return (
                <label key={u.id} className={`chip ${on ? 'on' : ''}`}>
                  <input type="checkbox" checked={on} onChange={() => set('useCases', on ? f.useCases.filter((x) => x !== u.id) : [...f.useCases, u.id])} />
                  {on && <Icon name="check" size={14} />}{u.label}
                </label>
              );
            })}
          </div>
          {show('useCases') && <p className="err">{show('useCases')}</p>}
        </div>
        <div className={`field ${show('frequency') ? 'has-error' : ''}`}>
          <span className="label">ความถี่ในการใช้งานโดยประมาณ <span className="req">*</span></span>
          <div className="radios" role="radiogroup" aria-label="ความถี่ในการใช้งาน">
            {FREQUENCIES.map((o) => (
              <label key={o.id} className={`radio ${f.frequency === o.id ? 'on' : ''}`}>
                <input type="radio" name="freq" value={o.id} checked={f.frequency === o.id} onChange={() => set('frequency', o.id)} />
                {o.label}
              </label>
            ))}
          </div>
          {show('frequency') && <p className="err">{show('frequency')}</p>}
        </div>
        {field('purpose', 'วัตถุประสงค์ / งานที่จะนำไปใช้', (
          <textarea {...aria('purpose')} rows={4} maxLength={1000} value={f.purpose} onChange={(e) => set('purpose', e.target.value)}
            placeholder="เช่น ใช้ร่างบันทึกข้อความและสรุปรายงานผลการฝึกประจำเดือนของ กก.1" />
        ), `${f.purpose.trim().length}/1000 ตัวอักษร`)}
      </fieldset>

      <fieldset>
        <legend><span className="legend-no">4</span> ข้อตกลงการใช้งาน</legend>
        <div className={`agreements ${show('agreements') ? 'has-error' : ''}`}>
          {AGREEMENTS.map((a, i) => (
            <label key={a} className="agree">
              <input type="checkbox" checked={f.agreements[i]} aria-invalid={!!show('agreements') && !f.agreements[i]}
                onChange={(e) => set('agreements', f.agreements.map((v, j) => (j === i ? e.target.checked : v)))} />
              <span>{a}</span>
            </label>
          ))}
          {show('agreements') && <p className="err">{show('agreements')}</p>}
        </div>
      </fieldset>

      {touched && Object.keys(errors).length > 0 && (
        <Notice tone="bad" title="กรุณาตรวจสอบข้อมูล">ยังมี {Object.keys(errors).length} รายการที่ต้องแก้ไข</Notice>
      )}
      <div className="actions end">
        {initial && initial.status === 'pending' && <button type="button" className="btn btn-ghost" onClick={onDone}>ยกเลิกการแก้ไข</button>}
        <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
          {busy ? 'กำลังส่ง…' : initial?.status === 'pending' ? 'บันทึกการแก้ไข' : 'ส่งคำขอ'}
        </button>
      </div>
    </form>
  );
}
