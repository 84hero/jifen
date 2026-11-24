import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defaultKidPin, hashKidPin } from './pin';

const dataDir = path.join(process.cwd(), 'data');
const backupDir = path.join(dataDir, 'backups');

const dbFile = process.env.DB_PATH ?? path.join(dataDir, 'family.db');
const store = globalThis as unknown as { __fpDb?: Database.Database };

/**
 * 懒初始化：模块被 import 时不碰数据库文件。
 * Next 在构建期会并行加载所有 route 模块，若在 import 阶段就建表，
 * 多个连接会对同一文件抢写锁并抛 SQLITE_BUSY。
 */
function getConn(): Database.Database {
  const existing = store.__fpDb;
  if (existing) return existing;

  fs.mkdirSync(backupDir, { recursive: true });
  const instance = new Database(dbFile);
  instance.pragma('busy_timeout = 5000');
  // Windows bind mount 下 WAL 文件可能变成“已删除但进程仍持有”的临时文件，
  // 表现是接口能读到刚写的数据，但宿主机 DB 文件不更新、容器重启后丢失。
  // 家庭积分写入量很小，用 DELETE 日志模式换取数据真正落盘。
  instance.pragma('journal_mode = DELETE');
  store.__fpDb = instance;

  createSchema();
  try {
    normalizeBirthdates();
    backfillDefaultKidPins();
  } catch {
    // 回填失败不影响主流程
  }
  try {
    dailyBackup();
  } catch {
    // 备份失败不影响主流程
  }
  return instance;
}

/** 历史数据有 20191218 这种无分隔格式，统一成 2019-12-18 */
function normalizeBirthdates(): void {
  db.prepare(
    `UPDATE members
     SET birthdate = substr(birthdate, 1, 4) || '-' || substr(birthdate, 5, 2) || '-' || substr(birthdate, 7, 2)
     WHERE birthdate IS NOT NULL AND length(birthdate) = 8 AND birthdate NOT LIKE '%-%'`,
  ).run();
}

/** 老家庭里没有支付密码的孩子，用生日月日补一个默认 PIN；不覆盖已经设置过的密码 */
function backfillDefaultKidPins(): void {
  const rows = db
    .prepare("SELECT id, birthdate FROM members WHERE role='kid' AND pin_hash IS NULL AND birthdate IS NOT NULL")
    .all() as { id: string; birthdate: string }[];
  if (rows.length === 0) return;
  const update = db.prepare('UPDATE members SET pin_hash=? WHERE id=? AND pin_hash IS NULL');
  for (const row of rows) {
    const pin = defaultKidPin(row.birthdate);
    if (pin) update.run(hashKidPin(pin), row.id);
  }
}

export const db: Database.Database = new Proxy({} as Database.Database, {
  get(_target, prop) {
    const conn = getConn();
    const value = Reflect.get(conn as object, prop, conn) as unknown;
    return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(conn) : value;
  },
});

export type Role = 'parent' | 'kid';

export type Member = {
  id: string;
  familyId: string;
  name: string;
  role: Role;
  emoji: string;
  color: string;
  phone: string | null;
  birthdate: string | null;
  hasPin: boolean;
  hasPassword: boolean;
};

export type MemberRow = Member & { pin_hash: string | null; password_hash: string | null; sort: number; sessionVersion: number };

export type Family = {
  id: string;
  code: string;
  name: string;
  ownerMemberId: string | null;
  question: string | null;
  /** 家庭自定义的积分名称，例如「积分」「钻石」「金币」 */
  pointName: string;
  /** 积分图标，一个 emoji */
  pointEmoji: string;
};

export type RecordRow = {
  id: string;
  familyId: string;
  memberId: string;
  memberName: string;
  kind: string;
  title: string;
  emoji: string;
  amount: number;
  note: string | null;
  createdBy: string;
  createdAt: string;
  revokedAt: string | null;
};

export type RewardItem = {
  id: string;
  name: string;
  emoji: string;
  points: number;
  isCommon: boolean;
  isYoujia: boolean;
  archived: boolean;
};

export type Gift = {
  id: string;
  name: string;
  emoji: string;
  cost: number;
  stock: number | null;
  active: boolean;
};

export type RedemptionRow = {
  id: string;
  memberId: string;
  memberName: string;
  giftId: string;
  giftName: string;
  giftEmoji: string;
  cost: number;
  status: 'pending' | 'done' | 'refunded';
  requestedAt: string;
  handledAt: string | null;
  handledBy: string | null;
};

export type KidStats = {
  balance: number;
  earned: number;
  spent: number;
  week: number;
  youjia: number;
  pending: number;
};

const COLORS = ['#FF8A3D', '#3AA8FF', '#7C6CFF', '#2ED47A', '#FF5C8A', '#F2B01E'];

/** 所有主键统一用 UUID（v4），方便多端合并、也避免暴露记录数量 */
export function newId(): string {
  return crypto.randomUUID();
}

