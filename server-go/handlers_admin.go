package main

import (
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/rivo/uniseg"
)

func runeLen(s string) int { return utf8.RuneCountInString(s) }

func truncateRunes(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}

type familyBody struct {
	Question string `json:"question"`
	Answer   string `json:"answer"`
	Confirm  string `json:"confirm"`
}

func handleFamily(w http.ResponseWriter, r *http.Request) {
	s := requireOwner(r)
	if s == nil {
		writeFail(w, "只有 owner 可以操作", 403, nil)
		return
	}
	family, _ := getFamily(s.FamilyID)
	if family == nil {
		writeFail(w, "家庭不存在", 404, nil)
		return
	}
	switch r.Method {
	case http.MethodGet:
		writeOK(w, H{
			"code": family.Code, "name": family.Name, "question": family.Question,
			"pointName": family.PointName, "pointEmoji": family.PointEmoji,
		})
	case http.MethodPatch:
		var body familyBody
		if !decodeBody(r, &body) {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		question := strings.TrimSpace(body.Question)
		answer := strings.TrimSpace(body.Answer)
		if question == "" {
			writeFail(w, "请选择问题", 400, nil)
			return
		}
		if !validResetQuestion(question) {
			writeFail(w, "请从预设列表里选择找回问题", 400, nil)
			return
		}
		if answer == "" {
			writeFail(w, "请填写答案", 400, nil)
			return
		}
		updateFamilySecurity(family.ID, question, hashAnswer(answer))
		writeOK(w, nil)
	case http.MethodDelete:
		var body familyBody
		if !decodeBody(r, &body) || body.Confirm != "注销家庭" {
			writeFail(w, "请输入「注销家庭」确认操作", 400, nil)
			return
		}
		if family.Question == nil || *family.Question == "" {
			writeFail(w, "这个家庭还没设置找回问题，先设置后再注销", 400, nil)
			return
		}
		answerHash, _ := familyAnswerHash(family.ID)
		if answerHash == "" {
			writeFail(w, "这个家庭还没设置找回问题，先设置后再注销", 400, nil)
			return
		}
		question := strings.TrimSpace(body.Question)
		if question != "" && question != *family.Question {
			writeFail(w, "找回问题已经变化，刷新页面后再试", 409, nil)
			return
		}
		answer := strings.TrimSpace(body.Answer)
		if answer == "" {
			writeFail(w, "请填写找回密码的问题答案", 400, nil)
			return
		}
		deleteKey := "delete-family:" + family.ID
		gate := rateCheck(deleteKey)
		if gate.Limited {
			failRateLimit(w, gate.Retry)
			return
		}
		if !verifyAnswer(answer, answerHash) {
			state := rateRecordFailure(deleteKey, 5, 15*time.Minute, 15*time.Minute)
			if state.Limited {
				failRateLimit(w, state.Retry)
				return
			}
			writeFail(w, "找回问题答案不对，家庭没有注销", 403, nil)
			return
		}
		rateClear(deleteKey)
		deleteFamilyData(family.ID)
		clearSessionCookie(w)
		clearPreviewKid(w)
		writeOK(w, H{"deleted": true})
	default:
		writeFail(w, "方法不支持", 405, nil)
	}
}

type familyPointsBody struct {
	PointName  string `json:"pointName"`
	PointEmoji string `json:"pointEmoji"`
}

func handleFamilyPoints(w http.ResponseWriter, r *http.Request) {
	s := requireOwner(r)
	if s == nil {
		writeFail(w, "只有 owner 可以修改积分单位", 403, nil)
		return
	}
	family, _ := getFamily(s.FamilyID)
	if family == nil {
		writeFail(w, "家庭不存在", 404, nil)
		return
	}
	var body familyPointsBody
	if !decodeBody(r, &body) {
		writeFail(w, "参数错误", 400, nil)
		return
	}
	pointName := strings.TrimSpace(body.PointName)
	pointEmoji := strings.TrimSpace(body.PointEmoji)
	if pointName == "" {
		writeFail(w, "给这个名称起个名字", 400, nil)
		return
	}
	if runeLen(pointName) > 4 {
		writeFail(w, "名称最多 4 个字", 400, nil)
		return
	}
	if pointEmoji == "" {
		writeFail(w, "选一个图标", 400, nil)
		return
	}
	if uniseg.GraphemeClusterCount(pointEmoji) > 1 {
		writeFail(w, "图标只能选一个 emoji", 400, nil)
		return
	}
	updateFamilyPoints(family.ID, pointName, pointEmoji)
	writeOK(w, H{"pointName": pointName, "pointEmoji": pointEmoji})
}

type pointsBody struct {
	KidID    string `json:"kidId"`
	Mode     string `json:"mode"`
	ItemID   string `json:"itemId"`
	Count    *int   `json:"count"`
	Amount   *int   `json:"amount"`
	Note     string `json:"note"`
	RecordID string `json:"recordId"`
}

func handlePoints(w http.ResponseWriter, r *http.Request) {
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
	if r.Method == http.MethodPatch {
		var body pointsBody
		if !decodeBody(r, &body) {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		record, _ := getRecord(toID(body.RecordID))
		if record == nil || record.FamilyID != s.FamilyID {
			writeFail(w, "记录不存在", 404, nil)
			return
		}
		if record.RevokedAt != nil {
			writeFail(w, "这条已经撤销过了", 400, nil)
			return
		}
		if record.Kind != "reward" && record.Kind != "deduct" && record.Kind != "adjust" {
			writeFail(w, "兑换相关的记录请到「心愿」页面处理", 400, nil)
			return
		}
		note := strings.TrimSpace(body.Note)
		if note == "" {
			note = "家长撤销"
		}
		revokeRecord(record.ID, truncateRunes(note, 60))
		writeOK(w, nil)
		return
	}

	var body pointsBody
	if !decodeBody(r, &body) {
		writeFail(w, "参数错误", 400, nil)
		return
	}
	kid, _ := getMember(toID(body.KidID))
	if kid == nil || kid.Role != "kid" || kid.FamilyID != s.FamilyID {
		writeFail(w, "没有找到这个小朋友", 404, nil)
		return
	}
	if body.Mode == "add" {
		rewards, _ := listRewards(s.FamilyID, false, true)
		var item *RewardItem
		for _, r := range rewards {
			if r.ID == toID(body.ItemID) {
				item = r
				break
			}
		}
		if item == nil || item.Archived {
			writeFail(w, "这个奖励项不存在啦", 400, nil)
			return
		}
		count := 1
		if body.Count != nil {
			count = *body.Count
		}
		if count < 1 {
			count = 1
		}
		if count > 50 {
			count = 50
		}
		amount := item.Points * count
		title := item.Name
		if count > 1 {
			title = item.Name + " ×" + itoa(count)
		}
		var note *string
		if n := strings.TrimSpace(body.Note); n != "" {
			note = &n
		}
		if _, err := addPointsRecord(kid.ID, "reward", title, item.Emoji, amount, note, &item.ID, nil, s.Name); err != nil {
			writeFail(w, "记录失败，稍后再试", 500, nil)
			return
		}
		writeOK(w, H{"amount": amount})
		return
	}
	if body.Mode == "deduct" {
		amount := 0
		if body.Amount != nil {
			amount = *body.Amount
		}
		if amount < 1 {
			amount = 1
		}
		if amount > 999 {
			amount = 999
		}
		note := strings.TrimSpace(body.Note)
		if body.Amount == nil || *body.Amount == 0 {
			writeFail(w, "请选择扣多少"+pointName, 400, nil)
			return
		}
		if note == "" {
			writeFail(w, "扣"+pointName+"要写清楚原因哦", 400, nil)
			return
		}
		note40 := truncateRunes(note, 40)
		note120 := truncateRunes(note, 120)
		if _, err := addPointsRecord(kid.ID, "deduct", note40, "💢", -amount, &note120, nil, nil, s.Name); err != nil {
			writeFail(w, "记录失败，稍后再试", 500, nil)
			return
		}
		writeOK(w, H{"amount": -amount})
		return
	}
	writeFail(w, "未知操作", 400, nil)
}

type rewardBody struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Emoji    string `json:"emoji"`
	Points   *int   `json:"points"`
	IsCommon *bool  `json:"isCommon"`
	Archived *bool  `json:"archived"`
}

func handleRewards(w http.ResponseWriter, r *http.Request) {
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
		var body rewardBody
		if !decodeBody(r, &body) {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		name := strings.TrimSpace(body.Name)
		points := 0
		if body.Points != nil {
			points = *body.Points
		}
		if name == "" {
			writeFail(w, "请填写奖励项名称", 400, nil)
			return
		}
		if runeLen(name) > 12 {
			writeFail(w, "奖励项名称太长啦", 400, nil)
			return
		}
		if points < 1 || points > 999 {
			writeFail(w, pointName+"要在 1-999 之间", 400, nil)
			return
		}
		emoji := body.Emoji
		if emoji == "" {
			emoji = "⭐"
		}
		isCommon := body.IsCommon == nil || *body.IsCommon
		item, err := createReward(s.FamilyID, name, emoji, points, isCommon, false)
		if err != nil {
			writeFail(w, "添加失败，稍后再试", 500, nil)
			return
		}
		writeOK(w, H{"item": H{"id": item.ID, "name": item.Name, "emoji": item.Emoji, "points": item.Points}})
	case http.MethodPatch:
		var body rewardBody
		if !decodeBody(r, &body) {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		rewards, _ := listRewards(s.FamilyID, false, true)
		var item *RewardItem
		for _, r := range rewards {
			if r.ID == toID(body.ID) {
				item = r
				break
			}
		}
		if item == nil {
			writeFail(w, "奖励项不存在", 404, nil)
			return
		}
		name := item.Name
		if body.Name != "" {
			name = strings.TrimSpace(body.Name)
			if runeLen(name) > 12 {
				writeFail(w, "名称要填 1-12 个字", 400, nil)
				return
			}
		}
		points := item.Points
		if body.Points != nil {
			points = *body.Points
			if points < 1 || points > 999 {
				writeFail(w, pointName+"要在 1-999 之间", 400, nil)
				return
			}
		}
		emoji := item.Emoji
		if body.Emoji != "" {
			emoji = body.Emoji
		}
		isCommon := item.IsCommon
		if body.IsCommon != nil {
			isCommon = *body.IsCommon
		}
		archived := item.Archived
		if body.Archived != nil {
			archived = *body.Archived
		}
		updateReward(item.ID, name, emoji, points, isCommon, archived)
		writeOK(w, nil)
	case http.MethodDelete:
		id := toID(r.URL.Query().Get("id"))
		if id == "" {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		rewards, _ := listRewards(s.FamilyID, false, true)
		var item *RewardItem
		for _, r := range rewards {
			if r.ID == id {
				item = r
				break
			}
		}
		if item == nil {
			writeFail(w, "奖励项不存在", 404, nil)
			return
		}
		var used int
		dbHandle.QueryRow(`SELECT COUNT(*) FROM point_records WHERE reward_item_id=?`, id).Scan(&used)
		if used > 0 {
			updateReward(item.ID, item.Name, item.Emoji, item.Points, item.IsCommon, true)
			writeOK(w, H{"archived": true})
			return
		}
		deleteReward(item.ID)
		writeOK(w, nil)
	default:
		writeFail(w, "方法不支持", 405, nil)
	}
}

type presetBody struct {
	Keys []string `json:"keys"`
}

func handleRewardPresets(w http.ResponseWriter, r *http.Request) {
	s := requireParent(r)
	if s == nil {
		writeFail(w, "只有家长可以添加", 401, nil)
		return
	}
	var body presetBody
	if !decodeBody(r, &body) {
		writeFail(w, "参数错误", 400, nil)
		return
	}
	keys := body.Keys
	if len(keys) > 60 {
		keys = keys[:60]
	}
	var presets []rewardPreset
	for _, key := range keys {
		if p, ok := findRewardPreset(key); ok {
			presets = append(presets, p)
		}
	}
	if len(presets) == 0 {
		writeFail(w, "没有选中要添加的项目", 400, nil)
		return
	}
	existing, _ := listRewards(s.FamilyID, false, true)
	names := map[string]bool{}
	for _, item := range existing {
		names[item.Name] = true
	}
	added, skipped := 0, 0
	items := []H{}
	for _, preset := range presets {
		if names[preset.Name] {
			skipped++
			continue
		}
		item, err := createReward(s.FamilyID, preset.Name, preset.Emoji, preset.Points, true, false)
		if err != nil {
			continue
		}
		items = append(items, H{"id": item.ID, "name": item.Name, "emoji": item.Emoji, "points": item.Points})
		names[preset.Name] = true
		added++
	}
	writeOK(w, H{"added": added, "skipped": skipped, "items": items})
}
