package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"
)

func handleMe(w http.ResponseWriter, r *http.Request) {
	s := getSession(r)
	if s == nil {
		writeOK(w, H{"session": nil, "preview": false})
		return
	}
	preview := false
	previewKid := ""
	var familyInfo any
	if f, _ := getFamily(s.FamilyID); f != nil {
		familyInfo = H{"code": f.Code, "name": f.Name, "question": f.Question, "pointName": f.PointName, "pointEmoji": f.PointEmoji}
	}
	if s.Role == "parent" {
		previewKid = getPreviewKidID(r)
		preview = previewKid != ""
	}
	writeOK(w, H{
		"session": H{"role": s.Role, "id": s.ID, "name": s.Name, "familyId": s.FamilyID},
		"family":  familyInfo,
		"preview": preview,
		"previewKid": func() any {
			if previewKid == "" {
				return nil
			}
			return previewKid
		}(),
	})
}

type authBody struct {
	Action      string `json:"action"`
	Code        string `json:"code"`
	MemberID    string `json:"memberId"`
	Phone       string `json:"phone"`
	Password    string `json:"password"`
	OldPassword string `json:"oldPassword"`
	NewPassword string `json:"newPassword"`
	Question    string `json:"question"`
	Answer      string `json:"answer"`
}

func handleAuth(w http.ResponseWriter, r *http.Request) {
	var body authBody
	if !decodeBody(r, &body) || body.Action == "" {
		writeFail(w, "参数错误", 400, nil)
		return
	}

	if body.Action == "logout" {
		clearSessionCookie(w)
		clearPreviewKid(w)
		writeOK(w, nil)
		return
	}

	if body.Action == "preview-kid" {
		s := requireParent(r)
		if s == nil {
			writeFail(w, "只有家长可以进孩子视角", 401, nil)
			return
		}
		kid, _ := getMember(toID(body.MemberID))
		if kid == nil || kid.Role != "kid" || kid.FamilyID != s.FamilyID {
			writeFail(w, "没有找到这个小朋友", 404, nil)
			return
		}
		setPreviewKid(w, kid.ID)
		writeOK(w, H{"id": kid.ID, "name": kid.Name})
		return
	}

	if body.Action == "preview-exit" {
		clearPreviewKid(w)
		writeOK(w, nil)
		return
	}

	if body.Action == "kid-select" {
		code := strings.TrimSpace(body.Code)
		if code == "" {
			writeFail(w, "请从家庭分享链接进入", 403, nil)
			return
		}
		gate := rateConsume("kid-select:"+strings.ToLower(code), 30, 10*time.Minute, 10*time.Minute)
		if gate.Limited {
			failRateLimit(w, gate.Retry)
			return
		}
		family, _ := getFamilyByCode(code)
		if family == nil {
			writeFail(w, "家庭编码不对，重新打开分享链接吧", 404, nil)
			return
		}
		member, _ := getMember(toID(body.MemberID))
		if member == nil || member.Role != "kid" || member.FamilyID != family.ID {
			writeFail(w, "没有找到这个小朋友", 404, nil)
			return
		}
		bumpSessionVersion(member.ID)
		setSessionCookie(w, Session{Role: "kid", ID: member.ID, Name: member.Name, FamilyID: member.FamilyID})
		writeOK(w, H{"id": member.ID, "familyCode": family.Code})
		return
	}

	if body.Action == "switch-kid" {
		s := requireKid(r)
		if s == nil {
			writeFail(w, "先以孩子身份进入", 401, nil)
			return
		}
		target, _ := getMember(toID(body.MemberID))
		if target == nil || target.Role != "kid" || target.FamilyID != s.FamilyID {
			writeFail(w, "没有找到这个小朋友", 404, nil)
			return
		}
		if target.ID == s.ID {
			writeOK(w, H{"id": target.ID, "name": target.Name})
			return
		}
		bumpSessionVersion(target.ID)
		setSessionCookie(w, Session{Role: "kid", ID: target.ID, Name: target.Name, FamilyID: target.FamilyID})
		writeOK(w, H{"id": target.ID, "name": target.Name})
		return
	}

	if body.Action == "parent-login" {
		phone := strings.TrimSpace(body.Phone)
		if !isPhone(phone) {
			writeFail(w, "请填写 11 位手机号", 400, nil)
			return
		}
		if body.Password == "" {
			writeFail(w, "先输入密码", 400, nil)
			return
		}
		loginKey := "parent-login:" + phone
		gate := rateCheck(loginKey)
		if gate.Limited {
			failRateLimit(w, gate.Retry)
			return
		}
		loginFailure := func(message string, status int) {
			state := rateRecordFailure(loginKey, 8, 15*time.Minute, 15*time.Minute)
			if state.Limited {
				failRateLimit(w, state.Retry)
				return
			}
			writeFail(w, message, status, nil)
		}

		code := strings.TrimSpace(body.Code)
		var parent *Member
		var family *Family
		var err error
		if code != "" {
			family, err = getFamilyByCode(code)
			_ = err
			if family == nil {
				writeFail(w, "家庭编码不对，检查一下分享链接", 404, nil)
				return
			}
			parent, _ = findParentByPhone(family.ID, phone)
			if parent == nil {
				loginFailure("这个手机号不是这家的大人，检查一下", 404)
				return
			}
		} else {
			candidates, _ := findParentsByPhone(phone)
			var matched []*Member
			for _, item := range candidates {
				if item.HasPassword && verifyPin(body.Password, strOr(item.PasswordHash, "")) {
					matched = append(matched, item)
				}
			}
			if len(matched) == 0 {
				loginFailure("手机号或密码不对，再检查一下", 403)
				return
			}
			if len(matched) > 1 {
				writeFail(w, "这个手机号对应多个家庭，请从家庭分享链接进入", 400, nil)
				return
			}
			parent = matched[0]
			family, _ = getFamily(parent.FamilyID)
		}

		if parent == nil {
			loginFailure("手机号或密码不对，再检查一下", 403)
			return
		}
		if !parent.HasPassword {
			writeFail(w, "这个账号还没设置密码，让 owner 重置一下", 400, nil)
			return
		}
		if family == nil {
			writeFail(w, "这个家庭不存在", 404, nil)
			return
		}
		if !verifyPin(body.Password, strOr(parent.PasswordHash, "")) {
			loginFailure("密码不对，再试一次", 403)
			return
		}
		rateClear(loginKey)
		bumpSessionVersion(parent.ID)
		setSessionCookie(w, Session{Role: "parent", ID: parent.ID, Name: parent.Name, FamilyID: family.ID})
		writeOK(w, H{"id": parent.ID, "name": parent.Name, "familyCode": family.Code})
		return
	}

	if body.Action == "parent-change-password" {
		s := requireParent(r)
		if s == nil {
			writeFail(w, "先登录家长端", 401, nil)
			return
		}
		changeKey := "parent-chpass:" + s.ID
		gate := rateCheck(changeKey)
		if gate.Limited {
			failRateLimit(w, gate.Retry)
			return
		}
		member, _ := getMember(s.ID)
		if member == nil {
			writeFail(w, "没有找到这个家长", 404, nil)
			return
		}
		if body.OldPassword == "" {
			writeFail(w, "先输入原密码", 400, nil)
			return
		}
		if !verifyPin(body.OldPassword, strOr(member.PasswordHash, "")) {
			state := rateRecordFailure(changeKey, 8, 15*time.Minute, 15*time.Minute)
			if state.Limited {
				failRateLimit(w, state.Retry)
				return
			}
			writeFail(w, "原密码不对，再试一次", 403, nil)
			return
		}
		if !isPassword(body.NewPassword) {
			writeFail(w, "新密码至少 6 位，不能有空格", 400, nil)
			return
		}
		if body.NewPassword == body.OldPassword {
			writeFail(w, "新密码和原密码一样，换一个吧", 400, nil)
			return
		}
		rateClear(changeKey)
		updateMemberPassword(member.ID, hashPin(body.NewPassword))
		bumpSessionVersion(member.ID)
		clearSessionCookie(w)
		clearPreviewKid(w)
		writeOK(w, H{"loggedOut": true})
		return
	}

	if body.Action == "reset-password" {
		code := strings.TrimSpace(body.Code)
		family, _ := getFamilyByCode(code)
		if family == nil {
			writeFail(w, "家庭编码不对，检查一下链接", 404, nil)
			return
		}
		if family.OwnerMemberID == nil {
			writeFail(w, "这个家庭还没有 owner，找创建者处理吧", 400, nil)
			return
		}
		resetKey := "reset-password:" + family.ID
		gate := rateCheck(resetKey)
		if gate.Limited {
			failRateLimit(w, gate.Retry)
			return
		}
		answerHash, _ := familyAnswerHash(family.ID)
		if answerHash == "" {
			writeFail(w, "这个家庭还没设置找回问题", 400, nil)
			return
		}
		question := strings.TrimSpace(body.Question)
		if question == "" {
			writeFail(w, "先选择你设置的问题", 400, nil)
			return
		}
		if body.Answer == "" {
			writeFail(w, "先填写答案", 400, nil)
			return
		}
		if question != strOr(family.Question, "") || !verifyAnswer(body.Answer, answerHash) {
			state := rateRecordFailure(resetKey, 8, 15*time.Minute, 15*time.Minute)
			if state.Limited {
				failRateLimit(w, state.Retry)
				return
			}
			writeFail(w, "问题或答案不对，再想想～", 403, nil)
			return
		}
		if !isPassword(body.NewPassword) {
			writeFail(w, "新密码至少 6 位，不能有空格", 400, nil)
			return
		}
		rateClear(resetKey)
		updateMemberPassword(*family.OwnerMemberID, hashPin(body.NewPassword))
		bumpSessionVersion(*family.OwnerMemberID)
		clearSessionCookie(w)
		clearPreviewKid(w)
		writeOK(w, H{"familyCode": family.Code, "loggedOut": true})
		return
	}

	writeFail(w, "未知操作", 400, nil)
}

