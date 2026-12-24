import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_REWARDS_CATALOG, generateReferralCode, getTodayKey } from '../data/catalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DisputeResolution,
  DisputeStatus,
  LeaderboardEntry,
  RedemptionAuditEntry,
  RedemptionDispute,
  RedemptionRequest,
  RedemptionStatus,
  RewardCatalogItem,
  RewardTransaction,
  TransactionType,
  UserProfile,
} from '../types';

export class BusinessRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BusinessRuleError';
  }
}

export function createIdempotencyKey(): string {
  const timePart = Date.now().toString(36);
  let randPart = '';
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(6);
    window.crypto.getRandomValues(bytes);
    randPart = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    randPart = Math.random().toString(36).slice(2, 10);
  }
  return `${timePart}_${randPart}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 48);
}

export function generateOperationReferenceCode(idempotencyKey: string): string {
  const cleanKey = idempotencyKey.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = (cleanKey.slice(-6) || 'BEMO01').padStart(6, '0');
  const now = new Date();
  const ymd = `${String(now.getUTCFullYear()).slice(-2)}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`;
  return `TXN-${ymd}-${suffix}`;
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  return Date.now();
}

export function createDefaultGuestProfile(): UserProfile {
  const today = getTodayKey();
  return {
    uid: 'guest-preview',
    displayName: 'مستخدم بيمو',
    email: 'guest@bemo.app',
    photoURL: '',
    region: 'Rest of the World (USD)',
    status: 'active',
    vipLevel: 1,
    coins: 1575,
    tickets: 2,
    referralCode: 'BEMO69726',
    referredBy: '',
    referralsCount: 0,
    streakDays: 1,
    lastDailyClaimDate: '',
    adsWatchedToday: 0,
    adsResetDate: today,
    coinsEarnedToday: 0,
    completedTasks: [],
  };
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const today = getTodayKey();

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const raw = snap.data() as Partial<UserProfile>;
      const needsDailyReset = raw.adsResetDate !== today;
      const normalized: UserProfile = {
        uid: raw.uid || user.uid,
        displayName: raw.displayName || user.displayName || 'مستخدم بيمو',
        email: raw.email || user.email || '',
        photoURL: raw.photoURL || user.photoURL || '',
        region: raw.region || 'Rest of the World (USD)',
        status: raw.status || 'active',
        vipLevel: Number(raw.vipLevel ?? 1),
        coins: Number(raw.coins ?? 0),
        tickets: Number(raw.tickets ?? 0),
        referralCode: raw.referralCode || generateReferralCode(user.email || user.uid),
        referredBy: raw.referredBy || '',
        referralsCount: Number(raw.referralsCount ?? 0),
        streakDays: Number(raw.streakDays ?? 1),
        lastDailyClaimDate: raw.lastDailyClaimDate || '',
        adsWatchedToday: needsDailyReset ? 0 : Number(raw.adsWatchedToday ?? 0),
        coinsEarnedToday: needsDailyReset ? 0 : Number(raw.coinsEarnedToday ?? 0),
        adsResetDate: today,
        completedTasks: Array.isArray(raw.completedTasks) ? raw.completedTasks : [],
      };

      if (needsDailyReset && normalized.status === 'active') {
        await updateDoc(userRef, {
          adsWatchedToday: 0,
          coinsEarnedToday: 0,
          adsResetDate: today,
          updatedAt: serverTimestamp(),
        });
      }

      const codeRef = doc(db, 'referralCodes', normalized.referralCode);
      const codeSnap = await getDoc(codeRef);
      if (!codeSnap.exists()) {
        await setDoc(codeRef, {
          code: normalized.referralCode,
          ownerUid: user.uid,
          ownerName: normalized.displayName.slice(0, 80),
          createdAt: serverTimestamp(),
        });
      }

      return normalized;
    }

    const displayName = (user.displayName || user.email?.split('@')[0] || 'مستخدم بيمو').slice(0, 80);
    const referralCode = generateReferralCode(user.email || user.uid);
    const newProfile: UserProfile = {
      uid: user.uid,
      displayName,
      email: (user.email || '').slice(0, 160),
      photoURL: (user.photoURL || '').slice(0, 500),
      region: 'Rest of the World (USD)',
      status: 'active',
      vipLevel: 1,
      coins: 1575,
      tickets: 2,
      referralCode,
      referredBy: '',
      referralsCount: 0,
      streakDays: 1,
      lastDailyClaimDate: '',
      adsWatchedToday: 0,
      adsResetDate: today,
      coinsEarnedToday: 0,
      completedTasks: [],
    };

    const batch = writeBatch(db);
    batch.set(userRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'leaderboard', user.uid), {
      uid: user.uid,
      displayName,
      coins: newProfile.coins,
      vipLevel: newProfile.vipLevel,
      referralsCount: 0,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'referralCodes', referralCode), {
      code: referralCode,
      ownerUid: user.uid,
      ownerName: displayName,
      createdAt: serverTimestamp(),
    });
    const welcomeTxRef = doc(collection(db, 'users', user.uid, 'transactions'));
    batch.set(welcomeTxRef, {
      uid: user.uid,
      type: 'daily',
      title: 'مكافأة الترحيب',
      description: 'تمت إضافة 1,575 عملة وتذكرتين لحسابك الجديد في بيمو!',
      coinsDelta: 1575,
      ticketsDelta: 2,
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function syncActivityUpdate(
  profile: UserProfile,
  action: 'daily' | 'task' | 'activity',
  tx: {
    type: TransactionType;
    title: string;
    description: string;
    coinsDelta: number;
    ticketsDelta: number;
  }
): Promise<void> {
  const userRef = doc(db, 'users', profile.uid);
  const leaderboardRef = doc(db, 'leaderboard', profile.uid);
  const txRef = doc(collection(db, 'users', profile.uid, 'transactions'));
  const nextCoins = Math.max(0, Math.floor(profile.coins));
  const nextTickets = Math.max(0, Math.floor(profile.tickets));
  const nextVip = Math.min(10, Math.max(1, Math.floor(nextCoins / 5000) + 1));

  try {
    const batch = writeBatch(db);

    if (action === 'daily') {
      batch.update(userRef, {
        coins: nextCoins,
        tickets: nextTickets,
        vipLevel: nextVip,
        streakDays: profile.streakDays,
        lastDailyClaimDate: profile.lastDailyClaimDate.slice(0, 20),
        adsWatchedToday: Math.min(100, Math.max(0, profile.adsWatchedToday)),
        adsResetDate: profile.adsResetDate.slice(0, 20),
        coinsEarnedToday: Math.max(0, Math.floor(profile.coinsEarnedToday)),
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'task') {
      batch.update(userRef, {
        coins: nextCoins,
        tickets: nextTickets,
        vipLevel: nextVip,
        adsWatchedToday: Math.min(100, Math.max(0, profile.adsWatchedToday)),
        adsResetDate: profile.adsResetDate.slice(0, 20),
        coinsEarnedToday: Math.max(0, Math.floor(profile.coinsEarnedToday)),
        completedTasks: profile.completedTasks.slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        coins: nextCoins,
        tickets: nextTickets,
        vipLevel: nextVip,
        adsWatchedToday: Math.min(100, Math.max(0, profile.adsWatchedToday)),
        adsResetDate: profile.adsResetDate.slice(0, 20),
        coinsEarnedToday: Math.max(0, Math.floor(profile.coinsEarnedToday)),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(leaderboardRef, {
      uid: profile.uid,
      displayName: profile.displayName.slice(0, 80),
      coins: nextCoins,
      vipLevel: nextVip,
      referralsCount: profile.referralsCount,
      updatedAt: serverTimestamp(),
    });

    batch.set(txRef, {
      uid: profile.uid,
      type: tx.type,
      title: tx.title.slice(0, 100),
      description: tx.description.slice(0, 240),
      coinsDelta: Math.floor(tx.coinsDelta),
      ticketsDelta: Math.floor(tx.ticketsDelta),
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${profile.uid}`);
  }
}