function str(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

function mapMember(row: Record<string, unknown>): Member {
  return {
    id: str(row.id),
    familyId: str(row.family_id),
    name: String(row.name),
    role: row.role === 'parent' ? 'parent' : 'kid',
    emoji: String(row.emoji ?? '🙂'),
    color: String(row.color ?? '#FF8A3D'),
    phone: (row.phone as string | null) ?? null,
    birthdate: (row.birthdate as string | null) ?? null,
    hasPin: Boolean(row.pin_hash),
    hasPassword: Boolean(row.password_hash),
  };
}

function mapFamily(row: Record<string, unknown>): Family {
  return {
    id: str(row.id),
    code: String(row.code),
    name: String(row.name),
    ownerMemberId: row.owner_member_id === null || row.owner_member_id === undefined ? null : str(row.owner_member_id),
    question: (row.reset_question as string | null) ?? null,
    pointName: String(row.point_name ?? '积分'),
    pointEmoji: String(row.point_emoji ?? '💰'),
  };
}

// ---------------- 家庭 ----------------

export function getFamily(id: string): Family | null {
  if (!id) return null;
  const row = db.prepare('SELECT * FROM families WHERE id=?').get(id) as Record<string, unknown> | undefined;
  return row ? mapFamily(row) : null;
}

export function getFamilyByCode(code: string): Family | null {
  const row = db.prepare('SELECT * FROM families WHERE code = ? COLLATE NOCASE').get(code) as
    | Record<string, unknown>
    | undefined;
  return row ? mapFamily(row) : null;
}

export function isCodeTaken(code: string): boolean {
  const row = db.prepare('SELECT 1 AS x FROM families WHERE code = ? COLLATE NOCASE').get(code);
  return Boolean(row);
}

export function createFamily(input: { code: string; name: string }): Family {
  const id = newId();
  db.prepare('INSERT INTO families (id, code, name) VALUES (?, ?, ?)').run(id, input.code, input.name.slice(0, 20));
  return getFamily(id)!;
}

export function claimFamilyOwner(familyId: string, memberId: string, question: string, answerHash: string): void {
  db.prepare('UPDATE families SET owner_member_id=?, reset_question=?, reset_answer_hash=? WHERE id=?').run(
    memberId,
    question,
    answerHash,
    familyId,
  );
}

export function updateFamilySecurity(familyId: string, question: string, answerHash: string): void {
  db.prepare('UPDATE families SET reset_question=?, reset_answer_hash=? WHERE id=?').run(question, answerHash, familyId);
}

/** 家长自定义积分名称和图标（孩子端与家长端共用） */
export function updateFamilyPoints(familyId: string, pointName: string, pointEmoji: string): void {
  db.prepare('UPDATE families SET point_name=?, point_emoji=? WHERE id=?').run(pointName, pointEmoji, familyId);
}

/** 注销家庭：删除家庭下的全部成员、积分、心愿和兑换记录 */
export function deleteFamilyData(familyId: string): void {
  const memberIds = (db.prepare('SELECT id FROM members WHERE family_id=?').all(familyId) as { id: string }[]).map(
    (m) => m.id,
  );
  const tx = db.transaction(() => {
    if (memberIds.length) {
      const marks = memberIds.map(() => '?').join(',');
      db.prepare(`DELETE FROM point_records WHERE member_id IN (${marks})`).run(...memberIds);
      db.prepare(`DELETE FROM redemptions WHERE member_id IN (${marks})`).run(...memberIds);
    }
    db.prepare('DELETE FROM gifts WHERE family_id=?').run(familyId);
    db.prepare('DELETE FROM reward_items WHERE family_id=?').run(familyId);
    db.prepare('DELETE FROM members WHERE family_id=?').run(familyId);
    db.prepare('DELETE FROM families WHERE id=?').run(familyId);
  });
  tx();
}

export function getFamilyAnswerHash(familyId: string): string | null {
  const row = db.prepare('SELECT reset_answer_hash FROM families WHERE id=?').get(familyId) as
    | { reset_answer_hash: string | null }
    | undefined;
  return row?.reset_answer_hash ?? null;
}

// ---------------- 成员 ----------------

export function listMembers(familyId: string, role?: Role): Member[] {
  const rows = role
    ? (db
        .prepare('SELECT * FROM members WHERE family_id=? AND role=? ORDER BY sort, rowid')
        .all(familyId, role) as Record<string, unknown>[])
    : (db.prepare('SELECT * FROM members WHERE family_id=? ORDER BY sort, rowid').all(familyId) as Record<
        string,
        unknown
      >[]);
  return rows.map(mapMember);
}

export function getMemberRow(id: string): MemberRow | null {
  if (!id) return null;
  const row = db.prepare('SELECT * FROM members WHERE id=?').get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    ...mapMember(row),
    pin_hash: (row.pin_hash as string | null) ?? null,
    password_hash: (row.password_hash as string | null) ?? null,
    sort: Number(row.sort ?? 0),
    sessionVersion: Number(row.session_version ?? 1),
  };
}

