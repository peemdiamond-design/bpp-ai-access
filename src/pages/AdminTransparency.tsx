import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { refs, savePayments, saveRosterCheck, saveExemptEmails, saveTransparency } from '../lib/api';
import { useLiveDoc } from '../lib/hooks';
import {
  compareRoster, mergeTransparency, paymentSummary, type AccessRequest, type Payment, type RosterDiff, type Transparency,
} from '../lib/model';
import { Badge, errorText, Icon, Notice, Spinner, toast } from '../components/ui';
import { thaiMonth } from './Transparency';

const baht = (n: number) => n.toLocaleString('th-TH', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });

export function TransparencyTab({ approved, admin, exempt }: { approved: AccessRequest[]; admin: string; exempt: string[] }) {
  const doc = useLiveDoc<Transparency>(refs.transparency, []);
  const saved = useMemo(() => mergeTransparency(doc.data), [doc.data]);
  const [t, setT] = useState(saved);
  const [coAdmins, setCoAdmins] = useState('');
  useEffect(() => { setT(saved); setCoAdmins(saved.coAdmins.join('\n')); }, [saved]);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    try { await fn(); toast(ok); } catch (e) { toast(errorText(e), 'bad'); }
    setBusy(false);
  }

  if (doc.loading) return <Spinner />;

  return (
    <section className="tp-admin grid-2">
      {doc.error && <Notice tone="bad" title="โหลดข้อมูลไม่สำเร็จ">{doc.error}</Notice>}

      <div className="card">
        <h3>ผู้ถือบัญชีเจ้าของ Workspace</h3>
        <p className="muted">แสดงให้กำลังพลที่เข้าสู่ระบบเห็นในหน้า <Link to="/transparency">ความโปร่งใส</Link></p>
        <div className="field"><label htmlFor="t-name">ยศ ชื่อ–สกุล ผู้ถือบัญชี</label>
          <input id="t-name" maxLength={120} value={t.ownerName} onChange={(e) => setT({ ...t, ownerName: e.target.value })} /></div>
        <div className="field"><label htmlFor="t-pos">ตำแหน่ง</label>
          <input id="t-pos" maxLength={120} value={t.ownerPosition} onChange={(e) => setT({ ...t, ownerPosition: e.target.value })} /></div>
        <fieldset className="field">
          <legend className="label">ประเภทบัญชีเจ้าของ</legend>
          <div className="pills">
            <label className={`pill ${t.accountType === 'personal' ? 'on' : ''}`}><input type="radio" className="sr-only" checked={t.accountType === 'personal'} onChange={() => setT({ ...t, accountType: 'personal' })} />บัญชีส่วนตัว (ถือในนามหน่วย)</label>
            <label className={`pill ${t.accountType === 'unit' ? 'on' : ''}`}><input type="radio" className="sr-only" checked={t.accountType === 'unit'} onChange={() => setT({ ...t, accountType: 'unit' })} />บัญชีกลางของหน่วย</label>
          </div>
        </fieldset>
        <div className="field"><label htmlFor="t-order">อ้างอิงคำสั่ง / บันทึกข้อความ</label>
          <input id="t-order" maxLength={160} placeholder="เช่น บันทึกข้อความ ที่ ... ลง ... ธ.ค. 69" value={t.orderRef} onChange={(e) => setT({ ...t, orderRef: e.target.value })} /></div>
        <div className="field"><label htmlFor="t-co">ผู้ดูแลร่วม (บรรทัดละ 1 คน ยศ ชื่อ ตำแหน่ง)</label>
          <textarea id="t-co" rows={3} value={coAdmins} onChange={(e) => setCoAdmins(e.target.value)} /></div>
        <div className="field"><label htmlFor="t-hand">โอนความเป็นเจ้าของภายใน (วัน) เมื่อย้ายหรือพ้นหน้าที่</label>
          <input id="t-hand" type="number" min={1} max={90} value={t.handoverDays} onChange={(e) => setT({ ...t, handoverDays: Number(e.target.value) })} /></div>
        <button className="btn btn-primary" disabled={busy} onClick={() => run(() => saveTransparency({
          ownerName: t.ownerName.trim(), ownerPosition: t.ownerPosition.trim(), accountType: t.accountType, orderRef: t.orderRef.trim(),
          handoverDays: Math.max(1, Math.min(90, t.handoverDays || 7)), coAdmins: coAdmins.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 10),
        }, admin, 'ผู้ถือบัญชีเจ้าของ'), 'บันทึกข้อมูลผู้ถือบัญชีแล้ว')}>บันทึก</button>
      </div>

      <MoneyCard t={t} setT={setT} saved={saved} admin={admin} busy={busy} run={run} />
      <RosterCheckCard approved={approved} admin={admin} exempt={exempt} />
    </section>
  );
}

