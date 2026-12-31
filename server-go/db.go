package main

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

var (
	dbHandle *sql.DB
	dbFile   string
)

const schemaSQL = `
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
  intro TEXT NOT NULL DEFAULT '',
  emoji TEXT NOT NULL DEFAULT '🎁',
  cost INTEGER NOT NULL,
  stock INTEGER,
  max_qty INTEGER NOT NULL DEFAULT 1,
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
  qty INTEGER NOT NULL DEFAULT 1,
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
`

func openDB(path string) error {
	dbFile = path
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	conn, err := sql.Open("sqlite", filepath.ToSlash(path))
	if err != nil {
		return err
	}
	conn.SetMaxOpenConns(1)
	conn.SetMaxIdleConns(1)
	if _, err = conn.Exec(`PRAGMA busy_timeout = 5000`); err != nil {
		conn.Close()
		return err
	}
	if _, err = conn.Exec(`PRAGMA journal_mode = DELETE`); err != nil {
		conn.Close()
		return err
	}
	if _, err = conn.Exec(schemaSQL); err != nil {
		conn.Close()
		return err
	}
	// 与 Node 版保持字段兼容；线上库已经包含这些列。
	addColumnIfMissing(conn, "members", "session_version", "session_version INTEGER NOT NULL DEFAULT 1")
	addColumnIfMissing(conn, "families", "point_name", "point_name TEXT NOT NULL DEFAULT '积分'")
	addColumnIfMissing(conn, "families", "point_emoji", "point_emoji TEXT NOT NULL DEFAULT '💰'")
	// 心愿简介 / 单次兑换上限 / 兑换数量：老库补齐，默认值与新库一致
	addColumnIfMissing(conn, "gifts", "intro", `intro TEXT NOT NULL DEFAULT ''`)
	addColumnIfMissing(conn, "gifts", "max_qty", "max_qty INTEGER NOT NULL DEFAULT 1")
	addColumnIfMissing(conn, "redemptions", "qty", "qty INTEGER NOT NULL DEFAULT 1")
	conn.Exec(`UPDATE gifts SET max_qty=1 WHERE max_qty IS NULL OR max_qty<1`)
	conn.Exec(`UPDATE redemptions SET qty=1 WHERE qty IS NULL OR qty<1`)
	conn.Exec(`PRAGMA user_version = 2`)
	dbHandle = conn
	if err := normalizeBirthdates(); err != nil {
		return err
	}
	if err := backfillDefaultKidPins(); err != nil {
		// 回填失败不影响主流程
		fmt.Printf("backfill kid pins: %v\n", err)
	}
	go func() {
		if err := dailyBackup(); err != nil {
			fmt.Printf("daily backup: %v\n", err)
		}
	}()
	return nil
}

func addColumnIfMissing(db *sql.DB, table, column, definition string) {
	rows, err := db.Query(`PRAGMA table_info(` + table + `)`)
	if err != nil {
		return
	}
	defer rows.Close()
	found := false
	for rows.Next() {
		var cid int
		var name, typ string
		var notnull, pk int
		var dflt sql.NullString
		if rows.Scan(&cid, &name, &typ, &notnull, &dflt, &pk) == nil && name == column {
			found = true
		}
	}
	if !found {
		db.Exec(`ALTER TABLE ` + table + ` ADD COLUMN ` + definition)
	}
}

func normalizeBirthdates() error {
	_, err := dbHandle.Exec(`UPDATE members
SET birthdate = substr(birthdate,1,4) || '-' || substr(birthdate,5,2) || '-' || substr(birthdate,7,2)
WHERE birthdate IS NOT NULL AND length(birthdate)=8 AND birthdate NOT LIKE '%-%'`)
	return err
}

func backfillDefaultKidPins() error {
	rows, err := dbHandle.Query(`SELECT id, birthdate FROM members WHERE role='kid' AND pin_hash IS NULL AND birthdate IS NOT NULL`)
	if err != nil {
		return err
	}
	defer rows.Close()
	type item struct{ id, birth string }
	var list []item
	for rows.Next() {
		var id, birth string
		if rows.Scan(&id, &birth) == nil {
			list = append(list, item{id, birth})
		}
	}
	for _, it := range list {
		if pin := defaultKidPin(it.birth); pin != "" {
			dbHandle.Exec(`UPDATE members SET pin_hash=? WHERE id=? AND pin_hash IS NULL`, hashPin(pin), it.id)
		}
	}
	return nil
}