export function findParentsByPhone(phone: string): MemberRow[] {
  const rows = db
    .prepare("SELECT * FROM members WHERE role='parent' AND phone=? ORDER BY created_at, id")
    .all(phone) as Record<string, unknown>[];
  return rows.map((row) => ({
    ...mapMember(row),
    pin_hash: (row.pin_hash as string | null) ?? null,
    password_hash: (row.password_hash as string | null) ?? null,
    sort: Number(row.sort ?? 0),
    sessionVersion: Number(row.session_version ?? 1),
  }));
}

export function findParentByPhone(familyId: string, phone: string): MemberRow | null {
  const row = db
    .prepare("SELECT * FROM members WHERE family_id=? AND role='parent' AND phone=?")
    .get(familyId, phone) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    ...mapMember(row),
    pin_hash: (row.pin_hash as string | null) ?? null,
    password_hash: (row.password_hash as string | null) ?? null,
    sort: Number(row.sort ?? 0),
    sessionVersion: Number(row.session_version ?? 1),
  };
}

export function createMember(input: {
  familyId: string;
  name: string;
  role: Role;
  emoji: string;
  color?: string;
  pinHash?: string | null;
  phone?: string | null;
  passwordHash?: string | null;
  birthdate?: string | null;
}): MemberRow {
  const next = db
    .prepare('SELECT COALESCE(MAX(sort), 0) + 1 AS s FROM members WHERE family_id=?')
    .get(input.familyId) as { s: number };
  const color = input.color ?? COLORS[next.s % COLORS.length];
  const id = newId();
  db.prepare(
    'INSERT INTO members (id, family_id, name, role, emoji, color, pin_hash, phone, password_hash, birthdate, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    id,
    input.familyId,
    input.name,
    input.role,
    input.emoji,
    color,
    input.pinHash ?? null,
    input.phone ?? null,
    input.passwordHash ?? null,
    input.birthdate ?? null,
    next.s,
  );
  return getMemberRow(id)!;
}

export function updateMember(
  id: string,
  patch: {
    name?: string;
    emoji?: string;
    color?: string;
    pinHash?: string | null;
    phone?: string | null;
    passwordHash?: string | null;
    birthdate?: string | null;
  },
): void {
  const current = getMemberRow(id);
  if (!current) return;
  db.prepare(
    'UPDATE members SET name=?, emoji=?, color=?, pin_hash=?, phone=?, password_hash=?, birthdate=? WHERE id=?',
  ).run(
    patch.name ?? current.name,
    patch.emoji ?? current.emoji,
    patch.color ?? current.color,
    patch.pinHash === undefined ? current.pin_hash : patch.pinHash,
    patch.phone === undefined ? current.phone : patch.phone,
    patch.passwordHash === undefined ? current.password_hash : patch.passwordHash,
    patch.birthdate === undefined ? current.birthdate : patch.birthdate,
    id,
  );
}

/** 使某个成员的所有旧会话失效；返回新的版本号 */
export function bumpSessionVersion(id: string, delta = 1): number {
  const row = db.prepare('SELECT session_version FROM members WHERE id=?').get(id) as
    | { session_version: number }
    | undefined;
  const next = Number(row?.session_version ?? 1) + delta;
  db.prepare('UPDATE members SET session_version=? WHERE id=?').run(next, id);
  return next;
}

export function memberRecordCount(id: string): number {
  const a = db.prepare('SELECT COUNT(*) AS c FROM point_records WHERE member_id=?').get(id) as { c: number };
  const b = db.prepare('SELECT COUNT(*) AS c FROM redemptions WHERE member_id=?').get(id) as { c: number };
  return a.c + b.c;
}

export function deleteMember(id: string): void {
  db.prepare('DELETE FROM members WHERE id=?').run(id);
}

export function kidStats(id: string): KidStats {
  const base = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) AS earned,
              COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) AS spent
       FROM point_records WHERE member_id=? AND revoked_at IS NULL`,
    )
    .get(id) as { earned: number; spent: number };

  const week = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) AS v
       FROM point_records
       WHERE member_id=? AND revoked_at IS NULL AND created_at >= datetime('now','localtime','-6 days')`,
    )
    .get(id) as { v: number };

  const yj = db
    .prepare(
      `SELECT COALESCE(SUM(r.amount), 0) AS v
       FROM point_records r JOIN reward_items i ON i.id = r.reward_item_id
       WHERE r.member_id=? AND r.revoked_at IS NULL AND i.is_youjia = 1`,
    )
    .get(id) as { v: number };

  const pend = db
    .prepare("SELECT COUNT(*) AS c FROM redemptions WHERE member_id=? AND status='pending'")
    .get(id) as { c: number };

  return {
    balance: base.earned - base.spent,
    earned: base.earned,
    spent: base.spent,
    week: week.v,
    youjia: yj.v,
    pending: pend.c,
  };
}

// ---------------- 积分流水 ----------------

