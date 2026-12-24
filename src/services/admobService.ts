import { Capacitor } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';
import type { AdmobConsentInfo, AdMobError, AdMobRewardItem } from '@capacitor-community/admob';

// Official Google AdMob Android Test IDs (never use real production IDs in source code)
export const GOOGLE_TEST_ADMOB_APP_ID = 'ca-app-pub-3940256099942544~3347511713';
export const GOOGLE_TEST_REWARDED_AD_UNIT_ID = 'ca-app-pub-3940256099942544/5224354917';

export interface AdPrivacyState {
  isNativeAndroid: boolean;
  initialized: boolean;
  canRequestAds: boolean;
  consentStatus: AdmobConsentStatus;
  privacyOptionsRequired: boolean;
}

export type RewardedAdAttemptOutcome =
  | { status: 'rewarded'; reward: AdMobRewardItem | null }
  | { status: 'dismissed_early' }
  | { status: 'failed'; message: string };

let sdkInitialized = false;
let initPromise: Promise<AdPrivacyState> | null = null;
let lastConsentInfo: AdmobConsentInfo | null = null;

export function isNativeAndroidPlatform(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function getAdPrivacyStateSnapshot(): AdPrivacyState {
  return {
    isNativeAndroid: isNativeAndroidPlatform(),
    initialized: sdkInitialized,
    canRequestAds: lastConsentInfo?.canRequestAds ?? false,
    consentStatus: lastConsentInfo?.status ?? AdmobConsentStatus.UNKNOWN,
    privacyOptionsRequired:
      String(lastConsentInfo?.privacyOptionsRequirementStatus || '') === 'REQUIRED',
  };
}

/**
 * Runs Google UMP consent check (GDPR / EEA / UK compliance) BEFORE initializing AdMob
 * or loading any ad. Never grants ad access if UMP blocks ad requests.
 */
export async function ensureAdMobConsentAndInit(): Promise<AdPrivacyState> {
  if (!isNativeAndroidPlatform()) {
    return getAdPrivacyStateSnapshot();
  }

  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      let consentInfo = await AdMob.requestConsentInfo();
      lastConsentInfo = consentInfo;

      if (
        consentInfo.isConsentFormAvailable &&
        consentInfo.status === AdmobConsentStatus.REQUIRED
      ) {
        consentInfo = await AdMob.showConsentForm();
        lastConsentInfo = consentInfo;
      }

      if (consentInfo.canRequestAds && !sdkInitialized) {
        await AdMob.initialize({
          initializeForTesting: true,
        });
        sdkInitialized = true;
      }

      return getAdPrivacyStateSnapshot();
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

/**
 * Opens Google UMP privacy options form so users (especially in EEA/UK) can review,
 * modify, or withdraw personalized ad consent from ProfileView.
 */
export async function openAdPrivacyOptions(): Promise<{
  opened: boolean;
  message: string;
  state: AdPrivacyState;
}> {
  if (!isNativeAndroidPlatform()) {
    return {
      opened: false,
      message:
        'نموذج خيارات الخصوصية (Google UMP) يعمل تلقائياً داخل نسخة تطبيق Android عند توفره للمستخدمين في أوروبا والمناطق المشمولة.',
      state: getAdPrivacyStateSnapshot(),
    };
  }

  try {
    const state = await ensureAdMobConsentAndInit();
    const consentInfo = lastConsentInfo;

    if (
      String(consentInfo?.privacyOptionsRequirementStatus || '') === 'REQUIRED'
    ) {
      await AdMob.showPrivacyOptionsForm();
      const refreshed = await AdMob.requestConsentInfo();
      lastConsentInfo = refreshed;
      return {
        opened: true,
        message: 'تم تحديث خيارات خصوصية الإعلانات بنجاح.',
        state: getAdPrivacyStateSnapshot(),
      };
    }

    if (consentInfo?.isConsentFormAvailable) {
      const updated = await AdMob.showConsentForm();
      lastConsentInfo = updated;
      return {
        opened: true,
        message: 'تم مراجعة تفضيلات موافقة الإعلانات.',
        state: getAdPrivacyStateSnapshot(),
      };
    }

    return {
      opened: false,
      message: 'خيارات موافقة GDPR غير مطلوبة لموقعك الجغرافي الحالي أو تم ضبطها مسبقاً.',
      state,
    };
  } catch (err) {
    return {
      opened: false,
      message:
        err instanceof Error
          ? err.message
          : 'تعذر فتح نموذج خصوصية الإعلانات (Google UMP) حالياً.',
      state: getAdPrivacyStateSnapshot(),
    };
  }
}

/**
 * Prepares and displays a Google AdMob Rewarded Ad using ONLY official Google test unit ID
 * during this stage, attaching SSV metadata (userId + customData=sessionId).
 * Never signals reward on early close or load/show failure.
 */
export async function showTestRewardedAd(params: {
  uid: string;
  sessionId?: string;
}): Promise<RewardedAdAttemptOutcome> {
  if (!isNativeAndroidPlatform()) {
    return {
      status: 'failed',
      message: 'عرض إعلانات AdMob الأصلية متاح داخل تطبيق Android فقط.',
    };
  }

  let privacyState: AdPrivacyState;
  try {
    privacyState = await ensureAdMobConsentAndInit();
  } catch (err) {
    return {
      status: 'failed',
      message:
        err instanceof Error
          ? err.message
          : 'تعذر التحقق من موافقة الخصوصية (Google UMP) قبل تحميل الإعلان.',
    };
  }

  if (!privacyState.canRequestAds || !privacyState.initialized) {
    return {
      status: 'failed',
      message: 'لم تكتمل موافقة الخصوصية المطلوبة لعرض الإعلانات بعد.',
    };
  }

  const handles: PluginListenerHandle[] = [];
  let earnedReward: AdMobRewardItem | null = null;
  let rewardedFired = false;
  let settled = false;

  const cleanup = async () => {
    await Promise.allSettled(handles.map((h) => h.remove()));
  };

  try {
    let resolveOutcome!: (outcome: RewardedAdAttemptOutcome) => void;
    const outcomePromise = new Promise<RewardedAdAttemptOutcome>((resolve) => {
      resolveOutcome = resolve;
    });

    const finish = (outcome: RewardedAdAttemptOutcome) => {
      if (settled) return;
      settled = true;
      resolveOutcome(outcome);
    };

    const registered = await Promise.all([
      AdMob.addListener(RewardAdPluginEvents.Rewarded, (reward) => {
        rewardedFired = true;
        earnedReward = reward;
      }),
      AdMob.addListener(RewardAdPluginEvents.FailedToLoad, (error: AdMobError) => {
        finish({
          status: 'failed',
          message: error?.message
            ? `تعذر تحميل الإعلان (${error.message}).`
            : 'تعذر تحميل الإعلان من Google AdMob.',
        });
      }),
      AdMob.addListener(RewardAdPluginEvents.FailedToShow, (error: AdMobError) => {
        finish({
          status: 'failed',
          message: error?.message
            ? `تعذر عرض الإعلان (${error.message}).`
            : 'تعذر عرض الإعلان على الجهاز.',
        });
      }),
      AdMob.addListener(RewardAdPluginEvents.Dismissed, () => {
        if (rewardedFired) {
          finish({ status: 'rewarded', reward: earnedReward });
        } else {
          finish({ status: 'dismissed_early' });
        }
      }),
    ]);
    handles.push(...registered);

    await AdMob.prepareRewardVideoAd({
      adId: GOOGLE_TEST_REWARDED_AD_UNIT_ID,
      isTesting: true,
      immersiveMode: true,
      ssv: params.sessionId
        ? {
            userId: params.uid,
            customData: params.sessionId,
          }
        : {
            userId: params.uid,
          },
    });

    const showReward = await AdMob.showRewardVideoAd();
    if (showReward && typeof showReward.amount === 'number') {
      rewardedFired = true;
      earnedReward = showReward;
    }

    if (settled) {
      return await outcomePromise;
    }

    // Wait briefly for Dismissed after showRewardVideoAd resolves, then settle cleanly
    const postShowFallback = new Promise<RewardedAdAttemptOutcome>((resolve) => {
      window.setTimeout(() => {
        if (rewardedFired) {
          resolve({ status: 'rewarded', reward: earnedReward });
        } else {
          resolve({ status: 'dismissed_early' });
        }
      }, 2000);
    });

    return await Promise.race([outcomePromise, postShowFallback]);
  } catch (err) {
    return {
      status: 'failed',
      message: err instanceof Error ? err.message : 'تعذر تشغيل الإعلان المكافئ.',
    };
  } finally {
    await cleanup();
  }
}
