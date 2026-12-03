import { useEffect, useState } from 'react';
import { onSnapshot, type DocumentData, type DocumentReference, type Query } from 'firebase/firestore';
import { watch } from './api';

export interface Live<T> {
  data: T;
  loading: boolean;
  error: string | null;
}

/** Subscribes to a query. Pass null to skip (e.g. not signed in yet). */
export function useLiveQuery<T>(make: (() => Query<DocumentData>) | null, deps: unknown[]): Live<T[]> {
  const [state, setState] = useState<Live<T[]>>({ data: [], loading: !!make, error: null });
  useEffect(() => {
    if (!make) {
      setState({ data: [], loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    return watch<T>(
      make(),
      (rows) => setState({ data: rows, loading: false, error: null }),
      (e) => setState({ data: [], loading: false, error: e.message }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export function useLiveDoc<T>(make: (() => DocumentReference<DocumentData>) | null, deps: unknown[]): Live<T | null> {
  const [state, setState] = useState<Live<T | null>>({ data: null, loading: !!make, error: null });
  useEffect(() => {
    if (!make) {
      setState({ data: null, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    return onSnapshot(
      make(),
      (snap) => setState({ data: snap.exists() ? (snap.data() as T) : null, loading: false, error: null }),
      (e) => setState({ data: null, loading: false, error: e.message }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | AI บก.กฝ. บช.ตชด.` : 'ระบบขอสิทธิ์ใช้งาน AI | บก.กฝ. บช.ตชด.';
  }, [title]);
}
