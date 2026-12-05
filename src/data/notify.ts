/** Tiny pub/sub for toasts, so non-React code (e.g. write helpers) can report errors. */
export type ToastKind = 'info' | 'error' | 'success';
export interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
}

type Listener = (t: Toast) => void;
const listeners = new Set<Listener>();
let nextId = 1;

export function notify(text: string, kind: ToastKind = 'info') {
  const t = { id: nextId++, kind, text };
  listeners.forEach((l) => l(t));
}

export function notifyError(err: unknown) {
  console.error(err);
  const msg = err instanceof Error ? err.message : String(err);
  notify(`Couldn't save: ${msg}`, 'error');
}

export function subscribeToasts(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
