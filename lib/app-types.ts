export type KidSummary = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  age: number | null;
  hasPin: boolean;
  balance: number;
  earned: number;
  spent: number;
  youjia: number;
  week: number;
};

export type RecordView = {
  id: string;
  title: string;
  emoji: string;
  amount: number;
  note: string | null;
  createdAt: string;
  revokedAt: string | null;
  memberName?: string;
};

export type GiftView = {
  id: string;
  name: string;
  /** 心愿简介，孩子端可以点着听 */
  desc?: string;
  emoji: string;
  cost: number;
  stock: number | null;
  /** 单次兑换最多几个，默认 1；等于 1 时孩子端不出现数量选择 */
  maxQty?: number;
  active?: boolean;
};

export type RedemptionView = {
  id: string;
  giftName: string;
  giftEmoji: string;
  qty?: number;
  cost: number;
  status: 'pending' | 'done' | 'refunded';
  requestedAt: string;
  memberName?: string;
};

export type RewardView = { id: string; name: string; emoji: string; points: number };

export type PointMeta = { name: string; emoji: string };

export type KidState = {
  family: { name: string; code: string; pointName: string; pointEmoji: string };
  kid: KidSummary;
  kids?: { id: string; name: string; emoji: string; color: string }[];
  records: RecordView[];
  rewards: RewardView[];
  gifts: GiftView[];
  redemptions: RedemptionView[];
  /** 家长从家长中心进来预览时，孩子端只读 */
  preview?: boolean;
};

export type ParentHomeState = {
  name: string;
  point: PointMeta;
  kids: {
    id: string;
    name: string;
    emoji: string;
    color: string;
    birthdate: string | null;
    hasPin: boolean;
    stats: { balance: number; earned: number; spent: number; youjia: number; week: number };
  }[];
  rewards: RewardView[];
  pending: number;
  recent: RecordView[];
};

export type FamilyEntry = {
  family: {
    name: string;
    code: string;
    question: string | null;
    pointName: string;
    pointEmoji: string;
  };
  kids: { id: string; name: string; emoji: string; color: string }[];
};

export type MeState = {
  session: { role: 'parent' | 'kid'; id: string; name: string; familyId: string } | null;
  family: FamilyEntry['family'] | null;
  preview: boolean;
  previewKid: string | null;
};

export type ParentGiftsState = {
  point: PointMeta;
  gifts: (GiftView & { active: boolean })[];
  pending: {
    id: string;
    memberName: string;
    giftName: string;
    giftEmoji: string;
    qty?: number;
    cost: number;
    requestedAt: string;
  }[];
  total: number;
};

export type ParentRecordsState = {
  family: { name: string; code: string; pointName: string; pointEmoji: string };
  point: PointMeta;
  kids: { id: string; name: string; emoji: string; color: string }[];
  records: (RecordView & { memberName: string; kind: string; createdBy: string })[];
};

export type ParentSettingsState = {
  family: {
    id: string;
    code: string;
    name: string;
    question: string | null;
    pointName: string;
    pointEmoji: string;
  };
  members: {
    id: string;
    name: string;
    role: 'parent' | 'kid';
    emoji: string;
    color: string;
    hasPin: boolean;
    hasPassword: boolean;
    birthdate: string | null;
    phone: string | null;
  }[];
  parents: {
    id: string;
    name: string;
    emoji: string;
    color: string;
    phone: string | null;
    isOwner: boolean;
  }[];
  me: { id: string; name: string; emoji: string; hasPassword: boolean } | null;
  isOwner: boolean;
  rewards: RewardView[];
};
