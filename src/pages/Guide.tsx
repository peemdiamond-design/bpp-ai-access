import { useState } from 'react';
import { FAQ, FORBIDDEN, PROMPTS } from '../content';
import { useTitle } from '../lib/hooks';
import { CopyButton, Icon } from '../components/ui';

const TIPS = [
  { t: 'บอกบทบาท', d: 'เริ่มด้วย “คุณคือ…” เช่น ครูฝึก เจ้าหน้าที่ธุรการ เพื่อให้ได้สำนวนที่ตรงงาน' },
  { t: 'ให้บริบทครบ', d: 'ใส่เป้าหมาย กลุ่มผู้อ่าน ความยาว และรูปแบบที่ต้องการ' },
  { t: 'ยกตัวอย่าง', d: 'แนบตัวอย่างหนังสือหรือรูปแบบที่ชอบ AI จะเลียนแบบได้แม่นขึ้น' },
  { t: 'แก้ทีละขั้น', d: 'ถ้ายังไม่ถูกใจ สั่งแก้ต่อในแชตเดิม เช่น “กระชับลงครึ่งหนึ่ง”' },
  { t: 'ตรวจทุกครั้ง', d: 'ตรวจข้อเท็จจริง ตัวเลข ชื่อ ยศ และอ้างอิงระเบียบก่อนนำไปใช้' },
  { t: 'ปิดข้อมูลจริง', d: 'แทนชื่อคน สถานที่ และตัวเลขสำคัญด้วยข้อมูลสมมติ' },
];

export function GuidePage() {
  useTitle('คู่มือ & Prompt');
  const cats = ['ทั้งหมด', ...new Set(PROMPTS.map((p) => p.category))];
  const [cat, setCat] = useState('ทั้งหมด');
  const list = PROMPTS.filter((p) => cat === 'ทั้งหมด' || p.category === cat);

  return (
    <div className="wrap section">
      <header className="page-head">
        <p className="eyebrow dark">คู่มือ</p>
        <h1>ใช้ AI ให้ได้ผลและปลอดภัย</h1>
        <p>เทคนิคการสั่งงาน คลังคำสั่งสำเร็จรูป และคำถามที่พบบ่อย</p>
      </header>

      <section aria-labelledby="tips">
        <h2 id="tips" className="h2-line">6 เทคนิคสั่งงาน AI</h2>
        <div className="grid-3">
          {TIPS.map((x, i) => (
            <article key={x.t} className="card tip">
              <span className="tip-no">{String(i + 1).padStart(2, '0')}</span>
              <h3>{x.t}</h3><p>{x.d}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="prompts" className="section-sm">
        <h2 id="prompts" className="h2-line">คลัง Prompt สำเร็จรูป</h2>
        <div className="pill-row" role="tablist" aria-label="หมวด">
          {cats.map((c) => (
            <button key={c} role="tab" aria-selected={cat === c} className={`pill ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>
        <div className="grid-2">
          {list.map((p) => (
            <article key={p.title} className="card prompt">
              <div className="prompt-head">
                <div><small>{p.category}</small><h3>{p.title}</h3></div>
                <CopyButton text={p.prompt} />
              </div>
              <pre>{p.prompt}</pre>
            </article>
          ))}
        </div>
        <p className="hint center">แทนที่ข้อความใน [วงเล็บเหลี่ยม] ด้วยข้อมูลของท่าน</p>
      </section>

      <section className="section-sm">
        <div className="card scope scope-bad">
          <h3><Icon name="lock" /> ย้ำอีกครั้ง: ห้ามนำเข้า AI</h3>
          <ul>{FORBIDDEN.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      </section>

      <section aria-labelledby="faq" className="section-sm">
        <h2 id="faq" className="h2-line">คำถามที่พบบ่อย</h2>
        <div className="faq">
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}<Icon name="arrow" size={18} /></summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