func newID() string {
	var b [16]byte
	rand.Read(b[:])
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%s-%s-%s-%s-%s",
		hex.EncodeToString(b[0:4]), hex.EncodeToString(b[4:6]), hex.EncodeToString(b[6:8]),
		hex.EncodeToString(b[8:10]), hex.EncodeToString(b[10:16]))
}

func strOr(v *string, fallback string) string {
	if v == nil {
		return fallback
	}
	return *v
}

func boolInt(v bool) int {
	if v {
		return 1
	}
	return 0
}

func scanFamily(row interface{ Scan(...any) error }) (*Family, error) {
	var f Family
	var owner, question, answer sql.NullString
	var pointName, pointEmoji sql.NullString
	err := row.Scan(&f.ID, &f.Code, &f.Name, &owner, &question, &answer, &pointName, &pointEmoji)
	if err != nil {
		return nil, err
	}
	if owner.Valid {
		f.OwnerMemberID = &owner.String
	}
	if question.Valid {
		f.Question = &question.String
	}
	if answer.Valid {
		f.AnswerHash = &answer.String
	}
	f.PointName = pointName.String
	if f.PointName == "" {
		f.PointName = "积分"
	}
	f.PointEmoji = pointEmoji.String
	if f.PointEmoji == "" {
		f.PointEmoji = "💰"
	}
	return &f, nil
}

const familySelect = `SELECT id, code, name, owner_member_id, reset_question, reset_answer_hash, point_name, point_emoji FROM families`