func handleEntry(w http.ResponseWriter, r *http.Request) {
	code := strings.TrimSpace(r.URL.Query().Get("code"))
	if code == "" {
		writeFail(w, "缺少家庭编码", 400, nil)
		return
	}
	if len(code) != 5 {
		writeFail(w, "家庭编码不对，重新打开分享链接吧", 404, nil)
		return
	}
	family, _ := getFamilyByCode(code)
	if family == nil {
		writeFail(w, "家庭编码不对，重新打开分享链接吧", 404, nil)
		return
	}
	kids, _ := listMembers(family.ID, "kid")
	list := make([]H, 0, len(kids))
	for _, k := range kids {
		list = append(list, H{"id": k.ID, "name": k.Name, "emoji": k.Emoji, "color": k.Color})
	}
	writeOK(w, H{
		"family": H{
			"name":       family.Name,
			"code":       family.Code,
			"question":   family.Question,
			"pointName":  family.PointName,
			"pointEmoji": family.PointEmoji,
		},
		"kids": list,
	})
}

type setupKid struct {
	Name      string `json:"name"`
	Emoji     string `json:"emoji"`
	Birthdate string `json:"birthdate"`
}
type setupBody struct {
	FamilyName string `json:"familyName"`
	Owner      struct {
		Name     string `json:"name"`
		Emoji    string `json:"emoji"`
		Phone    string `json:"phone"`
		Password string `json:"password"`
	} `json:"owner"`
	Question struct {
		Question string `json:"question"`
		Answer   string `json:"answer"`
	} `json:"question"`
	Kids []setupKid `json:"kids"`
}

