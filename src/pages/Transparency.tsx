import { refs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLiveDoc, useTitle } from '../lib/hooks';
import { formatThaiDate, mergeTransparency, paymentSummary, type Transparency } from '../lib/model';
import { Badge, Icon, Notice, Spinner } from '../components/ui';
import { SignInGate } from './Request';

const baht = (n: number) => n.toLocaleString('th-TH', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export function thaiMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return y && m ? `${TH_MONTHS[m - 1]} ${y + 543}` : ym;
}

export const PRINCIPLES = [
  'Workspace ChatGPT Team และสิทธิ์ใช้งานทั้งหมดเป็นของหน่วย ไม่ใช่ของผู้ถือบัญชีเจ้าของ',
  'ผู้ดูแลเชิญหรือนำสมาชิกออกจาก Workspace ตามคำขอที่อนุมัติบนเว็บนี้เท่านั้น ทุกครั้งมีบันทึกชื่อผู้ทำและเวลา',
  'ผู้ดูแลไม่เข้าไปอ่านหรือขอดูบทสนทนาของสมาชิก',
  'ผู้ถือบัญชีเจ้าของไม่ใช้ Workspace ของหน่วยทำเรื่องส่วนตัว',
  'ผู้ดูแลไม่อนุมัติคำขอของตนเอง ให้ผู้ดูแลอีกคนเป็นผู้อนุมัติ',
];

export function TransparencyPage() {
  useTitle('ความโปร่งใส');
  const { user, loading } = useAuth();
  const doc = useLiveDoc<Transparency>(user ? refs.transparency : null, [user?.uid]);
  const t = mergeTransparency(doc.data);
  const sum = paymentSummary(t.payments, t.budget);
  const last = t.checks[0];
  const payments = [...t.payments].sort((a, b) => b.month.localeCompare(a.month));

  return (
    <div className="wrap section">
      <header className="page-head">
        <p className="eyebrow dark">ความโปร่งใส</p>
        <h1>การบริหาร ChatGPT Team ของหน่วย</h1>
        <p>ใครถือบัญชีเจ้าของ ใช้เงินไปเท่าไร และรายชื่อใน ChatGPT ตรงกับที่อนุมัติหรือไม่ ตรวจสอบได้ที่หน้านี้</p>
      </header>

      {loading ? <Spinner /> : !user ? (
        <SignInGate title="ข้อมูลความโปร่งใสแสดงเฉพาะกำลังพลที่เข้าสู่ระบบ" />
      ) : doc.loading ? <Spinner /> : doc.error ? (
        <Notice tone="bad" title="โหลดข้อมูลไม่สำเร็จ">{doc.error}</Notice>
      ) : (
        <div className="tp">
          <section className="card tp-owner">
            <h2><Icon name="shield" /> ผู้ถือบัญชีเจ้าของ Workspace</h2>
            {t.ownerName ? (
              <>
                <p className="tp-name"><strong>{t.ownerName}</strong>{t.ownerPosition && <span> · {t.ownerPosition}</span>}</p>
                <p>
                  {t.accountType === 'personal'
                    ? <Badge tone="warn">ใช้บัญชีส่วนตัว ถือในนามหน่วย</Badge>
                    : <Badge tone="ok">บัญชีกลางของหน่วย</Badge>}
                </p>
                <dl className="tp-facts">
                  <div><dt>อ้างอิงคำสั่ง / บันทึก</dt><dd>{t.orderRef || '—'}</dd></div>
                  <div><dt>ผู้ดูแลร่วม</dt><dd>{t.coAdmins.length ? t.coAdmins.join(', ') : '—'}</dd></div>
                  <div><dt>การส่งมอบ</dt><dd>หากผู้ถือบัญชีย้ายหรือพ้นหน้าที่ จะโอนความเป็นเจ้าของให้ผู้ที่ได้รับมอบหมายภายใน {t.handoverDays} วัน</dd></div>
                </dl>
              </>
            ) : <p className="muted">ผู้ดูแลยังไม่ได้กรอกข้อมูล</p>}
          </section>

          <section className="card tp-money">
            <h2><Icon name="chart" /> ค่าใช้จ่าย</h2>
            <div className="tp-kpis">
              <div><span>งบที่อนุมัติ{t.budgetPeriod && ` (${t.budgetPeriod})`}</span><strong>{baht(t.budget)} บาท</strong></div>
              <div><span>จ่ายแล้ว</span><strong>{baht(sum.paid)} บาท</strong></div>
              <div><span>คงเหลือ</span><strong className={sum.remaining < 0 ? 'neg' : ''}>{baht(sum.remaining)} บาท</strong></div>
            </div>
            {t.budget > 0 && (
              <div className="tp-bar" role="progressbar" aria-valuenow={Math.round(sum.pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`ใช้งบไป ${Math.round(sum.pct)}%`}>
                <span style={{ width: `${sum.pct}%` }} />
              </div>
            )}
            <p className="muted small">แผน{t.plan === 'annual' ? 'ชำระรายปี' : 'ชำระรายเดือน'} · {baht(t.pricePerSeat)} บาท/ที่นั่ง/เดือน (ก่อน VAT)</p>
            {payments.length === 0 ? <p className="empty">ยังไม่มีรายการชำระเงิน</p> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>งวด</th><th>จำนวนเงิน (บาท)</th><th>เลขที่ใบแจ้งหนี้</th><th>หมายเหตุ</th></tr></thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td data-label="งวด">{thaiMonth(p.month)}</td>
                        <td data-label="จำนวนเงิน" className="num">{baht(p.amount)}</td>
                        <td data-label="ใบแจ้งหนี้" className="mono">{p.ref || '—'}</td>
                        <td data-label="หมายเหตุ">{p.note || ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card tp-check">
            <h2><Icon name="users" /> ตรวจรายชื่อใน ChatGPT กับรายชื่อที่อนุมัติ</h2>
            {!last ? <p className="muted">ยังไม่มีการตรวจ</p> : (
              <>
                <div className={`tp-result ${last.ok ? 'ok' : 'bad'}`}>
                  <Icon name={last.ok ? 'check' : 'alert'} size={28} />
                  <div>
                    <strong>{last.ok ? 'ตรงกันทั้งหมด' : 'พบรายการไม่ตรงกัน'}</strong>
                    <span>ตรวจล่าสุด {formatThaiDate(last.at)} · อนุมัติ {last.approved} คน · อยู่ใน ChatGPT {last.workspace} คน</span>
                    {!last.ok && <span>ยังไม่ได้เชิญ {last.missing} คน · อยู่ใน ChatGPT โดยไม่มีการอนุมัติ {last.extra} คน</span>}
                  </div>
                </div>
                {t.checks.length > 1 && (
                  <ul className="tp-history">
                    {t.checks.slice(1, 7).map((c) => (
                      <li key={c.at}><span>{formatThaiDate(c.at)}</span>{c.ok ? <Badge tone="ok">ตรงกัน</Badge> : <Badge tone="bad">ไม่ตรง {c.missing + c.extra} รายการ</Badge>}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>

          <section className="card tp-rules">
            <h2><Icon name="lock" /> หลักการที่ผู้ดูแลยึดถือ</h2>
            <ul className="tp-list">{PRINCIPLES.map((p) => <li key={p}><Icon name="check" size={18} />{p}</li>)}</ul>
          </section>
        </div>
      )}
    </div>
  );
}
