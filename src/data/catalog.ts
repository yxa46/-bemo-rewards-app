import { RewardCatalogItem, TaskItem } from '../types';

export const ADMIN_OWNER_EMAIL = 'pphhffddss2156@gmail.com';

export const TASKS_CATALOG: TaskItem[] = [
  {
    id: 'task_daily_visit',
    title: 'تصفح العروض اليومية',
    description: 'قم بمراجعة قسم المكافآت والعروض المتاحة اليوم',
    rewardCoins: 150,
    rewardTickets: 1,
    actionLabel: 'إكمال المهمة',
    category: 'daily',
  },
  {
    id: 'task_play_minigame',
    title: 'جرب لعبة من منطقة الألعاب',
    description: 'العب أي جولة في قلب العملة أو خمن الرقم أو البطاقات',
    rewardCoins: 250,
    rewardTickets: 1,
    actionLabel: 'تحقق واستلم',
    category: 'daily',
  },
  {
    id: 'task_share_bemo',
    title: 'انسخ وشارك كود الدعوة',
    description: 'شارك كود الدعوة الخاص بك مع صديق لزيادة رصيدك',
    rewardCoins: 400,
    rewardTickets: 2,
    actionLabel: 'مشاركة واستلام',
    category: 'social',
  },
  {
    id: 'task_install_pwa',
    title: 'تجهيز التطبيق على الهاتف',
    description: 'احفظ تطبيق بيمو على شاشتك الرئيسية للوصول السريع',
    rewardCoins: 500,
    rewardTickets: 3,
    actionLabel: 'تأكيد واستلام',
    category: 'milestone',
  },
];

// Cash and gift card rewards default to enabled: false until the owner secures funding
// and verifies Google Play & regional legal compliance in the Admin Dashboard.
export const DEFAULT_REWARDS_CATALOG: RewardCatalogItem[] = [
  {
    id: 'digital_vip_boost',
    title: 'ترقية شارة VIP داخل التطبيق',
    subtitle: 'شارة مميزة في لوحة المتصدرين + 3 تذاكر سحب',
    costCoins: 2500,
    costTickets: 0,
    noteText: 'مكافأة رقمية فورية',
    type: 'digital',
    enabled: true,
    requiresFundingApproval: false,
  },
  {
    id: 'contest_weekly_draw',
    title: 'دخول السحب الأسبوعي للمتصدرين',
    subtitle: 'ادخل السحب التفاعلي داخل التطبيق باستخدام التذاكر',
    costCoins: 0,
    costTickets: 5,
    noteText: '5 تذاكر للدخول',
    type: 'contest',
    enabled: true,
    requiresFundingApproval: false,
  },
  {
    id: 'contest_coins_jackpot',
    title: 'مسابقة الجائزة الكبرى 100,000 عملة',
    subtitle: 'مضاعفة التذاكر الأسبوعية للمشتركين (نقاط افتراضية)',
    costCoins: 1000,
    costTickets: 2,
    noteText: '1,000 عملة + تذكرتان',
    type: 'contest',
    enabled: true,
    requiresFundingApproval: false,
  },
  {
    id: 'reward_usd_1',
    title: 'رصيد كاش 1$ دولار',
    subtitle: 'يتطلب تفعيل مزود الدفع والتمويل من لوحة الإدارة أولاً',
    costCoins: 5000,
    costTickets: 0,
    noteText: 'موقوف لحين تأمين التمويل',
    type: 'cash',
    enabled: false,
    requiresFundingApproval: true,
  },
  {
    id: 'reward_gplay_5',
    title: 'بطاقة Google Play 5$',
    subtitle: 'يتطلب توفير رصيد البطاقات والتحقق من سياسات المتجر',
    costCoins: 20000,
    costTickets: 0,
    noteText: 'موقوف لحين تأمين المصدر',
    type: 'giftcard',
    enabled: false,
    requiresFundingApproval: true,
  },
];

export const WHEEL_SEGMENTS = [
  { label: '500', value: 500, color: '#2563EB' },
  { label: '1,200', value: 1200, color: '#7C3AED' },
  { label: '250', value: 250, color: '#059669' },
  { label: '5,000', value: 5000, color: '#D97706' },
  { label: '100', value: 100, color: '#475569' },
  { label: '2,000', value: 2000, color: '#DB2777' },
  { label: '750', value: 750, color: '#0284C7' },
  { label: '50,000', value: 50000, color: '#B45309' },
];

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateReferralCode(seed: string): string {
  const clean = seed.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const prefix = (clean.slice(0, 4) || 'BEMO').padEnd(4, 'X');
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 90000;
  }
  const num = String(10000 + Math.abs(hash)).slice(0, 5);
  return `${prefix}${num}`;
}