func isBirthdate(value string) bool {
	if len(value) != 10 || value[4] != '-' || value[7] != '-' {
		return false
	}
	d, err := time.ParseInLocation("2006-01-02", value, shanghai)
	if err != nil {
		return false
	}
	if d.Year() < 1900 {
		return false
	}
	today := time.Now().In(shanghai)
	return !d.After(time.Date(today.Year(), today.Month(), today.Day(), 23, 59, 59, 0, shanghai))
}

func handleSetup(w http.ResponseWriter, r *http.Request) {
	var body setupBody
	if !decodeBody(r, &body) {
		writeFail(w, "参数错误", 400, nil)
		return
	}
	ownerName := strings.TrimSpace(body.Owner.Name)
	if ownerName == "" {
		writeFail(w, "请填写你的称呼", 400, nil)
		return
	}
	if utf8.RuneCountInString(ownerName) > 12 {
		writeFail(w, "称呼太长了", 400, nil)
		return
	}
	phone := strings.TrimSpace(body.Owner.Phone)
	if !isPhone(phone) {
		writeFail(w, "请填写正确的 11 位手机号", 400, nil)
		return
	}
	existing, _ := findParentsByPhone(phone)
	if len(existing) > 0 {
		writeFail(w, "这个手机号已经用过了，直接去家长登录吧", 409, nil)
		return
	}
	if !isPassword(body.Owner.Password) {
		writeFail(w, "密码至少 6 位，不能有空格", 400, nil)
		return
	}
	question := strings.TrimSpace(body.Question.Question)
	answer := strings.TrimSpace(body.Question.Answer)
	if question == "" {
		writeFail(w, "请选择找回密码的问题", 400, nil)
		return
	}
	if !validResetQuestion(question) {
		writeFail(w, "请从预设列表里选择找回问题", 400, nil)
		return
	}
	if answer == "" {
		writeFail(w, "请填写问题答案", 400, nil)
		return
	}
	kids := make([]setupKid, 0, len(body.Kids))
	for _, k := range body.Kids {
		if strings.TrimSpace(k.Name) != "" {
			kids = append(kids, k)
		}
	}
	if len(kids) == 0 {
		writeFail(w, "至少添加一个小朋友", 400, nil)
		return
	}
	if len(kids) > 20 {
		writeFail(w, "小朋友最多 20 个", 400, nil)
		return
	}
	for _, k := range kids {
		if !isBirthdate(k.Birthdate) {
			writeFail(w, "每个小朋友都要填生日（年-月-日）", 400, nil)
			return
		}
	}
	gate := rateConsume("setup:"+clientIP(r), 5, time.Hour, time.Hour)
	if gate.Limited {
		failRateLimit(w, gate.Retry)
		return
	}

	familyName := strings.TrimSpace(body.FamilyName)
	if familyName == "" {
		familyName = ownerName + "家"
	}
	family, err := createFamily(familyName)
	if err != nil || family == nil {
		writeFail(w, "创建家庭失败，稍后再试", 500, nil)
		return
	}
	emoji := body.Owner.Emoji
	if emoji == "" {
		emoji = "🧑"
	}
	parent, err := createMember(family.ID, ownerName, "parent", emoji, nil, nil, &phone, ptr(hashPin(body.Owner.Password)), nil)
	if err != nil || parent == nil {
		writeFail(w, "创建家长失败，稍后再试", 500, nil)
		return
	}
	claimFamilyOwner(family.ID, parent.ID, question, hashAnswer(answer))
	for _, k := range kids {
		emoji := k.Emoji
		if emoji == "" {
			emoji = "👦"
		}
		birth := k.Birthdate
		pin := defaultKidPin(birth)
		name := strings.TrimSpace(k.Name)
		if utf8.RuneCountInString(name) > 12 {
			name = string([]rune(name)[:12])
		}
		createMember(family.ID, name, "kid", emoji, nil, ptr(hashPin(pin)), nil, nil, &birth)
	}
	seedDefaults(family.ID)
	setSessionCookie(w, Session{Role: "parent", ID: parent.ID, Name: parent.Name, FamilyID: family.ID})
	writeOK(w, H{"code": family.Code, "familyName": family.Name, "parentId": parent.ID, "kidCount": len(kids)})
}

