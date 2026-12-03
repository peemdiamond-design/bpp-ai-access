import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { mergeSettings, queries, refs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLiveDoc, useLiveQuery, useNow, useTitle } from '../lib/hooks';
import { formatThaiDate, seatState, type PublicSettings, type RosterEntry } from '../lib/model';
import { Badge, Icon, Notice, SeatMeter, Spinner } from '../components/ui';
import { SignInGate } from './Request';

export function StatusPage() {
  useTitle('สถานะสิทธิ์');
  const { user, loading } = useAuth();
  const now = useNow();
  const settings = mergeSettings(useLiveDoc<PublicSettings>(refs.settings, []).data ?? undefined);
  const roster = useLiveQuery<RosterEntry>(user ? queries.roster : null, [user?.uid]);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');

  const active = roster.data.filter((r) => r.state === 'active');
  const pending = roster.data.filter((r) => r.state === 'pending');
  const depts = useMemo(() => [...new Set(roster.data.map((r) => r.department))].sort(), [roster.data]);
  const match = (r: RosterEntry) =>
    (!dept || r.department === dept) && (!q || `${r.rank} ${r.name} ${r.department}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="wrap section">
      <header className="page-head">
        <p className="eyebrow dark">สถานะสิทธิ์</p>
        <h1>ผู้มีสิทธิ์ใช้งานปัจจุบัน</h1>
        <p>ข้อมูลอัปเดตแบบเรียลไทม์ แสดงเฉพาะยศ ชื่อ และสังกัด</p>
      </header>

      <div className="card meter-card">
        <SeatMeter total={settings.totalSeats} used={settings.activeCount} pending={user ? pending.length : undefined} />
      </div>
      <Link to="/transparency" className="tp-link"><Icon name="shield" size={18} /> ผู้ถือบัญชีเจ้าของ ค่าใช้จ่าย และผลตรวจรายชื่อ ดูได้ที่หน้าความโปร่งใส <Icon name="arrow" size={16} /></Link>

      {loading ? <Spinner /> : !user ? (
        <SignInGate title="รายชื่อผู้มีสิทธิ์แสดงเฉพาะกำลังพลที่เข้าสู่ระบบ">
          เพื่อปกป้องข้อมูลกำลังพล รายชื่อจะแสดงเมื่อเข้าสู่ระบบแล้วเท่านั้น
        </SignInGate>
      ) : roster.loading ? <Spinner /> : roster.error ? (
        <Notice tone="bad" title="โหลดข้อมูลไม่สำเร็จ">{roster.error}</Notice>
      ) : (
        <>
          <div className="filters">
            <label className="search">
              <Icon name="user" size={18} />
              <input type="search" placeholder="ค้นหาชื่อหรือสังกัด" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหา" />
            </label>
            <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="กรองตามสังกัด">
              <option value="">ทุกสังกัด</option>
              {depts.map((d) => <option key={d}>{d}</option>)}
            </select>
          </div>

          <section className="roster-section">
            <h2><Icon name="users" /> ใช้งานอยู่ <span className="count">{active.length}</span></h2>
            {active.length === 0 ? <p className="empty">ยังไม่มีผู้ได้รับสิทธิ์</p> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>#</th><th>ยศ ชื่อ–สกุล</th><th>สังกัด</th><th>ได้รับสิทธิ์</th><th>หมดอายุ</th><th>สถานะ</th></tr></thead>
                  <tbody>
                    {active.filter(match).map((r, i) => {
                      const st = seatState(r.expiresAt, now);
                      return (
                        <tr key={r.uid} className={r.uid === user.uid ? 'me' : ''}>
                          <td data-label="#">{i + 1}</td>
                          <td data-label="ชื่อ"><strong>{r.rank} {r.name}</strong>{r.uid === user.uid && <Badge tone="info">ท่าน</Badge>}</td>
                          <td data-label="สังกัด">{r.department}</td>
                          <td data-label="ได้รับสิทธิ์">{formatThaiDate(r.since)}</td>
                          <td data-label="หมดอายุ">{formatThaiDate(r.expiresAt)}</td>
                          <td data-label="สถานะ">
                            {st === 'active' ? <Badge tone="ok">ใช้งานได้</Badge> : st === 'expiring' ? <Badge tone="warn">ใกล้หมดอายุ</Badge> : <Badge tone="bad">หมดอายุ</Badge>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="roster-section">
            <h2><Icon name="clock" /> คิวรอพิจารณา <span className="count">{pending.length}</span></h2>
            {pending.length === 0 ? <p className="empty">ไม่มีคิวรอ — <Link to="/request">ยื่นคำขอได้ทันที</Link></p> : (
              <ol className="queue">
                {pending.filter(match).map((r) => (
                  <li key={r.uid} className={r.uid === user.uid ? 'me' : ''}>
                    <span className="q-no">{pending.indexOf(r) + 1}</span>
                    <div><strong>{r.rank} {r.name}</strong><small>{r.department} · ยื่นเมื่อ {formatThaiDate(r.queuedAt)}</small></div>
                    {r.uid === user.uid && <Badge tone="info">ท่าน</Badge>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}
    </div>
  );
}