function mapRecord(r: Record<string, unknown>): RecordRow {
  return {
    id: str(r.id),
    familyId: str(r.family_id),
    memberId: str(r.member_id),
    memberName: String(r.member_name),
    kind: String(r.kind),
    title: String(r.title),
    emoji: String(r.emoji ?? '⭐'),
    amount: Number(r.amount),
    note: (r.note as string | null) ?? null,
    createdBy: String(r.created_by ?? '家长'),
    createdAt: String(r.created_at),
    revokedAt: (r.revoked_at as string | null) ?? null,
  };
}

export function listRecords(
  familyId: string,
  opts: { kidId?: string; limit?: number; kind?: string } = {},
): RecordRow[] {
  const limit = Math.min(200, Math.max(1, opts.limit ?? 30));
  const where: string[] = ['m.family_id = ?'];
  const params: unknown[] = [familyId];
  if (opts.kidId) {
    where.push('r.member_id = ?');
    params.push(opts.kidId);
  }
  if (opts.kind === 'earn') where.push('r.amount > 0');
  if (opts.kind === 'spend') where.push('r.amount < 0');
  const sql = `SELECT r.*, m.name AS member_name, m.family_id AS family_id
               FROM point_records r JOIN members m ON m.id = r.member_id
               WHERE ${where.join(' AND ')}
               ORDER BY r.created_at DESC, r.rowid DESC
               LIMIT ?`;
  const rows = db.prepare(sql).all(...params, limit) as Record<string, unknown>[];
  return rows.map(mapRecord);
}

export function getRecord(id: string): RecordRow | null {
  if (!id) return null;
  const r = db
    .prepare(
      `SELECT r.*, m.name AS member_name, m.family_id AS family_id
       FROM point_records r JOIN members m ON m.id = r.member_id WHERE r.id=?`,
    )
    .get(id) as Record<string, unknown> | undefined;
  return r ? mapRecord(r) : null;
}

