import { useEffect, useRef, useState, type ReactNode } from 'react';
import { seatSummary } from '../lib/model';

const PATHS: Record<string, string> = {
  doc: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6',
  train: 'M12 3l9 4.5-9 4.5-9-4.5zM6 9.5V15c0 1.7 2.7 3 6 3s6-1.3 6-3V9.5M21 7.5V13',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  translate: 'M4 5h8M8 3v2m3 0c-1 4-4 7-7 8m2-4c1 2 3 4 6 4M13 21l4-9 4 9m-6.8-3h5.6',
  image: 'M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4M15 9.5a1.5 1.5 0 1 0 0-.01',
  bot: 'M12 3v3M6 8h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM9 13h.01M15 13h.01M9.5 16.5h5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6L6 18',
  alert: 'M12 9v4M12 17h.01M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z',
  lock: 'M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-4-6.3',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  logout: 'M15 4h4v16h-4M10 16l-4-4 4-4M6 12h11',
  download: 'M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 20h14',
  megaphone: 'M3 10v4h4l6 4V6L7 10zM17 9a4 4 0 0 1 0 6',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  refresh: 'M20 11a8 8 0 0 0-14.8-4M4 4v4h4M4 13a8 8 0 0 0 14.8 4M20 20v-4h-4',
  google: '',
};

export function Icon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  if (name === 'google') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={className}>
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

/** Unit emblem. `size` = rendered width in px; `full` adds the motto ribbon (use only at large sizes). */
export function Logo({ size = 72, full = false }: { size?: number; full?: boolean }) {
  return (
    <img src={full ? '/bpp-logo-full.png' : '/bpp-logo.png'} alt="ตราสัญลักษณ์หน่วย"
      width={size} height={Math.round(size * (full ? 0.581 : 0.484))} className="logo-img" />
  );
}

export function SeatMeter({ total, used, pending, compact }: { total: number; used: number; pending?: number; compact?: boolean }) {
  const s = seatSummary(total, used, pending ?? 0);
  const tone = s.percent >= 100 ? 'full' : s.percent >= 80 ? 'warn' : 'ok';
  return (
    <div className={`seat-meter ${compact ? 'compact' : ''}`} data-tone={tone}>
      <div className="seat-numbers">
        <div><strong>{s.used}</strong><span>ใช้งานอยู่</span></div>
        <div><strong>{s.free}</strong><span>ว่าง</span></div>
        <div><strong>{s.total}</strong><span>ที่นั่งทั้งหมด</span></div>
        {pending !== undefined && <div><strong>{s.pending}</strong><span>รอในคิว</span></div>}
      </div>
      <div className="seat-bar" role="progressbar" aria-valuemin={0} aria-valuemax={s.total} aria-valuenow={s.used}
        aria-label={`ใช้ไป ${s.used} จาก ${s.total} ที่นั่ง`}>
        <span style={{ width: `${s.percent}%` }} />
      </div>
      {!compact && <p className="seat-caption">ใช้ไป {s.percent}% {s.free === 0 ? '· ที่นั่งเต็ม คำขอใหม่จะเข้าคิว' : ''}</p>}
    </div>
  );
}

export function Badge({ tone, children }: { tone: 'ok' | 'warn' | 'bad' | 'info' | 'muted'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Spinner({ label = 'กำลังโหลด…' }: { label?: string }) {
  return <div className="spinner" role="status"><span aria-hidden="true" />{label}</div>;
}

export function Notice({ tone = 'info', title, children }: { tone?: 'info' | 'warn' | 'bad' | 'ok'; title?: string; children: ReactNode }) {
  const icon = tone === 'ok' ? 'check' : tone === 'info' ? 'megaphone' : 'alert';
  return (
    <div className={`notice notice-${tone}`} role={tone === 'bad' ? 'alert' : undefined}>
      <Icon name={icon} />
      <div>{title && <strong>{title}</strong>}<div>{children}</div></div>
    </div>
  );
}

export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="modal" onClose={onClose} onCancel={onClose} aria-labelledby="modal-title">
      <div className="modal-head">
        <h3 id="modal-title">{title}</h3>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><Icon name="x" /></button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

let toastSetter: ((t: { msg: string; tone: 'ok' | 'bad' } | null) => void) | null = null;

export function toast(msg: string, tone: 'ok' | 'bad' = 'ok') {
  toastSetter?.({ msg, tone });
}

export function Toaster() {
  const [t, setT] = useState<{ msg: string; tone: 'ok' | 'bad' } | null>(null);
  useEffect(() => {
    toastSetter = setT;
    return () => { toastSetter = null; };
  }, []);
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(() => setT(null), 4000);
    return () => clearTimeout(id);
  }, [t]);
  return (
    <div className="toaster" aria-live="polite">
      {t && <div className={`toast toast-${t.tone}`}><Icon name={t.tone === 'ok' ? 'check' : 'alert'} />{t.msg}</div>}
    </div>
  );
}

export function CopyButton({ text, label = 'คัดลอก' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={async () => {
      try {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      } catch {
        toast('คัดลอกไม่สำเร็จ', 'bad');
      }
    }}>
      <Icon name={done ? 'check' : 'copy'} size={16} />{done ? 'คัดลอกแล้ว' : label}
    </button>
  );
}

export function errorText(e: unknown): string {
  const code = (e as { code?: string }).code ?? '';
  if (code === 'permission-denied') return 'ไม่มีสิทธิ์ดำเนินการนี้';
  if (code === 'unavailable') return 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่';
  return (e as Error)?.message || 'เกิดข้อผิดพลาด';
}
