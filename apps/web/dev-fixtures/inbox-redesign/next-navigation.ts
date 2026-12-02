import { useSyncExternalStore } from 'react';
const subscribe = (listener: () => void) => { window.addEventListener('popstate', listener); return () => window.removeEventListener('popstate', listener); };
const snapshot = () => window.location.pathname + window.location.search;
export function usePathname() { return useSyncExternalStore(subscribe, snapshot).split('?')[0]; }
export function useSearchParams() { const location = useSyncExternalStore(subscribe, snapshot); return new URLSearchParams(location.split('?')[1]); }
export function useRouter() { return { refresh() {}, replace(url: string) { window.history.replaceState(null, '', url); window.dispatchEvent(new PopStateEvent('popstate')); } }; }
