import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { confirmCheckin, mergeSettings, refs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLiveDoc } from '../lib/hooks';
import { formatThaiDate, needsCheckin, type AccessRequest, type PublicSettings } from '../lib/model';
import { errorText, Icon, Notice, toast } from './ui';

function useConfirm(req: AccessRequest, round: string) {
  const [busy, setBusy] = useState(false);
  return {
    busy,
    run: async () => {
      setBusy(true);
      try { await confirmCheckin(req.uid, round); toast('ขอบคุณครับ ยืนยันการใช้งานแล้ว'); } catch (e) { toast(errorText(e), 'bad'); }
      setBusy(false);
    },
  };
}

/** Card shown on the member's own status page while a check-in round is open. */
export function CheckinNotice({ req, settings }: { req: AccessRequest; settings: PublicSettings }) {
  const c = settings.checkin;
  const { busy, run } = useConfirm(req, c?.round ?? '');
  if (!c || !needsCheckin(req, c)) return null;
  return (
    <Notice tone="warn" title="กรุณายืนยันว่ายังใช้งานอยู่">
      ผู้ดูแลกำลังทบทวนการใช้ที่นั่ง กรุณายืนยันภายใน <strong>{formatThaiDate(c.deadline)}</strong> หากไม่ยืนยันอาจถูกถอนสิทธิ์เพื่อคืนที่นั่งให้ผู้อื่น
      <div className="actions"><button className="btn btn-primary btn-sm" disabled={busy} onClick={run}>ยืนยันว่ายังใช้งานอยู่</button></div>
    </Notice>
  );
}

/** Site-wide bar for signed-in members who still need to confirm. */
export function CheckinBar() {
  const { user } = useAuth();
  const onStatusPage = useLocation().pathname === '/request';
  const settings = mergeSettings(useLiveDoc<PublicSettings>(refs.settings, []).data ?? undefined);
  const open = !!settings.checkin && !!user;
  const req = useLiveDoc<AccessRequest>(open && user ? () => refs.request(user.uid) : null, [open, user?.uid]).data;
  const { busy, run } = useConfirm(req ?? ({ uid: '' } as AccessRequest), settings.checkin?.round ?? '');
  if (onStatusPage || !req || !needsCheckin(req, settings.checkin)) return null;
  return (
    <div className="ann ann-warn">
      <div className="wrap ann-inner">
        <Icon name="alert" size={18} />
        <p><strong>ยืนยันการใช้งาน ChatGPT Team</strong> ภายใน {formatThaiDate(settings.checkin?.deadline)} ไม่เช่นนั้นอาจถูกถอนสิทธิ์ · <Link to="/request">ดูรายละเอียด</Link></p>
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={run}>ยืนยันว่ายังใช้งาน</button>
      </div>
    </div>
  );
}
