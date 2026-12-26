import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { firebaseConfig } from './firebaseConfig';
import './index.css';

if (import.meta.env.PROD) {
  registerSW({ immediate: true });
} else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  // Clean up any stale dev-sw.js registrations or workbox precaches from earlier preview runs
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => Promise.all(registrations.map((reg) => reg.unregister())))
    .catch(() => {});

  if ('caches' in window) {
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.includes('workbox') || k.includes('precache'))
            .map((k) => caches.delete(k))
        )
      )
      .catch(() => {});
  }
}

const rootEl = document.getElementById('root');
if (rootEl && !firebaseConfig) {
  createRoot(rootEl).render(
    <main className="grid min-h-screen place-items-center p-6">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-xl font-bold">يتطلب التطبيق إعداد Firebase</h1>
        <p className="mt-2 text-sm text-slate-600">
          تسجيل الدخول والمكافآت غير متاحَين حتى يكتمل إعداد Firebase لتطبيق بيمو.
        </p>
      </section>
    </main>
  );
} else if (rootEl) {
  void import('./App.tsx').then(({ default: App }) => {
    createRoot(rootEl).render(<App />);
  }).catch((err: unknown) => {
    console.error('Failed to render Bemo app:', err);
    rootEl.innerHTML = `
      <div dir="rtl" style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F5F7FB;padding:24px;font-family:sans-serif;color:#0F172A;text-align:center;">
        <div style="max-width:420px;background:#fff;border-radius:20px;padding:24px;border:1px solid #E2E8F0;box-shadow:0 4px 20px rgba(15,23,42,0.08);">
          <h2 style="margin:0 0 8px;font-size:18px;font-weight:700;">تعذر تشغيل التطبيق</h2>
          <p style="margin:0 0 16px;font-size:14px;color:#475569;">يرجى تحديث الصفحة أو فتح المعاينة في نافذة جديدة.</p>
          <button onclick="window.location.reload()" style="background:#2563EB;color:#fff;border:none;border-radius:12px;padding:10px 20px;font-size:14px;font-weight:700;cursor:pointer;">إعادة التحميل</button>
        </div>
      </div>
    `;
  });
}
