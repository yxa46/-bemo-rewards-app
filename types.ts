export type ActiveTab = 'home' | 'family' | 'games' | 'messages' | 'profile' | 'admin';

export type TransactionType =
  | 'daily'
  | 'ad'
  | 'game_win'
  | 'game_loss'
  | 'task'
  | 'referral'
  | 'contest'
  | 'redeem'
  | 'admin_adjust';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  region: string;
  status: 'active' | 'suspended';
  vipLevel: number;
  coins: number;
  tickets: number;
  referralCode: string;
  referredBy: string;
  referralsCount: number;
  streakDays: number;
  lastDailyClaimDate: string;
  adsWatchedToday: number;
  adsResetDate: string;
  coinsEarnedToday: number;
  completedTasks: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  coins: number;
  vipLevel: number;
  referralsCount: number;
  updatedAt?: unknown;
}

export interface RewardTransaction {
  id: string;
  uid: string;
  type: TransactionType;
  title: string;
  description: string;
  coinsDelta: number;
  ticketsDelta: number;
  read: boolean;
  createdAtMs: number;
}

export type RedemptionStatus = 'processing' | 'pending' | 'completed' | 'failed' | 'rejected';

export interface RedemptionRequest {
  id: string;
  referenceCode: string;
  idempotencyKey?: string;
  uid: string;
  userName: string;
  rewardId: string;
  rewardTitle: string;
  costCoins: number;
  costTickets: number;
  destination: string;
  status: RedemptionStatus;
  refunded: boolean;
  adminNote?: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export type DisputeStatus = 'open' | 'resolved_delivered' | 'resolved_refunded' | 'rejected';
export type DisputeResolution = 'none' | 'delivered' | 'refunded' | 'rejected';

export interface RedemptionDispute {
  id: string;
  redemptionId: string;
  referenceCode: string;
  uid: string;
  userName: string;
  rewardTitle: string;
  destination: string;
  costCoins: number;
  costTickets: number;
  reason: string;
  details: string;
  status: DisputeStatus;
  resolution: DisputeResolution;
  adminNote: string;
  resolvedBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RedemptionAuditEntry {
  id: string;
  redemptionId: string;
  uid: string;
  actorUid: string;
  actorRole: 'user' | 'admin';
  action: 'created' | 'completed' | 'failed_refunded' | 'dispute_opened' | 'dispute_resolved';
  statusBefore: string;
  statusAfter: string;
  coinsDelta: number;
  ticketsDelta: number;
  note: string;
  createdAtMs: number;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  rewardTickets: number;
  actionLabel: string;
  category: 'daily' | 'social' | 'milestone';
}

export interface RewardCatalogItem {
  id: string;
  title: string;
  subtitle: string;
  costCoins: number;
  costTickets: number;
  noteText: string;
  type: 'digital' | 'contest' | 'cash' | 'giftcard';
  enabled: boolean;
  requiresFundingApproval: boolean;
}

export interface AdProviderStatus {
  configured: boolean;
  appIdConfigured: boolean;
  unitIdConfigured: boolean;
  ssvEnabled: boolean;
  provider: string;
  testMode?: boolean;
  testAppId?: string;
  testRewardedUnitId?: string;
  ssvCallbackPath?: string;
}
