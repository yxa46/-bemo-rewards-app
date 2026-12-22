import React, { useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Gift,
  Globe,
  LogIn,
  LogOut,
  Share2,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Star,
  Store,
  Users,
} from 'lucide-react';
import { UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  profile: UserProfile;
  isAuthenticated: boolean;
  isAdmin: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onShareReferral: () => Promise<void>;
  onOpenPlayStoreGuide: () => void;
  onOpenAdPrivacyOptions?: () => Promise<void>;
  onOpenAdmin: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  isAuthenticated,
  isAdmin,
  onSignIn,
  onSignOut,
  onShareReferral,
  onOpenPlayStoreGuide,
  onOpenAdPrivacyOptions,
  onOpenAdmin,
}) => {
  const [copied, setCopied] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);

  const initial = (profile.displayName || profile.email || 'B').charAt(0).toUpperCase();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profile.referralCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <section className="relative pb-2">
        <div className="h-28 md:h-32 bg-gradient-to-l from-[#1D4ED8] to-[#3B82F6] rounded-b-[32px] md:rounded-3xl" />

        <div className="px-4 flex flex-col items-center -mt-14 text-center space-y-2">
          <div className="w-28 h-28 rounded-full bg-white p-1.5 shadow-md border-4 border-blue-600 flex items-center justify-center overflow-hidden">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              <span className="font-display text-4xl font-extrabold text-blue-600">
                {initial}
              </span>
            )}
          </div>

          <h1 className="font-display text-2xl font-extrabold text-slate-900 pt-1">
            {profile.displayName}
          </h1>

          <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              {profile.region}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-amber-600 font-bold tabular-nums">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              VIP {profile.vipLevel}
            </span>
            {profile.status === 'suspended' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-rose-600 font-bold">الحساب موقوف</span>
              </>
            )}
          </div>

          <p className="text-xs text-slate-500" dir="ltr">
            {isAuthenticated ? profile.email : 'وضع المعاينة — سجّل دخولك لحفظ الرصيد'}
          </p>
        </div>
      </section>

      <div className="px-4 md:px-0 space-y-5">
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col items-center text-center gap-1.5">
            <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div className="text-xl font-extrabold text-blue-600 tabular-nums">
              {profile.referralsCount}
            </div>
            <div className="text-xs text-slate-500">الإحالات</div>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col items-center text-center gap-1.5">
            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center">
              <Star className="w-5 h-5 fill-amber-400" />
            </div>
            <div className="text-xl font-extrabold text-blue-600 tabular-nums">
              {profile.vipLevel}
            </div>
            <div className="text-xs text-slate-500">المستوى</div>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col items-center text-center gap-1.5">
            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
              <Coins className="w-5 h-5" />
            </div>
            <div className="text-xl font-extrabold text-blue-600 tabular-nums">
              {profile.coins.toLocaleString('en-US')}
            </div>
            <div className="text-xs text-slate-500">العملات</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 space-y-4 text-center">
            <div className="flex items-center justify-center gap-2">
              <Gift className="w-5 h-5 text-rose-500" />
              <h2 className="font-display text-lg font-extrabold text-slate-900">كود الدعوة</h2>
            </div>

            <div className="flex items-center justify-center gap-2 rounded-2xl bg-[#F2F6FF] py-3.5 px-4">
              <span
                className="font-mono text-2xl font-extrabold tracking-widest text-blue-700"
                dir="ltr"
              >
                {profile.referralCode}
              </span>
              <button
                onClick={handleCopy}
                aria-label="نسخ كود الدعوة"
                className="min-h-[40px] min-w-[40px] rounded-xl text-blue-700 hover:bg-blue-100 flex items-center justify-center"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              أرسل كودك لأصدقائك واكسب 1,000 عملة عن كل صديق يسجل!
            </p>

            <button
              onClick={onShareReferral}
              className="w-full min-h-[48px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>شارك كود الدعوة</span>
            </button>
          </div>

          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 space-y-3.5 flex flex-col justify-between">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                الحساب وإعدادات التطبيق
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                سجّل الدخول بحساب جوجل لحفظ أرباحك وتذاكرك سحابياً، أو قم بتثبيت التطبيق والاطلاع على تجهيز نسخة أندرويد.
              </p>
            </div>

            <div className="space-y-2.5">
              {isAdmin && (
                <button
                  onClick={onOpenAdmin}
                  className="w-full min-h-[48px] rounded-2xl bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Shield className="w-4 h-4 text-amber-400" />
                  <span>فتح لوحة تحكم الإدارة وتصدير ZIP</span>
                </button>
              )}

              {!isAuthenticated ? (
                <button
                  onClick={onSignIn}
                  className="w-full min-h-[48px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  <span>تسجيل الدخول بحساب Google</span>
                </button>
              ) : (
                <button
                  onClick={onSignOut}
                  className="w-full min-h-[48px] rounded-2xl border border-slate-200 hover:bg-slate-50 text-slate-800 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>تسجيل الخروج</span>
                </button>
              )}

              <PWAInstallButton variant="card" />

              {onOpenAdPrivacyOptions && (
                <button
                  onClick={async () => {
                    if (privacyBusy) return;
                    setPrivacyBusy(true);
                    try {
                      await onOpenAdPrivacyOptions();
                    } finally {
                      setPrivacyBusy(false);
                    }
                  }}
                  disabled={privacyBusy}
                  className="w-full min-h-[48px] rounded-2xl border border-slate-200 hover:bg-slate-50 disabled:opacity-60 text-slate-800 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                  <span>
                    {privacyBusy
                      ? 'جاري فحص إعدادات الخصوصية...'
                      : 'خيارات خصوصية الإعلانات (Google UMP)'}
                  </span>
                </button>
              )}

              <button
                onClick={onOpenPlayStoreGuide}
                className="w-full min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Store className="w-4 h-4" />
                <span>دليل بناء Android APK / AAB وسوق بلاي</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>جاهز للتشغيل على الويب والتصدير عبر Capacitor / TWA AAB</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
