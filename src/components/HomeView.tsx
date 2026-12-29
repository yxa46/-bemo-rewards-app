import React, { useEffect, useState } from 'react';
import bemoLogo from '../image_950eefd1.jpg';
import {
  Bell, CalendarCheck, Check, CheckCircle2, ChevronLeft, Clapperboard,
  Coins, Flame, Gamepad2, Gift, Play, Share2, Ticket, Trophy, Users,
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

function getCountdown(): string {
  const now = new Date();
  const tom = new Date(now);
  tom.setHours(24, 0, 0, 0);
  const diff = Math.max(0, Math.floor((tom.getTime() - now.getTime()) / 1000));
  const f = (n: number) => String(n).padStart(2, '0');
  return `${f(Math.floor(diff / 3600))}:${f(Math.floor((diff % 3600) / 60))}:${f(diff % 60)}`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile, unreadCount, onNavigateTab, onOpenWatchAds,
  onOpenTasks, onOpenGame, onClaimDaily, onShareReferral,
}) => {
  const [imgErr, setImgErr] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [timer, setTimer] = useState(getCountdown());
  const claimed = profile.lastDailyClaimDate === getTodayKey();

  useEffect(() => {
    if (!claimed) return;
    const id = window.setInterval(() => setTimer(getCountdown()), 1000);
    return () => window.clearInterval(id);
  }, [claimed]);

  const claim = async () => {
    if (claimed || claiming) return;
    setClaiming(true);
    try { await onClaimDaily(); } finally { setClaiming(false); }
  };

  const cards = [
    { title: 'عجلة الحظ الملكية', desc: 'لفة مجانية يومياً — جوائز تصل 50,000 نقطة!', Icon: Flame, fn: () => onOpenGame('lucky_wheel') },
    { title: 'منطقة الألعاب', desc: 'العب واربح العملات الذهبية الآن!', Icon: Gamepad2, fn: () => onNavigateTab('games') },
    { title: 'المسابقات والجوائز', desc: 'ادخل المسابقات واربح كاش وجوائز كبرى', Icon: Ticket, fn: () => onNavigateTab('family', 'rewards') },
    { title: 'قائمة المتصدرين', desc: 'نافس على الصدارة واكسب الجوائز', Icon: Trophy, fn: () => onNavigateTab('family', 'leaderboard') },
    { title: 'شارك التطبيق واربح', desc: 'اربح 1,000 عملة ذهبية عند كل مشاركة', Icon: Share2, fn: onShareReferral },
  ];

  const shortcuts = [
    { label: 'شاهد إعلانات', Icon: Play, fn: onOpenWatchAds },
    { label: 'مكافأة يومية', Icon: Gift, fn: claim },
    { label: 'المهام', Icon: CheckCircle2, fn: onOpenTasks },
    { label: 'ادعُ أصدقاء', Icon: Users, fn: onShareReferral },
  ];

  return (
    <div className="min-h-screen bg-[#09090B] text-white space-y-6 pb-10">
      <section className="bg-gradient-to-b from-black via-[#12100C] to-[#1C170D] border-b border-amber-500/30 rounded-b-[36px] md:rounded-3xl px-5 pt-5 pb-8 md:p-8 shadow-[0_10px_40px_rgba(245,158,11,0.15)]">
        <div className="flex items-center justify-between mb-6 md:hidden">
          <div className="flex items-center gap-2.5">
            <img src={bemoLogo} alt="بيمو" className="w-10 h-10 rounded-xl object-cover border border-amber-400/60" />
            <span className="font-display text-2xl font-extrabold bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 bg-clip-text text-transparent">BEMO VIP</span>
          </div>
          <button onClick={() => onNavigateTab('messages')} className="relative min-h-[44px] min-w-[44px] rounded-full bg-amber-500/10 border border-amber-400/30 text-amber-300 flex items-center justify-center">
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-black text-[10px] font-extrabold flex items-center justify-center">{unreadCount}</span>}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5 flex justify-center order-first md:order-last">
            {!imgErr ? (
              <div className="relative">
                <div className="absolute -inset-1.5 bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-600 rounded-[28px] blur opacity-60" />
                <img src={bemoLogo} alt="بيمو الذهبي" onError={() => setImgErr(true)} className="relative w-56 h-56 md:w-64 md:h-64 object-cover rounded-[26px] border-2 border-amber-400 shadow-[0_12px_35px_rgba(245,158,11,0.45)]" />
              </div>
            ) : (
              <div className="w-56 h-56 rounded-[26px] bg-amber-950/50 flex flex-col items-center justify-center gap-2 border-2 border-amber-400/50">
                <Gift className="w-14 h-14 text-amber-400" /><span className="text-sm font-extrabold text-amber-300">مكافآت بيمو</span>
              </div>
            )}
          </div>

          <div className="md:col-span-7 space-y-5 text-center md:text-right">
            <div>
              <h1 className="font-display text-2xl md:text-3xl font-extrabold bg-gradient-to-l from-amber-200 via-yellow-300 to-amber-500 bg-clip-text text-transparent">أهلاً بك في عالم بيمو الملكي 👑</h1>
              <p className="text-sm text-amber-100/80 mt-1">اجمع النقاط الذهبية، نافس على الصدارة، واستبدل جوائزك القيمة</p>
            </div>
            <div className="rounded-2xl bg-gradient-to-l from-[#1F1A11] via-[#2A2213] to-[#1A160E] border border-amber-400/50 p-4 flex items-center justify-between gap-4 max-w-md mx-auto md:mx-0">
              <div className="text-right">
                <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold"><Coins className="w-4 h-4 text-yellow-400" /><span>رصيدك الذهبي</span></div>
                <div className="text-2xl font-extrabold text-amber-400">{profile.coins.toLocaleString('en-US')}</div>
                <div className="text-xs text-amber-200/70">نقطة</div>
              </div>
              <div className="h-12 w-px bg-amber-400/30" />
              <div className="flex items-center gap-3 text-right">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold"><Ticket className="w-4 h-4 text-yellow-400" /><span>تذاكرك</span></div>
                  <div className="text-2xl font-extrabold text-white">{profile.tickets}</div>
                  <div className="text-xs text-amber-200/70">تذكرة</div>
                </div>
                <button onClick={() => onNavigateTab('family', 'rewards')} className="min-h-[44px] min-w-[44px] rounded-full bg-gradient-to-br from-amber-400 to-amber-600 text-black flex items-center justify-center"><ChevronLeft className="w-5 h-5" /></button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="px-4 md:px-0 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <button onClick={onOpenWatchAds} className="text-right rounded-2xl bg-gradient-to-l from-[#B45309] via-[#D97706] to-[#F59E0B] text-black p-5 flex items-center justify-between gap-4 border border-amber-300/60 shadow-[0_6px_20px_rgba(245,158,11,0.25)]">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-black/15 flex items-center justify-center"><Clapperboard className="w-6 h-6" /></div>
              <div><h2 className="font-display text-lg font-extrabold">ابدأ المشاهدة الآن</h2><p className="text-xs font-semibold text-black/80">شاهد الإعلانات واكسب العملات الذهبية</p></div>
            </div>
            <div className="w-10 h-10 rounded-full bg-black/15 flex items-center justify-center"><ChevronLeft className="w-5 h-5" /></div>
          </button>

          {cards.map(({ title, desc, Icon, fn }) => (
            <button key={title} onClick={fn} className="text-right rounded-2xl bg-gradient-to-l from-[#181510] to-[#262015] text-white p-5 flex items-center justify-between gap-4 border border-amber-500/40">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center"><Icon className="w-6 h-6" /></div>
                <div><h2 className="font-display text-lg font-extrabold text-amber-300">{title}</h2><p className="text-xs text-amber-100/70">{desc}</p></div>
              </div>
              <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-300 flex items-center justify-center"><ChevronLeft className="w-5 h-5" /></div>
            </button>
          ))}
        </div>

        <div className="rounded-2xl bg-gradient-to-l from-[#261E11] to-[#17130B] border border-amber-400/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 flex items-center justify-center"><Gift className="w-6 h-6 text-amber-400" /></div>
            <div><h2 className="font-display text-lg font-extrabold text-amber-300">مكافأتك اليومية الملكية!</h2><p className="text-xs text-amber-100/70">عد كل يوم واستلم هديتك الذهبية.</p></div>
          </div>
          <div className="self-end sm:self-center">
            {claimed ? (
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-amber-300" dir="ltr">{timer}</span>
                <span className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-amber-500/20 text-amber-300 text-sm font-bold"><Check className="w-4 h-4" /> تم</span>
              </div>
            ) : (
              <button onClick={claim} disabled={claiming} className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-black font-extrabold text-sm">
<div className="flex items-center gap-4">
              <div className={iconBox}><Trophy className="w-6 h-6" /></div>
              <div><h2 className="font-display text-lg font-extrabold text-amber-300">قائمة المتصدرين</h2><p className="text-xs text-amber-100/70">نافس على الصدارة واكسب الجوائز</p></div>
            </div>
            <div className={arrowBox}><ChevronLeft className="w-5 h-5" /></div>
          </button>

          <button onClick={onShareReferral} className={darkCard}>
            <div className="flex items-center gap-4">
              <div className={iconBox}><Share2 className="w-6 h-6" /></div>
              <div><h2 className="font-display text-lg font-extrabold text-amber-300">شارك التطبيق واربح</h2><p className="text-xs text-amber-100/70">اربح 1,000 عملة ذهبية عند كل مشاركة</p></div>
            </div>
            <div className={arrowBox}><ChevronLeft className="w-5 h-5" /></div>
          </button>
        </div>

        <div className="rounded-2xl bg-gradient-to-l from-[#261E11] to-[#17130B] border border-amber-400/50 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 flex items-center justify-center shrink-0"><Gift className="w-6 h-6 text-amber-400" /></div>
            <div><h2 className="font-display text-lg font-extrabold text-amber-300">مكافأتك اليومية الملكية!</h2><p className="text-xs text-amber-100/70">عد كل يوم واستلم هديتك الذهبية.</p></div>
          </div>
          <div className="self-end sm:self-center">
            {dailyClaimedToday ? (
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-amber-300" dir="ltr">{countdown}</span>
                <span className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-amber-500/20 text-amber-300 text-sm font-bold"><Check className="w-4 h-4" /> تم</span>
              </div>
            ) : (
              <button onClick={handleDailyClick} disabled={claimingDaily} className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-black font-extrabold text-sm shadow-md">
                {claimingDaily ? 'جاري الاستلام...' : 'استلم +500 عملة'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2.5 md:gap-4">
          <button onClick={onOpenWatchAds} className={quickBtn}>
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center"><Play className="w-5 h-5 fill-current" /></div>
            <span className="text-[11px] font-semibold text-amber-100">شاهد إعلانات</span>
          </button>
          <button onClick={handleDailyClick} className={quickBtn}>
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center"><Gift className="w-5 h-5" /></div>
            <span className="text-[11px] font-semibold text-amber-100">مكافأة يومية</span>
          </button>
          <button onClick={onOpenTasks} className={quickBtn}>
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center"><CheckCircle2 className="w-5 h-5" /></div>
            <span className="text-[11px] font-semibold text-amber-100">المهام</span>
          </button>
          <button onClick={onShareReferral} className={quickBtn}>
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center"><Users className="w-5 h-5" /></div>
            <span className="text-[11px] font-semibold text-amber-100">ادعُ أصدقاء</span>
          </button>
        </div>

        <section className="space-y-3">
          <h2 className="font-display text-lg font-extrabold text-amber-300">إنجازك اليومي</h2>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-[#161410] rounded-2xl p-4 border border-amber-500/30 flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center"><CheckCircle2 className="w-5 h-5" /></div>
              <div className="text-xl font-extrabold text-white">{profile.streakDays}</div>
              <div className="text-xs text-amber-200/70">سلسلة أيام</div>
            </div>
            <div className="bg-[#161410] rounded-2xl p-4 border border-amber-500/30 flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center"><CalendarCheck className="w-5 h-5" /></div>
              <div className="text-xl font-extrabold text-amber-400">{profile.coinsEarnedToday.toLocaleString('en-US')}</div>
              <div className="text-xs text-amber-200/70">عملات مُكتسبة</div>
            </div>
            <div className="bg-[#161410] rounded-2xl p-4 border border-amber-500/30 flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center"><Play className="w-5 h-5 fill-current" /></div>
              <div className="text-xl font-extrabold text-white">{profile.adsWatchedToday}</div>
              <div className="text-xs text-amber-200/70">إعلانات اليوم</div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