export async function claimReferralInFirestore(
  profile: UserProfile,
  rawCode: string
): Promise<{ success: boolean; message: string; updatedProfile?: UserProfile }> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4 || code.length > 20) {
    return { success: false, message: 'صيغة كود الدعوة غير صحيحة.' };
  }
  if (code === profile.referralCode) {
    return { success: false, message: 'لا يمكنك استخدام كود الدعوة الخاص بك.' };
  }
  if (profile.referredBy) {
    return { success: false, message: 'تم تفعيل كود دعوة على حسابك مسبقاً.' };
  }

  try {
    const codeSnap = await getDoc(doc(db, 'referralCodes', code));
    if (!codeSnap.exists()) {
      return { success: false, message: 'كود الدعوة غير موجود. تأكد من كتابته بشكل صحيح.' };
    }
    const ownerUid = codeSnap.data().ownerUid as string;
    if (ownerUid === profile.uid) {
      return { success: false, message: 'لا يمكنك استخدام كود الدعوة الخاص بك.' };
    }
    const ownerName = (codeSnap.data().ownerName as string) || 'صديق';

    const nextCoins = profile.coins + 1000;
    const nextVip = Math.min(10, Math.max(1, Math.floor(nextCoins / 5000) + 1));
    const updated: UserProfile = {
      ...profile,
      referredBy: code,
      coins: nextCoins,
      vipLevel: nextVip,
      coinsEarnedToday: profile.coinsEarnedToday + 1000,
    };

    const batch = writeBatch(db);
    batch.update(doc(db, 'users', profile.uid), {
      referredBy: code,
      coins: nextCoins,
      vipLevel: nextVip,
      coinsEarnedToday: updated.coinsEarnedToday,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'leaderboard', profile.uid), {
      uid: profile.uid,
      displayName: profile.displayName.slice(0, 80),
      coins: nextCoins,
      vipLevel: nextVip,
      referralsCount: updated.referralsCount,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'users', profile.uid, 'transactions')), {
      uid: profile.uid,
      type: 'referral',
      title: 'مكافأة كود الدعوة',
      description: `حصلت على 1,000 عملة لتفعيل كود الصديق (${ownerName})`,
      coinsDelta: 1000,
      ticketsDelta: 0,
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      success: true,
      message: `تم تفعيل كود ${ownerName} وإضافة 1,000 عملة لرصيدك!`,
      updatedProfile: updated,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `referralCodes/${code}`);
  }
}

