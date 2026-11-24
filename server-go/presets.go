package main

type rewardPreset struct {
	Key    string
	Name   string
	Emoji  string
	Points int
}

var rewardPresets = []rewardPreset{
	{"study-words", "背单词", "📖", 1},
	{"study-homework", "完成家庭作业", "✏️", 1},
	{"study-read", "阅读20分钟", "📚", 1},
	{"study-math", "口算练习", "🧮", 1},
	{"study-writing", "练字15分钟", "✍️", 1},
	{"study-poem", "背古诗", "📜", 1},
	{"study-english", "英语听读", "🎧", 1},
	{"study-review", "复习错题", "🔁", 2},
	{"study-preview", "预习新课", "📘", 1},
	{"study-piano", "练琴/兴趣班", "🎹", 2},
	{"chore-dishes", "洗碗", "🍽️", 2},
	{"chore-mop", "拖地", "🧹", 2},
	{"chore-sweep", "扫地", "🧼", 1},
	{"chore-table", "擦桌子", "🧽", 1},
	{"chore-toys", "收拾玩具", "🧸", 1},
	{"chore-clothes", "叠衣服", "👕", 1},
	{"chore-trash", "倒垃圾", "🗑️", 1},
	{"chore-plants", "浇花喂宠物", "🌱", 1},
	{"chore-tableware", "摆碗筷", "🥢", 1},
	{"chore-bag", "整理书包", "🎒", 1},
	{"routine-wake", "早起不赖床", "🌅", 1},
	{"routine-sleep", "按时睡觉", "🌙", 1},
	{"routine-leave", "按时出门", "🚪", 1},
	{"routine-dress", "自己穿衣", "👕", 1},
	{"routine-wash", "自己洗漱", "🪥", 1},
	{"routine-screen", "按时关屏幕", "📴", 1},
	{"routine-nap", "乖乖午睡", "😴", 1},
	{"routine-nophone", "睡前不看手机", "📵", 1},
	{"health-outdoor", "户外活动30分钟", "🌳", 1},
	{"health-rope", "跳绳100下", "🪢", 1},
	{"health-ball", "拍球/打球", "🏀", 1},
	{"health-bike", "骑车20分钟", "🚲", 1},
	{"health-swim", "游泳", "🏊", 2},
	{"health-brush", "认真刷牙", "🪥", 1},
	{"health-bath", "自己洗澡", "🛁", 1},
	{"health-veg", "吃蔬菜", "🥦", 1},
	{"health-water", "喝够水", "💧", 1},
	{"manner-greet", "主动打招呼", "👋", 1},
	{"manner-thanks", "说谢谢", "🙏", 1},
	{"manner-help", "帮助别人", "🤝", 1},
	{"manner-sorry", "主动道歉", "💬", 1},
	{"manner-share", "分享玩具", "🧸", 1},
	{"manner-sibling", "照顾弟弟妹妹", "👧", 1},
	{"manner-honest", "诚实不说谎", "💛", 1},
	{"growth-feeling", "说出自己的感受", "💬", 1},
	{"growth-persist", "遇到困难不放弃", "💪", 2},
	{"growth-room", "自己整理房间", "🛏️", 2},
	{"growth-alone", "独立完成一件事", "✅", 2},
	{"growth-calm", "生气时先冷静", "🧘", 1},
	{"growth-tidy", "自己收好物品", "🧺", 1},
}

var presetIndex = func() map[string]rewardPreset {
	m := map[string]rewardPreset{}
	for _, p := range rewardPresets {
		m[p.Key] = p
	}
	return m
}()

func findRewardPreset(key string) (rewardPreset, bool) {
	p, ok := presetIndex[key]
	return p, ok
}
