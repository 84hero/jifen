package main

import (
	"net/http"
	"time"
)

func ageFromBirthdate(value *string) any {
	if value == nil || *value == "" {
		return nil
	}
	d, err := time.ParseInLocation("2006-01-02", *value, shanghai)
	if err != nil {
		return nil
	}
	now := time.Now().In(shanghai)
	age := now.Year() - d.Year()
	if now.Month() < d.Month() || (now.Month() == d.Month() && now.Day() < d.Day()) {
		age--
	}
	if age < 0 {
		return nil
	}
	return age
}

func handleKidState(w http.ResponseWriter, r *http.Request) {
	s, preview := getKidViewSession(r)
	if s == nil {
		writeFail(w, "请先选择小朋友", 401, nil)
		return
	}
	kid, _ := getMember(s.ID)
	if kid == nil || kid.FamilyID != s.FamilyID || kid.Role != "kid" {
		writeFail(w, "登录状态失效了", 401, nil)
		return
	}
	family, _ := getFamily(s.FamilyID)
	if family == nil {
		writeFail(w, "没有找到这个家庭", 404, nil)
		return
	}
	stats, err := kidStats(kid.ID)
	if err != nil {
		writeFail(w, "读取数据失败，稍后再试", 500, nil)
		return
	}
	gifts, _ := listGifts(s.FamilyID, true)
	giftList := make([]H, 0, len(gifts))
	for _, g := range gifts {
		if g.Stock != nil && *g.Stock <= 0 {
			continue
		}
		giftList = append(giftList, H{"id": g.ID, "name": g.Name, "emoji": g.Emoji, "cost": g.Cost, "stock": g.Stock})
	}
	rewards, _ := listRewards(s.FamilyID, false, false)
	rewardList := make([]H, 0, len(rewards))
	for _, item := range rewards {
		rewardList = append(rewardList, H{"id": item.ID, "name": item.Name, "emoji": item.Emoji, "points": item.Points})
	}
	redemptions, _ := listRedemptions(s.FamilyID, kid.ID, "", 30)
	redemptionList := make([]H, 0, len(redemptions))
	for _, rd := range redemptions {
		redemptionList = append(redemptionList, H{
			"id": rd.ID, "giftName": rd.GiftName, "giftEmoji": rd.GiftEmoji,
			"cost": rd.Cost, "status": rd.Status, "requestedAt": rd.RequestedAt,
		})
	}
	records, _ := listRecords(s.FamilyID, kid.ID, 100, "")
	siblings, _ := listMembers(s.FamilyID, "kid")
	kidList := make([]H, 0, len(siblings))
	for _, item := range siblings {
		kidList = append(kidList, H{"id": item.ID, "name": item.Name, "emoji": item.Emoji, "color": item.Color})
	}

	writeOK(w, H{
		"family": H{
			"name": family.Name, "code": family.Code,
			"pointName": family.PointName, "pointEmoji": family.PointEmoji,
		},
		"kid": H{
			"id": kid.ID, "name": kid.Name, "emoji": kid.Emoji, "color": kid.Color,
			"age": ageFromBirthdate(kid.Birthdate), "hasPin": kid.HasPin,
			"balance": stats.Balance, "earned": stats.Earned, "spent": stats.Spent,
			"youjia": stats.Youjia, "week": stats.Week,
		},
		"kids":        kidList,
		"records":     records,
		"rewards":     rewardList,
		"gifts":       giftList,
		"redemptions": redemptionList,
		"preview":     preview,
	})
}

type kidBody struct {
	Action string `json:"action"`
	Pin    string `json:"pin"`
	OldPin string `json:"oldPin"`
	GiftID string `json:"giftId"`
}

