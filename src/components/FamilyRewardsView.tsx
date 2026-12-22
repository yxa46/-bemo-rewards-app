import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Flag,
  Gift,
  Lock,
  RefreshCw,
  RotateCcw,
  Share2,
  Ticket,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { createIdempotencyKey } from '../services/bemoService';
import {
  LeaderboardEntry,
  RedemptionDispute,
  RedemptionRequest,
  RewardCatalogItem,
  UserProfile,
} from '../types';

const DISPUTE_REASONS = [
  'لم تصل المكافأة للمستلم رغم خصم النقاط',
  'تأخير غير معتاد في معالجة العملية',
  'مشكلة في معرّف المستلم أو بيانات التحويل',
  'سبب آخر متعلق بالعملية',
];

interface FamilyRewardsViewProps {
  profile: UserProfile;
  isAuthenticated: boolean;
  initialSubTab: 'leaderboard' | 'rewards' | 'referrals';
  rewardsCatalog: RewardCatalogItem[];
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  redemptions: RedemptionRequest[];
  disputes: RedemptionDispute[];
  historyLoading: boolean;
  onRefreshLeaderboard: () => Promise<void>;
  onRefreshHistory: () => Promise<void>;
  onShareReferral: () => Promise<void>;
  onClaimReferralCode: (code: string) => Promise<{ success: boolean; message: string }>;
  onRedeemReward: (
    item: RewardCatalogItem,
    destination: string,
    idempotencyKey?: string
  ) => Promise<{
    ok: boolean;
    referenceCode?: string;
    alreadyProcessed?: boolean;
    error?: string;
  }>;
  onFileDispute: (
    redemption: RedemptionRequest,
    reason: string,
    details: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSignIn: () => Promise<void>;
}

export const FamilyRewardsView: React.FC<FamilyRewardsViewProps> = ({
  profile,
  isAuthenticated,
  initialSubTab,
  rewardsCatalog,
  leaderboard,
  leaderboardLoading,
  redemptions,
  disputes,
  historyLoading,
  onRefreshLeaderboard,
  onRefreshHistory,
  onShareReferral,
  onClaimReferralCode,
  onRedeemReward,
  onFileDispute,
  onSignIn,
}) => {
  const [subTab, setSubTab] = useState<'leaderboard' | 'rewards' | 'referrals'>(initialSubTab);
  const [friendCode, setFriendCode] = useState('');
  const [referralFeedback, setReferralFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [claimingCode, setClaimingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedRefId, setCopiedRefId] = useState<string | null>(null);

  const [selectedReward, setSelectedReward] = useState<RewardCatalogItem | null>(null);
  const [destinationInput, setDestinationInput] = useState('');
  const [redeemIdempotencyKey, setRedeemIdempotencyKey] = useState('');
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [submittingRedeem, setSubmittingRedeem] = useState(false);

  const [disputeTarget, setDisputeTarget] = useState<RedemptionRequest | null>(null);
  const [disputeReason, setDisputeReason] = useState(DISPUTE_REASONS[0]);
  const [disputeDetails, setDisputeDetails] = useState('');
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const [submittingDispute, setSubmittingDispute] = useState(false);

  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(profile.referralCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyRef = async (id: string, refCode: string) => {
    try {
      await navigator.clipboard.writeText(refCode);
      setCopiedRefId(id);
      window.setTimeout(() => setCopiedRefId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleActivateFriendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendCode.trim() || claimingCode) return;
    setClaimingCode(true);
    setReferralFeedback(null);
    try {
      const res = await onClaimReferralCode(friendCode);
      setReferralFeedback({ ok: res.success, text: res.message });
      if (res.success) setFriendCode('');
    } finally {
      setClaimingCode(false);
    }
  };

  const handleOpenRedeemModal = (item: RewardCatalogItem) => {
    setSelectedReward(item);
    setRedeemIdempotencyKey(createIdempotencyKey());
    setRedeemError(null);
    setDestinationInput(profile.email === 'guest@bemo.app' ? '' : profile.email);
  };

  const handleCloseRedeemModal = () => {
    if (submittingRedeem) return;
    setSelectedReward(null);
    setDestinationInput('');
    setRedeemIdempotencyKey('');
    setRedeemError(null);
  };

  const handleConfirmRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReward || submittingRedeem) return;
    setSubmittingRedeem(true);
    setRedeemError(null);
    try {
      const res = await onRedeemReward(
        selectedReward,
        destinationInput || profile.email,
        redeemIdempotencyKey
      );
      if (res.ok) {
        setSelectedReward(null);
        setDestinationInput('');
        setRedeemIdempotencyKey('');
        setRedeemError(null);
      } else {
        // Keep the same redeemIdempotencyKey so a retry never double-charges coins
        setRedeemError(res.error || 'تعذر إرسال الطلب. يمكنك إعادة المحاولة بأمان.');
      }
    } finally {
      setSubmittingRedeem(false);
    }
  };

  const handleOpenDisputeModal = (r: RedemptionRequest) => {
    setDisputeTarget(r);
    setDisputeReason(DISPUTE_REASONS[0]);
    setDisputeDetails('');
    setDisputeError(null);
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTarget || submittingDispute) return;
    setSubmittingDispute(true);
    setDisputeError(null);
    try {
      const res = await onFileDispute(disputeTarget, disputeReason, disputeDetails);
      if (res.ok) {
        setDisputeTarget(null);
        setDisputeDetails('');
        setDisputeError(null);
      } else {
        setDisputeError(res.error || 'تعذر إرسال البلاغ، حاول مجدداً.');
      }
    } finally {
      setSubmittingDispute(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <section className="bg-gradient-to-l from-[#1D4ED8] to-[#2563EB] text-white rounded-b-[32px] md:rounded-3xl p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl md:text-3xl font-extrabold">العائلة والمكافآت</h1>
            <p className="text-xs md:text-sm text-blue-100">
              استبدل عملاتك بأمان، تابع حالة كل عملية، وشارك كودك مع أصدقائك
            </p>
          </div>
          <div className="flex items-center gap-4 text-sm font-bold tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-amber-300" />
              {profile.coins.toLocaleString('en-US')} عملة
            </span>
            <span className="text-white/40">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Ticket className="w-4 h-4 text-pink-200" />
              {profile.tickets} تذكرة
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-1 bg-black/20 rounded-2xl max-w-lg">
          <button
            onClick={() => setSubTab('rewards')}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              subTab === 'rewards'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-blue-100 hover:text-white'
            }`}
          >
            المكافآت والمسابقات
          </button>
          <button
            onClick={() => setSubTab('leaderboard')}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              subTab === 'leaderboard'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-blue-100 hover:text-white'
            }`}
          >
            المتصدرون
          </button>
          <button
            onClick={() => setSubTab('referrals')}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              subTab === 'referrals'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-blue-100 hover:text-white'
            }`}
          >
            دعوة الأصدقاء
          </button>
        </div>
      </section>

      <div className="px-4 md:px-0 space-y-6">
        {subTab === 'rewards' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4 text-xs text-slate-700 leading-relaxed space-y-1">
              <p>
                تخضع الجوائز الخارجية (مثل التحويلات النقدية أو بطاقات الشحن) للتفعيل الإداري بعد تأمين التمويل واستيفاء سياسات Google Play. المكافآت الرقمية والمسابقات متاحة فوراً بالنقاط الافتراضية.
              </p>
              <p className="font-semibold text-slate-800">
                حماية النقاط: كل عملية تُسجّل برقم مرجعي فريد بحالة «قيد المعالجة»، وإذا تعذّر التسليم تُعاد النقاط تلقائياً إلى رصيدك.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rewardsCatalog.map((item) => {
                const enoughCoins = profile.coins >= item.costCoins;
                const enoughTickets = profile.tickets >= item.costTickets;
                const canAfford = item.enabled && enoughCoins && enoughTickets;

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-5 shadow-sm border flex flex-col justify-between gap-4 ${
                      item.enabled
                        ? 'bg-white border-slate-100'
                        : 'bg-slate-50 border-slate-200 opacity-85'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-base font-extrabold text-slate-900">
                          {item.title}
                        </h3>
                        <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                          {item.noteText}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{item.subtitle}</p>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800 tabular-nums">
                        {item.costCoins > 0 && (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <Coins className="w-4 h-4" />
                            {item.costCoins.toLocaleString('en-US')} عملة
                          </span>
                        )}
                        {item.costCoins > 0 && item.costTickets > 0 && (
                          <span className="text-slate-300">+</span>
                        )}
                        {item.costTickets > 0 && (
                          <span className="inline-flex items-center gap-1 text-blue-700">
                            <Ticket className="w-4 h-4" />
                            {item.costTickets} تذاكر
                          </span>
                        )}
                      </div>

                      <button
                        onClick={() => handleOpenRedeemModal(item)}
                        disabled={!canAfford}
                        className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold transition-colors whitespace-nowrap inline-flex items-center gap-1.5"
                      >
                        {!item.enabled ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>غير مفعل حالياً</span>
                          </>
                        ) : canAfford ? (
                          item.type === 'contest' ? 'دخول المسابقة' : 'استبدال الآن'
                        ) : (
                          'رصيد غير كافٍ'
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {(isAuthenticated || redemptions.length > 0) && (
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-extrabold text-slate-900">
                      سجل العمليات وطلبات الاستبدال
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      تابع حالة طلباتك وأبلغ عن أي مشكلة في التسليم لحفظ حقك
                    </p>
                  </div>
                  {isAuthenticated && (
                    <button
                      onClick={onRefreshHistory}
                      disabled={historyLoading}
                      className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
                      <span>تحديث</span>
                    </button>
                  )}
                </div>

                {redemptions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    لا توجد عمليات استبدال مسجلة حتى الآن.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {redemptions.map((r) => {
                      const isRefunded =
                        Boolean(r.refunded) || r.status === 'failed' || r.status === 'rejected';
                      const isCompleted = !isRefunded && r.status === 'completed';
                      const linkedDispute = disputes.find((d) => d.redemptionId === r.id);

                      return (
                        <div
                          key={r.id}
                          className="rounded-2xl border border-slate-200 p-4 space-y-3 text-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-bold text-sm text-slate-900">{r.rewardTitle}</p>
                                <button
                                  type="button"
                                  onClick={() => handleCopyRef(r.id, r.referenceCode)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono text-[11px]"
                                  dir="ltr"
                                  title="نسخ رقم العملية"
                                >
                                  <span>#{r.referenceCode}</span>
                                  {copiedRefId === r.id ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                              <p className="text-slate-600">المستلم / الوجهة: {r.destination}</p>
                              <p className="text-slate-500 tabular-nums">
                                {r.costCoins > 0
                                  ? `${r.costCoins.toLocaleString('en-US')} عملة`
                                  : ''}
                                {r.costCoins > 0 && r.costTickets > 0 ? ' + ' : ''}
                                {r.costTickets > 0 ? `${r.costTickets} تذاكر` : ''}
                                {' · '}
                                {new Date(r.createdAtMs).toLocaleString('ar-EG')}
                              </p>
                            </div>

                            <div className="text-left space-y-1">
                              {isRefunded ? (
                                <span className="inline-flex items-center gap-1 font-bold text-rose-700">
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>فاشل — تم استرداد النقاط</span>
                                </span>
                              ) : isCompleted ? (
                                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>ناجح (تم التسليم)</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>قيد المعالجة</span>
                                </span>
                              )}
                            </div>
                          </div>

                          {r.adminNote && (
                            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-slate-700">
                              <span className="font-bold">ملاحظة الإدارة: </span>
                              <span>{r.adminNote}</span>
                            </div>
                          )}

                          {linkedDispute ? (
                            <div
                              className={`rounded-xl border px-3 py-2.5 flex items-start gap-2 ${
                                linkedDispute.status === 'resolved_refunded'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                  : linkedDispute.status === 'rejected'
                                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                                  : linkedDispute.status === 'resolved_delivered'
                                  ? 'bg-blue-50 border-blue-200 text-blue-900'
                                  : 'bg-amber-50 border-amber-200 text-amber-900'
                              }`}
                            >
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <div className="space-y-0.5">
                                <p className="font-bold">
                                  {linkedDispute.status === 'open'
                                    ? 'بلاغ مفتوح قيد مراجعة الإدارة'
                                    : linkedDispute.status === 'resolved_refunded'
                                    ? 'تم حل البلاغ: فشل التسليم وتم إرجاع النقاط'
                                    : linkedDispute.status === 'resolved_delivered'
                                    ? 'تم حل البلاغ: تأكيد وصول المكافأة'
                                    : 'تم إغلاق البلاغ: مرفوض بعد المراجعة'}
                                </p>
                                <p>السبب المسجّل: {linkedDispute.reason}</p>
                                {linkedDispute.adminNote && (
                                  <p>قرار الإدارة: {linkedDispute.adminNote}</p>
                                )}
                              </div>
                            </div>
                          ) : (
                            !isRefunded && (
                              <div className="flex justify-end pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenDisputeModal(r)}
                                  className="min-h-[40px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold inline-flex items-center gap-1.5 transition-colors"
                                >
                                  <Flag className="w-3.5 h-3.5" />
                                  <span>الإبلاغ عن مشكلة</span>
                                </button>
                              </div>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {subTab === 'leaderboard' && (
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  قائمة المتصدرين
                </h2>
              </div>
              {isAuthenticated && (
                <button
                  onClick={onRefreshLeaderboard}
                  disabled={leaderboardLoading}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${leaderboardLoading ? 'animate-spin' : ''}`} />
                  <span>تحديث</span>
                </button>
              )}
            </div>

            {!isAuthenticated ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-800">
                  سجّل دخولك بحساب جوجل للمنافسة في قائمة المتصدرين الحقيقية
                </p>
                <button
                  onClick={onSignIn}
                  className="min-h-[44px] px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors"
                >
                  تسجيل الدخول بحساب Google
                </button>
              </div>
            ) : leaderboard.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                {leaderboardLoading ? 'جاري تحميل المتصدرين...' : 'لا توجد بيانات بعد — كن أول المتصدرين!'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {leaderboard.map((entry, idx) => {
                  const isMe = entry.uid === profile.uid;
                  return (
                    <div
                      key={entry.uid}
                      className={`py-3.5 px-3 rounded-xl flex items-center justify-between gap-3 ${
                        isMe ? 'bg-blue-50/70' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-full font-extrabold text-xs flex items-center justify-center tabular-nums ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                              ? 'bg-slate-300 text-slate-900'
                              : idx === 2
                              ? 'bg-amber-700 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {idx + 1}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {entry.displayName} {isMe ? '(أنت)' : ''}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            المستوى {entry.vipLevel} · {entry.referralsCount} إحالة
                          </p>
                        </div>
                      </div>
                      <div className="text-sm font-extrabold text-amber-700 tabular-nums">
                        {entry.coins.toLocaleString('en-US')} عملة
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {subTab === 'referrals' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-4 text-center">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Gift className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-extrabold text-slate-900">كود الدعوة الخاص بك</h3>
                <p className="text-xs text-slate-500">
                  أرسل كودك لأصدقائك واكسب 1,000 عملة عن كل صديق يسجل
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3">
                <span className="font-mono text-xl font-extrabold tracking-wider text-blue-700" dir="ltr">
                  {profile.referralCode}
                </span>
                <button
                  onClick={handleCopyCode}
                  aria-label="نسخ كود الدعوة"
                  className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 hover:bg-slate-200 flex items-center justify-center"
                >
                  {copiedCode ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <button
                onClick={onShareReferral}
                className="w-full min-h-[48px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Share2 className="w-4 h-4" />
                <span>شارك كود الدعوة</span>
              </button>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-4">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-600" />
                <h3 className="font-display text-lg font-extrabold text-slate-900">هل لديك كود صديق؟</h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                أدخل كود الدعوة الذي وصلك من صديقك لتحصل فوراً على 1,000 عملة هدية ترحيبية (متاح مرة واحدة لكل حساب).
              </p>

              {profile.referredBy ? (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs font-bold text-emerald-800">
                  تم تفعيل كود الدعوة ({profile.referredBy}) على حسابك بنجاح.
                </div>
              ) : (
                <form onSubmit={handleActivateFriendCode} className="space-y-3">
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={20}
                    value={friendCode}
                    onChange={(e) => setFriendCode(e.target.value.toUpperCase())}
                    placeholder="أدخل الكود هنا مثل PPHH69726"
                    className="w-full min-h-[46px] rounded-xl border border-slate-200 px-4 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={claimingCode || friendCode.trim().length < 4}
                    className="w-full min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-bold transition-colors"
                  >
                    {claimingCode ? 'جاري التحقق...' : 'تفعيل الكود (+1,000 عملة)'}
                  </button>
                </form>
              )}

              {referralFeedback && (
                <div
                  className={`rounded-xl p-3 text-xs font-semibold ${
                    referralFeedback.ok
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-rose-50 text-rose-800'
                  }`}
                >
                  {referralFeedback.text}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {selectedReward && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={handleCloseRedeemModal}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                تأكيد: {selectedReward.title}
              </h3>
              <button
                onClick={handleCloseRedeemModal}
                aria-label="إغلاق"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmRedeem} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  {selectedReward.type === 'contest' || selectedReward.type === 'digital'
                    ? 'معرّف المستلم / الحساب داخل التطبيق أو اللعبة'
                    : 'بيانات استلام المكافأة (البريد الإلكتروني أو رقم الحساب)'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={destinationInput}
                  onChange={(e) => setDestinationInput(e.target.value)}
                  placeholder="مثال: ID اللاعب أو example@email.com"
                  className="w-full min-h-[46px] rounded-xl border border-slate-200 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 tabular-nums space-y-1">
                <div className="flex items-center justify-between">
                  <span>المبلغ المحجوز مؤقتاً لحين التسليم:</span>
                  <span className="font-bold text-slate-900">
                    {selectedReward.costCoins > 0 ? `${selectedReward.costCoins.toLocaleString('en-US')} عملة` : ''}
                    {selectedReward.costCoins > 0 && selectedReward.costTickets > 0 ? ' + ' : ''}
                    {selectedReward.costTickets > 0 ? `${selectedReward.costTickets} تذاكر` : ''}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  تبدأ العملية برقم مرجعي خاص بحالة «قيد المعالجة»، وتُسترد النقاط تلقائياً إذا فشل التسليم.
                </p>
              </div>

              {redeemError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-800">
                  {redeemError}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingRedeem}
                className="w-full min-h-[48px] rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-sm font-bold transition-colors"
              >
                {submittingRedeem
                  ? 'جاري التنفيذ الآمن...'
                  : redeemError
                  ? 'إعادة المحاولة بأمان (دون تكرار الخصم)'
                  : 'تأكيد الطلب الآن'}
              </button>
            </form>
          </div>
        </div>
      )}

      {disputeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => !submittingDispute && setDisputeTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flag className="w-5 h-5 text-rose-600" />
                <h3 className="font-display text-lg font-bold text-slate-900">
                  الإبلاغ عن مشكلة في العملية
                </h3>
              </div>
              <button
                onClick={() => !submittingDispute && setDisputeTarget(null)}
                aria-label="إغلاق"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <p className="font-bold text-slate-900">{disputeTarget.rewardTitle}</p>
              <p className="text-slate-600">
                رقم العملية: <span className="font-mono font-bold" dir="ltr">#{disputeTarget.referenceCode}</span>
              </p>
              <p className="text-slate-600">المستلم: {disputeTarget.destination}</p>
            </div>

            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 leading-relaxed">
              تقديم الشكوى يفتح تذكرة تحقق رسمية للإدارة. لا تُعاد النقاط بمجرد تقديم البلاغ، بل يتم استردادها تلقائياً فور تأكد الإدارة من فشل وصول المكافأة.
            </div>

            <form onSubmit={handleSubmitDispute} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">سبب المشكلة</label>
                <select
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-200 px-3 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {DISPUTE_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  تفاصيل إضافية (اختياري)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={disputeDetails}
                  onChange={(e) => setDisputeDetails(e.target.value)}
                  placeholder="اذكر أي تفاصيل تساعد الإدارة على التحقق (مثل: لم يصل الرصيد لحساب الصديق...)"
                  className="w-full rounded-xl border border-slate-200 p-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {disputeError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-800">
                  {disputeError}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingDispute}
                className="w-full min-h-[48px] rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white text-sm font-bold transition-colors"
              >
                {submittingDispute ? 'جاري إرسال البلاغ...' : 'إرسال البلاغ للمراجعة'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

