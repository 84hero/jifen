package main

import "time"

type Family struct {
	ID            string
	Code          string
	Name          string
	OwnerMemberID *string
	Question      *string
	AnswerHash    *string
	PointName     string
	PointEmoji    string
}

type Member struct {
	ID             string
	FamilyID       string
	Name           string
	Role           string
	Emoji          string
	Color          string
	Phone          *string
	Birthdate      *string
	PinHash        *string
	PasswordHash   *string
	Sort           int
	SessionVersion int
	HasPin         bool
	HasPassword    bool
}

type RecordRow struct {
	ID           string  `json:"id"`
	FamilyID     string  `json:"familyId"`
	MemberID     string  `json:"memberId"`
	MemberName   string  `json:"memberName"`
	Kind         string  `json:"kind"`
	Title        string  `json:"title"`
	Emoji        string  `json:"emoji"`
	Amount       int     `json:"amount"`
	Note         *string `json:"note"`
	CreatedBy    string  `json:"createdBy"`
	CreatedAt    string  `json:"createdAt"`
	RevokedAt    *string `json:"revokedAt"`
	RewardItemID *string `json:"rewardItemId,omitempty"`
	GiftID       *string `json:"giftId,omitempty"`
}

type RewardItem struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Emoji    string `json:"emoji"`
	Points   int    `json:"points"`
	IsCommon bool   `json:"isCommon"`
	IsYoujia bool   `json:"isYoujia"`
	Archived bool   `json:"archived"`
	Sort     int    `json:"-"`
}

type Gift struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	// Desc 是心愿简介，给孩子点着听用的，可以为空
	Desc  string `json:"desc"`
	Emoji string `json:"emoji"`
	Cost  int    `json:"cost"`
	Stock *int   `json:"stock"`
	// MaxQty 是单次兑换最多几个，最小 1；等于 1 时孩子端不出现数量选择
	MaxQty int  `json:"maxQty"`
	Active bool `json:"active"`
	Sort   int  `json:"-"`
}

type Redemption struct {
	ID          string  `json:"id"`
	MemberID    string  `json:"memberId"`
	MemberName  string  `json:"memberName"`
	GiftID      string  `json:"giftId"`
	GiftName    string  `json:"giftName"`
	GiftEmoji   string  `json:"giftEmoji"`
	Qty         int     `json:"qty"`
	Cost        int     `json:"cost"`
	Status      string  `json:"status"`
	RequestedAt string  `json:"requestedAt"`
	HandledAt   *string `json:"handledAt"`
	HandledBy   *string `json:"handledBy"`
}

type KidStats struct {
	Balance int `json:"balance"`
	Earned  int `json:"earned"`
	Spent   int `json:"spent"`
	Week    int `json:"week"`
	Youjia  int `json:"youjia"`
	Pending int `json:"pending"`
}

type Session struct {
	Role     string `json:"role"`
	ID       string `json:"id"`
	Name     string `json:"name"`
	FamilyID string `json:"familyId"`
	Ts       int64  `json:"ts"`
	SV       int    `json:"sv,omitempty"`
}

type resetQuestion struct{ Text string }

var resetQuestions = []string{
	"孩子妈妈的生日",
	"孩子爸爸的生日",
	"孩子最喜欢的小玩具",
	"孩子最好的朋友叫什么",
	"孩子最喜欢的动画片",
	"家里小宠物叫什么",
	"孩子最喜欢吃的一道菜",
	"孩子出生时几斤几两",
	"全家最难忘的一次旅行",
	"孩子的小名是怎么来的",
}

func validResetQuestion(q string) bool {
	for _, item := range resetQuestions {
		if item == q {
			return true
		}
	}
	return false
}

var shanghai = func() *time.Location {
	loc, err := time.LoadLocation("Asia/Shanghai")
	if err != nil {
		return time.FixedZone("CST", 8*3600)
	}
	return loc
}()
