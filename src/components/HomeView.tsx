import React, { useEffect, useState } from 'react';
import bemoLogo from '../image_950eefd1.jpg';

import {
  Bell,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clapperboard,
  Coins,
  Flame,
  Gamepad2,
  Gift,
  Play,
  Share2,
  Ticket,
  Trophy,
  Users,
  Video,
} from 'lucide-react';
import { getTodayKey } from '../data/catalog';
import { ActiveTab, UserProfile } from '../types';
import { MiniGameType } from './modals/MiniGameModal';

interface HomeViewProps {
  profile: UserProfile;
  unreadCount: number;
  onNavigateTab: (tab: ActiveTab, subSection?: 'leaderboard' | 'rewards' | 'referrals') => void;
  onOpenWatchAds: () => void;
  onOpenTasks: () => void;
  onOpenGame: (game: MiniGameType) => void;
  onClaimDaily: () => Promise<void>;
  onShareReferral: () => Promise<void>;
}

function getCountdownToMidnight(): string {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((tomorrow.getTime() - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  unreadCount,
  onNavigateTab,
  onOpenWatchAds,
  onOpenTasks,
  onOpenGame,
  onClaimDaily,
  onShareReferral,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [wheelImgFailed, setWheelImgFailed] = useState(false);
  const [contestImgFailed, setContestImgFailed] = useState(false);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [countdown, setCountdown] = useState(getCountdownToMidnight());

  const today = getTodayKey();
  const dailyClaimedToday = profile.lastDailyClaimDate === today;

  useEffect(() => {
    if (!dailyClaimedToday) return;
    const interval = window.setInterval(() => {
      setCountdown(getCountdownToMidnight());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [dailyClaimedToday]);

  const handleDailyClick = async () => {
    if (dailyClaimedToday || claimingDaily) return;
    setClaimingDaily(true);
    try {
      await onClaimDaily();
    } finally {
      setClaimingDaily(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Hero Banner Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#15124A] via-[#1C1862] to-[#211C6E] text-white rounded-b-[32px] md:rounded-3xl px-5 pt-5 pb-7 md:p-8 shadow-sm">
        {/* Top Row inside Mobile Hero */}
        <div className="flex items-center justify-between mb-5 md:hidden">
          <div className="flex items-center gap-2.5">
            <img
              src="/icon.svg"
              alt="شعار بيمو"
              className="w-9 h-9 rounded-xl shadow-sm"
              referrerPolicy="no-referrer"
            />
            <span className="font-display text-xl font-extrabold tracking-tight">bemo</span>
          </div>
          <button
            onClick={() => onNavigateTab('messages')}
            aria-label="الرسائل والإشعارات"
            className="relative min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-blue-500 text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
        </div>

        {/* Greeting + Balance + Treasure Illustration */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-7 space-y-5">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl md:text-3xl font-extrabold leading-tight">
                مرحبًا بك مجددًا 👋
              </h1>
              <p className="text-sm md:text-base text-indigo-100/90 leading-relaxed max-w-md">
                اكسب النقاط، استبدل المكافآت، واستمتع بالمزيد
              </p>
            </div>

            {/* Royal Blue Balance Card */}
            <div className="rounded-2xl bg-gradient-to-l from-[#2563EB] to-[#3B82F6] p-4 md:p-5 shadow-md flex items-center justify-between gap-4 max-w-md">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-blue-100 font-medium">
                  <Coins className="w-4 h-4 text-amber-300" />
                  <span>رصيدك الحالي</span>
                </div>
                <div className="text-2xl md:text-3xl font-extrabold tabular-nums">
                  {profile.coins.toLocaleString('en-US')}
                </div>
                <div className="text-xs text-blue-100">نقطة</div>
              </div>

              <div className="h-12 w-px bg-white/25 shrink-0" />

              <div className="flex items-center gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-blue-100 font-medium">
                    <Ticket className="w-4 h-4 text-pink-200" />
                    <span>تذاكرك</span>
                  </div>
                  <div className="text-2xl md:text-3xl font-extrabold tabular-nums">
                    {profile.tickets}
                  </div>
                  <div className="text-xs text-blue-100">تذكرة</div>
                </div>
                <button
                  onClick={() => onNavigateTab('family', 'rewards')}
                  aria-label="استبدال المكافآت"
                  className="min-h-[44px] min-w-[44px] rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          <div className="md:col-span-5 flex justify-center md:justify-end">
            {!heroImgFailed ? (
              <img
                src={bemoLogo}
                
                alt="صندوق مكافآت بيمو"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-40 h-40 md:w-52 md:h-52 object-cover rounded-3xl shadow-lg"
              />
            ) : (
              <div className="w-40 h-40 md:w-52 md:h-52 rounded-3xl bg-gradient-to-br from-purple-700/60 to-amber-500/40 flex flex-col items-center justify-center gap-2 border border-white/15">
                <Gift className="w-12 h-12 text-amber-300" />
                <span className="text-xs font-bold text-amber-100">مكافآت بيمو</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="px-4 md:px-0 space-y-6">
        {/* Featured Colorful Cards (2-col on desktop, 1-col on mobile) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Watch & Earn */}
          <button
            onClick={onOpenWatchAds}
            className="text-right rounded-2xl bg-gradient-to-l from-[#F59E0B] to-[#EA580C] text-white p-5 shadow-sm hover:brightness-[1.03] active:scale-[0.99] transition-all flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <Clapperboard className="w-6 h-6" />
              </div>
              <div className="space-y-0.5">
                <h2 className="font-display text-lg font-extrabold">ابدأ المشاهدة الآن</h2>
                <p className="text-xs text-amber-50/90">شاهد الإعلانات واكسب العملات</p>
              </div>
            </div>
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <ChevronLeft className="w-5 h-5" />
            </div>
          </button>

          {/* Lucky Wheel */}
          <button
            onClick={() => onOpenGame('lucky_wheel')}
            className="text-right rounded-2xl bg-gradient-to-l from-[#C27803] to-[#D97706] text-white p-5 shadow-sm hover:brightness-[1.03] active:scale-[0.99] transition-all flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              {!wheelImgFailed ? (
                <img
                  src="/src/assets/images/lucky_wheel_emblem_1797278551728.jpg"
                  alt="عجلة الحظ"
                  referrerPolicy="no-referrer"
                  onError={() => setWheelImgFailed(true)}
                  className="w-12 h-12 rounded-2xl object-cover shrink-0 shadow-sm"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                  <Flame className="w-6 h-6" />
                </div>
              )}
              <div className="space-y-0.5">
                <h2 className="font-display text-lg font-extrabold">عجلة الحظ</h2>
                <p className="text-xs text-amber-50/90">لفة مجانية يومياً — جوائز تصل 50,000 نقطة!</p>
              </div>
            </div>
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <ChevronLeft className="w-5 h-5" />
            </div>
          </button>

          {/* Games Zone */}
          <button
            onClick={() => onNavigateTab('games')}
            className="text-right rounded-2xl bg-gradient-to-l from-[#4C1D95] to-[#6D28D9] text-white p-5 shadow-sm hover:brightness-[1.05] active:scale-[0.99] transition-all flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <Gamepad2 className="w-6 h-6" />
              </div>
              <div className="space-y-0.5">
                <h2 className="font-display text-lg font-extrabold">منطقة الألعاب</h2>
                <p className="text-xs text-purple-100">العب واربح العملات الآن!</p>
              </div>
            </div>
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <ChevronLeft className="w-5 h-5" />
            </div>
          </button>

          {/* Contests */}
          <button
            onClick={() => onNavigateTab('family', 'rewards')}
            className="text-right rounded-2xl bg-gradient-to-l from-[#1D4ED8] to-[#1E3A8A] text-white p-5 shadow-sm hover:brightness-[1.05] active:scale-[0.99] transition-all flex items-center justify-between gap-4 overflow-hidden"
          >
            <div className="flex items-center gap-4">
              {!contestImgFailed ? (
                <img
                  src="/src/assets/images/contest_prize_banner_1797278551341.jpg"
                  alt="المسابقات والجوائز"
                  referrerPolicy="no-referrer"
                  onError={() => setContestImgFailed(true)}
                  className="w-12 h-12 rounded-2xl object-cover shrink-0 shadow-sm"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                  <Ticket className="w-6 h-6" />
                </div>
              )}
              <div className="space-y-0.5">
                <h2 className="font-display text-lg font-extrabold">شارك في المسابقات</h2>
                <p className="text-xs text-blue-100">ادخل المسابقات واربح كاش والعديد من الجوائز</p>
              </div>
            </div>
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <ChevronLeft className="w-5 h-5" />
            </div>
          </button>

          {/* Leaderboard */}
          <button
            onClick={() => onNavigateTab('family', 'leaderboard')}
            className="text-right rounded-2xl bg-gradient-to-l from-[#D97706] to-[#EAB308] text-white p-5 shadow-sm hover:brightness-[1.03] active:scale-[0.99] transition-all flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <Trophy className="w-6 h-6" />
              </div>
              <div className="space-y-0.5">
                <h2 className="font-display text-lg font-extrabold">المتصدرون</h2>
                <p className="text-xs text-amber-50">نافس على الصدارة واكسب الجوائز</p>
              </div>
            </div>
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <ChevronLeft className="w-5 h-5" />
            </div>
          </button>

          {/* Share App */}
          <button
            onClick={onShareReferral}
            className="text-right rounded-2xl bg-gradient-to-l from-[#15803D] to-[#16A34A] text-white p-5 shadow-sm hover:brightness-[1.05] active:scale-[0.99] transition-all flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <Gift className="w-6 h-6" />
              </div>
              <div className="space-y-0.5">
                <h2 className="font-display text-lg font-extrabold">شارك التطبيق مع أصدقائك</h2>
                <p className="text-xs text-emerald-50">اربح 1,000 عملة مجانية عند كل مشاركة</p>
              </div>
            </div>
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5" />
            </div>
          </button>
        </div>

        {/* Daily Reward Banner Card */}
        <div className="rounded-2xl bg-gradient-to-l from-[#2563EB] to-[#3B82F6] text-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Gift className="w-6 h-6 text-amber-200" />
            </div>
            <div className="space-y-0.5">
              <h2 className="font-display text-lg font-extrabold">احصل على مكافأتك اليومية!</h2>
              <p className="text-xs text-blue-100">عد كل يوم واربح المزيد من العملات.</p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-center">
            {dailyClaimedToday ? (
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold tabular-nums text-blue-50" dir="ltr">
                  {countdown}
                </span>
                <span className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-white/25 text-white text-sm font-bold whitespace-nowrap">
                  <Check className="w-4 h-4" /> تم
                </span>
              </div>
            ) : (
              <button
                onClick={handleDailyClick}
                disabled={claimingDaily}
                className="min-h-[44px] px-5 rounded-xl bg-white text-blue-700 hover:bg-blue-50 font-bold text-sm transition-colors whitespace-nowrap shadow-sm"
              >
                {claimingDaily ? 'جاري الاستلام...' : 'استلم +500 عملة'}
              </button>
            )}
          </div>
        </div>

        {/* Quick 4-Icon Shortcuts */}
        <div className="grid grid-cols-4 gap-2.5 md:gap-4">
          <button
            onClick={onOpenWatchAds}
            className="bg-white rounded-2xl p-3 md:p-4 shadow-sm border border-slate-100 hover:border-blue-200 transition-colors flex flex-col items-center gap-2"
          >
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Play className="w-5 h-5 fill-current" />
            </div>
            <span className="text-[11px] md:text-xs font-semibold text-slate-800 whitespace-nowrap">
              شاهد إعلانات
            </span>
          </button>

          <button
            onClick={handleDailyClick}
            className="bg-white rounded-2xl p-3 md:p-4 shadow-sm border border-slate-100 hover:border-amber-200 transition-colors flex flex-col items-center gap-2"
          >
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Gift className="w-5 h-5" />
            </div>
            <span className="text-[11px] md:text-xs font-semibold text-slate-800 whitespace-nowrap">
              مكافأة يومية
            </span>
          </button>

          <button
            onClick={onOpenTasks}
            className="bg-white rounded-2xl p-3 md:p-4 shadow-sm border border-slate-100 hover:border-sky-200 transition-colors flex flex-col items-center gap-2"
          >
            <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <span className="text-[11px] md:text-xs font-semibold text-slate-800 whitespace-nowrap">
              المهام
            </span>
          </button>

          <button
            onClick={onShareReferral}
            className="bg-white rounded-2xl p-3 md:p-4 shadow-sm border border-slate-100 hover:border-emerald-200 transition-colors flex flex-col items-center gap-2"
          >
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <span className="text-[11px] md:text-xs font-semibold text-slate-800 whitespace-nowrap">
              ادعُ أصدقاء
            </span>
          </button>
        </div>

        {/* Today's Progress */}
        <section className="space-y-3">
          <h2 className="font-display text-lg font-extrabold text-slate-900">تقدم اليوم</h2>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="text-xl md:text-2xl font-extrabold text-slate-900 tabular-nums">
                {profile.streakDays}
              </div>
              <div className="text-xs text-slate-500">سلسلة أيام</div>
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
                <CalendarCheck className="w-5 h-5" />
              </div>
              <div className="text-xl md:text-2xl font-extrabold text-slate-900 tabular-nums">
                {profile.coinsEarnedToday.toLocaleString('en-US')}
              </div>
              <div className="text-xs text-slate-500">عملات مُكتسبة</div>
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                <Play className="w-5 h-5 fill-current" />
              </div>
              <div className="text-xl md:text-2xl font-extrabold text-slate-900 tabular-nums">
                {profile.adsWatchedToday}/100
              </div>
              <div className="text-xs text-slate-500">إعلانات شوهدت</div>
            </div>
          </div>
        </section>

        {/* Earn More 2x2 Grid */}
        <section className="space-y-3">
          <h2 className="font-display text-lg font-extrabold text-slate-900">اربح أكثر</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <button
              onClick={onOpenTasks}
              className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 hover:border-blue-200 transition-colors flex flex-col items-center gap-3"
            >
              <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <span className="text-sm font-bold text-slate-900">أكمل المهام</span>
            </button>

            <button
              onClick={onOpenWatchAds}
              className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 hover:border-blue-200 transition-colors flex flex-col items-center gap-3"
            >
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Video className="w-6 h-6" />
              </div>
              <span className="text-sm font-bold text-slate-900">شاهد فيديوهات</span>
            </button>

            <button
              onClick={handleDailyClick}
              className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 hover:border-amber-200 transition-colors flex flex-col items-center gap-3"
            >
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Gift className="w-6 h-6" />
              </div>
              <span className="text-sm font-bold text-slate-900">مكافأة يومية</span>
            </button>

            <button
              onClick={onShareReferral}
              className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 hover:border-emerald-200 transition-colors flex flex-col items-center gap-3"
            >
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <span className="text-sm font-bold text-slate-900">ادعُ أصدقاء</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
