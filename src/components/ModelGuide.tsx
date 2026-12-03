import { useState } from 'react';
import { AGENT_MODELS, AS_OF, CHAT_MODES, FEATURES, SEAT_COMPARE, SOURCES, TASK_GUIDE } from '../modelGuide';

type Tab = 'modes' | 'limits' | 'features' | 'tasks';
const TABS: { id: Tab; label: string }[] = [
  { id: 'modes', label: 'โหมดของโมเดล' },
  { id: 'limits', label: 'เทียบลิมิต' },
  { id: 'features', label: 'ฟีเจอร์ทั้งหมด' },
  { id: 'tasks', label: 'งานไหนใช้อะไร' },
];

function Dots({ n, label }: { n: number; label: string }) {
  return (
    <span className="dots" aria-label={`${label} ${n} จาก 5`}>
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}
    </span>
  );
}

function Modes() {
  return (
    <>
      <div className="mode-scale" aria-hidden><span>⚡ เร็ว</span><span className="mode-scale-line" /><span>คิดลึก 🧠</span></div>
      <div className="mode-grid">
        {CHAT_MODES.map((m) => (
          <article key={m.id} className={`card mode-card mode-${m.id}`}>
            <header>
              <h3>{m.name}</h3>
              <small className="mono">{m.engine}</small>
            </header>
            <p className="mode-tag">{m.tagline}</p>
            <dl className="mode-meter">
              <div><dt>ความเร็ว</dt><dd><Dots n={m.speed} label="ความเร็ว" /></dd></div>
              <div><dt>ความลึก</dt><dd><Dots n={m.depth} label="ความลึก" /></dd></div>
            </dl>
            <h4>เหมาะกับ</h4>
            <ul>{m.bestFor.map((b) => <li key={b}>{b}</li>)}</ul>
            <dl className="mode-facts">
              <div><dt>รับข้อความได้</dt><dd>{m.context}</dd></div>
              <div><dt>โควตา</dt><dd>{m.quota}</dd></div>
            </dl>
            {m.tip && <p className="mode-tip">💡 {m.tip}</p>}
          </article>
        ))}
      </div>
      <p className="guide-note">โหมดเหล่านี้อยู่ในเมนูเลือกโมเดล <strong>GPT-6</strong> ของแชตปกติ — เลือกให้เหมาะกับงานเพื่อประหยัดโควตาของทั้งหน่วย</p>
    </>
  );
}

// Log scale: 1 → 0%, ~2 500 → 100%.
const LOG_MAX = 3.4;
const pos = (v: number) => `${(Math.log10(v) / LOG_MAX) * 100}%`;

