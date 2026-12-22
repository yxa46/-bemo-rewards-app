import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Play,
  ShieldCheck,
  Smartphone,
  Ticket,
  X,
} from 'lucide-react';
import { auth } from '../../firebase';
import {
  GOOGLE_TEST_ADMOB_APP_ID,
  GOOGLE_TEST_REWARDED_AD_UNIT_ID,
  isNativeAndroidPlatform,
  showTestRewardedAd,
} from '../../services/admobService';
import { AdProviderStatus } from '../../types';

interface WatchAdsModalProps {
  isOpen: boolean;
  adsWatchedToday: number;
  isAdmin: boolean;
  onClose: () => void;
  onOpenAdmin: () => void;
  onCompleteAd: (coinsEarned: number, ticketsEarned: number) => Promise<void>;
}

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export const WatchAdsModal: React.FC<WatchAdsModalProps> = ({
  isOpen,
  adsWatchedToday,
  isAdmin,
  onClose,
  onOpenAdmin,
  onCompleteAd,
}) => {
  const [adStatus, setAdStatus] = useState<AdProviderStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [phase, setPhase] = useState<'ready' | 'watching' | 'verifying' | 'claimed' | 'error'>('ready');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const isNativeAndroid = isNativeAndroidPlatform();

  useEffect(() => {
    if (!isOpen) {
      setPhase('ready');
      setStatusMsg('');
      setErrorMsg('');
      return;
    }

    let cancelled = false;
    setLoadingStatus(true);
    fetch('/api/ads/status')
      .then((r) => r.json())
      .then((data: AdProviderStatus) => {
        if (!cancelled) setAdStatus(data);
      })
      .catch(() => {
        if (!cancelled) {
          setAdStatus({
            configured: false,
            appIdConfigured: false,
            unitIdConfigured: false,
            ssvEnabled: false,
            provider: 'unconfigured',
            testMode: true,
            testAppId: GOOGLE_TEST_ADMOB_APP_ID,
            testRewardedUnitId: GOOGLE_TEST_REWARDED_AD_UNIT_ID,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingStatus(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const limitReached = adsWatchedToday >= 100;

  const verifyWithServerSSV = async (
    token: string,
    sessionId: string
  ): Promise<{ verified: boolean; coinsEarned: number; message?: string }> => {
    // Allow brief propagation window for Google's SSV callback to arrive at /api/admob/ssv
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const resp = await fetch('/api/ads/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ sessionId }),
      });
      const body = await resp.json().catch(() => ({}));
      if (resp.ok && body.verified) {
        return {
          verified: true,
          coinsEarned: Number(body.coinsEarned) || 50,
        };
      }
      if (resp.status !== 403 || attempt === 3) {
        return {
          verified: false,
          coinsEarned: 0,
          message: body.message || 'لم يصل تأكيد مكافأة الإعلان من Google SSV.',
        };
      }
      await sleep(1000);
    }

    return {
      verified: false,
      coinsEarned: 0,
      message: 'تعذر التحقق من تأكيد SSV من الخادم.',
    };
  };

  const handlePlayNativeRewardedAd = async () => {
    if (limitReached || !isNativeAndroid) return;

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setPhase('error');
      setErrorMsg('يرجى تسجيل الدخول بحساب Google أولاً لمشاهدة الإعلانات المكافأة.');
      return;
    }

    const token = await currentUser.getIdToken();
    let sessionId: string | undefined;

    if (adStatus?.configured) {
      try {
        const resp = await fetch('/api/ads/session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        const body = await resp.json().catch(() => ({}));
        if (!resp.ok || !body.sessionId) {
          setPhase('error');
          setErrorMsg(body.message || 'تعذر فتح جلسة التحقق من الإعلان على الخادم.');
          return;
        }
        sessionId = body.sessionId as string;
      } catch {
        setPhase('error');
        setErrorMsg('تعذر الاتصال بخادم التحقق من الإعلانات.');
        return;
      }
    }

    setPhase('watching');
    setStatusMsg('جاري فحص موافقة الخصوصية (Google UMP) وتحميل الإعلان الاختباري...');
    setErrorMsg('');

    const outcome = await showTestRewardedAd({
      uid: currentUser.uid,
      sessionId,
    });

    if (outcome.status === 'dismissed_early') {
      // Strict policy: never award points if the user closed the ad before completion
      setPhase('error');
      setErrorMsg('تم إغلاق الإعلان قبل اكتماله، لذلك لم يتم منح أي نقاط.');
      return;
    }

    if (outcome.status === 'failed') {
      // Strict policy: never award points if loading or showing failed
      setPhase('error');
      setErrorMsg(outcome.message || 'تعذر تحميل أو عرض الإعلان. لم يتم منح أي نقاط.');
      return;
    }

    // Ad completed and SDK fired Rewarded — now strictly enforce server SSV confirmation
    if (!adStatus?.configured || !sessionId) {
      setPhase('error');
      setErrorMsg(
        'تم عرض إعلان الاختبار الرسمي من Google بنجاح، ولم تُمنح نقاط لأن التحقق الخادمي (SSV) غير مفعّل بعد بالمعرّفات الحقيقية.'
      );
      return;
    }

    setPhase('verifying');
    setStatusMsg('جاري انتظار تأكيد Google SSV من الخادم قبل إضافة الرصيد...');

    try {
      const verifyResult = await verifyWithServerSSV(token, sessionId);
      if (!verifyResult.verified) {
        setPhase('error');
        setErrorMsg(
          verifyResult.message ||
            'لم يصل تأكيد Google SSV بعد، ولحماية الرصيد لم يتم منح أي نقاط.'
        );
        return;
      }

      const earnedTicket = (adsWatchedToday + 1) % 3 === 0 ? 1 : 0;
      await onCompleteAd(verifyResult.coinsEarned, earnedTicket);
      setPhase('claimed');
    } catch {
      setPhase('error');
      setErrorMsg('تعذر التحقق من مكافأة الإعلان مع الخادم. لم يتم منح أي نقاط.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold text-slate-900">الإعلانات المكافأة (Google AdMob)</h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              تقدم اليوم: {adsWatchedToday} / 100 إعلان
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loadingStatus ? (
          <div className="rounded-2xl bg-slate-900 text-white p-8 text-center text-sm">
            جاري التحقق من حالة Google AdMob SSV...
          </div>
        ) : !isNativeAndroid ? (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 space-y-3 text-slate-800">
            <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
              <Smartphone className="w-5 h-5 shrink-0" />
              <span>الإعلانات المكافأة جاهزة في نسخة Android (وضع الاختبار)</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              تعمل إضافة Google AdMob وموافقة الخصوصية الأوروبية (UMP) داخل تطبيق Android عبر Capacitor، بينما لا يمنح التطبيق أي نقاط في متصفح الويب دون تأكيد Google SSV الفعلي.
            </p>
            <div className="text-[11px] font-mono text-slate-700 space-y-1 bg-white rounded-xl p-3 border border-amber-100" dir="ltr">
              <div>Test App ID: {adStatus?.testAppId || GOOGLE_TEST_ADMOB_APP_ID}</div>
              <div>Test Rewarded ID: {adStatus?.testRewardedUnitId || GOOGLE_TEST_REWARDED_AD_UNIT_ID}</div>
              <div>
                SSV Server:{' '}
                {adStatus?.configured
                  ? 'Configured'
                  : 'Waiting for production AdMob keys + SSV'}
              </div>
            </div>
            {isAdmin && (
              <button
                onClick={() => {
                  onClose();
                  onOpenAdmin();
                }}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
              >
                فتح لوحة الإدارة لمراجعة الإعدادات
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 p-6 text-white text-center space-y-4">
            {phase === 'ready' && (
              <>
                <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                  <Play className="w-7 h-7 fill-current" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-base font-bold">إعلان فيديو بمكافأة (وضع الاختبار الرسمي)</p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    يتم التحقق من موافقة الخصوصية (Google UMP) أولاً، ولا تُمنح النقاط (+50 عملة) إلا بعد إكمال الإعلان وتأكيد الخادم (SSV).
                  </p>
                </div>
                {!adStatus?.configured && (
                  <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 p-3 text-[11px] text-amber-200 flex items-start gap-2 text-right">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      وضع اختبار SDK: سيُعرض إعلان الاختبار الرسمي من Google للتحقق التقني فقط دون منح نقاط لحين ربط SSV.
                    </span>
                  </div>
                )}
                <button
                  onClick={handlePlayNativeRewardedAd}
                  disabled={limitReached}
                  className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-slate-950 font-bold text-sm transition-colors"
                >
                  {limitReached ? 'وصلت للحد اليومي (100/100)' : 'تشغيل الإعلان الاختباري المكافئ'}
                </button>
              </>
            )}

            {(phase === 'watching' || phase === 'verifying') && (
              <div className="py-4 space-y-3">
                <div className="mx-auto w-12 h-12 rounded-full border-4 border-amber-400/30 border-t-amber-400 animate-spin" />
                <p className="text-sm font-semibold text-amber-200">{statusMsg}</p>
              </div>
            )}

            {phase === 'claimed' && (
              <>
                <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-bold text-emerald-300">تم تأكيد المكافأة من Google SSV!</p>
                  <div className="flex items-center justify-center gap-4 text-sm font-semibold text-amber-300 tabular-nums pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Coins className="w-4 h-4" /> +50 عملة
                    </span>
                    {adsWatchedToday % 3 === 0 && (
                      <span className="inline-flex items-center gap-1 text-sky-300">
                        <Ticket className="w-4 h-4" /> +1 تذكرة
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={onClose}
                  className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors"
                >
                  إغلاق
                </button>
              </>
            )}

            {phase === 'error' && (
              <div className="space-y-3">
                <ShieldCheck className="w-10 h-10 text-rose-400 mx-auto" />
                <p className="text-xs text-rose-200 leading-relaxed">{errorMsg}</p>
                <button
                  onClick={() => setPhase('ready')}
                  className="w-full min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
                >
                  حاول مرة أخرى
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
