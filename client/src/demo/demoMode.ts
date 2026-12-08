import toast from 'react-hot-toast';

/** True in the static demo build (`vite build --mode demo`): no server, all data comes from bundled JSON files. */
export const IS_DEMO = import.meta.env.VITE_DEMO === '1';

export const DEMO_DISABLED_MESSAGE = 'Disabled in the demo: this is a read-only sample with fictional data.';

/** Thrown for anything that would change data or run something. Pages already show an error's message in a toast. */
/**
 * For run buttons: in the demo, say once why nothing happens and tell the caller to stop, so no row's data is
 * overwritten with errors and a "run all" doesn't produce a wall of identical toasts.
 */
export function blockedInDemo(): boolean {
  if (!IS_DEMO) return false;
  toast(DEMO_DISABLED_MESSAGE, { id: 'demo-disabled', icon: 'ℹ️' });
  return true;
}

export class DemoDisabledError extends Error {
  constructor(message = DEMO_DISABLED_MESSAGE) { super(message); this.name = 'DemoDisabledError'; }
}