function MoneyCard({ t, setT, saved, admin, busy, run }: {
  t: Transparency; setT: (t: Transparency) => void; saved: Transparency; admin: string; busy: boolean;
  run: (fn: () => Promise<void>, ok: string) => Promise<void>;
}) {
  const now = new Date();
  const [p, setP] = useState({ month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, amount: '', ref: '', note: '' });
  const [armed, setArmed] = useState('');
  const sum = paymentSummary(saved.payments, saved.budget);
  const list = [...saved.payments].sort((a, b) => b.month.localeCompare(a.month));

  function add() {
    const amount = Number(p.amount);
    if (!/^\d{4}-\d{2}$/.test(p.month) || !(amount > 0)) { toast('กรอกงวดและจำนวนเงินให้ถูกต้อง', 'bad'); return; }
    const item: Payment = { id: `${Date.now()}`, month: p.month, amount: Math.round(amount * 100) / 100, ref: p.ref.trim().slice(0, 60), note: p.note.trim().slice(0, 120) };
    run(() => savePayments([...saved.payments, item], admin, `เพิ่ม ${thaiMonth(item.month)} ${baht(item.amount)} บาท`), 'เพิ่มรายการชำระเงินแล้ว')
      .then(() => setP({ ...p, amount: '', ref: '', note: '' }));
  }

  return (
    <div className="card">
      <h3>งบประมาณและการชำระเงิน</h3>
      <div className="form-grid">
        <div className="field"><label htmlFor="t-plan">แผนการชำระ</label>
          <select id="t-plan" value={t.plan} onChange={(e) => setT({ ...t, plan: e.target.value as Transparency['plan'] })}>
            <option value="annual">ชำระรายปี</option><option value="monthly">ชำระรายเดือน</option>
          </select></div>
        <div className="field"><label htmlFor="t-price">ราคา/ที่นั่ง/เดือน (บาท ก่อน VAT)</label>
          <input id="t-price" type="number" min={0} value={t.pricePerSeat} onChange={(e) => setT({ ...t, pricePerSeat: Number(e.target.value) })} /></div>
        <div className="field"><label htmlFor="t-budget">งบที่อนุมัติ (บาท)</label>
          <input id="t-budget" type="number" min={0} step="0.01" value={t.budget} onChange={(e) => setT({ ...t, budget: Number(e.target.value) })} /></div>
        <div className="field"><label htmlFor="t-period">ช่วงงบ</label>
          <input id="t-period" maxLength={60} placeholder="เช่น ปีงบประมาณ 2570" value={t.budgetPeriod} onChange={(e) => setT({ ...t, budgetPeriod: e.target.value })} /></div>
      </div>
      <button className="btn btn-outline" disabled={busy} onClick={() => run(() => saveTransparency({
        plan: t.plan, pricePerSeat: Math.max(0, t.pricePerSeat || 0), budget: Math.max(0, t.budget || 0), budgetPeriod: t.budgetPeriod.trim(),
      }, admin, `งบ ${baht(t.budget || 0)} บาท`), 'บันทึกงบประมาณแล้ว')}>บันทึกงบ</button>

      <h4 className="mt">รายการชำระเงิน · จ่ายแล้ว {baht(sum.paid)} / {baht(saved.budget)} บาท</h4>
      <div className="pay-form">
        <div className="field"><label htmlFor="p-month">งวด</label><input id="p-month" type="month" value={p.month} onChange={(e) => setP({ ...p, month: e.target.value })} /></div>
        <div className="field"><label htmlFor="p-amt">บาท (รวม VAT)</label><input id="p-amt" type="number" min={0} step="0.01" value={p.amount} onChange={(e) => setP({ ...p, amount: e.target.value })} /></div>
        <div className="field"><label htmlFor="p-ref">เลขที่ใบแจ้งหนี้</label><input id="p-ref" maxLength={60} value={p.ref} onChange={(e) => setP({ ...p, ref: e.target.value })} /></div>
        <div className="field"><label htmlFor="p-note">หมายเหตุ</label><input id="p-note" maxLength={120} value={p.note} onChange={(e) => setP({ ...p, note: e.target.value })} /></div>
        <div className="field"><button className="btn btn-primary" disabled={busy} onClick={add}>เพิ่ม</button></div>
      </div>
      {list.length === 0 ? <p className="empty">ยังไม่มีรายการ</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>งวด</th><th>บาท</th><th>ใบแจ้งหนี้</th><th>หมายเหตุ</th><th /></tr></thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id}>
                  <td data-label="งวด">{thaiMonth(x.month)}</td>
                  <td data-label="บาท" className="num">{baht(x.amount)}</td>
                  <td data-label="ใบแจ้งหนี้" className="mono">{x.ref || '—'}</td>
                  <td data-label="หมายเหตุ">{x.note}</td>
                  <td>
                    <button className={`btn btn-sm ${armed === x.id ? 'btn-danger' : 'btn-ghost'}`} disabled={busy} onClick={() => {
                      if (armed !== x.id) { setArmed(x.id); return; }
                      setArmed('');
                      run(() => savePayments(saved.payments.filter((y) => y.id !== x.id), admin, `ลบ ${thaiMonth(x.month)} ${baht(x.amount)} บาท`), 'ลบรายการแล้ว');
                    }}>{armed === x.id ? 'ยืนยันลบ' : 'ลบ'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function RosterCheckCard({ approved, admin, exempt }: { approved: AccessRequest[]; admin: string; exempt: string[] }) {
  const [text, setText] = useState('');
  const [skip, setSkip] = useState(exempt.join('\n'));
  useEffect(() => { setSkip(exempt.join('\n')); }, [exempt]);
  const [diff, setDiff] = useState<RosterDiff | null>(null);
  const [busy, setBusy] = useState(false);
  const skipList = skip.split('\n');

  async function save() {
    if (!diff) return;
    setBusy(true);
    try {
      const ok = diff.missing.length === 0 && diff.extra.length === 0;
      const detail = ok ? `ตรงกัน ${diff.matched} คน`
        : [diff.missing.length && `ยังไม่เชิญ: ${diff.missing.map((m) => m.name).join(', ')}`, diff.extra.length && `ไม่มีการอนุมัติ: ${diff.extra.join(', ')}`].filter(Boolean).join(' · ');
      await saveRosterCheck({ at: Date.now(), ok, approved: approved.length, workspace: diff.workspace, missing: diff.missing.length, extra: diff.extra.length }, admin, detail.slice(0, 900));
      toast('บันทึกผลการตรวจแล้ว');
      setText(''); setDiff(null);
    } catch (e) { toast(errorText(e), 'bad'); }
    setBusy(false);
  }

  return (
    <div className="card span-2">
      <h3>ตรวจรายชื่อใน ChatGPT กับรายชื่อที่อนุมัติ</h3>
      <ol className="muted small steps-inline">
        <li>เปิด ChatGPT → ชื่อ Workspace → ตั้งค่า → สมาชิก (Members)</li>
        <li>ลากคลุมรายชื่อทั้งหมดแล้วคัดลอก (หรือส่งออกเป็น CSV) มาวางในช่องด้านล่าง ระบบจะดึงเฉพาะอีเมล</li>
        <li>กด "ตรวจ" แล้ว "บันทึกผลการตรวจ" — กำลังพลจะเห็นเฉพาะจำนวน ส่วนชื่อและอีเมลอยู่ในบันทึกการทำงานของผู้ดูแล</li>
      </ol>
      <div className="grid-2">
        <div className="field"><label htmlFor="r-ws">รายชื่อสมาชิกจาก ChatGPT</label>
          <textarea id="r-ws" rows={8} className="mono" value={text} onChange={(e) => { setText(e.target.value); setDiff(null); }} placeholder="วางรายชื่อหรืออีเมลที่นี่" /></div>
        <div className="field"><label htmlFor="r-skip">อีเมลที่ไม่ต้องมีคำขอ เช่น บัญชีเจ้าของ (บรรทัดละ 1)</label>
          <textarea id="r-skip" rows={8} className="mono" value={skip} onChange={(e) => { setSkip(e.target.value); setDiff(null); }} />
          <button className="btn btn-ghost btn-sm" onClick={async () => {
            try { await saveExemptEmails(skipList, admin); toast('บันทึกรายการยกเว้นแล้ว'); } catch (e) { toast(errorText(e), 'bad'); }
          }}>บันทึกรายการยกเว้น</button></div>
      </div>
      <div className="actions">
        <button className="btn btn-outline" disabled={!text.trim()} onClick={() => setDiff(compareRoster(approved, text, skipList))}>ตรวจ</button>
        {diff && <button className="btn btn-primary" disabled={busy} onClick={save}>บันทึกผลการตรวจ</button>}
      </div>
      {diff && (
        <div className="diff">
          <p>
            {diff.missing.length === 0 && diff.extra.length === 0
              ? <Badge tone="ok">ตรงกันทั้งหมด {diff.matched} คน</Badge>
              : <Badge tone="bad">ไม่ตรงกัน {diff.missing.length + diff.extra.length} รายการ</Badge>}
            {' '}อนุมัติ {approved.length} คน · พบใน ChatGPT {diff.workspace} คน
          </p>
          {diff.missing.length > 0 && (
            <Notice tone="warn" title={`อนุมัติแล้วแต่ไม่อยู่ใน ChatGPT (${diff.missing.length})`}>
              <ul>{diff.missing.map((m) => <li key={m.email}>{m.name} — <span className="mono">{m.email}</span></li>)}</ul>
            </Notice>
          )}
          {diff.extra.length > 0 && (
            <Notice tone="bad" title={`อยู่ใน ChatGPT แต่ไม่มีการอนุมัติ (${diff.extra.length})`}>
              <ul>{diff.extra.map((e) => <li key={e} className="mono">{e}</li>)}</ul>
              <p className="small">นำออกจาก Workspace หรือเพิ่มเป็นสมาชิกในแท็บผู้มีสิทธิ์ หรือใส่ในรายการยกเว้นถ้าเป็นบัญชีเจ้าของ</p>
            </Notice>
          )}
          <p className="small muted"><Icon name="lock" size={14} /> ผลที่บันทึกแสดงต่อกำลังพลเป็นตัวเลขเท่านั้น</p>
        </div>
      )}
    </div>
  );
}