function mapRedemptionDoc(id: string, data: Record<string, unknown>): RedemptionRequest {
  const status = (data.status as RedemptionStatus) || 'processing';
  const fallbackRef = `TXN-${id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || 'LEGACY'}`;
  return {
    id,
    referenceCode: (data.referenceCode as string) || fallbackRef,
    idempotencyKey: data.idempotencyKey as string | undefined,
    uid: data.uid as string,
    userName: (data.userName as string) || '',
    rewardId: data.rewardId as string,
    rewardTitle: data.rewardTitle as string,
    costCoins: Number(data.costCoins ?? 0),
    costTickets: Number(data.costTickets ?? 0),
    destination: (data.destination as string) || '',
    status,
    refunded: Boolean(data.refunded) || status === 'rejected' || status === 'failed',
    adminNote: (data.adminNote as string) || '',
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: data.updatedAt ? toMillis(data.updatedAt) : undefined,
  };
}

export async function submitRedemptionInFirestore(
  profile: UserProfile,
  item: RewardCatalogItem,
  destination: string,
  idempotencyKeyInput?: string
): Promise<{
  updatedProfile: UserProfile;
  redemptionId: string;
  referenceCode: string;
  alreadyProcessed: boolean;
}> {
  const cleanDest = destination.trim().slice(0, 160) || 'الحساب المسجل';
  const maxKeyLen = Math.max(6, Math.min(64, 127 - profile.uid.length));
  const rawKey = (idempotencyKeyInput || createIdempotencyKey())
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, maxKeyLen);
  const safeKey = rawKey.length >= 6 ? rawKey : createIdempotencyKey().slice(0, maxKeyLen);
  const redemptionId = `${profile.uid}_${safeKey}`;
  const referenceCode = generateOperationReferenceCode(safeKey);

  const userRef = doc(db, 'users', profile.uid);
  const redRef = doc(db, 'redemptions', redemptionId);
  const leaderboardRef = doc(db, 'leaderboard', profile.uid);

  try {
    const result = await runTransaction(db, async (tx) => {
      const [userSnap, redSnap] = await Promise.all([tx.get(userRef), tx.get(redRef)]);

      if (!userSnap.exists()) {
        throw new BusinessRuleError('تعذر العثور على ملف الحساب في قاعدة البيانات.');
      }
      const liveUser = userSnap.data() as Partial<UserProfile>;
      const liveCoins = Number(liveUser.coins ?? 0);
      const liveTickets = Number(liveUser.tickets ?? 0);
      const liveVip = Number(liveUser.vipLevel ?? 1);
      const liveStatus = (liveUser.status as UserProfile['status']) || 'active';

      if (redSnap.exists()) {
        const existingRed = redSnap.data();
        return {
          alreadyProcessed: true,
          redemptionId,
          referenceCode: (existingRed.referenceCode as string) || referenceCode,
          updatedProfile: {
            ...profile,
            coins: liveCoins,
            tickets: liveTickets,
            vipLevel: liveVip,
          },
        };
      }

      if (liveStatus !== 'active') {
        throw new BusinessRuleError('حسابك موقوف حالياً ولا يمكن تنفيذ عمليات جديدة.');
      }
      if (liveCoins < item.costCoins || liveTickets < item.costTickets) {
        throw new BusinessRuleError('الرصيد الفعلي في المحفظة غير كافٍ لإتمام هذه العملية.');
      }

      const nextCoins = liveCoins - item.costCoins;
      const nextTickets = liveTickets - item.costTickets;
      const nextVip = Math.min(10, Math.max(1, Math.floor(nextCoins / 5000) + 1));

      tx.update(userRef, {
        coins: nextCoins,
        tickets: nextTickets,
        vipLevel: nextVip,
        updatedAt: serverTimestamp(),
      });

      tx.set(leaderboardRef, {
        uid: profile.uid,
        displayName: (liveUser.displayName || profile.displayName).slice(0, 80),
        coins: nextCoins,
        vipLevel: nextVip,
        referralsCount: Number(liveUser.referralsCount ?? profile.referralsCount ?? 0),
        updatedAt: serverTimestamp(),
      });

      tx.set(redRef, {
        referenceCode,
        idempotencyKey: safeKey,
        uid: profile.uid,
        userName: (liveUser.displayName || profile.displayName).slice(0, 80),
        rewardId: item.id.slice(0, 60),
        rewardTitle: item.title.slice(0, 100),
        costCoins: item.costCoins,
        costTickets: item.costTickets,
        destination: cleanDest,
        status: 'processing',
        refunded: false,
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(collection(db, 'redemptions', redemptionId, 'auditLogs')), {
        redemptionId,
        uid: profile.uid,
        actorUid: profile.uid,
        actorRole: 'user',
        action: 'created',
        statusBefore: 'none',
        statusAfter: 'processing',
        coinsDelta: -item.costCoins,
        ticketsDelta: -item.costTickets,
        note: `حجز الرصيد وإنشاء طلب قيد المعالجة (${referenceCode})`.slice(0, 240),
        createdAt: serverTimestamp(),
      });

      tx.set(doc(collection(db, 'users', profile.uid, 'transactions')), {
        uid: profile.uid,
        type: item.type === 'contest' ? 'contest' : 'redeem',
        title: item.type === 'contest' ? `مشاركة في: ${item.title}` : `طلب استبدال: ${item.title}`,
        description: `عملية #${referenceCode} قيد المعالجة للمستلم (${cleanDest})`.slice(0, 240),
        coinsDelta: -item.costCoins,
        ticketsDelta: -item.costTickets,
        read: false,
        createdAt: serverTimestamp(),
      });

      return {
        alreadyProcessed: false,
        redemptionId,
        referenceCode,
        updatedProfile: {
          ...profile,
          coins: nextCoins,
          tickets: nextTickets,
          vipLevel: nextVip,
        },
      };
    });

    return result;
  } catch (error) {
    if (error instanceof BusinessRuleError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'redemptions');
  }
}

