import appLogo from './image_950eefd1.jpg';

import { onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, User } from 'firebase/auth';

import {
  Home,
  MessageSquare,
  Play,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FamilyRewardsView } from './components/FamilyRewardsView';
import { GamesView } from './components/GamesView';
import { HomeView } from './components/HomeView';
import { MessagesView } from './components/MessagesView';
import { MiniGameModal, MiniGameType } from './components/modals/MiniGameModal';
import { PlayStoreGuideModal } from './components/modals/PlayStoreGuideModal';
import { TasksModal } from './components/modals/TasksModal';
import { WatchAdsModal } from './components/modals/WatchAdsModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ProfileView } from './components/ProfileView';
import {
  ADMIN_OWNER_EMAIL,
  DEFAULT_REWARDS_CATALOG,
  getTodayKey,
} from './data/catalog';
import { auth, googleProvider } from './firebase';
import {
  ensureAdMobConsentAndInit,
  openAdPrivacyOptions,
} from './services/admobService';
import {
  BusinessRuleError,
  claimReferralInFirestore,
  createDefaultGuestProfile,
  ensureUserProfile,
  fetchLeaderboard,
  fetchRewardsCatalog,
  fetchTransactions,
  fetchUserDisputes,
  fetchUserRedemptions,
  markTransactionRead,
  submitRedemptionDispute,
  submitRedemptionInFirestore,
  syncActivityUpdate,
} from './services/bemoService';
import {
  ActiveTab,
  LeaderboardEntry,
  RedemptionDispute,
  RedemptionRequest,
  RewardCatalogItem,
  RewardTransaction,
  TaskItem,
  TransactionType,
  UserProfile,
} from './types';

