import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useLiveDoc, useLiveQuery } from '../lib/hooks';
import { queries, refs } from '../lib/api';
import type { Announcement, PublicSettings } from '../lib/model';
import { applyTheme, resolveTheme } from '../themes';
import { UNIT } from '../content';
import { Icon, Logo, Toaster, toast, errorText } from './ui';
import { CheckinBar } from './Checkin';

export function Layout() {
  const { user, isAdmin, signIn, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const settingsDoc = useLiveDoc<PublicSettings>(refs.settings, []);
  const savedTheme = settingsDoc.loading ? undefined : settingsDoc.data?.theme ?? '';
  useEffect(() => { applyTheme(resolveTheme(savedTheme)); }, [savedTheme]);
  const loc = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);

  const links = [
    { to: '/', label: 'หน้าหลัก', end: true },
    { to: '/request', label: 'ขอสิทธิ์ใช้งาน' },
    { to: '/status', label: 'สถานะสิทธิ์' },
    { to: '/guide', label: 'คู่มือ & Prompt' },
    ...(isAdmin ? [{ to: '/admin', label: 'ผู้ดูแลระบบ' }] : []),
  ];

  return (
    <>
      <a href="#main" className="skip">ข้ามไปเนื้อหา</a>
      <header className="site-header">
        <div className="wrap header-inner">
          <Link to="/" className="brand" aria-label="หน้าหลัก">
            <Logo size={76} />
            <span>
              <strong>{UNIT.system}</strong>
              <small>{UNIT.short}</small>
            </span>
          </Link>
          <button className="icon-btn nav-toggle" aria-expanded={open} aria-controls="main-nav"
            aria-label="เมนู" onClick={() => setOpen((o) => !o)}>
            <Icon name={open ? 'x' : 'menu'} />
          </button>
          <nav id="main-nav" className={`main-nav ${open ? 'open' : ''}`} aria-label="เมนูหลัก">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end}>{l.label}</NavLink>
            ))}
            {user ? (
              <div className="user-chip">
                {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : <Icon name="user" />}
                <span className="user-email">{user.email}</span>
                <button className="icon-btn" onClick={() => signOut()} aria-label="ออกจากระบบ" title="ออกจากระบบ">
                  <Icon name="logout" size={18} />
                </button>
              </div>
            ) : (
              <button className="btn btn-light btn-sm" onClick={() => signIn().catch((e) => toast(errorText(e), 'bad'))}>
                <Icon name="google" size={16} /> เข้าสู่ระบบ
              </button>
            )}
          </nav>
        </div>
      </header>
      <CheckinBar />
      <AnnouncementBar />
      <main id="main"><Outlet /></main>
      <footer className="site-footer">
        <div className="wrap footer-inner">
          <div className="brand footer-brand">
            <Logo size={68} />
            <span><strong>{UNIT.full}</strong><small>ระบบบริหารสิทธิ์ใช้งาน ChatGPT Team ภายในหน่วย</small></span>
          </div>
          <p className="footer-note">
            <Icon name="lock" size={16} /> ห้ามนำข้อมูลชั้นความลับทางราชการและข้อมูลส่วนบุคคลใส่ลงในระบบ AI ทุกกรณี
          </p>
          <Link to="/transparency" className="footer-link"><Icon name="shield" size={16} /> ความโปร่งใสในการบริหาร</Link>
        </div>
      </footer>
      <Toaster />
    </>
  );
}

function AnnouncementBar() {
  const { data } = useLiveQuery<Announcement>(queries.activeAnnouncements, []);
  const [hidden, setHidden] = useState<string[]>(() => {
    try { return JSON.parse(sessionStorage.getItem('ann-hidden') ?? '[]'); } catch { return []; }
  });
  const items = data.filter((a) => a.pinned && !hidden.includes(a.id));
  if (!items.length) return null;
  const hide = (id: string) => {
    const next = [...hidden, id];
    setHidden(next);
    try { sessionStorage.setItem('ann-hidden', JSON.stringify(next)); } catch { /* ignore */ }
  };
  return (
    <div className="ann-stack">
      {items.map((a) => (
        <div key={a.id} className={`ann ann-${a.level}`}>
          <div className="wrap ann-inner">
            <Icon name="megaphone" size={18} />
            <p><strong>{a.title}</strong> {a.body}</p>
            <button className="icon-btn" onClick={() => hide(a.id)} aria-label="ซ่อนประกาศ"><Icon name="x" size={16} /></button>
          </div>
        </div>
      ))}
    </div>
  );
}
