package main

import (
	"net/http"
	"strings"
)

type memberBody struct {
	ID        string  `json:"id"`
	Name      string  `json:"name"`
	Role      string  `json:"role"`
	Emoji     string  `json:"emoji"`
	Pin       *string `json:"pin"`
	Birthdate string  `json:"birthdate"`
	Phone     string  `json:"phone"`
}

func handleMembers(w http.ResponseWriter, r *http.Request) {
	s := requireParent(r)
	if s == nil {
		writeFail(w, "只有家长可以操作", 401, nil)
		return
	}
	switch r.Method {
	case http.MethodPost:
		var body memberBody
		if !decodeBody(r, &body) || body.Role == "parent" {
			if body.Role == "parent" {
				writeFail(w, "新增家长请到「家长账号」，需要手机号和 owner 操作", 400, nil)
				return
			}
			writeFail(w, "参数错误", 400, nil)
			return
		}
		name := strings.TrimSpace(body.Name)
		if name == "" {
			writeFail(w, "请填写名字", 400, nil)
			return
		}
		if runeLen(name) > 12 {
			writeFail(w, "名字太长啦", 400, nil)
			return
		}
		if !isBirthdate(body.Birthdate) {
			writeFail(w, "请填写小朋友的生日（年-月-日）", 400, nil)
			return
		}
		pin := ""
		if body.Pin != nil {
			if !isPin(*body.Pin) {
				writeFail(w, "小朋友的支付密码要 4 位数字", 400, nil)
				return
			}
			pin = *body.Pin
		} else {
			pin = defaultKidPin(body.Birthdate)
		}
		if pin == "" {
			writeFail(w, "请填写小朋友的生日（年-月-日）", 400, nil)
			return
		}
		emoji := body.Emoji
		if emoji == "" {
			emoji = "👦"
		}
		birth := body.Birthdate
		member, err := createMember(s.FamilyID, name, "kid", emoji, nil, ptr(hashPin(pin)), nil, nil, &birth)
		if err != nil || member == nil {
			writeFail(w, "添加失败，稍后再试", 500, nil)
			return
		}
		writeOK(w, H{"member": H{"id": member.ID, "name": member.Name, "role": member.Role, "hasPin": member.HasPin}})
	case http.MethodPatch:
		var body memberBody
		if !decodeBody(r, &body) {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		target, _ := getMember(toID(body.ID))
		if target == nil || target.FamilyID != s.FamilyID {
			writeFail(w, "成员不存在", 404, nil)
			return
		}
		if target.Role == "parent" && target.ID != s.ID {
			family, _ := getFamily(s.FamilyID)
			if family == nil || family.OwnerMemberID == nil || *family.OwnerMemberID != s.ID {
				writeFail(w, "只有家庭创建者（owner）可以修改其他家长资料", 403, nil)
				return
			}
		}
		name := target.Name
		if body.Name != "" {
			name = strings.TrimSpace(body.Name)
			if name == "" || runeLen(name) > 12 {
				writeFail(w, "名字要填 1-12 个字", 400, nil)
				return
			}
		}
		if body.Birthdate != "" && !isBirthdate(body.Birthdate) {
			writeFail(w, "生日要按 年-月-日 填", 400, nil)
			return
		}
		emoji := target.Emoji
		if body.Emoji != "" {
			emoji = body.Emoji
		}
		birthdate := target.Birthdate
		if body.Birthdate != "" {
			b := body.Birthdate
			birthdate = &b
		}
		if body.Pin != nil {
			if target.Role == "parent" {
				writeFail(w, "家长密码请用「家长账号」里的重置功能", 400, nil)
				return
			}
			if !isPin(*body.Pin) {
				writeFail(w, "小朋友的支付密码要 4 位数字", 400, nil)
				return
			}
		}
		if body.Phone != "" {
			if target.Role != "parent" {
				writeFail(w, "只有家长才有登录手机号", 400, nil)
				return
			}
			phone := strings.TrimSpace(body.Phone)
			if !isPhone(phone) {
				writeFail(w, "手机号要填 11 位", 400, nil)
				return
			}
			others, _ := findParentsByPhone(phone)
			for _, row := range others {
				if row.ID != target.ID {
					writeFail(w, "这个手机号已经被其他家长使用", 409, nil)
					return
				}
			}
		}
		updateMemberProfile(target.ID, name, emoji, target.Color, birthdate)
		if body.Pin != nil {
			updateMemberPin(target.ID, ptr(hashPin(*body.Pin)))
		}
		if body.Phone != "" {
			phone := strings.TrimSpace(body.Phone)
			updateMemberPhone(target.ID, &phone)
		}
		writeOK(w, nil)
	case http.MethodDelete:
		id := toID(r.URL.Query().Get("id"))
		target, _ := getMember(id)
		if target == nil || target.FamilyID != s.FamilyID {
			writeFail(w, "成员不存在", 404, nil)
			return
		}
		if target.Role == "parent" {
			writeFail(w, "家长请到「家长账号」里移除", 400, nil)
			return
		}
		if target.ID == s.ID {
			writeFail(w, "不能删除当前登录的家长", 400, nil)
			return
		}
		kids, _ := listMembers(s.FamilyID, "kid")
		if len(kids) <= 1 {
			writeFail(w, "至少要留一个小朋友", 400, nil)
			return
		}
		if memberRecordCount(id) > 0 {
			family, _ := getFamily(s.FamilyID)
			pointName := "积分"
			if family != nil {
				pointName = family.PointName
			}
			writeFail(w, "这个成员还有"+pointName+"记录，删掉会丢数据哦", 400, nil)
			return
		}
		deleteMember(id)
		writeOK(w, nil)
	default:
		writeFail(w, "方法不支持", 405, nil)
	}
}

type parentBody struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Emoji       string `json:"emoji"`
	Phone       string `json:"phone"`
	Password    string `json:"password"`
	NewPassword string `json:"newPassword"`
}