function BemoApp() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile>(createDefaultGuestProfile);
  const [rewardsCatalog, setRewardsCatalog] = useState<RewardCatalogItem[]>(
    DEFAULT_REWARDS_CATALOG
  );
  const [transactions, setTransactions] = useState<RewardTransaction[]>([
    {
      id: 'welcome-local',
      uid: 'guest-preview',
      type: 'daily',
      title: 'أهلاً بك في تطبيق بيمو',
      description: 'سجّل الدخول بحساب Google لحفظ رصيدك وتذاكرك ومزامنة حسابك بأمان.',
      coinsDelta: 1575,
      ticketsDelta: 2,
      read: false,
      createdAtMs: Date.now(),
    },
  ]);
  const [redemptions, setRedemptions] = useState<RedemptionRequest[]>([]);
  const [disputes, setDisputes] = useState<RedemptionDispute[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [familySubTab, setFamilySubTab] = useState<'leaderboard' | 'rewards' | 'referrals'>('rewards');
  const [watchAdsOpen, setWatchAdsOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [playStoreGuideOpen, setPlayStoreGuideOpen] = useState(false);
  const [activeGame, setActiveGame] = useState<MiniGameType>(null);
  const [lastFreeSpinDate, setLastFreeSpinDate] = useState<string>('');
  const [toast, setToast] = useState<string | null>(null);

  const isAdmin =
    Boolean(authUser?.emailVerified) &&
    (authUser?.email || '').toLowerCase() === ADMIN_OWNER_EMAIL;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const loadLeaderboardData = useCallback(async () => {
    if (!auth.currentUser) return;
    setLeaderboardLoading(true);
    try {
      const list = await fetchLeaderboard();
      setLeaderboard(list);
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);

      if (user) {
        try {
          const loadedProfile = await ensureUserProfile(user);
          setProfile(loadedProfile);
          try {
            const token = await user.getIdToken();
            const spinResp = await fetch('/api/games/free-spin-status', {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (spinResp.ok) {
              const spinData = (await spinResp.json()) as { canFreeSpin?: boolean; today?: string };
              setLastFreeSpinDate(spinData.canFreeSpin ? '' : spinData.today || getTodayKey());
            } else {
              const savedSpin = window.localStorage.getItem(`bemo_free_spin_${user.uid}`) || '';
              setLastFreeSpinDate(savedSpin);
            }
          } catch {
            try {
              const savedSpin = window.localStorage.getItem(`bemo_free_spin_${user.uid}`) || '';
              setLastFreeSpinDate(savedSpin);
            } catch {
              // Ignore storage access errors
            }
          }
          const [txRes, redRes, dispRes, boardRes, catRes] = await Promise.allSettled([
            fetchTransactions(user.uid),
            fetchUserRedemptions(user.uid),
            fetchUserDisputes(user.uid),
            fetchLeaderboard(),
            fetchRewardsCatalog(),
          ]);
          if (txRes.status === 'fulfilled') setTransactions(txRes.value);
          if (redRes.status === 'fulfilled') setRedemptions(redRes.value);
          if (dispRes.status === 'fulfilled') setDisputes(dispRes.value);
          if (boardRes.status === 'fulfilled') setLeaderboard(boardRes.value);
          if (catRes.status === 'fulfilled') setRewardsCatalog(catRes.value);
        } catch {
          showToast('تعذر تحميل بيانات الحساب من الخادم، حاول مجدداً.');
        }
      } else {
        setProfile(createDefaultGuestProfile());
        setRedemptions([]);
        setDisputes([]);
        setLeaderboard([]);
        setRewardsCatalog(DEFAULT_REWARDS_CATALOG);
        try {
          const savedSpin = window.localStorage.getItem('bemo_free_spin_guest-preview') || '';
          setLastFreeSpinDate(savedSpin);
        } catch {
          setLastFreeSpinDate('');
        }
      }
    });

    return unsubscribe;
  }, [showToast]);

  useEffect(() => {
    void ensureAdMobConsentAndInit().catch(() => {
      // Non-blocking background UMP consent & SDK init on native Android only
    });
  }, []);

  const handleOpenAdPrivacyOptions = useCallback(async () => {
    const res = await openAdPrivacyOptions();
    showToast(res.message);
  }, [showToast]);
  const handleSignIn = async () => {
  try {
    const isAndroidWebView = /wv|Android.*Version\/[\d.]+/i.test(navigator.userAgent) || Boolean((window as any).Capacitor?.isNativePlatform?.());
    if (isAndroidWebView) {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    await signInWithPopup(auth, googleProvider);
    showToast('تم تسجيل الدخول بنجاح');
  } catch {
    showToast('تم إلغاء تسجيل الدخول');
  }
};
  
  };

  const handleSignOut = async () => {
    await signOut(auth);
    if (activeTab === 'admin') setActiveTab('home');
    showToast('تم تسجيل الخروج');
  };

  const applyActivity = async (
    nextProfile: UserProfile,
    action: 'daily' | 'task' | 'activity',
    tx: {
      type: TransactionType;
      title: string;
      description: string;
      coinsDelta: number;
      ticketsDelta: number;
    }
  ): Promise<boolean> => {
    if (profile.status === 'suspended') {
      showToast('حسابك موقوف حالياً من الإدارة');
      return false;
    }

    const prevProfile = profile;
    const prevTransactions = transactions;
    const nextVip = Math.min(10, Math.max(1, Math.floor(nextProfile.coins / 5000) + 1));
    const finalProfile: UserProfile = {
      ...nextProfile,
      vipLevel: nextVip,
    };
    setProfile(finalProfile);

    const localTx: RewardTransaction = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uid: finalProfile.uid,
      type: tx.type,
      title: tx.title,
      description: tx.description,
      coinsDelta: tx.coinsDelta,
      ticketsDelta: tx.ticketsDelta,
      read: false,
      createdAtMs: Date.now(),
    };
    setTransactions((prev) => [localTx, ...prev].slice(0, 25));

    if (authReady && authUser) {
      try {
        await syncActivityUpdate(finalProfile, action, tx);
        const updatedTxs = await fetchTransactions(authUser.uid);
        setTransactions(updatedTxs);
      } catch {
        setProfile(prevProfile);
        setTransactions(prevTransactions);
        showToast('تعذر حفظ العملية في قاعدة البيانات، تحقق من الاتصال.');
        return false;
      }
    }
    return true;
  };

  const handleCompleteAd = async (coinsEarned: number, ticketsEarned: number) => {
    const today = getTodayKey();
    const isNewDay = profile.adsResetDate !== today;
    const nextAdsCount = (isNewDay ? 0 : profile.adsWatchedToday) + 1;
    const nextEarnedToday = (isNewDay ? 0 : profile.coinsEarnedToday) + coinsEarned;

    const nextProfile: UserProfile = {
      ...profile,
      coins: profile.coins + coinsEarned,
      tickets: profile.tickets + ticketsEarned,
      adsWatchedToday: Math.min(100, nextAdsCount),
      adsResetDate: today,
      coinsEarnedToday: nextEarnedToday,
    };

    const ok = await applyActivity(nextProfile, 'activity', {
      type: 'ad',
      title: 'مكافأة إعلان موثق (AdMob)',
      description:
        ticketsEarned > 0
          ? `تمت إضافة +${coinsEarned} عملة وتذكرة سحب بعد التحقق الخادمي.`
          : `تمت إضافة +${coinsEarned} عملة بعد التحقق من مشاهدة الإعلان.`,
      coinsDelta: coinsEarned,
      ticketsDelta: ticketsEarned,
    });
    if (!ok) {
      throw new Error('Failed to persist ad reward');
    }
  };

  const handleClaimDaily = async () => {
    const today = getTodayKey();
    if (profile.lastDailyClaimDate === today) {
      showToast('لقد استلمت مكافأة اليوم بالفعل');
      return;
    }
    const reward = 500;
    const isNewDay = profile.adsResetDate !== today;
    const nextProfile: UserProfile = {
      ...profile,
      coins: profile.coins + reward,
      tickets: profile.tickets + 1,
      streakDays: profile.streakDays + (profile.lastDailyClaimDate ? 1 : 0),
      lastDailyClaimDate: today,
      adsResetDate: today,
      adsWatchedToday: isNewDay ? 0 : profile.adsWatchedToday,
      coinsEarnedToday: (isNewDay ? 0 : profile.coinsEarnedToday) + reward,
    };

    const ok = await applyActivity(nextProfile, 'daily', {
      type: 'daily',
      title: 'المكافأة اليومية',
      description: 'تمت إضافة +500 عملة وتذكرة مجانية لحسابك!',
      coinsDelta: reward,
      ticketsDelta: 1,
    });
    if (ok) {
      showToast('تمت إضافة +500 عملة وتذكرة واحدة!');
    }
  };

  const handleFinishGame = async (params: {
    title: string;
    cost: number;
    won: number;
    isFreeSpin?: boolean;
  }) => {
    const today = getTodayKey();
    if (params.isFreeSpin) {
      setLastFreeSpinDate(today);
      try {
        window.localStorage.setItem(`bemo_free_spin_${profile.uid}`, today);
      } catch {
        // Ignore storage access errors
      }
    }
    const netDelta = params.won - params.cost;
    const isNewDay = profile.adsResetDate !== today;
    const nextProfile: UserProfile = {
      ...profile,
      coins: Math.max(0, profile.coins + netDelta),
      adsResetDate: today,
      adsWatchedToday: isNewDay ? 0 : profile.adsWatchedToday,
      coinsEarnedToday:
        (isNewDay ? 0 : profile.coinsEarnedToday) + (params.won > 0 ? params.won : 0),
    };

    const ok = await applyActivity(nextProfile, 'activity', {
      type: params.won > 0 ? 'game_win' : 'game_loss',
      title: `لعبة: ${params.title}`,
      description:
        params.won > 0
          ? `مبروك! ربحت ${params.won.toLocaleString('en-US')} عملة في ${params.title}.`
          : `انتهت الجولة بتكلفة ${params.cost} عملة — حظاً أوفر!`,
      coinsDelta: netDelta,
      ticketsDelta: 0,
    });
    if (!ok) {
      throw new Error('Failed to persist game result');
    }
  };

  const handleClaimTask = async (task: TaskItem) => {
    if (profile.completedTasks.includes(task.id)) return;
    const today = getTodayKey();
    const isNewDay = profile.adsResetDate !== today;
    const nextProfile: UserProfile = {
      ...profile,
      coins: profile.coins + task.rewardCoins,
      tickets: profile.tickets + task.rewardTickets,
      completedTasks: [...profile.completedTasks, task.id].slice(0, 30),
      adsResetDate: today,
      adsWatchedToday: isNewDay ? 0 : profile.adsWatchedToday,
      coinsEarnedToday: (isNewDay ? 0 : profile.coinsEarnedToday) + task.rewardCoins,
    };

    const ok = await applyActivity(nextProfile, 'task', {
      type: 'task',
      title: `مهمة مكتملة: ${task.title}`,
      description: `ربحت +${task.rewardCoins} عملة و +${task.rewardTickets} تذكرة`,
      coinsDelta: task.rewardCoins,
      ticketsDelta: task.rewardTickets,
    });
    if (ok) {
      showToast(`أكملت "${task.title}" (+${task.rewardCoins} عملة)`);
    }
  };

  const handleShareReferral = async () => {
    const shareText = `انضم إلى تطبيق بيمو للمكافآت والألعاب واربح 1,000 عملة مجانية باستخدام كود الدعوة: ${profile.referralCode}`;
    const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Bemo Rewards — بيمو',
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      showToast(`تم نسخ كود الدعوة (${profile.referralCode}) لمشاركته`);
    } catch {
      showToast(`كود الدعوة الخاص بك: ${profile.referralCode}`);
    }
  };

  const handleClaimReferralCode = async (
    code: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!authReady || !authUser) {
      return {
        success: false,
        message: 'يرجى تسجيل الدخول بحساب Google أولاً لتفعيل كود الدعوة.',
      };
    }
    const res = await claimReferralInFirestore(profile, code);
    if (res.success && res.updatedProfile) {
      setProfile(res.updatedProfile);
      const txs = await fetchTransactions(authUser.uid);
      setTransactions(txs);
      showToast('تم تفعيل الكود وإضافة +1,000 عملة!');
    }
    return { success: res.success, message: res.message };
  };

  const refreshUserHistory = useCallback(async () => {
    if (!auth.currentUser) return;
    setHistoryLoading(true);
    try {
      const current = auth.currentUser;
      const [profRes, redRes, dispRes, txRes] = await Promise.allSettled([
        ensureUserProfile(current),
        fetchUserRedemptions(current.uid),
        fetchUserDisputes(current.uid),
        fetchTransactions(current.uid),
      ]);
      if (profRes.status === 'fulfilled') setProfile(profRes.value);
      if (redRes.status === 'fulfilled') setRedemptions(redRes.value);
      if (dispRes.status === 'fulfilled') setDisputes(dispRes.value);
      if (txRes.status === 'fulfilled') setTransactions(txRes.value);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const handleRedeemReward = async (
    item: RewardCatalogItem,
    destination: string,
    idempotencyKey?: string
  ): Promise<{
    ok: boolean;
    referenceCode?: string;
    alreadyProcessed?: boolean;
    error?: string;
  }> => {
    if (!item.enabled) {
      const msg = 'هذه المكافأة غير مفعّلة حالياً من الإدارة';
      showToast(msg);
      return { ok: false, error: msg };
    }
    if (profile.status === 'suspended') {
      const msg = 'حسابك موقوف حالياً ولا يمكن تنفيذ عمليات جديدة';
      showToast(msg);
      return { ok: false, error: msg };
    }
    if (profile.coins < item.costCoins || profile.tickets < item.costTickets) {
      const msg = 'الرصيد غير كافٍ لإتمام هذا الطلب';
      showToast(msg);
      return { ok: false, error: msg };
    }
    if (!authReady || !authUser) {
      const msg = 'يرجى تسجيل الدخول بحساب Google أولاً لإرسال طلب الاستبدال';
      showToast(msg);
      return { ok: false, error: msg };
    }

    try {
      const res = await submitRedemptionInFirestore(profile, item, destination, idempotencyKey);
      setProfile(res.updatedProfile);
      const [reds, txs, disps] = await Promise.allSettled([
        fetchUserRedemptions(authUser.uid),
        fetchTransactions(authUser.uid),
        fetchUserDisputes(authUser.uid),
      ]);
      if (reds.status === 'fulfilled') setRedemptions(reds.value);
      if (txs.status === 'fulfilled') setTransactions(txs.value);
      if (disps.status === 'fulfilled') setDisputes(disps.value);

      if (res.alreadyProcessed) {
        showToast(`تم تسجيل هذه العملية مسبقاً برقم #${res.referenceCode} دون خصم إضافي`);
      } else {
        showToast(`تم حجز الرصيد وتسجيل العملية #${res.referenceCode} (قيد المعالجة)`);
      }
      return {
        ok: true,
        referenceCode: res.referenceCode,
        alreadyProcessed: res.alreadyProcessed,
      };
    } catch (err) {
      const msg =
        err instanceof BusinessRuleError
          ? err.message
          : typeof navigator !== 'undefined' && !navigator.onLine
          ? 'انقطع الاتصال بالإنترنت. لم يُخصم أي رصيد إضافي، يمكنك إعادة المحاولة بأمان.'
          : 'تعذر إرسال الطلب بسبب خلل مؤقت في الشبكة. يمكنك إعادة المحاولة بأمان دون تكرار الخصم.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const handleFileDispute = async (
    redemption: RedemptionRequest,
    reason: string,
    details: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!authReady || !authUser) {
      const msg = 'يرجى تسجيل الدخول بحساب Google أولاً لتقديم بلاغ.';
      showToast(msg);
      return { ok: false, error: msg };
    }

    try {
      const created = await submitRedemptionDispute({
        profile,
        redemption,
        reason,
        details,
      });
      setDisputes((prev) => [created, ...prev.filter((d) => d.id !== created.id)]);
      const [dispRes, txRes] = await Promise.allSettled([
        fetchUserDisputes(authUser.uid),
        fetchTransactions(authUser.uid),
      ]);
      if (dispRes.status === 'fulfilled') setDisputes(dispRes.value);
      if (txRes.status === 'fulfilled') setTransactions(txRes.value);
      showToast(`تم فتح البلاغ للعملية #${redemption.referenceCode} وإرساله للإدارة`);
      return { ok: true };
    } catch (err) {
      const msg =
        err instanceof BusinessRuleError
          ? err.message
          : 'تعذر إرسال البلاغ حالياً. تحقق من الاتصال وحاول مجدداً.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const handleMarkRead = async (txId: string) => {
    setTransactions((prev) => prev.map((t) => (t.id === txId ? { ...t, read: true } : t)));
    if (authReady && authUser) {
      await markTransactionRead(authUser.uid, txId);
    }
  };

  const handleNavigateTab = (
    tab: ActiveTab,
    subSection?: 'leaderboard' | 'rewards' | 'referrals'
  ) => {
    setActiveTab(tab);
    if (subSection) setFamilySubTab(subSection);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const unreadCount = transactions.filter((t) => !t.read).length;
  const canFreeSpin = lastFreeSpinDate !== getTodayKey();

  return (
    <div dir="rtl" className="min-h-screen bg-[#F5F7FB] text-slate-900 pb-24 md:pb-12">
      <OfflineIndicator />

      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-slate-900 text-white px-5 py-3 text-xs md:text-sm font-bold shadow-xl">
          {toast}
        </div>
      )}

      {/* Desktop Top Bar (Strict 3-Zone Contract) */}
      <header className="hidden md:flex items-center justify-between gap-8 max-w-6xl mx-auto px-6 py-4">
        <button
          onClick={() => handleNavigateTab('home')}
          className="flex items-center gap-2.5 text-xl font-display font-extrabold text-[#15124A] whitespace-nowrap shrink-0"
        >
          <img
            src={appLogo}
            alt="Bemo"
            className="w-8 h-8 rounded-lg"
            referrerPolicy="no-referrer"
          />
          <span>bemo</span>
        </button>

        <nav className="flex items-center gap-6 text-sm font-semibold text-slate-600">
          <button
            onClick={() => handleNavigateTab('home')}
            className={`py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
              activeTab === 'home'
                ? 'text-blue-600 border-blue-600'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            الرئيسية
          </button>
          <button
            onClick={() => handleNavigateTab('games')}
            className={`py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
              activeTab === 'games'
                ? 'text-blue-600 border-blue-600'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            الألعاب
          </button>
          <button
            onClick={() => handleNavigateTab('family', 'rewards')}
            className={`py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
              activeTab === 'family'
                ? 'text-blue-600 border-blue-600'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            المكافآت
          </button>
          <button
            onClick={() => handleNavigateTab('messages')}
            className={`py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
              activeTab === 'messages'
                ? 'text-blue-600 border-blue-600'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            الرسائل{unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
          <button
            onClick={() => handleNavigateTab(isAdmin ? 'admin' : 'profile')}
            className={`py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
              activeTab === 'profile' || activeTab === 'admin'
                ? 'text-blue-600 border-blue-600'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            {isAdmin ? 'الإدارة' : 'حسابي'}
          </button>
        </nav>

        <div className="shrink-0">
          <button
            onClick={() => (authUser ? handleNavigateTab('profile') : handleSignIn())}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors whitespace-nowrap shrink-0"
          >
            {authUser ? 'حسابي' : 'تسجيل الدخول'}
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto md:px-6">
        {activeTab === 'home' && (
          <HomeView
            profile={profile}
            unreadCount={unreadCount}
            onNavigateTab={handleNavigateTab}
            onOpenWatchAds={() => setWatchAdsOpen(true)}
            onOpenTasks={() => setTasksOpen(true)}
            onOpenGame={(g) => setActiveGame(g)}
            onClaimDaily={handleClaimDaily}
            onShareReferral={handleShareReferral}
          />
        )}

        {activeTab === 'games' && (
          <GamesView
            coins={profile.coins}
            canFreeSpin={canFreeSpin}
            onSelectGame={(g) => setActiveGame(g)}
          />
        )}

        {activeTab === 'family' && (
          <FamilyRewardsView
            profile={profile}
            isAuthenticated={Boolean(authUser)}
            initialSubTab={familySubTab}
            rewardsCatalog={rewardsCatalog}
            leaderboard={leaderboard}
            leaderboardLoading={leaderboardLoading}
            redemptions={redemptions}
            disputes={disputes}
            historyLoading={historyLoading}
            onRefreshLeaderboard={loadLeaderboardData}
            onRefreshHistory={refreshUserHistory}
            onShareReferral={handleShareReferral}
            onClaimReferralCode={handleClaimReferralCode}
            onRedeemReward={handleRedeemReward}
            onFileDispute={handleFileDispute}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesView transactions={transactions} onMarkRead={handleMarkRead} />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={profile}
            isAuthenticated={Boolean(authUser)}
            isAdmin={isAdmin}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onShareReferral={handleShareReferral}
            onOpenPlayStoreGuide={() => setPlayStoreGuideOpen(true)}
            onOpenAdPrivacyOptions={handleOpenAdPrivacyOptions}
            onOpenAdmin={() => handleNavigateTab('admin')}
          />
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminDashboardView
            onCatalogUpdated={setRewardsCatalog}
            onShowToast={showToast}
            onOpenAndroidGuide={() => setPlayStoreGuideOpen(true)}
          />
        )}
      </main>

      {/* Mobile Fixed Dark Navy Bottom Bar */}
      <nav
        aria-label="التنقل السفلي"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0F172A] text-slate-400 border-t border-white/10 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 px-2">
          <button
            onClick={() => handleNavigateTab('home')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'home' ? 'text-blue-400' : 'hover:text-white'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-semibold whitespace-nowrap">الرئيسية</span>
          </button>

          <button
            onClick={() => handleNavigateTab('family', 'rewards')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'family' ? 'text-blue-400' : 'hover:text-white'
            }`}
          >
            <Users className="w-5 h-5" />
            <span className="text-[10px] font-semibold whitespace-nowrap">العائلة</span>
          </button>

          <div className="flex items-center justify-center">
            <button
              onClick={() => handleNavigateTab('games')}
              aria-label="منطقة الألعاب"
              className={`-mt-6 w-14 h-14 rounded-full text-white shadow-lg shadow-blue-600/30 flex items-center justify-center transition-all active:scale-95 ${
                activeTab === 'games'
                  ? 'bg-blue-500 ring-4 ring-blue-400/30'
                  : 'bg-[#3B82F6] hover:bg-blue-500'
              }`}
            >
              <Play className="w-6 h-6 fill-current" />
            </button>
          </div>

          <button
            onClick={() => handleNavigateTab('messages')}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'messages' ? 'text-blue-400' : 'hover:text-white'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            <span className="text-[10px] font-semibold whitespace-nowrap">الرسائل</span>
            {unreadCount > 0 && (
              <span className="absolute top-1.5 left-4 min-w-[16px] h-4 px-1 rounded-full bg-blue-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            onClick={() => handleNavigateTab('profile')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'profile' || activeTab === 'admin' ? 'text-blue-400' : 'hover:text-white'
            }`}
          >
            <UserIcon className="w-5 h-5" />
            <span className="text-[10px] font-semibold whitespace-nowrap">حسابي</span>
          </button>
        </div>
      </nav>

      <WatchAdsModal
        isOpen={watchAdsOpen}
        adsWatchedToday={profile.adsWatchedToday}
        isAdmin={isAdmin}
        onClose={() => setWatchAdsOpen(false)}
        onOpenAdmin={() => handleNavigateTab('admin')}
        onCompleteAd={handleCompleteAd}
      />

      {activeGame && (
        <MiniGameModal
          key={activeGame}
          game={activeGame}
          coins={profile.coins}
          canFreeSpin={canFreeSpin}
          onClose={() => setActiveGame(null)}
          onSyncFreeSpin={(available) => setLastFreeSpinDate(available ? '' : getTodayKey())}
          onFinishGame={handleFinishGame}
        />
      )}

      <TasksModal
        isOpen={tasksOpen}
        completedTasks={profile.completedTasks}
        onClose={() => setTasksOpen(false)}
        onClaimTask={handleClaimTask}
      />

      <PlayStoreGuideModal
        isOpen={playStoreGuideOpen}
        onClose={() => setPlayStoreGuideOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BemoApp />
    </ErrorBoundary>
  );
}