func ptr[T any](v T) *T { return &v }

func handleVersion(w http.ResponseWriter, r *http.Request) {
	writeOK(w, H{
		"version":     appVersion,
		"label":       "v" + appVersion,
		"basePath":    basePath,
		"assetPrefix": basePath + "/_next/static",
		"time":        time.Now().UTC().Format(time.RFC3339),
	})
}

func queryJSONRows(query string, args ...any) ([]H, error) {
	rows, err := dbHandle.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	cols, err := rows.Columns()
	if err != nil {
		return nil, err
	}
	out := []H{}
	for rows.Next() {
		values := make([]any, len(cols))
		ptrs := make([]any, len(cols))
		for i := range values {
			ptrs[i] = &values[i]
		}
		if err := rows.Scan(ptrs...); err != nil {
			return nil, err
		}
		row := H{}
		for i, col := range cols {
			switch v := values[i].(type) {
			case []byte:
				row[col] = string(v)
			default:
				row[col] = v
			}
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

func handleDataExport(w http.ResponseWriter, r *http.Request) {
	s := requireOwner(r)
	if s == nil {
		writeFail(w, "只有家庭创建者（owner）可以导出数据", 403, nil)
		return
	}
	members, _ := queryJSONRows(`SELECT id, name, role, emoji, color, phone, birthdate, sort, created_at FROM members WHERE family_id=?`, s.FamilyID)
	rewards, _ := queryJSONRows(`SELECT * FROM reward_items WHERE family_id=?`, s.FamilyID)
	records, _ := queryJSONRows(`SELECT r.* FROM point_records r JOIN members m ON m.id=r.member_id WHERE m.family_id=?`, s.FamilyID)
	gifts, _ := queryJSONRows(`SELECT * FROM gifts WHERE family_id=?`, s.FamilyID)
	redemptions, _ := queryJSONRows(`SELECT rd.* FROM redemptions rd JOIN members m ON m.id=rd.member_id WHERE m.family_id=?`, s.FamilyID)
	payload := H{
		"exportedAt":   time.Now().UTC().Format(time.RFC3339Nano),
		"familyId":     s.FamilyID,
		"members":      members,
		"rewardItems":  rewards,
		"pointRecords": records,
		"gifts":        gifts,
		"redemptions":  redemptions,
	}
	raw, _ := json.MarshalIndent(payload, "", "  ")
	stamp := time.Now().UTC().Format("2006-01-02")
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="family-points-%s.json"`, stamp))
	w.WriteHeader(http.StatusOK)
	w.Write(raw)
}

var _ = sql.ErrNoRows