func handleParents(w http.ResponseWriter, r *http.Request) {
	s := requireOwner(r)
	if s == nil {
		writeFail(w, "只有家庭创建者（owner）可以管理家长", 403, nil)
		return
	}
	switch r.Method {
	case http.MethodPost:
		var body parentBody
		if !decodeBody(r, &body) {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		name := strings.TrimSpace(body.Name)
		if name == "" {
			writeFail(w, "请填写家长称呼", 400, nil)
			return
		}
		if runeLen(name) > 12 {
			writeFail(w, "称呼太长了", 400, nil)
			return
		}
		phone := strings.TrimSpace(body.Phone)
		if !isPhone(phone) {
			writeFail(w, "请填写正确的 11 位手机号", 400, nil)
			return
		}
		existing, _ := findParentsByPhone(phone)
		if len(existing) > 0 {
			writeFail(w, "这个手机号已经添加过了", 400, nil)
			return
		}
		if !isPassword(body.Password) {
			writeFail(w, "初始密码至少 6 位，不能有空格", 400, nil)
			return
		}
		emoji := body.Emoji
		if emoji == "" {
			emoji = "🧑"
		}
		parent, err := createMember(s.FamilyID, name, "parent", emoji, nil, nil, &phone, ptr(hashPin(body.Password)), nil)
		if err != nil || parent == nil {
			writeFail(w, "添加失败，稍后再试", 500, nil)
			return
		}
		writeOK(w, H{"member": H{"id": parent.ID, "name": parent.Name, "phone": maskPhone(ptrStr(parent.Phone))}})
	case http.MethodPatch:
		var body parentBody
		if !decodeBody(r, &body) {
			writeFail(w, "参数错误", 400, nil)
			return
		}
		var parent *Member
		if id := toID(body.ID); id != "" {
			// 首选成员 id：前端只持有掩码号码，重置密码不能再依赖完整手机号
			target, _ := getMember(id)
			if target == nil || target.FamilyID != s.FamilyID || target.Role != "parent" {
				writeFail(w, "家长不存在", 404, nil)
				return
			}
			parent = target
		} else {
			phone := strings.TrimSpace(body.Phone)
			if !isPhone(phone) {
				writeFail(w, "请填写要重置的家长手机号", 400, nil)
				return
			}
			parent, _ = findParentByPhone(s.FamilyID, phone)
			if parent == nil {
				writeFail(w, "这个手机号不是这家的家长", 404, nil)
				return
			}
		}
		if !isPassword(body.NewPassword) {
			writeFail(w, "新密码至少 6 位，不能有空格", 400, nil)
			return
		}
		updateMemberPassword(parent.ID, hashPin(body.NewPassword))
		bumpSessionVersion(parent.ID)
		writeOK(w, H{"member": H{"id": parent.ID, "name": parent.Name}, "loggedOut": parent.ID == s.ID})
	case http.MethodDelete:
		id := toID(r.URL.Query().Get("id"))
		target, _ := getMember(id)
		if target == nil || target.FamilyID != s.FamilyID || target.Role != "parent" {
			writeFail(w, "家长不存在", 404, nil)
			return
		}
		family, _ := getFamily(s.FamilyID)
		if family != nil && family.OwnerMemberID != nil && *family.OwnerMemberID == target.ID {
			writeFail(w, "owner 不能删除自己", 400, nil)
			return
		}
		parents, _ := listMembers(s.FamilyID, "parent")
		if len(parents) <= 1 {
			writeFail(w, "至少要留一个家长", 400, nil)
			return
		}
		if memberRecordCount(target.ID) > 0 {
			writeFail(w, "这个家长还有记录，删掉会丢数据哦", 400, nil)
			return
		}
		deleteMember(target.ID)
		writeOK(w, nil)
	default:
		writeFail(w, "方法不支持", 405, nil)
	}
}
