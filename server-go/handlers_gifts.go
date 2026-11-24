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
	Emoji  string          `json:"emoji"`
	Cost   *int            `json:"cost"`
	Stock  json.RawMessage `json:"stock"`
	Active *bool           `json:"active"`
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
		gift, err := createGift(s.FamilyID, name, emoji, cost, stock)
		if err != nil {
			writeFail(w, "添加失败，稍后再试", 500, nil)
			return
		}
		writeOK(w, H{"gift": H{"id": gift.ID, "name": gift.Name, "emoji": gift.Emoji, "cost": gift.Cost, "stock": gift.Stock, "active": true}})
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
		updateGift(gift.ID, active, cost, stock)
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
			updateGift(id, false, gift.Cost, gift.Stock)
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
rd.cost, rd.status, rd.requested_at, rd.handled_at, rd.handled_by, m.family_id
FROM redemptions rd JOIN members m ON m.id=rd.member_id WHERE rd.id=?`, id).
		Scan(&rd.ID, &rd.MemberID, &rd.GiftID, &rd.GiftName, &rd.GiftEmoji, &rd.Cost,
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
		if _, err = addPointsRecordTx(tx, rd.MemberID, "refund", "退回："+rd.GiftName, "↩️", rd.Cost, nil, nil, &rd.GiftID, s.Name); err != nil {
			writeFail(w, "退回失败，稍后再试", 500, nil)
			return
		}
		if gift != nil && gift.Stock != nil {
			if _, err = tx.Exec(`UPDATE gifts SET stock=stock+1 WHERE id=?`, gift.ID); err != nil {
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