export function addPointsRecord(input: {
  memberId: string;
  kind: 'reward' | 'deduct' | 'adjust' | 'redeem' | 'refund';
  title: string;
  emoji: string;
  amount: number;
  note?: string | null;
  rewardItemId?: string | null;
  giftId?: string | null;
  createdBy: string;
}): string {
  const id = newId();
  db.prepare(
    `INSERT INTO point_records (id, member_id, kind, title, emoji, amount, note, reward_item_id, gift_id, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.memberId,
    input.kind,
    input.title,
    input.emoji,
    input.amount,
    input.note ?? null,
    input.rewardItemId ?? null,
    input.giftId ?? null,
    input.createdBy,
  );
  return id;
}

export function revokeRecord(id: string, note: string): void {
  db.prepare(
    `UPDATE point_records SET revoked_at = datetime('now','localtime'), revoke_note = ?
     WHERE id=? AND revoked_at IS NULL AND kind IN ('reward','deduct','adjust')`,
  ).run(note, id);
}

// ---------------- 奖励项 ----------------

function mapReward(r: Record<string, unknown>): RewardItem {
  return {
    id: str(r.id),
    name: String(r.name),
    emoji: String(r.emoji),
    points: Number(r.points),
    isCommon: Boolean(r.is_common),
    isYoujia: Boolean(r.is_youjia),
    archived: Boolean(r.archived),
  };
}

export function listRewards(
  familyId: string,
  opts: { commonOnly?: boolean; includeArchived?: boolean } = {},
): RewardItem[] {
  const where: string[] = ['family_id = ?'];
  if (opts.commonOnly) where.push('is_common = 1');
  if (!opts.includeArchived) where.push('archived = 0');
  const rows = db
    .prepare(`SELECT * FROM reward_items WHERE ${where.join(' AND ')} ORDER BY sort, rowid`)
    .all(familyId) as Record<string, unknown>[];
  return rows.map(mapReward);
}

export function getReward(id: string): RewardItem | null {
  if (!id) return null;
  const r = db.prepare('SELECT * FROM reward_items WHERE id=?').get(id) as Record<string, unknown> | undefined;
  return r ? mapReward(r) : null;
}

export function createReward(
  familyId: string,
  input: { name: string; emoji: string; points: number; isCommon?: boolean; isYoujia?: boolean },
): RewardItem {
  const next = db
    .prepare('SELECT COALESCE(MAX(sort), 0) + 1 AS s FROM reward_items WHERE family_id=?')
    .get(familyId) as { s: number };
  const id = newId();
  db.prepare(
    'INSERT INTO reward_items (id, family_id, name, emoji, points, is_common, is_youjia, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(id, familyId, input.name, input.emoji, input.points, input.isCommon ? 1 : 0, input.isYoujia ? 1 : 0, next.s);
  return getReward(id)!;
}

export function updateReward(
  id: string,
  patch: { name?: string; emoji?: string; points?: number; isCommon?: boolean; archived?: boolean },
): void {
  const cur = getReward(id);
  if (!cur) return;
  db.prepare('UPDATE reward_items SET name=?, emoji=?, points=?, is_common=?, archived=? WHERE id=?').run(
    patch.name ?? cur.name,
    patch.emoji ?? cur.emoji,
    patch.points ?? cur.points,
    (patch.isCommon ?? cur.isCommon) ? 1 : 0,
    (patch.archived ?? cur.archived) ? 1 : 0,
    id,
  );
}

export function deleteReward(id: string): void {
  db.prepare('DELETE FROM reward_items WHERE id=?').run(id);
}

// ---------------- 心愿 ----------------

function mapGift(r: Record<string, unknown>): Gift {
  return {
    id: str(r.id),
    name: String(r.name),
    emoji: String(r.emoji),
    cost: Number(r.cost),
    stock: r.stock === null || r.stock === undefined ? null : Number(r.stock),
    active: Boolean(r.active),
  };
}

export function listGifts(familyId: string, opts: { activeOnly?: boolean } = {}): Gift[] {
  const sql = `SELECT * FROM gifts WHERE family_id = ?${opts.activeOnly ? ' AND active = 1' : ''} ORDER BY active DESC, sort, rowid`;
  const rows = db.prepare(sql).all(familyId) as Record<string, unknown>[];
  return rows.map(mapGift);
}

export function getGift(id: string): Gift | null {
  if (!id) return null;
  const r = db.prepare('SELECT * FROM gifts WHERE id=?').get(id) as Record<string, unknown> | undefined;
  return r ? mapGift(r) : null;
}

export function createGift(
  familyId: string,
  input: { name: string; emoji: string; cost: number; stock: number | null },
): Gift {
  const next = db.prepare('SELECT COALESCE(MAX(sort), 0) + 1 AS s FROM gifts WHERE family_id=?').get(familyId) as {
    s: number;
  };
  const id = newId();
  db.prepare('INSERT INTO gifts (id, family_id, name, emoji, cost, stock, sort) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    id,
    familyId,
    input.name,
    input.emoji,
    input.cost,
    input.stock,
    next.s,
  );
  return getGift(id)!;
}

export function updateGift(id: string, patch: { active?: boolean; cost?: number; stock?: number | null }): void {
  const cur = getGift(id);
  if (!cur) return;
  db.prepare('UPDATE gifts SET active=?, cost=?, stock=? WHERE id=?').run(
    (patch.active ?? cur.active) ? 1 : 0,
    patch.cost ?? cur.cost,
    patch.stock === undefined ? cur.stock : patch.stock,
    id,
  );
}

export function giftRedeemCount(id: string): number {
  const r = db.prepare('SELECT COUNT(*) AS c FROM redemptions WHERE gift_id=?').get(id) as { c: number };
  return r.c;
}

export function deleteGift(id: string): void {
  db.prepare('DELETE FROM gifts WHERE id=?').run(id);
}

// ---------------- 兑换 ----------------

export function listRedemptions(
  familyId: string,
  opts: { kidId?: string; status?: string; limit?: number } = {},
): RedemptionRow[] {
  const where: string[] = ['m.family_id = ?'];
  const params: unknown[] = [familyId];
  if (opts.kidId) {
    where.push('rd.member_id = ?');
    params.push(opts.kidId);
  }
  if (opts.status) {
    where.push('rd.status = ?');
    params.push(opts.status);
  }
  const limit = Math.min(200, Math.max(1, opts.limit ?? 30));
  const rows = db
    .prepare(
      `SELECT rd.*, m.name AS member_name, m.id AS m_id
       FROM redemptions rd JOIN members m ON m.id = rd.member_id
       WHERE ${where.join(' AND ')}
       ORDER BY rd.requested_at DESC, rd.rowid DESC LIMIT ?`,
    )
    .all(...params, limit) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: str(r.id),
    memberId: str(r.member_id),
    memberName: String(r.member_name),
    giftId: str(r.gift_id),
    giftName: String(r.gift_name),
    giftEmoji: String(r.gift_emoji ?? '🎁'),
    cost: Number(r.cost),
    status: String(r.status) as 'pending' | 'done' | 'refunded',
    requestedAt: String(r.requested_at),
    handledAt: (r.handled_at as string | null) ?? null,
    handledBy: (r.handled_by as string | null) ?? null,
  }));
}

export function pendingRedemptionCount(familyId: string): number {
  const r = db
    .prepare(
      `SELECT COUNT(*) AS c FROM redemptions rd JOIN members m ON m.id = rd.member_id
       WHERE m.family_id=? AND rd.status='pending'`,
    )
    .get(familyId) as { c: number };
  return r.c;
}

export function seedDefaults(familyId: string): void {
  const rewards = db.prepare('SELECT COUNT(*) AS c FROM reward_items WHERE family_id=?').get(familyId) as { c: number };
  if (rewards.c === 0) {
    const items: [string, string, number, number, number][] = [
      ['优+', '⭐', 1, 1, 1],
      ['作业按时完成', '✅', 2, 1, 0],
      ['主动阅读', '📖', 2, 1, 0],
      ['帮忙做家务', '🧹', 3, 1, 0],
      ['认真练琴', '🎹', 3, 0, 0],
      ['考试进步', '🏆', 10, 0, 0],
    ];
    const stmt = db.prepare(
      'INSERT INTO reward_items (id, family_id, name, emoji, points, is_common, is_youjia, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    items.forEach((it, i) => stmt.run(newId(), familyId, it[0], it[1], it[2], it[3], it[4], i + 1));
  }
  const gifts = db.prepare('SELECT COUNT(*) AS c FROM gifts WHERE family_id=?').get(familyId) as { c: number };
  if (gifts.c === 0) {
    const rows: [string, string, number, number | null][] = [
      ['一根棒棒糖', '🍭', 10, null],
      ['动画片 30 分钟', '📺', 20, null],
      ['小玩具一个', '🧸', 50, null],
      ['心愿大奖', '🎡', 200, 1],
    ];
    const stmt = db.prepare(
      'INSERT INTO gifts (id, family_id, name, emoji, cost, stock, sort) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    rows.forEach((it, i) => stmt.run(newId(), familyId, it[0], it[1], it[2], it[3], i + 1));
  }
}

// ---------------- 备份 ----------------

export function makeBackup(): string {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  const target = path.join(backupDir, `family-${stamp}.db`);
  db.exec(`VACUUM INTO '${target.replace(/\\/g, '/').replace(/'/g, "''")}'`);
  const files = fs
    .readdirSync(backupDir)
    .filter((f) => f.endsWith('.db'))
    .sort();
  while (files.length > 7) {
    const old = files.shift();
    if (old) fs.unlinkSync(path.join(backupDir, old));
  }
  return target;
}