func handleKidAction(w http.ResponseWriter, r *http.Request) {
	s := requireKid(r)
	if s == nil {
		writeFail(w, "请先选择你是谁", 401, nil)
		return
	}
	me, _ := getMember(s.ID)
	if me == nil || me.Role != "kid" || me.FamilyID != s.FamilyID {
		writeFail(w, "身份失效，请重新进入", 401, nil)
		return
	}
	var body kidBody
	if !decodeBody(r, &body) {
		writeFail(w, "参数错误", 400, nil)
		return
	}
	pinKey := "kid-pin:" + me.ID
	gate := rateCheck(pinKey)
	if gate.Limited {
		failRateLimit(w, gate.Retry)
		return
	}

	if body.Action == "set-pin" {
		if !isPin(body.Pin) {
			writeFail(w, "密码要 4 位数字哦", 400, nil)
			return
		}
		if me.HasPin && !verifyPin(body.OldPin, strOr(me.PinHash, "")) {
			state := rateRecordFailure(pinKey, 8, 10*time.Minute, 10*time.Minute)
			if state.Limited {
				failRateLimit(w, state.Retry)
				return
			}
			writeFail(w, "原来的密码不对哦", 403, nil)
			return
		}
		rateClear(pinKey)
		updateMemberPin(me.ID, ptr(hashPin(body.Pin)))
		writeOK(w, nil)
		return
	}

	if body.Action == "redeem" {
		gift, _ := getGift(toID(body.GiftID))
		if gift == nil || !gift.Active || !giftBelongsToFamily(gift.ID, me.FamilyID) {
			writeFail(w, "这个心愿还没上架", 404, nil)
			return
		}
		if !me.HasPin {
			writeFail(w, "先设置一个 4 位支付密码吧", 400, H{"needSetPin": true})
			return
		}
		if !verifyPin(body.Pin, strOr(me.PinHash, "")) {
			state := rateRecordFailure(pinKey, 8, 10*time.Minute, 10*time.Minute)
			if state.Limited {
				failRateLimit(w, state.Retry)
				return
			}
			writeFail(w, "支付密码不对，再想想～", 403, nil)
			return
		}
		rateClear(pinKey)
		stats, _ := kidStats(me.ID)
		if stats.Balance < gift.Cost {
			family, _ := getFamily(me.FamilyID)
			pointName := "积分"
			if family != nil {
				pointName = family.PointName
			}
			need := gift.Cost - stats.Balance
			writeFail(w, "还差 "+itoa(need)+" "+pointName+"，再加油一下！", 400, H{"need": need})
			return
		}
		if gift.Stock != nil && *gift.Stock <= 0 {
			writeFail(w, "这个心愿已经被换完啦", 400, nil)
			return
		}
		tx, err := dbHandle.Begin()
		if err != nil {
			writeFail(w, "兑换失败，稍后再试", 500, nil)
			return
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`INSERT INTO redemptions (id, member_id, gift_id, gift_name, gift_emoji, cost)
VALUES (?, ?, ?, ?, ?, ?)`, newID(), me.ID, gift.ID, gift.Name, gift.Emoji, gift.Cost); err != nil {
			writeFail(w, "兑换失败，稍后再试", 500, nil)
			return
		}
		if _, err = addPointsRecordTx(tx, me.ID, "redeem", "兑换："+gift.Name, gift.Emoji, -gift.Cost, nil, nil, ptr(gift.ID), me.Name); err != nil {
			writeFail(w, "兑换失败，稍后再试", 500, nil)
			return
		}
		if gift.Stock != nil {
			if _, err = tx.Exec(`UPDATE gifts SET stock=stock-1 WHERE id=?`, gift.ID); err != nil {
				writeFail(w, "兑换失败，稍后再试", 500, nil)
				return
			}
		}
		if err = tx.Commit(); err != nil {
			writeFail(w, "兑换失败，稍后再试", 500, nil)
			return
		}
		writeOK(w, H{"cost": gift.Cost, "balance": stats.Balance - gift.Cost})
		return
	}
	writeFail(w, "未知操作", 400, nil)
}
