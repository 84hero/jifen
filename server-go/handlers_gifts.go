package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"
)

type giftBody struct {
	ID     string          `json:"id"`
	Name   string          `json:"name"`
	Desc   *string         `json:"desc"`
	Emoji  string          `json:"emoji"`
	Cost   *int            `json:"cost"`
	Stock  json.RawMessage `json:"stock"`
	MaxQty *int            `json:"maxQty"`
	Active *bool           `json:"active"`
}

const maxGiftQtyLimit = 20

// normalizeGiftQty 单次兑换数量：默认 1，范围 1..20
func normalizeGiftQty(v int) int {
	if v < 1 {
		return 1
	}
	if v > maxGiftQtyLimit {
		return maxGiftQtyLimit
	}
	return v
}

func normalizeGiftDesc(s string) (string, bool) {
	s = strings.TrimSpace(s)
	if runeLen(s) > 100 {
		return "", false
	}
	return s, true
}

func giftBelongsToFamily(id, familyID string) bool {
	var count int
	dbHandle.QueryRow(`SELECT COUNT(*) FROM gifts WHERE id=? AND family_id=?`, id, familyID).Scan(&count)
	return count > 0
}

func handleGifts(w http.ResponseWriter, r *http.Request) {
	s := requireParent(r)
	if s == nil {
		writeFail(w, "只有家长可以操作", 401, nil)
		return
	}
	family, _ := getFamily(s.FamilyID)
	pointName := "积分"
	if family != nil {
		pointName = family.PointName
	}
	switch r.Method {
	case http.MethodPost:
		var body giftBody
		if !decodeBody(r, &body) {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		name := strings.TrimSpace(body.Name)
		cost := 0
		if body.Cost != nil {
			cost = *body.Cost
		}
		if name == "" {
			writeFail(w, "请填写心愿名称", 400, nil)
			return
		}
		if runeLen(name) > 20 {
			writeFail(w, "心愿名称太长啦", 400, nil)
			return
		}
		if cost < 1 || cost > 9999 {
			writeFail(w, "需要的"+pointName+"要在 1-9999 之间", 400, nil)
			return
		}
		var stock *int
		if len(body.Stock) > 0 {
			var ok bool
			stock, ok = parseOptionalStock(body.Stock)
			if !ok {
				writeFail(w, "参数错误", 400, nil)
				return
			}
		}
		emoji := body.Emoji
		if emoji == "" {
			emoji = "🎁"
		}
		desc := ""
		if body.Desc != nil {
			var ok bool
			desc, ok = normalizeGiftDesc(*body.Desc)
			if !ok {
				writeFail(w, "简介太长了，100 字以内就好", 400, nil)
				return
			}
		}
		maxQty := 1
		if body.MaxQty != nil {
			maxQty = normalizeGiftQty(*body.MaxQty)
		}
		gift, err := createGift(s.FamilyID, name, desc, emoji, cost, stock, maxQty)
		if err != nil {
			writeFail(w, "添加失败，稍后再试", 500, nil)
			return
		}
		writeOK(w, H{"gift": H{
			"id": gift.ID, "name": gift.Name, "desc": gift.Desc, "emoji": gift.Emoji,
			"cost": gift.Cost, "stock": gift.Stock, "maxQty": gift.MaxQty, "active": true,
		}})
	case http.MethodPatch:
		var body giftBody
		if !decodeBody(r, &body) {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		gift, _ := getGift(toID(body.ID))
		if gift == nil || !giftBelongsToFamily(gift.ID, s.FamilyID) {
			writeFail(w, "心愿不存在", 404, nil)
			return
		}
		cost := gift.Cost
		if body.Cost != nil {
			cost = *body.Cost
			if cost < 1 || cost > 9999 {
				writeFail(w, "需要的"+pointName+"要在 1-9999 之间", 400, nil)
				return
			}
		}
		active := gift.Active
		if body.Active != nil {
			active = *body.Active
		}
		stock := gift.Stock
		if len(body.Stock) > 0 {
			var ok bool
			stock, ok = parseOptionalStock(body.Stock)
			if !ok {
				writeFail(w, "参数错误", 400, nil)
				return
			}
		}
		desc := gift.Desc
		if body.Desc != nil {
			var ok bool
			desc, ok = normalizeGiftDesc(*body.Desc)
			if !ok {
				writeFail(w, "简介太长了，100 字以内就好", 400, nil)
				return
			}
		}
		maxQty := gift.MaxQty
		if body.MaxQty != nil {
			maxQty = normalizeGiftQty(*body.MaxQty)
		}
		updateGift(gift.ID, active, cost, stock, desc, maxQty)
		writeOK(w, nil)
	case http.MethodDelete:
		id := toID(r.URL.Query().Get("id"))
		if id == "" {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		gift, _ := getGift(id)
		if gift == nil || !giftBelongsToFamily(id, s.FamilyID) {
			writeFail(w, "心愿不存在", 404, nil)
			return
		}
		if giftRedeemCount(id) > 0 {
			updateGift(id, false, gift.Cost, gift.Stock, gift.Desc, gift.MaxQty)
			writeOK(w, H{"archived": true})
			return
		}
		deleteGift(id)
		writeOK(w, nil)
	default:
		writeFail(w, "方法不支持", 405, nil)
	}
}

type redemptionBody struct {
	ID     string `json:"id"`
	Action string `json:"action"`
}

func handleRedemptions(w http.ResponseWriter, r *http.Request) {
	s := requireParent(r)
	if s == nil {
		writeFail(w, "只有家长可以处理兑换", 401, nil)
		return
	}
	var body redemptionBody
	if !decodeBody(r, &body) {
		writeFail(w, "参数错误", 400, nil)
		return
	}
	id := toID(body.ID)
	var rd Redemption
	var familyID string
	var handledAt, handledBy sql.NullString
	err := dbHandle.QueryRow(`SELECT rd.id, rd.member_id, rd.gift_id, rd.gift_name, rd.gift_emoji,
rd.qty, rd.cost, rd.status, rd.requested_at, rd.handled_at, rd.handled_by, m.family_id
FROM redemptions rd JOIN members m ON m.id=rd.member_id WHERE rd.id=?`, id).
		Scan(&rd.ID, &rd.MemberID, &rd.GiftID, &rd.GiftName, &rd.GiftEmoji, &rd.Qty, &rd.Cost,
			&rd.Status, &rd.RequestedAt, &handledAt, &handledBy, &familyID)
	if err == sql.ErrNoRows || (err == nil && familyID != s.FamilyID) {
		writeFail(w, "兑换记录不存在", 404, nil)
		return
	}
	if err != nil {
		writeFail(w, "读取失败，稍后再试", 500, nil)
		return
	}
	if rd.Status != "pending" {
		writeFail(w, "这条已经处理过了", 400, nil)
		return
	}
	if body.Action == "done" {
		dbHandle.Exec(`UPDATE redemptions SET status='done', handled_at=datetime('now','localtime'), handled_by=? WHERE id=?`, s.Name, id)
		writeOK(w, nil)
		return
	}
	if body.Action == "refund" {
		gift, _ := getGift(rd.GiftID)
		qty := rd.Qty
		if qty < 1 {
			qty = 1
		}
		title := "退回：" + rd.GiftName
		if qty > 1 {
			title = "退回：" + rd.GiftName + " ×" + itoa(qty)
		}
		tx, err := dbHandle.Begin()
		if err != nil {
			writeFail(w, "退回失败，稍后再试", 500, nil)
			return
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`UPDATE redemptions SET status='refunded', handled_at=datetime('now','localtime'), handled_by=? WHERE id=?`, s.Name, id); err != nil {
			writeFail(w, "退回失败，稍后再试", 500, nil)
			return
		}
		if _, err = addPointsRecordTx(tx, rd.MemberID, "refund", title, "↩️", rd.Cost, nil, nil, &rd.GiftID, s.Name); err != nil {
			writeFail(w, "退回失败，稍后再试", 500, nil)
			return
		}
		if gift != nil && gift.Stock != nil {
			if _, err = tx.Exec(`UPDATE gifts SET stock=stock+? WHERE id=?`, qty, gift.ID); err != nil {
				writeFail(w, "退回失败，稍后再试", 500, nil)
				return
			}
		}
		if err = tx.Commit(); err != nil {
			writeFail(w, "退回失败，稍后再试", 500, nil)
			return
		}
		writeOK(w, nil)
		return
	}
	writeFail(w, "未知操作", 400, nil)
}