function Limits() {
  return (
    <div className="limits">
      <div className="limits-ctx card">
        <h3>ความยาวเอกสารที่ส่งให้อ่านได้ในครั้งเดียว</h3>
        <ul className="ctx-bars">
          <li><span>Instant</span><span className="ctx-track"><span className="ctx-fill" style={{ width: `${(40 / 320) * 100}%` }} /></span><strong>~40 หน้า</strong></li>
          <li><span>Medium / High / Extra High / Pro</span><span className="ctx-track"><span className="ctx-fill" style={{ width: '100%' }} /></span><strong>~320 หน้า</strong></li>
        </ul>
        <p className="muted small">เอกสารยาวกว่า ~40 หน้า ให้เลือกโหมดคิด (Medium ขึ้นไป) — ตัวเลขเป็นค่าประมาณจาก OpenAI</p>
      </div>

      <div className="card">
        <h3>ที่นั่ง Standard กับ Premium ต่างกันอย่างไร</h3>
        <div className="table-wrap">
          <table className="table compare">
            <thead><tr><th>รายการ</th><th>Standard</th><th>Premium</th></tr></thead>
            <tbody>
              {SEAT_COMPARE.map((r) => (
                <tr key={r.item}><td data-label="รายการ"><strong>{r.item}</strong></td><td data-label="Standard">{r.standard}</td><td data-label="Premium">{r.premium}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3>โควตางาน Work / Codex ต่อ 5 ชั่วโมง (ที่นั่ง Standard)</h3>
        <p className="muted small">ค่าประมาณจาก OpenAI — ใช้ได้มากหรือน้อยขึ้นกับความยาวและความยากของงาน แกนเป็นสเกลลอการิทึม</p>
        <ul className="range-chart" role="list">
          {AGENT_MODELS.map((m) => (
            <li key={m.name} title={`${m.name}: ประมาณ ${m.min.toLocaleString()}–${m.max.toLocaleString()} ข้อความ / 5 ชม.`}>
              <span className="rc-name"><strong>{m.name}</strong><small>{m.role}</small></span>
              <span className="rc-track">
                <span className="rc-bar" style={{ left: pos(m.min), width: `calc(${pos(m.max)} - ${pos(m.min)})` }} />
              </span>
              <span className="rc-val">{m.min.toLocaleString()}–{m.max.toLocaleString()}</span>
            </li>
          ))}
        </ul>
        <div className="rc-axis" aria-hidden><span /><span className="rc-ticks">{[1, 10, 100, 1000].map((t) => <i key={t} style={{ left: pos(t) }}>{t.toLocaleString()}</i>)}</span><span /></div>
        <p className="muted small">ที่นั่ง Premium ไม่มีลิมิตราย 5 ชั่วโมง และได้โควตามากกว่า 5 เท่าต่อสัปดาห์</p>
      </div>
    </div>
  );
}

function Features() {
  return (
    <div className="table-wrap">
      <table className="table features">
        <thead><tr><th>ฟีเจอร์</th><th>ทำอะไรได้</th><th>ตัวอย่างในหน่วย</th><th>ลิมิต / หมายเหตุ</th></tr></thead>
        <tbody>
          {FEATURES.map((f) => (
            <tr key={f.name}>
              <td data-label="ฟีเจอร์"><strong>{f.name}</strong></td>
              <td data-label="ทำอะไรได้">{f.what}</td>
              <td data-label="ตัวอย่าง">{f.example}</td>
              <td data-label="ลิมิต" className="muted">{f.limit}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tasks() {
  return (
    <div className="table-wrap">
      <table className="table tasks">
        <thead><tr><th>งานที่ต้องการทำ</th><th>ใช้</th><th>เพราะ</th></tr></thead>
        <tbody>
          {TASK_GUIDE.map((t) => (
            <tr key={t.task}>
              <td data-label="งาน">{t.task}</td>
              <td data-label="ใช้"><span className="use-tag">{t.use}</span></td>
              <td data-label="เพราะ" className="muted">{t.why}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ModelGuide() {
  const [tab, setTab] = useState<Tab>('modes');
  return (
    <section className="wrap section" aria-labelledby="models-title">
      <header className="section-head">
        <p className="eyebrow dark">โมเดลและฟีเจอร์</p>
        <h2 id="models-title">เลือกโมเดลให้เหมาะกับงาน</h2>
        <p>ChatGPT Team เปลี่ยนชื่อเป็น <strong>ChatGPT Business</strong> แล้ว (ฟีเจอร์และราคาเดิม) — สรุปโมเดล ลิมิต และฟีเจอร์ที่หน่วยใช้ได้</p>
      </header>
      <div className="guide-tabs" role="tablist" aria-label="หัวข้อ">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`pill ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'modes' && <Modes />}
        {tab === 'limits' && <Limits />}
        {tab === 'features' && <Features />}
        {tab === 'tasks' && <Tasks />}
      </div>
      <p className="sources">
        ข้อมูล ณ {AS_OF} จาก{' '}
        {SOURCES.map((s, i) => <span key={s.url}>{i > 0 && ' · '}<a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>)}
        {' '}— OpenAI ปรับโมเดลและโควตาบ่อย ตัวเลขอาจเปลี่ยนแปลง
      </p>
    </section>
  );
}
