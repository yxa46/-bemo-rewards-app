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
  profile, unreadCount, onNavigateTab, onOpenWatchAds,
  onOpenTasks, onOpenGame, onClaimDaily, onShareReferral,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [countdown, setCountdown] = useState(getCountdownToMidnight());

  const today = getTodayKey();
  const dailyClaimedToday = profile.lastDailyClaimDate === today;

  useEffect(() => {
    if (!dailyClaimedToday) return;
    const interval = window.setInterval(() => setCountdown(getCountdownToMidnight()), 1000);
    return () => window.clearInterval(interval);
  }, [dailyClaimedToday]);

  const handleDailyClick = async () => {
    if (dailyClaimedToday || claimingDaily) return;
    setClaimingDaily(true);
    try { await onClaimDaily(); } finally { setClaimingDaily(false); }
  };

  const darkCard = "text-right rounded-2xl bg-gradient-to-l from-[#181510] to-[#262015] text-white p-5 shadow-md hover:border-amber-400 active:scale-[0.99] transition-all flex items-center justify-between gap-4 border border-amber-500/40";
  const iconBox = "w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0";
  const arrowBox = "w-10 h-10 rounded-full bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0";
  const quickBtn = "bg-[#161410] rounded-2xl p-3 border border-amber-500/30 flex flex-col items-center gap-2";

  return (
    <div className="min-h-screen bg-[#09090B] text-white space-y-6 pb-10">
      <section className="relative overflow-hidden bg-gradient-to-b from-[#000000] via-[#12100C] to-[#1C170D] border-b border-amber-500/30 rounded-b-[36px] md:rounded-3xl px-5 pt-5 pb-8 md:p-8 shadow-[0_10px_40px_rgba(245,158,11,0.15)]">
        <div className="flex items-center justify-between mb-6 md:hidden">
          <div className="flex items-center gap-2.5">
            <img src={bemoLogo} alt="شعار بيمو" className="w-10 h-10 rounded-xl object-cover border border-amber-400/60" />
            <span className="font-display text-2xl font-extrabold bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 bg-clip-text text-transparent">BEMO VIP</span>
          </div>
          <button onClick={() => onNavigateTab('messages')} className="relative min-h-[44px] min-w-[44px] rounded-full bg-amber-500/10 border border-amber-400/30 text-amber-300 flex items-center justify-center">
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-black text-[10px] font-extrabold flex items-center justify-center">{unreadCount}</span>}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5 flex flex-col items-center justify-center order-first md:order-last">
            {!heroImgFailed ? (
              <div className="relative">
                <div className="absolute -inset-1.5 bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-600 rounded-[28px] blur opacity-60"></div>
                <img src={bemoLogo} alt="بيمو الذهبي" onError={() => setHeroImgFailed(true)} className="relative w-56 h-56 md:w-64 md:h-64 object-cover rounded-[26px] border-2 border-amber-400 shadow-[0_12px_35px_rgba(245,158,11,0.45)]" />
              </div>
            ) : (
              <div className="w-56 h-56 rounded-[26px] bg-gradient-to-br from-amber-900/50 to-black flex flex-col items-center justify-center gap-2 border-2 border-amber-400/50">
                <Gift className="w-14 h-14 text-amber-400" />
                <span className="text-sm font-extrabold text-amber-300">مكافآت بيمو</span>
              </div>
            )}
          </div>

          <div className="md:col-span-7 space-y-5 text-center md:text-right">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl md:text-3xl font-extrabold bg-gradient-to-l from-amber-200 via-yellow-300 to-amber-500 bg-clip-text text-transparent">أهلاً بك في عالم بيمو الملكي 👑</h1>
              <p className="text-sm md:text-base text-amber-100/80 max-w-md mx-auto md:mx-0">اجمع النقاط الذهبية، نافس على الصدارة، واستبدل جوائزك القيمة</p>
            </div>

            <div className="rounded-2xl bg-gradient-to-l from-[#1F1A11] via-[#2A2213] to-[#1A160E] border border-amber-400/50 p-4 md:p-5 shadow-[0_8px_25px_rgba(245,158,11,0.2)] flex items-center justify-between gap-4 max-w-md mx-auto md:mx-0">
              <div className="space-y-1 text-right">
                <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold"><Coins className="w-4 h-4 text-yellow-400" /><span>رصيدك الذهبي</span></div>
                <div className="text-2xl md:text-3xl font-extrabold tabular-nums text-amber-400">{profile.coins.toLocaleString('en-US')}</div>
                <div className="text-xs text-amber-200/70">نقطة</div>
              </div>
              <div className="h-12 w-px bg-amber-400/30 shrink-0" />
              <div className="flex items-center gap-3 text-right">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold"><Ticket className="w-4 h-4 text-yellow-400" /><span>تذاكرك</span></div>
                  <div className="text-2xl md:text-3xl font-extrabold tabular-nums text-white">{profile.tickets}</div>
                  <div className="text-xs text-amber-200/70">تذكرة</div>
                </div>
                <button onClick={() => onNavigateTab('family', 'rewards')} className="min-h-[44px] min-w-[44px] rounded-full bg-gradient-to-br from-amber-400 to-amber-600 text-black flex items-center justify-center shrink-0 shadow-md"><ChevronLeft className="w-5 h-5" /></button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="px-4 md:px-0 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <button onClick={onOpenWatchAds} className="text-right rounded-2xl bg-gradient-to-l from-[#B45309] via-[#D97706] to-[#F59E0B] text-black p-5 shadow-[0_6px_20px_rgba(245,158,11,0.25)] flex items-center justify-between gap-4 border border-amber-300/60">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-black/15 flex items-center justify-center shrink-0"><Clapperboard className="w-6 h-6 text-black" /></div>
              <div><h2 className="font-display text-lg font-extrabold text-black">ابدأ المشاهدة الآن</h2><p className="text-xs font-semibold text-black/80">شاهد الإعلانات واكسب العملات الذهبية</p></div>
            </div>
            <div className="w-10 h-10 rounded-full bg-black/15 flex items-center justify-center shrink-0"><ChevronLeft className="w-5 h-5 text-black" /></div>
          </button>

          <button onClick={() => onOpenGame('lucky_wheel')} className={darkCard}>
            <div className="flex items-center gap-4">
              <div className={iconBox}><Flame className="w-6 h-6" /></div>
              <div><h2 className="font-display text-lg font-extrabold text-amber-300">عجلة الحظ الملكية</h2><p className="text-xs text-amber-100/70">لفة مجانية يومياً — جوائز تصل 50,000 نقطة!</p></div>
            </div>
            <div className={arrowBox}><ChevronLeft className="w-5 h-5" /></div>
          </button>

          <button onClick={() => onNavigateTab('games')} className={darkCard}>
            <div className="flex items-center gap-4">
              <div className={iconBox}><Gamepad2 className="w-6 h-6" /></div>
              <div><h2 className="font-display text-lg font-extrabold text-amber-300">منطقة الألعاب</h2><p className="text-xs text-amber-100/70">العب واربح العملات الذهبية الآن!</p></div>
            </div>
            <div className={arrowBox}><ChevronLeft className="w-5 h-5" /></div>
          </button>

          <button onClick={() => onNavigateTab('family', 'rewards')} className={darkCard}>
            <div className="flex items-center gap-4">
              <div className={iconBox}><Ticket className="w-6 h-6" /></div>
              <div><h2 className="font-display text-lg font-extrabold text-amber-300">المسابقات والجوائز</h2><p className="text-xs text-amber-100/70">ادخل المسابقات واربح كاش وجوائز كبرى</p></div>
            </div>
            <div className={arrowBox}><ChevronLeft className="w-5 h-5" /></div>
          </button>

          <button onClick={() => onNavigateTab('family', 'leaderboard')} className={darkCard}>
            <div className="flex items-