func getFamily(id string) (*Family, error) {
	if id == "" {
		return nil, nil
	}
	f, err := scanFamily(dbHandle.QueryRow(familySelect+` WHERE id=?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return f, err
}

func getFamilyByCode(code string) (*Family, error) {
	f, err := scanFamily(dbHandle.QueryRow(familySelect+` WHERE code = ? COLLATE NOCASE`, code))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return f, err
}

func isCodeTaken(code string) bool {
	var x int
	err := dbHandle.QueryRow(`SELECT 1 FROM families WHERE code = ? COLLATE NOCASE`, code).Scan(&x)
	return err == nil
}

const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"

func generateCode() string {
	for {
		var b [5]byte
		rand.Read(b[:])
		out := make([]byte, 5)
		for i := range b {
			out[i] = codeAlphabet[int(b[i])%len(codeAlphabet)]
		}
		code := string(out)
		if !isCodeTaken(code) {
			return code
		}
	}
}

func createFamily(name string) (*Family, error) {
	code := generateCode()
	id := newID()
	r := []rune(name)
	if len(r) > 20 {
		name = string(r[:20])
	}
	if _, err := dbHandle.Exec(`INSERT INTO families (id, code, name) VALUES (?, ?, ?)`, id, code, name); err != nil {
		return nil, err
	}
	return getFamily(id)
}

func claimFamilyOwner(familyID, memberID, question, answerHash string) error {
	_, err := dbHandle.Exec(`UPDATE families SET owner_member_id=?, reset_question=?, reset_answer_hash=? WHERE id=?`,
		memberID, question, answerHash, familyID)
	return err
}

func updateFamilySecurity(familyID, question, answerHash string) error {
	_, err := dbHandle.Exec(`UPDATE families SET reset_question=?, reset_answer_hash=? WHERE id=?`, question, answerHash, familyID)
	return err
}

func updateFamilyPoints(familyID, pointName, pointEmoji string) error {
	_, err := dbHandle.Exec(`UPDATE families SET point_name=?, point_emoji=? WHERE id=?`, pointName, pointEmoji, familyID)
	return err
}

func familyAnswerHash(familyID string) (string, error) {
	var h sql.NullString
	err := dbHandle.QueryRow(`SELECT reset_answer_hash FROM families WHERE id=?`, familyID).Scan(&h)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	if !h.Valid {
		return "", nil
	}
	return h.String, nil
}

func scanMember(row interface{ Scan(...any) error }) (*Member, error) {
	var m Member
	var phone, birth, pin, pass sql.NullString
	var emoji, color sql.NullString
	err := row.Scan(&m.ID, &m.FamilyID, &m.Name, &m.Role, &emoji, &color, &pin, &phone, &pass, &birth, &m.SessionVersion, &m.Sort)
	if err != nil {
		return nil, err
	}
	m.Emoji = emoji.String
	if m.Emoji == "" {
		m.Emoji = "🙂"
	}
	m.Color = color.String
	if m.Color == "" {
		m.Color = "#FF8A3D"
	}
	if phone.Valid {
		m.Phone = &phone.String
	}
	if birth.Valid {
		m.Birthdate = &birth.String
	}
	if pin.Valid {
		m.PinHash = &pin.String
	}
	if pass.Valid {
		m.PasswordHash = &pass.String
	}
	m.HasPin = pin.Valid && pin.String != ""
	m.HasPassword = pass.Valid && pass.String != ""
	return &m, nil
}

const selectMember = `SELECT id, family_id, name, role, emoji, color, pin_hash, phone, password_hash, birthdate, session_version, sort FROM members`

func getMember(id string) (*Member, error) {
	if id == "" {
		return nil, nil
	}
	m, err := scanMember(dbHandle.QueryRow(selectMember+` WHERE id=?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return m, err
}

func listMembers(familyID, role string) ([]*Member, error) {
	var rows *sql.Rows
	var err error
	if role != "" {
		rows, err = dbHandle.Query(selectMember+` WHERE family_id=? AND role=? ORDER BY sort, rowid`, familyID, role)
	} else {
		rows, err = dbHandle.Query(selectMember+` WHERE family_id=? ORDER BY sort, rowid`, familyID)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Member
	for rows.Next() {
		m, err := scanMember(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func findParentsByPhone(phone string) ([]*Member, error) {
	rows, err := dbHandle.Query(selectMember+` WHERE role='parent' AND phone=? ORDER BY created_at, id`, phone)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Member
	for rows.Next() {
		m, err := scanMember(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func findParentByPhone(familyID, phone string) (*Member, error) {
	m, err := scanMember(dbHandle.QueryRow(selectMember+` WHERE family_id=? AND role='parent' AND phone=?`, familyID, phone))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return m, err
}

var memberColors = []string{"#FF8A3D", "#3AA8FF", "#7C6CFF", "#2ED47A", "#FF5C8A", "#F2B01E"}

func createMember(familyID, name, role, emoji string, color, pinHash, phone, passwordHash, birthdate *string) (*Member, error) {
	var maxSort int
	dbHandle.QueryRow(`SELECT COALESCE(MAX(sort),0)+1 FROM members WHERE family_id=?`, familyID).Scan(&maxSort)
	if emoji == "" {
		emoji = "🙂"
	}
	colorValue := memberColors[maxSort%len(memberColors)]
	if color != nil && *color != "" {
		colorValue = *color
	}
	id := newID()
	_, err := dbHandle.Exec(`INSERT INTO members
(id, family_id, name, role, emoji, color, pin_hash, phone, password_hash, birthdate, sort)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, familyID, name, role, emoji, colorValue, nullStr(pinHash), nullStr(phone), nullStr(passwordHash), nullStr(birthdate), maxSort)
	if err != nil {
		return nil, err
	}
	return getMember(id)
}

func nullStr(v *string) any {
	if v == nil {
		return nil
	}
	return *v
}

func updateMemberProfile(id, name, emoji, color string, birthdate *string) error {
	_, err := dbHandle.Exec(`UPDATE members SET name=?, emoji=?, color=?, birthdate=? WHERE id=?`, name, emoji, color, nullStr(birthdate), id)
	return err
}

func updateMemberPin(id string, hash *string) error {
	_, err := dbHandle.Exec(`UPDATE members SET pin_hash=? WHERE id=?`, nullStr(hash), id)
	return err
}

func updateMemberPhone(id string, phone *string) error {
	_, err := dbHandle.Exec(`UPDATE members SET phone=? WHERE id=?`, nullStr(phone), id)
	return err
}

func updateMemberPassword(id string, hash string) error {
	_, err := dbHandle.Exec(`UPDATE members SET password_hash=? WHERE id=?`, hash, id)
	return err
}

func bumpSessionVersion(id string) int {
	var cur int
	if err := dbHandle.QueryRow(`SELECT session_version FROM members WHERE id=?`, id).Scan(&cur); err != nil {
		cur = 1
	}
	cur++
	dbHandle.Exec(`UPDATE members SET session_version=? WHERE id=?`, cur, id)
	return cur
}

func memberRecordCount(id string) int {
	var a, b int
	dbHandle.QueryRow(`SELECT COUNT(*) FROM point_records WHERE member_id=?`, id).Scan(&a)
	dbHandle.QueryRow(`SELECT COUNT(*) FROM redemptions WHERE member_id=?`, id).Scan(&b)
	return a + b
}

func deleteMember(id string) error {
	_, err := dbHandle.Exec(`DELETE FROM members WHERE id=?`, id)
	return err
}

func kidStats(id string) (*KidStats, error) {
	var earned, spent, week, youjia, pending int
	err := dbHandle.QueryRow(`SELECT
COALESCE(SUM(CASE WHEN amount>0 THEN amount ELSE 0 END),0),
COALESCE(SUM(CASE WHEN amount<0 THEN -amount ELSE 0 END),0)
FROM point_records WHERE member_id=? AND revoked_at IS NULL`, id).Scan(&earned, &spent)
	if err != nil {
		return nil, err
	}
	dbHandle.QueryRow(`SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount ELSE 0 END),0)
FROM point_records WHERE member_id=? AND revoked_at IS NULL AND created_at >= datetime('now','localtime','-6 days')`, id).Scan(&week)
	dbHandle.QueryRow(`SELECT COALESCE(SUM(r.amount),0) FROM point_records r
JOIN reward_items i ON i.id=r.reward_item_id
WHERE r.member_id=? AND r.revoked_at IS NULL AND i.is_youjia=1`, id).Scan(&youjia)
	dbHandle.QueryRow(`SELECT COUNT(*) FROM redemptions WHERE member_id=? AND status='pending'`, id).Scan(&pending)
	return &KidStats{Balance: earned - spent, Earned: earned, Spent: spent, Week: week, Youjia: youjia, Pending: pending}, nil
}

func scanRecord(row interface{ Scan(...any) error }) (*RecordRow, error) {
	var r RecordRow
	var note, revoked, rewardID, giftID sql.NullString
	err := row.Scan(&r.ID, &r.MemberID, &r.Kind, &r.Title, &r.Emoji, &r.Amount, &note, &rewardID, &giftID, &r.CreatedBy, &r.CreatedAt, &revoked, &r.MemberName, &r.FamilyID)
	if err != nil {
		return nil, err
	}
	if note.Valid {
		r.Note = &note.String
	}
	if revoked.Valid {
		r.RevokedAt = &revoked.String
	}
	if rewardID.Valid {
		r.RewardItemID = &rewardID.String
	}
	if giftID.Valid {
		r.GiftID = &giftID.String
	}
	return &r, nil
}

const recordSelect = `SELECT r.id, r.member_id, r.kind, r.title, r.emoji, r.amount, r.note,
r.reward_item_id, r.gift_id, r.created_by, r.created_at, r.revoked_at,
m.name AS member_name, m.family_id AS family_id
FROM point_records r JOIN members m ON m.id=r.member_id`

func listRecords(familyID string, kidID string, limit int, kind string) ([]*RecordRow, error) {
	if limit <= 0 {
		limit = 30
	}
	if limit > 200 {
		limit = 200
	}
	where := []string{"m.family_id = ?"}
	args := []any{familyID}
	if kidID != "" {
		where = append(where, "r.member_id = ?")
		args = append(args, kidID)
	}
	if kind == "earn" {
		where = append(where, "r.amount > 0")
	} else if kind == "spend" {
		where = append(where, "r.amount < 0")
	}
	args = append(args, limit)
	rows, err := dbHandle.Query(recordSelect+` WHERE `+strings.Join(where, " AND ")+`
ORDER BY r.created_at DESC, r.rowid DESC LIMIT ?`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*RecordRow
	for rows.Next() {
		r, err := scanRecord(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func getRecord(id string) (*RecordRow, error) {
	r, err := scanRecord(dbHandle.QueryRow(recordSelect+` WHERE r.id=?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return r, err
}

func addPointsRecord(memberID, kind, title, emoji string, amount int, note *string, rewardItemID, giftID *string, createdBy string) (string, error) {
	id := newID()
	_, err := dbHandle.Exec(`INSERT INTO point_records
(id, member_id, kind, title, emoji, amount, note, reward_item_id, gift_id, created_by)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, memberID, kind, title, emoji, amount, nullStr(note), nullStr(rewardItemID), nullStr(giftID), createdBy)
	return id, err
}

type txExec interface {
	Exec(query string, args ...any) (sql.Result, error)
	QueryRow(query string, args ...any) *sql.Row
}

func addPointsRecordTx(tx *sql.Tx, memberID, kind, title, emoji string, amount int, note *string, rewardItemID, giftID *string, createdBy string) (string, error) {
	id := newID()
	_, err := tx.Exec(`INSERT INTO point_records
(id, member_id, kind, title, emoji, amount, note, reward_item_id, gift_id, created_by)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, memberID, kind, title, emoji, amount, nullStr(note), nullStr(rewardItemID), nullStr(giftID), createdBy)
	return id, err
}

func revokeRecord(id, note string) (bool, error) {
	res, err := dbHandle.Exec(`UPDATE point_records SET revoked_at=datetime('now','localtime'), revoke_note=?
WHERE id=? AND revoked_at IS NULL AND kind IN ('reward','deduct','adjust')`, note, id)
	if err != nil {
		return false, err
	}
	n, _ := res.RowsAffected()
	return n > 0, nil
}

func scanReward(row interface{ Scan(...any) error }) (*RewardItem, error) {
	var r RewardItem
	var isCommon, isYoujia, archived int
	err := row.Scan(&r.ID, &r.Name, &r.Emoji, &r.Points, &isCommon, &isYoujia, &archived, &r.Sort)
	if err != nil {
		return nil, err
	}
	r.IsCommon = isCommon == 1
	r.IsYoujia = isYoujia == 1
	r.Archived = archived == 1
	return &r, nil
}

const selectReward = `SELECT id, name, emoji, points, is_common, is_youjia, archived, sort FROM reward_items`

func listRewards(familyID string, commonOnly, includeArchived bool) ([]*RewardItem, error) {
	where := []string{"family_id = ?"}
	if commonOnly {
		where = append(where, "is_common = 1")
	}
	if !includeArchived {
		where = append(where, "archived = 0")
	}
	rows, err := dbHandle.Query(selectReward+` WHERE `+strings.Join(where, " AND ")+` ORDER BY sort, rowid`, familyID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*RewardItem
	for rows.Next() {
		r, err := scanReward(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func getReward(id string) (*RewardItem, error) {
	r, err := scanReward(dbHandle.QueryRow(selectReward+` WHERE id=?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return r, err
}

func createReward(familyID, name, emoji string, points int, isCommon, isYoujia bool) (*RewardItem, error) {
	var maxSort int
	dbHandle.QueryRow(`SELECT COALESCE(MAX(sort),0)+1 FROM reward_items WHERE family_id=?`, familyID).Scan(&maxSort)
	id := newID()
	_, err := dbHandle.Exec(`INSERT INTO reward_items (id, family_id, name, emoji, points, is_common, is_youjia, sort)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, id, familyID, name, emoji, points, boolInt(isCommon), boolInt(isYoujia), maxSort)
	if err != nil {
		return nil, err
	}
	return getReward(id)
}

func updateReward(id, name, emoji string, points int, isCommon, archived bool) error {
	_, err := dbHandle.Exec(`UPDATE reward_items SET name=?, emoji=?, points=?, is_common=?, archived=? WHERE id=?`,
		name, emoji, points, boolInt(isCommon), boolInt(archived), id)
	return err
}

func deleteReward(id string) error {
	_, err := dbHandle.Exec(`DELETE FROM reward_items WHERE id=?`, id)
	return err
}

func scanGift(row interface{ Scan(...any) error }) (*Gift, error) {
	var g Gift
	var stock sql.NullInt64
	var active int
	err := row.Scan(&g.ID, &g.Name, &g.Desc, &g.Emoji, &g.Cost, &stock, &g.MaxQty, &active, &g.Sort)
	if err != nil {
		return nil, err
	}
	if stock.Valid {
		n := int(stock.Int64)
		g.Stock = &n
	}
	if g.MaxQty < 1 {
		g.MaxQty = 1
	}
	g.Active = active == 1
	return &g, nil
}

const selectGift = `SELECT id, name, intro, emoji, cost, stock, max_qty, active, sort FROM gifts`

func listGifts(familyID string, activeOnly bool) ([]*Gift, error) {
	sqlText := selectGift + ` WHERE family_id=?`
	if activeOnly {
		sqlText += ` AND active=1`
	}
	sqlText += ` ORDER BY active DESC, sort, rowid`
	rows, err := dbHandle.Query(sqlText, familyID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Gift
	for rows.Next() {
		g, err := scanGift(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, g)
	}
	return out, rows.Err()
}

func getGift(id string) (*Gift, error) {
	g, err := scanGift(dbHandle.QueryRow(selectGift+` WHERE id=?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return g, err
}

func createGift(familyID, name, desc, emoji string, cost int, stock *int, maxQty int) (*Gift, error) {
	var maxSort int
	dbHandle.QueryRow(`SELECT COALESCE(MAX(sort),0)+1 FROM gifts WHERE family_id=?`, familyID).Scan(&maxSort)
	id := newID()
	_, err := dbHandle.Exec(`INSERT INTO gifts (id, family_id, name, intro, emoji, cost, stock, max_qty, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, familyID, name, desc, emoji, cost, nullInt(stock), maxQty, maxSort)
	if err != nil {
		return nil, err
	}
	return getGift(id)
}

func nullInt(v *int) any {
	if v == nil {
		return nil
	}
	return *v
}

func updateGift(id string, active bool, cost int, stock *int, desc string, maxQty int) error {
	_, err := dbHandle.Exec(`UPDATE gifts SET active=?, cost=?, stock=?, intro=?, max_qty=? WHERE id=?`,
		boolInt(active), cost, nullInt(stock), desc, maxQty, id)
	return err
}

func giftRedeemCount(id string) int {
	var c int
	dbHandle.QueryRow(`SELECT COUNT(*) FROM redemptions WHERE gift_id=?`, id).Scan(&c)
	return c
}

func deleteGift(id string) error {
	_, err := dbHandle.Exec(`DELETE FROM gifts WHERE id=?`, id)
	return err
}

func scanRedemption(row interface{ Scan(...any) error }) (*Redemption, error) {
	var r Redemption
	var handledAt, handledBy, memberName sql.NullString
	err := row.Scan(&r.ID, &r.MemberID, &r.GiftID, &r.GiftName, &r.GiftEmoji, &r.Qty, &r.Cost, &r.Status, &r.RequestedAt, &handledAt, &handledBy, &memberName)
	if err != nil {
		return nil, err
	}
	if r.Qty < 1 {
		r.Qty = 1
	}
	if handledAt.Valid {
		r.HandledAt = &handledAt.String
	}
	if handledBy.Valid {
		r.HandledBy = &handledBy.String
	}
	r.MemberName = memberName.String
	return &r, nil
}

func listRedemptions(familyID, kidID, status string, limit int) ([]*Redemption, error) {
	if limit <= 0 {
		limit = 30
	}
	if limit > 200 {
		limit = 200
	}
	where := []string{"m.family_id = ?"}
	args := []any{familyID}
	if kidID != "" {
		where = append(where, "rd.member_id = ?")
		args = append(args, kidID)
	}
	if status != "" {
		where = append(where, "rd.status = ?")
		args = append(args, status)
	}
	args = append(args, limit)
	rows, err := dbHandle.Query(`SELECT rd.id, rd.member_id, rd.gift_id, rd.gift_name, rd.gift_emoji,
rd.qty, rd.cost, rd.status, rd.requested_at, rd.handled_at, rd.handled_by, m.name AS member_name
FROM redemptions rd JOIN members m ON m.id=rd.member_id
WHERE `+strings.Join(where, " AND ")+`
ORDER BY rd.requested_at DESC, rd.rowid DESC LIMIT ?`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Redemption
	for rows.Next() {
		r, err := scanRedemption(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func pendingRedemptionCount(familyID string) int {
	var c int
	dbHandle.QueryRow(`SELECT COUNT(*) FROM redemptions rd JOIN members m ON m.id=rd.member_id
WHERE m.family_id=? AND rd.status='pending'`, familyID).Scan(&c)
	return c
}

func seedDefaults(familyID string) error {
	var rewardsCount, giftsCount int
	dbHandle.QueryRow(`SELECT COUNT(*) FROM reward_items WHERE family_id=?`, familyID).Scan(&rewardsCount)
	dbHandle.QueryRow(`SELECT COUNT(*) FROM gifts WHERE family_id=?`, familyID).Scan(&giftsCount)
	if rewardsCount == 0 {
		items := [][4]any{
			{"优+", "⭐", 1, 1},
			{"作业按时完成", "✅", 2, 1},
			{"主动阅读", "📖", 2, 1},
			{"帮忙做家务", "🧹", 3, 1},
			{"认真练琴", "🎹", 3, 0},
			{"考试进步", "🏆", 10, 0},
		}
		for i, it := range items {
			youjia := 0
			if i == 0 {
				youjia = 1
			}
			_, err := dbHandle.Exec(`INSERT INTO reward_items (id, family_id, name, emoji, points, is_common, is_youjia, sort)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, newID(), familyID, it[0], it[1], it[2], it[3], youjia, i+1)
			if err != nil {
				return err
			}
		}
	}
	if giftsCount == 0 {
		rows := [][5]any{
			{"一根棒棒糖", "和爸爸妈妈去小卖部挑一根", "🍭", 10, nil},
			{"动画片 30 分钟", "晚上写作业前看完一集", "📺", 20, nil},
			{"小玩具一个", "自己挑一个喜欢的小玩具", "🧸", 50, nil},
			{"心愿大奖", "攒够了，全家陪你一起去", "🎡", 200, 1},
		}
		for i, it := range rows {
			_, err := dbHandle.Exec(`INSERT INTO gifts (id, family_id, name, intro, emoji, cost, stock, max_qty, sort)
VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`, newID(), familyID, it[0], it[1], it[2], it[3], it[4], i+1)
			if err != nil {
				return err
			}
		}
	}
	return nil
}

func deleteFamilyData(familyID string) error {
	members, err := listMembers(familyID, "")
	if err != nil {
		return err
	}
	tx, err := dbHandle.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, m := range members {
		if _, err := tx.Exec(`DELETE FROM point_records WHERE member_id=?`, m.ID); err != nil {
			return err
		}
		if _, err := tx.Exec(`DELETE FROM redemptions WHERE member_id=?`, m.ID); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`DELETE FROM gifts WHERE family_id=?`, familyID); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM reward_items WHERE family_id=?`, familyID); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM members WHERE family_id=?`, familyID); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM families WHERE id=?`, familyID); err != nil {
		return err
	}
	return tx.Commit()
}

func makeBackup() (string, error) {
	backupDir := filepath.Join(filepath.Dir(dbFile), "backups")
	if err := os.MkdirAll(backupDir, 0o700); err != nil {
		return "", err
	}
	stamp := time.Now().In(shanghai).Format("20060102150405")
	target := filepath.Join(backupDir, "family-"+stamp+".db")
	quoted := strings.ReplaceAll(filepath.ToSlash(target), "'", "''")
	if _, err := dbHandle.Exec(`VACUUM INTO '` + quoted + `'`); err != nil {
		return "", err
	}
	entries, _ := os.ReadDir(backupDir)
	var files []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".db") {
			files = append(files, e.Name())
		}
	}
	sort.Strings(files)
	for len(files) > 7 {
		os.Remove(filepath.Join(backupDir, files[0]))
		files = files[1:]
	}
	return target, nil
}

func dailyBackup() error {
	backupDir := filepath.Join(filepath.Dir(dbFile), "backups")
	entries, err := os.ReadDir(backupDir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	var latest string
	var latestTime int64
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".db") {
			continue
		}
		info, err := e.Info()
		if err == nil && info.ModTime().Unix() > latestTime {
			latest = e.Name()
			latestTime = info.ModTime().Unix()
		}
	}
	if latest != "" && time.Now().Unix()-latestTime < 24*3600 {
		return nil
	}
	_, err = makeBackup()
	return err
}
