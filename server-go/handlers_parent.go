package main

import (
	"net/http"
)

func handleParentHome(w http.ResponseWriter, r *http.Request) {
	s := requireParent(r)
	if s == nil {
		writeFail(w, "请先登录家长账号", 401, nil)
		return
	}
	family, _ := getFamily(s.FamilyID)
	if family == nil {
		writeFail(w, "家庭不存在", 404, nil)
		return
	}
	kids, _ := listMembers(s.FamilyID, "kid")
	kidList := make([]H, 0, len(kids))
	for _, kid := range kids {
		st, _ := kidStats(kid.ID)
		kidList = append(kidList, H{
			"id": kid.ID, "name": kid.Name, "emoji": kid.Emoji, "color": kid.Color,
			"birthdate": kid.Birthdate, "hasPin": kid.HasPin, "stats": st,
		})
	}
	rewards, _ := listRewards(s.FamilyID, true, false)
	rewardList := make([]H, 0, len(rewards))
	for _, item := range rewards {
		rewardList = append(rewardList, H{"id": item.ID, "name": item.Name, "emoji": item.Emoji, "points": item.Points})
	}
	recent, _ := listRecords(s.FamilyID, "", 6, "")
	writeOK(w, H{
		"name":    s.Name,
		"point":   H{"name": family.PointName, "emoji": family.PointEmoji},
		"kids":    kidList,
		"rewards": rewardList,
		"pending": pendingRedemptionCount(s.FamilyID),
		"recent":  recent,
	})
}

func handleParentGifts(w http.ResponseWriter, r *http.Request) {
	s := requireParent(r)
	if s == nil {
		writeFail(w, "请先登录家长账号", 401, nil)
		return
	}
	family, _ := getFamily(s.FamilyID)
	if family == nil {
		writeFail(w, "家庭不存在", 404, nil)
		return
	}
	gifts, _ := listGifts(s.FamilyID, false)
	giftList := make([]H, 0, len(gifts))
	for _, g := range gifts {
		giftList = append(giftList, H{
			"id": g.ID, "name": g.Name, "desc": g.Desc, "emoji": g.Emoji, "cost": g.Cost,
			"stock": g.Stock, "maxQty": g.MaxQty, "active": g.Active,
		})
	}
	pending, _ := listRedemptions(s.FamilyID, "", "pending", 50)
	pendingList := make([]H, 0, len(pending))
	for _, rd := range pending {
		pendingList = append(pendingList, H{
			"id": rd.ID, "memberName": rd.MemberName, "giftName": rd.GiftName,
			"giftEmoji": rd.GiftEmoji, "qty": rd.Qty, "cost": rd.Cost, "requestedAt": rd.RequestedAt,
		})
	}
	writeOK(w, H{
		"point":   H{"name": family.PointName, "emoji": family.PointEmoji},
		"gifts":   giftList,
		"pending": pendingList,
		"total":   pendingRedemptionCount(s.FamilyID),
	})
}

func handleParentRecords(w http.ResponseWriter, r *http.Request) {
	s := requireParent(r)
	if s == nil {
		writeFail(w, "请先登录家长账号", 401, nil)
		return
	}
	family, _ := getFamily(s.FamilyID)
	if family == nil {
		writeFail(w, "家庭不存在", 404, nil)
		return
	}
	kids, _ := listMembers(s.FamilyID, "kid")
	kidList := make([]H, 0, len(kids))
	for _, kid := range kids {
		kidList = append(kidList, H{"id": kid.ID, "name": kid.Name, "emoji": kid.Emoji, "color": kid.Color})
	}
	kidID := toID(r.URL.Query().Get("kid"))
	kind := r.URL.Query().Get("kind")
	records, _ := listRecords(s.FamilyID, kidID, 150, kind)
	writeOK(w, H{
		"family":  H{"name": family.Name, "code": family.Code, "pointName": family.PointName, "pointEmoji": family.PointEmoji},
		"point":   H{"name": family.PointName, "emoji": family.PointEmoji},
		"kids":    kidList,
		"records": records,
	})
}

func handleParentSettings(w http.ResponseWriter, r *http.Request) {
	s := requireParent(r)
	if s == nil {
		writeFail(w, "请先登录家长账号", 401, nil)
		return
	}
	family, _ := getFamily(s.FamilyID)
	if family == nil {
		writeFail(w, "家庭不存在", 404, nil)
		return
	}
	members, _ := listMembers(s.FamilyID, "")
	memberList := make([]H, 0, len(members))
	parents := make([]H, 0)
	var me *Member
	isOwner := family.OwnerMemberID != nil && *family.OwnerMemberID == s.ID
	// 隐私口径：任何视角（含 owner）都只下发掩码，完整号码不出接口。
	// 改号由前端重新输入，重置密码走成员 id，不需要原文。
	phoneOf := func(m *Member) any {
		if m.Phone == nil {
			return nil
		}
		return maskPhone(*m.Phone)
	}
	for _, m := range members {
		memberList = append(memberList, H{
			"id": m.ID, "name": m.Name, "role": m.Role, "emoji": m.Emoji, "color": m.Color,
			"hasPin": m.HasPin, "hasPassword": m.HasPassword,
			"birthdate": m.Birthdate, "phone": phoneOf(m),
		})
		if m.Role == "parent" {
			parents = append(parents, H{
				"id": m.ID, "name": m.Name, "emoji": m.Emoji, "color": m.Color,
				"phone": phoneOf(m), "isOwner": family.OwnerMemberID != nil && *family.OwnerMemberID == m.ID,
			})
		}
		if m.ID == s.ID {
			me = m
		}
	}
	rewards, _ := listRewards(s.FamilyID, false, false)
	rewardList := make([]H, 0, len(rewards))
	for _, item := range rewards {
		rewardList = append(rewardList, H{"id": item.ID, "name": item.Name, "emoji": item.Emoji, "points": item.Points})
	}
	meMap := any(nil)
	if me != nil {
		meMap = H{"id": me.ID, "name": me.Name, "emoji": me.Emoji, "hasPassword": me.HasPassword}
	}
	writeOK(w, H{
		"family": H{
			"id": family.ID, "code": family.Code, "name": family.Name,
			"question": family.Question, "pointName": family.PointName, "pointEmoji": family.PointEmoji,
			"ownerMemberId": family.OwnerMemberID,
		},
		"members": memberList,
		"parents": parents,
		"me":      meMap,
		"isOwner": isOwner,
		"rewards": rewardList,
	})
}
