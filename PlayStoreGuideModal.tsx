import React from 'react';
import { Smartphone, Terminal, X } from 'lucide-react';

interface PlayStoreGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PlayStoreGuideModal: React.FC<PlayStoreGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-bold text-slate-900">
              تجهيز نسخة أندرويد مستقلة (APK / AAB) والنشر على Google Play
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto text-sm text-slate-700 leading-relaxed">
          <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 text-xs text-blue-950 space-y-1">
            <p className="font-bold">الملفات المجهّزة داخل المشروع (تُحمّل مع أرشيف ZIP):</p>
            <p dir="ltr" className="font-mono text-[11px]">
              android-packaging/capacitor.config.json · android-packaging/twa-manifest.json · public/.well-known/assetlinks.json · docs/ANDROID_PLAY_STORE_GUIDE.md
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-slate-900 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-slate-700" />
              <span>1. تحويل المشروع إلى تطبيق Android Studio مستقل (Capacitor)</span>
            </h4>
            <p className="text-xs text-slate-600">
              بعد تنزيل أرشيف المشروع بصيغة ZIP وفك الضغط على جهازك (مع وجود Node.js وAndroid Studio):
            </p>
            <pre
              dir="ltr"
              className="rounded-2xl bg-slate-900 text-slate-100 p-4 text-xs font-mono overflow-x-auto leading-relaxed"
            >{`npm install --legacy-peer-deps
npm run build
npx cap sync android
npx cap open android`}</pre>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-slate-900">
              2. إنشاء مفتاح التوقيع وبناء ملف Google Play (.aab) و APK
            </h4>
            <pre
              dir="ltr"
              className="rounded-2xl bg-slate-900 text-slate-100 p-4 text-xs font-mono overflow-x-auto leading-relaxed"
            >{`# إنشاء مفتاح توقيع رسمي (احتفظ به ولا تفقده)
keytool -genkey -v -keystore bemo-release-key.jks -keyalg RSA -keysize 2048 -validity 10000 -alias bemo

# بناء حزمة Google Play (.aab) من مجلد android/
cd android
./gradlew bundleRelease

# أو بناء APK للاختبار المباشر على هاتفك:
./gradlew assembleDebug
adb install app/build/outputs/apk/debug/app-debug.apk`}</pre>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-slate-900">
              3. المتطلبات الخارجية قبل النشر الفعلي على المتجر
            </h4>
            <ul className="list-disc list-inside text-xs text-slate-700 space-y-1.5">
              <li>حساب مطور <strong>Google Play Console</strong> ورفع ملف <code dir="ltr">app-release.aab</code>.</li>
              <li>ربط حساب <strong>Google AdMob</strong> واستبدال معرّفات الاختبار بـ <code dir="ltr">ADMOB_APP_ID</code> و<code dir="ltr">ADMOB_REWARDED_AD_UNIT_ID</code> وتفعيل رسالة <strong>GDPR / UMP</strong> ورابط <code dir="ltr">/api/admob/ssv</code>.</li>
              <li>تحديث بصمة SHA-256 في <code dir="ltr">public/.well-known/assetlinks.json</code> إذا استخدمت وضع Bubblewrap TWA.</li>
              <li>إضافة صفحة <strong>سياسة الخصوصية والشروط</strong> وترك الجوائز النقدية معطّلة حتى تأمين تمويلها.</li>
            </ul>
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={onClose}
              className="min-h-[44px] px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