function dailyBackup(): void {
  const files = fs
    .readdirSync(backupDir)
    .filter((f) => f.endsWith('.db'))
    .sort();
  const latest = files[files.length - 1];
  const last = latest ? fs.statSync(path.join(backupDir, latest)).mtimeMs : 0;
  if (Date.now() - last < 24 * 3600 * 1000) return;
  makeBackup();
}

// ---------------- 建表与迁移 ----------------

const TABLES = ['families', 'members', 'reward_items', 'point_records', 'gifts', 'redemptions'] as const;

function hasColumn(table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return rows.some((r) => r.name === column);
}

function addColumnIfMissing(table: string, column: string, definition: string): void {
  if (!hasColumn(table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
}

function createTables(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY NOT NULL,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      owner_member_id TEXT,
      reset_question TEXT,
      reset_answer_hash TEXT,
      point_name TEXT NOT NULL DEFAULT '积分',
      point_emoji TEXT NOT NULL DEFAULT '💰',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY NOT NULL,
      family_id TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'kid',
      emoji TEXT NOT NULL DEFAULT '🙂',
      color TEXT NOT NULL DEFAULT '#FF8A3D',
      pin_hash TEXT,
      phone TEXT,
      password_hash TEXT,
      birthdate TEXT,
      session_version INTEGER NOT NULL DEFAULT 1,
      sort INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS reward_items (
      id TEXT PRIMARY KEY NOT NULL,
      family_id TEXT NOT NULL,
      name TEXT NOT NULL,
      emoji TEXT NOT NULL DEFAULT '⭐',
      points INTEGER NOT NULL DEFAULT 1,
      is_common INTEGER NOT NULL DEFAULT 1,
      is_youjia INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      sort INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS point_records (
      id TEXT PRIMARY KEY NOT NULL,
      member_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      emoji TEXT NOT NULL DEFAULT '⭐',
      amount INTEGER NOT NULL,
      note TEXT,
      reward_item_id TEXT,
      gift_id TEXT,
      created_by TEXT NOT NULL DEFAULT '家长',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      revoked_at TEXT,
      revoke_note TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_records_member ON point_records(member_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS gifts (
      id TEXT PRIMARY KEY NOT NULL,
      family_id TEXT NOT NULL,
      name TEXT NOT NULL,
      emoji TEXT NOT NULL DEFAULT '🎁',
      cost INTEGER NOT NULL,
      stock INTEGER,
      active INTEGER NOT NULL DEFAULT 1,
      sort INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS redemptions (
      id TEXT PRIMARY KEY NOT NULL,
      member_id TEXT NOT NULL,
      gift_id TEXT NOT NULL,
      gift_name TEXT NOT NULL,
      gift_emoji TEXT NOT NULL DEFAULT '🎁',
      cost INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      requested_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      handled_at TEXT,
      handled_by TEXT,
      reason TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

function idIsText(table: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; type: string }[];
  const id = cols.find((c) => c.name === 'id');
  return Boolean(id && id.type && !/INT/i.test(id.type));
}

function tableExists(table: string): boolean {
  return Boolean(db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type='table' AND name=?").get(table));
}

/** 老版本（整数主键）库里可能连 families 表都还没有，先补一张整数主键的，供 bootstrap 使用 */
function ensureLegacyFamiliesTable(): void {
  if (tableExists('families')) return;
  db.exec(`
    CREATE TABLE families (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      owner_member_id INTEGER,
      reset_question TEXT,
      reset_answer_hash TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
  `);
}

function createSchema(): void {
  const oldNumericIds =
    (tableExists('members') && !idIsText('members')) || (tableExists('families') && !idIsText('families'));

  if (!oldNumericIds) {
    // 新库，或已经迁成 UUID 的库
    createTables();
    addColumnIfMissing('members', 'session_version', 'session_version INTEGER NOT NULL DEFAULT 1');
    addColumnIfMissing('families', 'point_name', "point_name TEXT NOT NULL DEFAULT '积分'");
    addColumnIfMissing('families', 'point_emoji', "point_emoji TEXT NOT NULL DEFAULT '💰'");
    if (Number(db.pragma('user_version', { simple: true }) ?? 0) < 2) db.pragma('user_version = 2');
    return;
  }

  // 老库（整数主键）：先补齐多家庭字段，再整体换成 UUID
  ensureLegacyFamiliesTable();
  const version = Number(db.pragma('user_version', { simple: true }) ?? 0);
  addColumnIfMissing('members', 'family_id', 'family_id INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing('members', 'phone', 'phone TEXT');
  addColumnIfMissing('members', 'password_hash', 'password_hash TEXT');
  addColumnIfMissing('members', 'birthdate', 'birthdate TEXT');
  addColumnIfMissing('members', 'session_version', 'session_version INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing('reward_items', 'family_id', 'family_id INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing('gifts', 'family_id', 'family_id INTEGER NOT NULL DEFAULT 1');

  if (version < 1) {
    bootstrapLegacyFamily();
    db.pragma('user_version = 1');
  }

  migrateToUuid();
  addColumnIfMissing('members', 'session_version', 'session_version INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing('families', 'point_name', "point_name TEXT NOT NULL DEFAULT '积分'");
  addColumnIfMissing('families', 'point_emoji', "point_emoji TEXT NOT NULL DEFAULT '💰'");
  db.pragma('user_version = 2');
}

/** 把历史单家庭数据挂到一个通用家庭名下（整数主键时代的迁移逻辑，不含任何个人信息） */
function bootstrapLegacyFamily(): void {
  const familyCount = (db.prepare('SELECT COUNT(*) AS c FROM families').get() as { c: number }).c;
  if (familyCount > 0) {
    const firstFamily = db.prepare('SELECT id FROM families ORDER BY id LIMIT 1').get() as { id: number } | undefined;
    if (firstFamily) {
      db.prepare('UPDATE members SET family_id=? WHERE family_id IS NULL OR family_id=0').run(firstFamily.id);
      db.prepare('UPDATE reward_items SET family_id=? WHERE family_id IS NULL OR family_id=0').run(firstFamily.id);
      db.prepare('UPDATE gifts SET family_id=? WHERE family_id IS NULL OR family_id=0').run(firstFamily.id);
    }
    return;
  }

  const memberCount = (db.prepare('SELECT COUNT(*) AS c FROM members').get() as { c: number }).c;
  if (memberCount === 0) return; // 全新库，等 setup 创建家庭

  const legacyCode = 'MIG01';
  db.prepare('INSERT INTO families (code, name) VALUES (?, ?)').run(legacyCode, '我的家');
  const family = db.prepare('SELECT id FROM families WHERE code=?').get(legacyCode) as { id: number };
  db.prepare('UPDATE members SET family_id=? WHERE family_id IS NULL OR family_id=0').run(family.id);
  db.prepare('UPDATE reward_items SET family_id=? WHERE family_id IS NULL OR family_id=0').run(family.id);
  db.prepare('UPDATE gifts SET family_id=? WHERE family_id IS NULL OR family_id=0').run(family.id);

  const owner = db
    .prepare("SELECT id FROM members WHERE family_id=? AND role='parent' ORDER BY sort, id LIMIT 1")
    .get(family.id) as { id: number } | undefined;
  if (owner) {
    db.prepare('UPDATE families SET owner_member_id=? WHERE id=?').run(owner.id, family.id);
  }
}

/**
 * 整数主键 → UUID。
 * 做法：旧表改名保底，建全新的 TEXT 主键表，按映射把数据搬过去，再删旧表。
 * 家庭 / 成员 / 奖励项 / 心愿的 id 会被重新生成并同步更新所有外键引用。
 */
function migrateToUuid(): void {
  const row = (sql: string) => db.prepare(sql).all() as Record<string, unknown>[];

  const oldFamilies = row('SELECT * FROM families');
  const oldMembers = row('SELECT * FROM members');
  const oldRewards = row('SELECT * FROM reward_items');
  const oldRecords = row('SELECT * FROM point_records');
  const oldGifts = row('SELECT * FROM gifts');
  const oldRedemptions = row('SELECT * FROM redemptions');

  const familyMap = new Map<string, string>();
  const memberMap = new Map<string, string>();
  const rewardMap = new Map<string, string>();
  const giftMap = new Map<string, string>();
  oldFamilies.forEach((f) => familyMap.set(str(f.id), newId()));
  oldMembers.forEach((m) => memberMap.set(str(m.id), newId()));
  oldRewards.forEach((r) => rewardMap.set(str(r.id), newId()));
  oldGifts.forEach((g) => giftMap.set(str(g.id), newId()));

  const fallbackFamilyId = familyMap.values().next().value as string | undefined;

  db.transaction(() => {
    db.exec('DROP INDEX IF EXISTS idx_records_member');
    for (const t of TABLES) db.exec(`ALTER TABLE ${t} RENAME TO old_${t}`);
    createTables();

    const insertFamily = db.prepare(
      'INSERT INTO families (id, code, name, owner_member_id, reset_question, reset_answer_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    for (const f of oldFamilies) {
      insertFamily.run(
        familyMap.get(str(f.id))!,
        str(f.code),
        str(f.name),
        memberMap.get(str(f.owner_member_id)) ?? null,
        f.reset_question ?? null,
        f.reset_answer_hash ?? null,
        str(f.created_at || new Date().toISOString()),
      );
    }

    const insertMember = db.prepare(
      'INSERT INTO members (id, family_id, name, role, emoji, color, pin_hash, phone, password_hash, birthdate, sort, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const m of oldMembers) {
      const newFamilyId = familyMap.get(str(m.family_id)) ?? fallbackFamilyId;
      if (!newFamilyId) continue;
      insertMember.run(
        memberMap.get(str(m.id))!,
        newFamilyId,
        str(m.name),
        str(m.role) || 'kid',
        str(m.emoji) || '🙂',
        str(m.color) || '#FF8A3D',
        m.pin_hash ?? null,
        m.phone ?? null,
        m.password_hash ?? null,
        m.birthdate ?? null,
        Number(m.sort ?? 0),
        str(m.created_at || new Date().toISOString()),
      );
    }

    const insertReward = db.prepare(
      'INSERT INTO reward_items (id, family_id, name, emoji, points, is_common, is_youjia, archived, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const r of oldRewards) {
      const newFamilyId = familyMap.get(str(r.family_id)) ?? fallbackFamilyId;
      if (!newFamilyId) continue;
      insertReward.run(
        rewardMap.get(str(r.id))!,
        newFamilyId,
        str(r.name),
        str(r.emoji) || '⭐',
        Number(r.points ?? 1),
        Number(r.is_common ?? 1),
        Number(r.is_youjia ?? 0),
        Number(r.archived ?? 0),
        Number(r.sort ?? 0),
      );
    }

    const insertGift = db.prepare(
      'INSERT INTO gifts (id, family_id, name, emoji, cost, stock, active, sort, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const g of oldGifts) {
      const newFamilyId = familyMap.get(str(g.family_id)) ?? fallbackFamilyId;
      if (!newFamilyId) continue;
      insertGift.run(
        giftMap.get(str(g.id))!,
        newFamilyId,
        str(g.name),
        str(g.emoji) || '🎁',
        Number(g.cost ?? 0),
        g.stock === null || g.stock === undefined ? null : Number(g.stock),
        Number(g.active ?? 1),
        Number(g.sort ?? 0),
        str(g.created_at || new Date().toISOString()),
      );
    }

    const insertRecord = db.prepare(
      'INSERT INTO point_records (id, member_id, kind, title, emoji, amount, note, reward_item_id, gift_id, created_by, created_at, revoked_at, revoke_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const r of oldRecords) {
      const newMemberId = memberMap.get(str(r.member_id));
      if (!newMemberId) continue;
      insertRecord.run(
        newId(),
        newMemberId,
        str(r.kind),
        str(r.title),
        str(r.emoji) || '⭐',
        Number(r.amount ?? 0),
        r.note ?? null,
        rewardMap.get(str(r.reward_item_id)) ?? null,
        giftMap.get(str(r.gift_id)) ?? null,
        str(r.created_by) || '家长',
        str(r.created_at || new Date().toISOString()),
        r.revoked_at ?? null,
        r.revoke_note ?? null,
      );
    }

    const insertRedemption = db.prepare(
      'INSERT INTO redemptions (id, member_id, gift_id, gift_name, gift_emoji, cost, status, requested_at, handled_at, handled_by, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const rd of oldRedemptions) {
      const newMemberId = memberMap.get(str(rd.member_id));
      const newGiftId = giftMap.get(str(rd.gift_id));
      if (!newMemberId || !newGiftId) continue;
      insertRedemption.run(
        newId(),
        newMemberId,
        newGiftId,
        str(rd.gift_name),
        str(rd.gift_emoji) || '🎁',
        Number(rd.cost ?? 0),
        str(rd.status) || 'pending',
        str(rd.requested_at || new Date().toISOString()),
        rd.handled_at ?? null,
        rd.handled_by ?? null,
        rd.reason ?? null,
      );
    }

    for (const t of TABLES) db.exec(`DROP TABLE old_${t}`);
  })();
}
