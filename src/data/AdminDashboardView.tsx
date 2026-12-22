import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Coins,
  FileArchive,
  Flag,
  Gift,
  History,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Users,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  adminAdjustUserBalance,
  adminResolveDispute,
  adminReviewRedemption,
  adminSaveRewardItem,
  adminToggleUserStatus,
  BusinessRuleError,
  fetchAllDisputesAdmin,
  fetchAllRedemptionsAdmin,
  fetchAllUsersAdmin,
  fetchRedemptionAuditLogs,
  seedRewardsCatalogAdmin,
} from '../services/bemoService';
import {
  AdProviderStatus,
  RedemptionAuditEntry,
  RedemptionDispute,
  RedemptionRequest,
  RewardCatalogItem,
  UserProfile,
} from '../types';

interface AdminDashboardViewProps {
  onCatalogUpdated: (nextCatalog: RewardCatalogItem[]) => void;
  onShowToast: (msg: string) => void;
  onOpenAndroidGuide: () => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  onCatalogUpdated,
  onShowToast,
  onOpenAndroidGuide,
}) => {
  const [section, setSection] = useState<
    'overview' | 'users' | 'redemptions' | 'disputes' | 'rewards'
  >('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [redemptions, setRedemptions] = useState<RedemptionRequest[]>([]);
  const [disputes, setDisputes] = useState<RedemptionDispute[]>([]);
  const [catalog, setCatalog] = useState<RewardCatalogItem[]>([]);
  const [adStatus, setAdStatus] = useState<AdProviderStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  // User balance adjustment inputs
  const [editingUserUid, setEditingUserUid] = useState<string | null>(null);
  const [adjustCoins, setAdjustCoins] = useState('0');
  const [adjustTickets, setAdjustTickets] = useState('0');
  const [adjustReason, setAdjustReason] = useState('تعديل إداري من لوحة التحكم');

  // Redemptions filtering, notes & audit trail
  const [redemptionSearch, setRedemptionSearch] = useState('');
  const [redemptionFilter, setRedemptionFilter] = useState<
    'all' | 'processing' | 'completed' | 'failed'
  >('all');
  const [redemptionNotes, setRedemptionNotes] = useState<Record<string, string>>({});
  const [busyRedemptionId, setBusyRedemptionId] = useState<string | null>(null);
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);
  const [auditLogsByRedemption, setAuditLogsByRedemption] = useState<
    Record<string, RedemptionAuditEntry[]>
  >({});
  const [loadingAuditId, setLoadingAuditId] = useState<string | null>(null);

  // Disputes notes & locking
  const [disputeNotes, setDisputeNotes] = useState<Record<string, string>>({});
  const [busyDisputeId, setBusyDisputeId] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, rRes, dRes, cRes, adRes] = await Promise.allSettled([
        fetchAllUsersAdmin(),
        fetchAllRedemptionsAdmin(),
        fetchAllDisputesAdmin(),
        seedRewardsCatalogAdmin(),
        fetch('/api/ads/status').then((r) => r.json()),
      ]);
      if (uRes.status === 'fulfilled') setUsers(uRes.value);
      if (rRes.status === 'fulfilled') setRedemptions(rRes.value);
      if (dRes.status === 'fulfilled') setDisputes(dRes.value);
      if (cRes.status === 'fulfilled') {
        setCatalog(cRes.value);
        onCatalogUpdated(cRes.value);
      }
      if (adRes.status === 'fulfilled' && adRes.value) {
        setAdStatus(adRes.value as AdProviderStatus);
      }
    } finally {
      setLoading(false);
    }
  }, [onCatalogUpdated]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleDownloadProjectZip = async () => {
    if (downloadingZip) return;
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      onShowToast('يرجى تسجيل الدخول بحساب المالك أولاً');
      return;
    }

    setDownloadingZip(true);
    try {
      const resp = await fetch('/api/export-project-zip', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        onShowToast('تعذر تصدير أرشيف المشروع');
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bemo-rewards-project.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onShowToast('تم تنزيل حزمة المشروع كاملة بصيغة ZIP');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleApplyBalanceAdjust = async (target: UserProfile) => {
    const cDelta = Number.parseInt(adjustCoins, 10) || 0;
    const tDelta = Number.parseInt(adjustTickets, 10) || 0;
    if (cDelta === 0 && tDelta === 0) return;

    const updated = await adminAdjustUserBalance(target, cDelta, tDelta, adjustReason);
    setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
    setEditingUserUid(null);
    setAdjustCoins('0');
    setAdjustTickets('0');
    onShowToast(`تم تحديث رصيد ${target.displayName}`);
  };

  const handleToggleUserStatus = async (target: UserProfile) => {
    const updated = await adminToggleUserStatus(target);
    setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
    onShowToast(
      updated.status === 'suspended'
        ? `تم إيقاف حساب ${target.displayName}`
        : `تم تفعيل حساب ${target.displayName}`
    );
  };

  const handleReviewRedemption = async (
    reqItem: RedemptionRequest,
    decision: 'completed' | 'failed'
  ) => {
    if (busyRedemptionId) return;
    const adminUid = auth.currentUser?.uid;
    if (!adminUid) {
      onShowToast('يرجى تسجيل الدخول بحساب المالك أولاً');
      return;
    }

    setBusyRedemptionId(reqItem.id);
    try {
      const note = redemptionNotes[reqItem.id] || '';
      await adminReviewRedemption(reqItem, decision, adminUid, note);
      await loadAdminData();
      if (expandedAuditId === reqItem.id) {
        const logs = await fetchRedemptionAuditLogs(reqItem.id);
        setAuditLogsByRedemption((prev) => ({ ...prev, [reqItem.id]: logs }));
      }
      onShowToast(
        decision === 'completed'
          ? `تم تأكيد تسليم العملية #${reqItem.referenceCode}`
          : `تم تعليم العملية #${reqItem.referenceCode} كفاشلة وإرجاع الرصيد للمستخدم`
      );
    } catch (err) {
      onShowToast(
        err instanceof BusinessRuleError
          ? err.message
          : 'تعذر تحديث حالة العملية. تحقق من الصلاحيات والاتصال.'
      );
    } finally {
      setBusyRedemptionId(null);
    }
  };

  const handleToggleAudit = async (redemptionId: string) => {
    if (expandedAuditId === redemptionId) {
      setExpandedAuditId(null);
      return;
    }
    setExpandedAuditId(redemptionId);
    setLoadingAuditId(redemptionId);
    try {
      const logs = await fetchRedemptionAuditLogs(redemptionId);
      setAuditLogsByRedemption((prev) => ({ ...prev, [redemptionId]: logs }));
    } catch {
      onShowToast('تعذر تحميل سجل التدقيق لهذه العملية');
    } finally {
      setLoadingAuditId(null);
    }
  };

  const handleResolveDispute = async (
    dispute: RedemptionDispute,
    resolution: 'delivered' | 'refunded' | 'rejected'
  ) => {
    if (busyDisputeId) return;
    const adminUid = auth.currentUser?.uid;
    if (!adminUid) {
      onShowToast('يرجى تسجيل الدخول بحساب المالك أولاً');
      return;
    }

    setBusyDisputeId(dispute.id);
    try {
      await adminResolveDispute({
        dispute,
        resolution,
        adminNote: disputeNotes[dispute.id] || '',
        adminUid,
      });
      await loadAdminData();
      onShowToast(
        resolution === 'refunded'
          ? `تم قبول البلاغ #${dispute.referenceCode} وإرجاع النقاط تلقائياً`
          : resolution === 'delivered'
          ? `تم تأكيد وصول المكافأة وإغلاق البلاغ #${dispute.referenceCode}`
          : `تم رفض البلاغ #${dispute.referenceCode} وإغلاقه`
      );
    } catch (err) {
      onShowToast(
        err instanceof BusinessRuleError
          ? err.message
          : 'تعذر معالجة البلاغ. تحقق من الصلاحيات والاتصال.'
      );
    } finally {
      setBusyDisputeId(null);
    }
  };

  const handleToggleReward = async (item: RewardCatalogItem) => {
    const updated: RewardCatalogItem = {
      ...item,
      enabled: !item.enabled,
      noteText: !item.enabled
        ? item.requiresFundingApproval
          ? 'مفعل بواسطة الإدارة'
          : item.noteText
        : 'موقوف من الإدارة',
    };
    await adminSaveRewardItem(updated);
    const next = catalog.map((c) => (c.id === updated.id ? updated : c));
    setCatalog(next);
    onCatalogUpdated(next);
    onShowToast(updated.enabled ? `تم تفعيل "${item.title}"` : `تم إيقاف "${item.title}"`);
  };

  const totalCoins = users.reduce((sum, u) => sum + (u.coins || 0), 0);
  const totalReferrals = users.reduce((sum, u) => sum + (u.referralsCount || 0), 0);
  const pendingRedemptionsCount = redemptions.filter(
    (r) => !r.refunded && (r.status === 'processing' || r.status === 'pending')
  ).length;
  const openDisputesCount = disputes.filter((d) => d.status === 'open').length;

  const filteredRedemptions = redemptions.filter((r) => {
    const isRefunded = Boolean(r.refunded) || r.status === 'failed' || r.status === 'rejected';
    const isCompleted = !isRefunded && r.status === 'completed';
    const isProcessing = !isRefunded && !isCompleted;

    if (redemptionFilter === 'processing' && !isProcessing) return false;
    if (redemptionFilter === 'completed' && !isCompleted) return false;
    if (redemptionFilter === 'failed' && !isRefunded) return false;

    const q = redemptionSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      r.referenceCode.toLowerCase().includes(q) ||
      (r.userName || '').toLowerCase().includes(q) ||
      r.destination.toLowerCase().includes(q) ||
      r.rewardTitle.toLowerCase().includes(q)
    );
  });

  const renderAuditActionLabel = (action: RedemptionAuditEntry['action']) => {
    switch (action) {
      case 'created':
        return 'إنشاء وحجز الرصيد';
      case 'completed':
        return 'تأكيد التسليم';
      case 'failed_refunded':
        return 'فشل واسترداد تلقائي';
      case 'dispute_opened':
        return 'فتح بلاغ من المستخدم';
      case 'dispute_resolved':
        return 'حسم البلاغ إدارياً';
      default:
        return action;
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <section className="bg-gradient-to-l from-[#0F172A] to-[#1E293B] text-white rounded-b-[32px] md:rounded-3xl p-6 md:p-8 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl md:text-3xl font-extrabold">
              لوحة تحكم المالك والإدارة
            </h1>
            <p className="text-xs md:text-sm text-slate-300">
              إدارة المستخدمين، حماية النقاط، مراجعة الاستبدال، البلاغات، وتصدير المشروع
            </p>
          </div>
          <button
            onClick={loadAdminData}
            disabled={loading}
            className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث البيانات</span>
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 p-1 bg-black/25 rounded-2xl">
          <button
            onClick={() => setSection('overview')}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              section === 'overview' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
            }`}
          >
            نظرة عامة والتصدير
          </button>
          <button
            onClick={() => setSection('users')}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              section === 'users' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
            }`}
          >
            المستخدمون ({users.length})
          </button>
          <button
            onClick={() => setSection('redemptions')}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              section === 'redemptions' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
            }`}
          >
            الاستبدالات ({pendingRedemptionsCount})
          </button>
          <button
            onClick={() => setSection('disputes')}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              section === 'disputes' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
            }`}
          >
            الشكاوى ({openDisputesCount})
          </button>
          <button
            onClick={() => setSection('rewards')}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              section === 'rewards' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
            }`}
          >
            المكافآت والسياسات
          </button>
        </div>
      </section>

      <div className="px-4 md:px-0 space-y-6">
        {section === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-1">
                <p className="text-xs text-slate-500">إجمالي المستخدمين</p>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                  {users.length}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  إجمالي الإحالات: {totalReferrals}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-1">
                <p className="text-xs text-slate-500">إجمالي النقاط المتداولة</p>
                <p className="text-2xl font-extrabold text-amber-600 tabular-nums">
                  {totalCoins.toLocaleString('en-US')}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-1">
                <p className="text-xs text-slate-500">عمليات قيد المعالجة</p>
                <p className="text-2xl font-extrabold text-blue-600 tabular-nums">
                  {pendingRedemptionsCount}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-1">
                <p className="text-xs text-slate-500">بلاغات مفتوحة</p>
                <p className="text-2xl font-extrabold text-rose-600 tabular-nums">
                  {openDisputesCount}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* ZIP Project Export + Android AAB Packaging */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Archive className="w-5 h-5 text-blue-600" />
                  <h2 className="font-display text-lg font-extrabold text-slate-900">
                    تصدير المشروع وتجهيز Google Play
                  </h2>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  قم بتنزيل كامل الشيفرة البرمجية مع إعدادات Capacitor وBubblewrap (TWA) وقواعد Firebase ودليل بناء ملف <code dir="ltr" className="px-1 rounded bg-slate-100">.aab</code> لتطوير المشروع محلياً ونشره على Google Play.
                </p>

                <div className="space-y-2.5 pt-1">
                  <button
                    onClick={handleDownloadProjectZip}
                    disabled={downloadingZip}
                    className="w-full min-h-[48px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <FileArchive className="w-4 h-4" />
                    <span>
                      {downloadingZip ? 'جاري تجهيز ملف ZIP...' : 'تنزيل المشروع كاملاً (ZIP)'}
                    </span>
                  </button>

                  <button
                    onClick={onOpenAndroidGuide}
                    className="w-full min-h-[48px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>دليل بناء ملف Android APK / AAB</span>
                  </button>
                </div>
              </div>

              {/* AdMob & Play Policy Readiness */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 space-y-4">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  <h2 className="font-display text-lg font-extrabold text-slate-900">
                    جاهزية الأمان وسياسات Google Play
                  </h2>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 border border-slate-200">
                    <span className="font-semibold text-slate-700">حماية النقاط والاستبدال الذري</span>
                    <span className="font-bold text-emerald-700">مفعّلة (مع منع التكرار)</span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 border border-slate-200">
                    <span className="font-semibold text-slate-700">حالة Google AdMob SSV</span>
                    <span
                      className={`font-bold ${
                        adStatus?.configured ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {adStatus?.configured ? 'مربوط ومُفعّل' : 'غير مربوط (آمن — لا تُمنح نقاط)'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 border border-slate-200">
                    <span className="font-semibold text-slate-700">الجوائز النقدية وبطاقات الشحن</span>
                    <span className="font-bold text-slate-800">
                      {catalog.some((c) => c.requiresFundingApproval && c.enabled)
                        ? 'مفعّلة (تأكد من التمويل)'
                        : 'مقفلة لحين تأمين التمويل'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {section === 'users' && (
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-600" />
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                إدارة المستخدمين والأرصدة
              </h2>
            </div>

            {users.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">لا يوجد مستخدمون مسجلون بعد.</p>
            ) : (
              <div className="space-y-3">
                {users.map((u) => (
                  <div
                    key={u.uid}
                    className="rounded-2xl border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900">{u.displayName}</span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={`text-xs font-bold ${
                              u.status === 'suspended' ? 'text-rose-600' : 'text-emerald-600'
                            }`}
                          >
                            {u.status === 'suspended' ? 'موقوف' : 'نشط'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5" dir="ltr">
                          {u.email}
                        </p>
                        <p className="text-xs text-slate-600 mt-1 tabular-nums">
                          {u.coins.toLocaleString('en-US')} عملة · {u.tickets} تذكرة · كود:{' '}
                          <span className="font-mono">{u.referralCode}</span> · إحالات: {u.referralsCount}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() =>
                            setEditingUserUid(editingUserUid === u.uid ? null : u.uid)
                          }
                          className="min-h-[40px] px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold"
                        >
                          تعديل الرصيد
                        </button>
                        <button
                          onClick={() => handleToggleUserStatus(u)}
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-bold ${
                            u.status === 'suspended'
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                          }`}
                        >
                          {u.status === 'suspended' ? 'إعادة تفعيل' : 'إيقاف الحساب'}
                        </button>
                      </div>
                    </div>

                    {editingUserUid === u.uid && (
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100">
                        <input
                          type="number"
                          value={adjustCoins}
                          onChange={(e) => setAdjustCoins(e.target.value)}
                          placeholder="تعديل العملات (+ أو -)"
                          className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs tabular-nums"
                        />
                        <input
                          type="number"
                          value={adjustTickets}
                          onChange={(e) => setAdjustTickets(e.target.value)}
                          placeholder="تعديل التذاكر"
                          className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs tabular-nums"
                        />
                        <input
                          type="text"
                          value={adjustReason}
                          onChange={(e) => setAdjustReason(e.target.value)}
                          placeholder="السبب"
                          className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs"
                        />
                        <button
                          onClick={() => handleApplyBalanceAdjust(u)}
                          className="min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                        >
                          حفظ التعديل
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'redemptions' && (
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Coins className="w-5 h-5 text-amber-600" />
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  مراجعة العمليات والاستبدال وسجل التدقيق
                </h2>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={redemptionSearch}
                  onChange={(e) => setRedemptionSearch(e.target.value)}
                  placeholder="ابحث برقم العملية (#TXN) أو اسم المستخدم أو المستلم..."
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 pr-9 pl-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', 'الكل'],
                    ['processing', 'قيد المعالجة'],
                    ['completed', 'ناجح'],
                    ['failed', 'فاشل / مسترد'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setRedemptionFilter(key)}
                    className={`min-h-[42px] px-3 rounded-xl text-xs font-bold transition-colors ${
                      redemptionFilter === key
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredRedemptions.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                لا توجد عمليات مطابقة للبحث أو التصفية الحالية.
              </p>
            ) : (
              <div className="space-y-3">
                {filteredRedemptions.map((r) => {
                  const isRefunded =
                    Boolean(r.refunded) || r.status === 'failed' || r.status === 'rejected';
                  const isCompleted = !isRefunded && r.status === 'completed';
                  const isBusy = busyRedemptionId === r.id;
                  const auditOpen = expandedAuditId === r.id;
                  const logs = auditLogsByRedemption[r.id] || [];

                  return (
                    <div
                      key={r.id}
                      className="rounded-2xl border border-slate-200 p-4 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-sm text-slate-900">{r.rewardTitle}</p>
                            <span
                              className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px]"
                              dir="ltr"
                            >
                              #{r.referenceCode}
                            </span>
                          </div>
                          <p className="text-slate-600">
                            المستخدم: {r.userName || r.uid} · المستلم: {r.destination}
                          </p>
                          <p className="text-slate-500 tabular-nums">
                            {r.costCoins.toLocaleString('en-US')} عملة · {r.costTickets} تذاكر ·{' '}
                            {new Date(r.createdAtMs).toLocaleString('ar-EG')}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {isRefunded ? (
                            <span className="inline-flex items-center gap-1 font-bold text-rose-700">
                              <RotateCcw className="w-4 h-4" />
                              <span>فاشل — تم استرداد النقاط</span>
                            </span>
                          ) : isCompleted ? (
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>ناجح (تم التسليم)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                              <Clock className="w-4 h-4" />
                              <span>قيد المعالجة</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {r.adminNote && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-slate-700">
                          <span className="font-bold">الملاحظة المسجلة: </span>
                          <span>{r.adminNote}</span>
                        </div>
                      )}

                      {!isRefunded && (
                        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                          <input
                            type="text"
                            maxLength={240}
                            value={redemptionNotes[r.id] || ''}
                            onChange={(e) =>
                              setRedemptionNotes((prev) => ({
                                ...prev,
                                [r.id]: e.target.value,
                              }))
                            }
                            placeholder="ملاحظة إدارية اختيارية (سبب الفشل أو تأكيد التسليم)..."
                            className="flex-1 min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            {!isCompleted && (
                              <button
                                onClick={() => handleReviewRedemption(r, 'completed')}
                                disabled={isBusy}
                                className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-bold inline-flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>تأكيد التسليم (ناجح)</span>
                              </button>
                            )}
                            <button
                              onClick={() => handleReviewRedemption(r, 'failed')}
                              disabled={isBusy}
                              className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white font-bold inline-flex items-center gap-1"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>
                                {isCompleted
                                  ? 'تعليم كفاشل واسترداد النقاط'
                                  : 'فشل وإرجاع النقاط تلقائياً'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleToggleAudit(r.id)}
                          className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1.5"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>{auditOpen ? 'إخفاء سجل التدقيق' : 'عرض سجل التدقيق'}</span>
                        </button>
                      </div>

                      {auditOpen && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                          <p className="font-bold text-slate-800">سجل التدقيق الزمني للعملية</p>
                          {loadingAuditId === r.id ? (
                            <p className="text-slate-500">جاري تحميل السجل...</p>
                          ) : logs.length === 0 ? (
                            <p className="text-slate-500">لا توجد قيود تدقيق مسجلة لهذه العملية.</p>
                          ) : (
                            <div className="space-y-1.5">
                              {logs.map((log) => (
                                <div
                                  key={log.id}
                                  className="rounded-lg bg-white border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                                >
                                  <div className="space-y-0.5">
                                    <p className="font-bold text-slate-800">
                                      {renderAuditActionLabel(log.action)} ({log.statusBefore} ←{' '}
                                      {log.statusAfter})
                                    </p>
                                    <p className="text-slate-600">{log.note}</p>
                                  </div>
                                  <div className="text-left text-slate-500 tabular-nums">
                                    {log.coinsDelta !== 0 && (
                                      <p
                                        className={`font-bold ${
                                          log.coinsDelta > 0 ? 'text-emerald-700' : 'text-rose-700'
                                        }`}
                                      >
                                        {log.coinsDelta > 0
                                          ? `+${log.coinsDelta}`
                                          : log.coinsDelta}{' '}
                                        عملة
                                      </p>
                                    )}
                                    <p>{new Date(log.createdAtMs).toLocaleString('ar-EG')}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {section === 'disputes' && (
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 space-y-4">
            <div className="flex items-center gap-2">
              <Flag className="w-5 h-5 text-rose-600" />
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                مراجعة الشكاوى وبلاغات عدم الوصول
              </h2>
            </div>

            {disputes.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                لا توجد شكاوى أو بلاغات مسجلة حتى الآن.
              </p>
            ) : (
              <div className="space-y-3">
                {disputes.map((d) => {
                  const isOpen = d.status === 'open';
                  const isBusy = busyDisputeId === d.id;

                  return (
                    <div
                      key={d.id}
                      className="rounded-2xl border border-slate-200 p-4 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-sm text-slate-900">{d.rewardTitle}</p>
                            <span
                              className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px]"
                              dir="ltr"
                            >
                              #{d.referenceCode}
                            </span>
                          </div>
                          <p className="text-slate-600">
                            المستخدم: {d.userName || d.uid} · المستلم: {d.destination}
                          </p>
                          <p className="text-slate-500 tabular-nums">
                            {d.costCoins.toLocaleString('en-US')} عملة · {d.costTickets} تذاكر ·{' '}
                            {new Date(d.createdAtMs).toLocaleString('ar-EG')}
                          </p>
                        </div>

                        <span
                          className={`font-bold ${
                            isOpen
                              ? 'text-amber-700'
                              : d.status === 'resolved_refunded'
                              ? 'text-emerald-700'
                              : d.status === 'resolved_delivered'
                              ? 'text-blue-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {isOpen
                            ? 'بلاغ مفتوح للمراجعة'
                            : d.status === 'resolved_refunded'
                            ? 'مغلق: تم الاسترداد'
                            : d.status === 'resolved_delivered'
                            ? 'مغلق: تم التسليم'
                            : 'مغلق: مرفوض'}
                        </span>
                      </div>

                      <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-3 space-y-1 text-slate-800">
                        <p>
                          <span className="font-bold">سبب الشكوى: </span>
                          {d.reason}
                        </p>
                        {d.details && (
                          <p>
                            <span className="font-bold">التفاصيل: </span>
                            {d.details}
                          </p>
                        )}
                      </div>

                      {d.adminNote && !isOpen && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-slate-700">
                          <span className="font-bold">قرار الإدارة: </span>
                          <span>{d.adminNote}</span>
                        </div>
                      )}

                      {isOpen && (
                        <div className="space-y-2.5 pt-2 border-t border-slate-100">
                          <input
                            type="text"
                            maxLength={240}
                            value={disputeNotes[d.id] || ''}
                            onChange={(e) =>
                              setDisputeNotes((prev) => ({
                                ...prev,
                                [d.id]: e.target.value,
                              }))
                            }
                            placeholder="اكتب رد الإدارة أو نتيجة التحقق قبل اتخاذ القرار..."
                            className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs"
                          />

                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={() => handleResolveDispute(d, 'delivered')}
                              disabled={isBusy}
                              className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-bold inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>تأكيد الوصول للمستلم</span>
                            </button>
                            <button
                              onClick={() => handleResolveDispute(d, 'refunded')}
                              disabled={isBusy}
                              className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-bold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-4 h-4" />
                              <span>فشل التسليم وإرجاع النقاط</span>
                            </button>
                            <button
                              onClick={() => handleResolveDispute(d, 'rejected')}
                              disabled={isBusy}
                              className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white font-bold inline-flex items-center gap-1"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>رفض البلاغ</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {section === 'rewards' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-900 leading-relaxed">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>تنبيه التوافق مع Google Play:</strong> يُمنع تفعيل المكافآت النقدية أو بطاقات الهدايا قبل تأمين ميزانية الصرف، وإضافة شروط استخدام وسياسة خصوصية واضحة، وتوثيق طرق الدفع المعتمدة قانونياً في بلدك.
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 space-y-3">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-blue-600" />
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  كتالوج المكافآت والجوائز
                </h2>
              </div>

              <div className="space-y-3">
                {catalog.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{item.title}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs text-slate-500">{item.type}</span>
                      </div>
                      <p className="text-xs text-slate-600">{item.subtitle}</p>
                      <p className="text-xs font-semibold text-slate-500 tabular-nums">
                        {item.costCoins.toLocaleString('en-US')} عملة · {item.costTickets} تذاكر
                      </p>
                    </div>

                    <button
                      onClick={() => handleToggleReward(item)}
                      className={`min-h-[42px] px-4 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                        item.enabled
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                      }`}
                    >
                      {item.enabled ? 'مفعّلة (اضغط للإيقاف)' : 'موقوفة (اضغط للتفعيل)'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

