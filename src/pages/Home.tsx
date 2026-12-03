import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CAPABILITIES, FORBIDDEN, LIMITS, STEPS, TEAM_BENEFITS, UNIT } from '../content';
import { mergeSettings, queries, refs } from '../lib/api';
import { useLiveDoc, useLiveQuery, useTitle } from '../lib/hooks';
import type { Announcement, PublicSettings } from '../lib/model';
import { formatThaiDate } from '../lib/model';
import { Icon, Logo, SeatMeter } from '../components/ui';
import { ModelGuide } from '../components/ModelGuide';

export function Home() {
  useTitle('');
  const settings = mergeSettings(useLiveDoc<PublicSettings>(refs.settings, []).data ?? undefined);
  const { data: annsRaw } = useLiveQuery<Announcement>(queries.activeAnnouncements, []);
  const anns = [...annsRaw].sort((a, b) => b.createdAt - a.createdAt);
  const [active, setActive] = useState(0);
  const cap = CAPABILITIES[active];

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">{UNIT.full}</p>
            <h1>ใช้ AI ให้งานราชการ<br /><span>เร็วขึ้น ถูกต้อง ปลอดภัย</span></h1>
            <p className="lead">
              หน่วยจัดสรรสิทธิ์ใช้งาน <strong>{settings.workspaceName}</strong> ให้กำลังพลที่มีความจำเป็นในงาน
              ใช้ร่างหนังสือ วางแผนการฝึก วิเคราะห์ข้อมูล และอีกมาก ภายใต้ข้อตกลงการใช้งานที่ปลอดภัย
            </p>
            <div className="hero-actions">
              <Link to="/request" className="btn btn-gold">ขอสิทธิ์ใช้งาน <Icon name="arrow" size={18} /></Link>
              <Link to="/status" className="btn btn-outline-light">ดูผู้มีสิทธิ์ปัจจุบัน</Link>
            </div>
          </div>
          <div className="hero-card">
            <div className="hero-emblem"><Logo size={260} full /></div>
            <h2>ที่นั่ง ChatGPT Team ของหน่วย</h2>
            <SeatMeter total={settings.totalSeats} used={settings.activeCount} />
            <p className="hero-card-foot">อายุสิทธิ์ {settings.termMonths} เดือน ต่ออายุได้</p>
          </div>
        </div>
      </section>

      {anns.length > 0 && (
        <section className="wrap section-tight">
          <div className="news">
            <h2 className="news-title"><Icon name="megaphone" /> ประกาศล่าสุด</h2>
            <ul>
              {anns.slice(0, 3).map((a) => (
                <li key={a.id} className={`news-item news-${a.level}`}>
                  <time>{formatThaiDate(a.createdAt)}</time>
                  <div><strong>{a.title}</strong><p>{a.body}</p></div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="wrap section" aria-labelledby="cap-title">
        <header className="section-head">
          <p className="eyebrow dark">ศักยภาพ</p>
          <h2 id="cap-title">AI ช่วยงานอะไรได้บ้าง</h2>
          <p>เลือกหมวดงานเพื่อดูตัวอย่างงานจริงที่ใช้ในหน่วย</p>
        </header>
        <div className="cap-layout">
          <div className="cap-tabs" role="tablist" aria-label="หมวดงาน">
            {CAPABILITIES.map((c, i) => (
              <button key={c.title} role="tab" aria-selected={i === active} aria-controls="cap-panel"
                className="cap-tab" onClick={() => setActive(i)}>
                <Icon name={c.icon} size={22} /><span>{c.title}</span>
              </button>
            ))}
          </div>
          <div id="cap-panel" role="tabpanel" className="cap-panel">
            <div className="cap-panel-icon"><Icon name={cap.icon} size={34} /></div>
            <h3>{cap.title}</h3>
            <p>{cap.desc}</p>
            <h4>ตัวอย่างคำสั่ง</h4>
            <ul className="chat-demo">
              {cap.examples.map((ex) => (
                <li key={ex}><span className="chat-bubble">“{ex}”</span></li>
              ))}
            </ul>
            <Link to="/guide" className="link-arrow">ดูคลัง Prompt สำเร็จรูป <Icon name="arrow" size={16} /></Link>
          </div>
        </div>
      </section>

      <ModelGuide />

      <section className="band">
        <div className="wrap section">
          <header className="section-head">
            <p className="eyebrow dark">ทำไมต้อง ChatGPT Business (Team)</p>
            <h2>ต่างจากบัญชีฟรีอย่างไร</h2>
          </header>
          <div className="grid-4">
            {TEAM_BENEFITS.map((b) => (
              <article key={b.title} className="card benefit">
                <Icon name="check" className="benefit-icon" />
                <h3>{b.title}</h3>
                <p>{b.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap section" aria-labelledby="scope-title">
        <header className="section-head">
          <p className="eyebrow dark">ขอบเขตการใช้งาน</p>
          <h2 id="scope-title">สิ่งที่ต้องรู้ก่อนใช้</h2>
        </header>
        <div className="grid-2">
          <article className="card scope scope-warn">
            <h3><Icon name="alert" /> ข้อจำกัดของ AI</h3>
            <ul>{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul>
          </article>
          <article className="card scope scope-bad">
            <h3><Icon name="lock" /> ห้ามนำเข้า AI เด็ดขาด</h3>
            <ul>{FORBIDDEN.map((l) => <li key={l}>{l}</li>)}</ul>
          </article>
        </div>
        <div className="rule-of-thumb">
          <Icon name="shield" size={28} />
          <p><strong>หลักง่าย ๆ:</strong> ถ้าข้อมูลนั้นห้ามโพสต์ลงสื่อสาธารณะ ก็ห้ามใส่ลงใน AI — ใช้ข้อมูลสมมติหรือปิดชื่อก่อนเสมอ</p>
        </div>
      </section>

      <section className="band band-navy">
        <div className="wrap section">
          <header className="section-head light">
            <p className="eyebrow">ขั้นตอน</p>
            <h2>ขอสิทธิ์ได้ใน 4 ขั้นตอน</h2>
          </header>
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="step-no">{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </li>
            ))}
          </ol>
          <div className="center">
            <Link to="/request" className="btn btn-gold">เริ่มกรอกแบบฟอร์ม <Icon name="arrow" size={18} /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