export async function submitRedemptionDispute(params: {
  profile: UserProfile;
  redemption: RedemptionRequest;
  reason: string;
  details: string;
}): Promise<RedemptionDispute> {
  const { profile, redemption, reason, details } = params;
  const cleanReason = reason.trim().slice(0, 120);
  const cleanDetails = details.trim().slice(0, 500);
  if (cleanReason.length < 2) {
    throw new BusinessRuleError('يرجى تحديد سبب المشكلة بشكل واضح.');
  }

  const redRef = doc(db, 'redemptions', redemption.id);
  const dispRef = doc(db, 'disputes', redemption.id);

  try {
    await runTransaction(db, async (tx) => {
      const [redSnap, dispSnap] = await Promise.all([tx.get(redRef), tx.get(dispRef)]);

      if (!redSnap.exists()) {
        throw new BusinessRuleError('لم يتم العثور على سجل العملية.');
      }
      const redData = redSnap.data();
      if (redData.uid !== profile.uid) {
        throw new BusinessRuleError('لا تملك صلاحية الإبلاغ عن هذه العملية.');
      }
      if (
        Boolean(redData.refunded) ||
        redData.status === 'failed' ||
        redData.status === 'rejected'
      ) {
        throw new BusinessRuleError('تم استرداد نقاط هذه العملية مسبقاً.');
      }
      if (dispSnap.exists()) {
        throw new BusinessRuleError('تم تسجيل بلاغ لهذه العملية مسبقاً وهو قيد مراجعة الإدارة.');
      }

      tx.set(dispRef, {
        redemptionId: redemption.id,
        referenceCode: redemption.referenceCode,
        uid: profile.uid,
        userName: profile.displayName.slice(0, 80),
        rewardTitle: (redData.rewardTitle as string).slice(0, 100),
        destination: (redData.destination as string).slice(0, 160),
        costCoins: Number(redData.costCoins ?? 0),
        costTickets: Number(redData.costTickets ?? 0),
        reason: cleanReason,
        details: cleanDetails,
        status: 'open',
        resolution: 'none',
        adminNote: '',
        resolvedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(collection(db, 'redemptions', redemption.id, 'auditLogs')), {
        redemptionId: redemption.id,
        uid: profile.uid,
        actorUid: profile.uid,
        actorRole: 'user',
        action: 'dispute_opened',
        statusBefore: String(redData.status || 'processing'),
        statusAfter: String(redData.status || 'processing'),
        coinsDelta: 0,
        ticketsDelta: 0,
        note: `تقديم بلاغ: ${cleanReason}`.slice(0, 240),
        createdAt: serverTimestamp(),
      });

      tx.set(doc(collection(db, 'users', profile.uid, 'transactions')), {
        uid: profile.uid,
        type: 'redeem',
        title: `بلاغ حول العملية #${redemption.referenceCode}`,
        description: 'تم استلام شكواك وسيتم التحقق من الوصول وإرجاع النقاط عند ثبوت الفشل.',
        coinsDelta: 0,
        ticketsDelta: 0,
        read: false,
        createdAt: serverTimestamp(),
      });
    });

    const now = Date.now();
    return {
      id: redemption.id,
      redemptionId: redemption.id,
      referenceCode: redemption.referenceCode,
      uid: profile.uid,
      userName: profile.displayName.slice(0, 80),
      rewardTitle: redemption.rewardTitle,
      destination: redemption.destination,
      costCoins: redemption.costCoins,
      costTickets: redemption.costTickets,
      reason: cleanReason,
      details: cleanDetails,
      status: 'open',
      resolution: 'none',
      adminNote: '',
      resolvedBy: '',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    if (error instanceof BusinessRuleError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `disputes/${redemption.id}`);
  }
}

export async function fetchUserDisputes(uid: string): Promise<RedemptionDispute[]> {
  const path = 'disputes';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          redemptionId: data.redemptionId as string,
          referenceCode: data.referenceCode as string,
          uid: data.uid as string,
          userName: (data.userName as string) || '',
          rewardTitle: data.rewardTitle as string,
          destination: (data.destination as string) || '',
          costCoins: Number(data.costCoins ?? 0),
          costTickets: Number(data.costTickets ?? 0),
          reason: data.reason as string,
          details: (data.details as string) || '',
          status: data.status as DisputeStatus,
          resolution: data.resolution as DisputeResolution,
          adminNote: (data.adminNote as string) || '',
          resolvedBy: (data.resolvedBy as string) || '',
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchTransactions(uid: string): Promise<RewardTransaction[]> {
  const path = `users/${uid}/transactions`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: data.uid as string,
        type: data.type as TransactionType,
        title: data.title as string,
        description: data.description as string,
        coinsDelta: data.coinsDelta as number,
        ticketsDelta: data.ticketsDelta as number,
        read: Boolean(data.read),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserRedemptions(uid: string): Promise<RedemptionRequest[]> {
  const path = 'redemptions';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(25));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => mapRedemptionDoc(d.id, d.data()));
    return rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const q = query(collection(db, path), orderBy('coins', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markTransactionRead(uid: string, txId: string): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'transactions', txId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchRewardsCatalog(): Promise<RewardCatalogItem[]> {
  const path = 'rewardsCatalog';
  try {
    const snap = await getDocs(query(collection(db, path), limit(30)));
    if (snap.empty) return DEFAULT_REWARDS_CATALOG;
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id as string,
        title: data.title as string,
        subtitle: data.subtitle as string,
        costCoins: data.costCoins as number,
        costTickets: data.costTickets as number,
        noteText: data.noteText as string,
        type: data.type as RewardCatalogItem['type'],
        enabled: Boolean(data.enabled),
        requiresFundingApproval: Boolean(data.requiresFundingApproval),
      };
    });
  } catch {
    return DEFAULT_REWARDS_CATALOG;
  }
}

// ==========================================
// ADMIN MANAGEMENT OPERATIONS (OWNER ONLY)
// ==========================================

export async function seedRewardsCatalogAdmin(): Promise<RewardCatalogItem[]> {
  const path = 'rewardsCatalog';
  try {
    const snap = await getDocs(query(collection(db, path), limit(30)));
    if (!snap.empty) {
      return snap.docs.map((d) => d.data() as RewardCatalogItem);
    }
    const batch = writeBatch(db);
    for (const item of DEFAULT_REWARDS_CATALOG) {
      batch.set(doc(db, path, item.id), {
        ...item,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return DEFAULT_REWARDS_CATALOG;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminSaveRewardItem(item: RewardCatalogItem): Promise<void> {
  const path = `rewardsCatalog/${item.id}`;
  try {
    await setDoc(doc(db, 'rewardsCatalog', item.id), {
      id: item.id,
      title: item.title.slice(0, 100),
      subtitle: item.subtitle.slice(0, 200),
      costCoins: Math.max(0, Math.floor(item.costCoins)),
      costTickets: Math.max(0, Math.floor(item.costTickets)),
      noteText: item.noteText.slice(0, 80),
      type: item.type,
      enabled: item.enabled,
      requiresFundingApproval: item.requiresFundingApproval,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminAdjustUserBalance(
  targetUser: UserProfile,
  coinsDelta: number,
  ticketsDelta: number,
  reason: string
): Promise<UserProfile> {
  const nextCoins = Math.max(0, Math.floor(targetUser.coins + coinsDelta));
  const nextTickets = Math.max(0, Math.floor(targetUser.tickets + ticketsDelta));
  const nextVip = Math.min(10, Math.max(1, Math.floor(nextCoins / 5000) + 1));

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', targetUser.uid), {
    coins: nextCoins,
    tickets: nextTickets,
    vipLevel: nextVip,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'leaderboard', targetUser.uid), {
    uid: targetUser.uid,
    displayName: targetUser.displayName.slice(0, 80),
    coins: nextCoins,
    vipLevel: nextVip,
    referralsCount: targetUser.referralsCount,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(collection(db, 'users', targetUser.uid, 'transactions')), {
    uid: targetUser.uid,
    type: 'admin_adjust',
    title: 'تعديل إداري للرصيد',
    description: (reason.trim() || 'تعديل رصيد بواسطة إدارة التطبيق').slice(0, 240),
    coinsDelta: Math.floor(coinsDelta),
    ticketsDelta: Math.floor(ticketsDelta),
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      ...targetUser,
      coins: nextCoins,
      tickets: nextTickets,
      vipLevel: nextVip,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUser.uid}`);
  }
}

export async function adminToggleUserStatus(targetUser: UserProfile): Promise<UserProfile> {
  const nextStatus = targetUser.status === 'suspended' ? 'active' : 'suspended';
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    return {
      ...targetUser,
      status: nextStatus,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function fetchAllRedemptionsAdmin(): Promise<RedemptionRequest[]> {
  const path = 'redemptions';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => mapRedemptionDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllDisputesAdmin(): Promise<RedemptionDispute[]> {
  const path = 'disputes';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        redemptionId: data.redemptionId as string,
        referenceCode: data.referenceCode as string,
        uid: data.uid as string,
        userName: (data.userName as string) || '',
        rewardTitle: data.rewardTitle as string,
        destination: (data.destination as string) || '',
        costCoins: Number(data.costCoins ?? 0),
        costTickets: Number(data.costTickets ?? 0),
        reason: data.reason as string,
        details: (data.details as string) || '',
        status: data.status as DisputeStatus,
        resolution: data.resolution as DisputeResolution,
        adminNote: (data.adminNote as string) || '',
        resolvedBy: (data.resolvedBy as string) || '',
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchRedemptionAuditLogs(redemptionId: string): Promise<RedemptionAuditEntry[]> {
  const path = `redemptions/${redemptionId}/auditLogs`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'asc'), limit(20)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        redemptionId: data.redemptionId as string,
        uid: data.uid as string,
        actorUid: data.actorUid as string,
        actorRole: data.actorRole as 'user' | 'admin',
        action: data.action as RedemptionAuditEntry['action'],
        statusBefore: data.statusBefore as string,
        statusAfter: data.statusAfter as string,
        coinsDelta: Number(data.coinsDelta ?? 0),
        ticketsDelta: Number(data.ticketsDelta ?? 0),
        note: data.note as string,
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminReviewRedemption(
  reqItem: RedemptionRequest,
  decision: 'completed' | 'failed',
  adminUid: string,
  adminNote = ''
): Promise<void> {
  const cleanNote = adminNote.trim().slice(0, 240);
  const redRef = doc(db, 'redemptions', reqItem.id);
  const userRef = doc(db, 'users', reqItem.uid);
  const dispRef = doc(db, 'disputes', reqItem.id);

  try {
    await runTransaction(db, async (tx) => {
      const [redSnap, userSnap, dispSnap] = await Promise.all([
        tx.get(redRef),
        tx.get(userRef),
        tx.get(dispRef),
      ]);

      if (!redSnap.exists()) {
        throw new BusinessRuleError('لم يتم العثور على طلب الاستبدال.');
      }

      const redData = redSnap.data();
      const prevStatus = String(redData.status || 'processing');
      if (Boolean(redData.refunded) || prevStatus === 'failed' || prevStatus === 'rejected') {
        throw new BusinessRuleError('تم إغلاق هذه العملية واسترداد رصيدها مسبقاً ولا يمكن تكرار الاسترداد.');
      }

      if (decision === 'failed') {
        if (!userSnap.exists()) {
          throw new BusinessRuleError('حساب المستخدم غير موجود لإرجاع النقاط.');
        }
        const u = userSnap.data() as UserProfile;
        const costCoins = Number(redData.costCoins ?? reqItem.costCoins);
        const costTickets = Number(redData.costTickets ?? reqItem.costTickets);
        const refundedCoins = Number(u.coins ?? 0) + costCoins;
        const refundedTickets = Number(u.tickets ?? 0) + costTickets;
        const nextVip = Math.min(10, Math.max(1, Math.floor(refundedCoins / 5000) + 1));
        const finalNote = cleanNote || 'فشل إتمام العملية وتم إرجاع الرصيد تلقائياً لحسابك.';

        tx.update(userRef, {
          coins: refundedCoins,
          tickets: refundedTickets,
          vipLevel: nextVip,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'leaderboard', reqItem.uid), {
          uid: reqItem.uid,
          displayName: (u.displayName || reqItem.userName || 'مستخدم بيمو').slice(0, 80),
          coins: refundedCoins,
          vipLevel: nextVip,
          referralsCount: Number(u.referralsCount ?? 0),
          updatedAt: serverTimestamp(),
        });

        tx.update(redRef, {
          status: 'failed',
          refunded: true,
          adminNote: finalNote,
          updatedAt: serverTimestamp(),
        });

        if (dispSnap.exists() && dispSnap.data().status === 'open') {
          tx.update(dispRef, {
            status: 'resolved_refunded',
            resolution: 'refunded',
            adminNote: finalNote,
            resolvedBy: adminUid.slice(0, 160),
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(doc(collection(db, 'redemptions', reqItem.id, 'auditLogs')), {
          redemptionId: reqItem.id,
          uid: reqItem.uid,
          actorUid: adminUid,
          actorRole: 'admin',
          action: 'failed_refunded',
          statusBefore: prevStatus,
          statusAfter: 'failed',
          coinsDelta: costCoins,
          ticketsDelta: costTickets,
          note: finalNote,
          createdAt: serverTimestamp(),
        });

        tx.set(doc(collection(db, 'users', reqItem.uid, 'transactions')), {
          uid: reqItem.uid,
          type: 'admin_adjust',
          title: `استرداد تلقائي #${reqItem.referenceCode}`,
          description: `${finalNote} (+${costCoins.toLocaleString('en-US')} عملة)`.slice(0, 240),
          coinsDelta: costCoins,
          ticketsDelta: costTickets,
          read: false,
          createdAt: serverTimestamp(),
        });
      } else {
        const finalNote = cleanNote || 'تم التحقق من تسليم المكافأة بنجاح.';

        tx.update(redRef, {
          status: 'completed',
          refunded: false,
          adminNote: finalNote,
          updatedAt: serverTimestamp(),
        });

        if (dispSnap.exists() && dispSnap.data().status === 'open') {
          tx.update(dispRef, {
            status: 'resolved_delivered',
            resolution: 'delivered',
            adminNote: finalNote,
            resolvedBy: adminUid.slice(0, 160),
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(doc(collection(db, 'redemptions', reqItem.id, 'auditLogs')), {
          redemptionId: reqItem.id,
          uid: reqItem.uid,
          actorUid: adminUid,
          actorRole: 'admin',
          action: 'completed',
          statusBefore: prevStatus,
          statusAfter: 'completed',
          coinsDelta: 0,
          ticketsDelta: 0,
          note: finalNote,
          createdAt: serverTimestamp(),
        });

        tx.set(doc(collection(db, 'users', reqItem.uid, 'transactions')), {
          uid: reqItem.uid,
          type: 'redeem',
          title: `تم التنفيذ بنجاح #${reqItem.referenceCode}`,
          description: `تم تأكيد تسليم "${reqItem.rewardTitle}" (${reqItem.destination})`.slice(0, 240),
          coinsDelta: 0,
          ticketsDelta: 0,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof BusinessRuleError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `redemptions/${reqItem.id}`);
  }
}

export async function adminResolveDispute(params: {
  dispute: RedemptionDispute;
  resolution: 'delivered' | 'refunded' | 'rejected';
  adminNote: string;
  adminUid: string;
}): Promise<void> {
  const { dispute, resolution, adminNote, adminUid } = params;
  const cleanNote = adminNote.trim().slice(0, 240);
  const dispRef = doc(db, 'disputes', dispute.id);
  const redRef = doc(db, 'redemptions', dispute.redemptionId);
  const userRef = doc(db, 'users', dispute.uid);

  try {
    await runTransaction(db, async (tx) => {
      const [dispSnap, redSnap, userSnap] = await Promise.all([
        tx.get(dispRef),
        tx.get(redRef),
        tx.get(userRef),
      ]);

      if (!dispSnap.exists()) {
        throw new BusinessRuleError('لم يتم العثور على البلاغ.');
      }
      if (dispSnap.data().status !== 'open') {
        throw new BusinessRuleError('تمت معالجة هذا البلاغ وإغلاقه مسبقاً.');
      }
      if (!redSnap.exists()) {
        throw new BusinessRuleError('لم يتم العثور على العملية المرتبطة بالبلاغ.');
      }

      const redData = redSnap.data();
      const prevRedStatus = String(redData.status || 'processing');

      if (resolution === 'refunded') {
        if (Boolean(redData.refunded) || prevRedStatus === 'failed' || prevRedStatus === 'rejected') {
          throw new BusinessRuleError('تم استرداد نقاط هذه العملية مسبقاً ولا يمكن تكرار الاسترداد.');
        }
        if (!userSnap.exists()) {
          throw new BusinessRuleError('حساب المستخدم غير موجود لإرجاع الرصيد.');
        }
        const u = userSnap.data() as UserProfile;
        const costCoins = Number(redData.costCoins ?? dispute.costCoins);
        const costTickets = Number(redData.costTickets ?? dispute.costTickets);
        const refundedCoins = Number(u.coins ?? 0) + costCoins;
        const refundedTickets = Number(u.tickets ?? 0) + costTickets;
        const nextVip = Math.min(10, Math.max(1, Math.floor(refundedCoins / 5000) + 1));
        const finalNote = cleanNote || 'ثبت عدم وصول المكافأة وتم إرجاع كامل الرصيد للمحفظة.';

        tx.update(userRef, {
          coins: refundedCoins,
          tickets: refundedTickets,
          vipLevel: nextVip,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'leaderboard', dispute.uid), {
          uid: dispute.uid,
          displayName: (u.displayName || dispute.userName || 'مستخدم بيمو').slice(0, 80),
          coins: refundedCoins,
          vipLevel: nextVip,
          referralsCount: Number(u.referralsCount ?? 0),
          updatedAt: serverTimestamp(),
        });

        tx.update(redRef, {
          status: 'failed',
          refunded: true,
          adminNote: finalNote,
          updatedAt: serverTimestamp(),
        });

        tx.update(dispRef, {
          status: 'resolved_refunded',
          resolution: 'refunded',
          adminNote: finalNote,
          resolvedBy: adminUid.slice(0, 160),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(collection(db, 'redemptions', dispute.redemptionId, 'auditLogs')), {
          redemptionId: dispute.redemptionId,
          uid: dispute.uid,
          actorUid: adminUid,
          actorRole: 'admin',
          action: 'dispute_resolved',
          statusBefore: prevRedStatus,
          statusAfter: 'failed',
          coinsDelta: costCoins,
          ticketsDelta: costTickets,
          note: `قبول البلاغ وإرجاع النقاط: ${finalNote}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });

        tx.set(doc(collection(db, 'users', dispute.uid, 'transactions')), {
          uid: dispute.uid,
          type: 'admin_adjust',
          title: `تم قبول البلاغ واسترداد #${dispute.referenceCode}`,
          description: finalNote,
          coinsDelta: costCoins,
          ticketsDelta: costTickets,
          read: false,
          createdAt: serverTimestamp(),
        });
      } else if (resolution === 'delivered') {
        if (Boolean(redData.refunded) || prevRedStatus === 'failed' || prevRedStatus === 'rejected') {
          throw new BusinessRuleError('تم استرداد نقاط هذه العملية مسبقاً ولا يمكن اعتمادها كمكتملة.');
        }
        const finalNote = cleanNote || 'تم التحقق من وصول المكافأة بنجاح للمستلم.';

        tx.update(redRef, {
          status: 'completed',
          refunded: false,
          adminNote: finalNote,
          updatedAt: serverTimestamp(),
        });

        tx.update(dispRef, {
          status: 'resolved_delivered',
          resolution: 'delivered',
          adminNote: finalNote,
          resolvedBy: adminUid.slice(0, 160),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(collection(db, 'redemptions', dispute.redemptionId, 'auditLogs')), {
          redemptionId: dispute.redemptionId,
          uid: dispute.uid,
          actorUid: adminUid,
          actorRole: 'admin',
          action: 'dispute_resolved',
          statusBefore: prevRedStatus,
          statusAfter: 'completed',
          coinsDelta: 0,
          ticketsDelta: 0,
          note: `تأكيد الوصول وإغلاق البلاغ: ${finalNote}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });

        tx.set(doc(collection(db, 'users', dispute.uid, 'transactions')), {
          uid: dispute.uid,
          type: 'redeem',
          title: `رد الإدارة على البلاغ #${dispute.referenceCode}`,
          description: finalNote,
          coinsDelta: 0,
          ticketsDelta: 0,
          read: false,
          createdAt: serverTimestamp(),
        });
      } else {
        const finalNote = cleanNote || 'تمت مراجعة البلاغ ولم يثبت وجود خلل في التسليم.';

        tx.update(dispRef, {
          status: 'rejected',
          resolution: 'rejected',
          adminNote: finalNote,
          resolvedBy: adminUid.slice(0, 160),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(collection(db, 'redemptions', dispute.redemptionId, 'auditLogs')), {
          redemptionId: dispute.redemptionId,
          uid: dispute.uid,
          actorUid: adminUid,
          actorRole: 'admin',
          action: 'dispute_resolved',
          statusBefore: prevRedStatus,
          statusAfter: prevRedStatus,
          coinsDelta: 0,
          ticketsDelta: 0,
          note: `رفض البلاغ: ${finalNote}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });

        tx.set(doc(collection(db, 'users', dispute.uid, 'transactions')), {
          uid: dispute.uid,
          type: 'redeem',
          title: `تحديث البلاغ #${dispute.referenceCode}`,
          description: finalNote,
          coinsDelta: 0,
          ticketsDelta: 0,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof BusinessRuleError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `disputes/${dispute.id}`);
  }
}
