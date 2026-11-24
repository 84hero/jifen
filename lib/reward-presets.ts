export type RewardPreset = { key: string; name: string; emoji: string; points: number };

export type PresetCategory = { key: string; name: string; emoji: string; items: RewardPreset[] };

/** 平台预设的激励项目，家长可一键加入家庭 */
export const REWARD_PRESET_CATEGORIES: PresetCategory[] = [
  {
    key: 'study',
    name: '学习成长',
    emoji: '📚',
    items: [
      { key: 'study-words', name: '背单词', emoji: '📖', points: 1 },
      { key: 'study-homework', name: '完成家庭作业', emoji: '✏️', points: 1 },
      { key: 'study-read', name: '阅读20分钟', emoji: '📚', points: 1 },
      { key: 'study-math', name: '口算练习', emoji: '🧮', points: 1 },
      { key: 'study-writing', name: '练字15分钟', emoji: '✍️', points: 1 },
      { key: 'study-poem', name: '背古诗', emoji: '📜', points: 1 },
      { key: 'study-english', name: '英语听读', emoji: '🎧', points: 1 },
      { key: 'study-review', name: '复习错题', emoji: '🔁', points: 2 },
      { key: 'study-preview', name: '预习新课', emoji: '📘', points: 1 },
      { key: 'study-piano', name: '练琴/兴趣班', emoji: '🎹', points: 2 },
    ],
  },
  {
    key: 'chores',
    name: '家务帮手',
    emoji: '🧹',
    items: [
      { key: 'chore-dishes', name: '洗碗', emoji: '🍽️', points: 2 },
      { key: 'chore-mop', name: '拖地', emoji: '🧹', points: 2 },
      { key: 'chore-sweep', name: '扫地', emoji: '🧼', points: 1 },
      { key: 'chore-table', name: '擦桌子', emoji: '🧽', points: 1 },
      { key: 'chore-toys', name: '收拾玩具', emoji: '🧸', points: 1 },
      { key: 'chore-clothes', name: '叠衣服', emoji: '👕', points: 1 },
      { key: 'chore-trash', name: '倒垃圾', emoji: '🗑️', points: 1 },
      { key: 'chore-plants', name: '浇花喂宠物', emoji: '🌱', points: 1 },
      { key: 'chore-tableware', name: '摆碗筷', emoji: '🥢', points: 1 },
      { key: 'chore-bag', name: '整理书包', emoji: '🎒', points: 1 },
    ],
  },
  {
    key: 'routine',
    name: '作息自律',
    emoji: '⏰',
    items: [
      { key: 'routine-wake', name: '早起不赖床', emoji: '🌅', points: 1 },
      { key: 'routine-sleep', name: '按时睡觉', emoji: '🌙', points: 1 },
      { key: 'routine-leave', name: '按时出门', emoji: '🚪', points: 1 },
      { key: 'routine-dress', name: '自己穿衣', emoji: '👕', points: 1 },
      { key: 'routine-wash', name: '自己洗漱', emoji: '🪥', points: 1 },
      { key: 'routine-screen', name: '按时关屏幕', emoji: '📴', points: 1 },
      { key: 'routine-nap', name: '乖乖午睡', emoji: '😴', points: 1 },
      { key: 'routine-nophone', name: '睡前不看手机', emoji: '📵', points: 1 },
    ],
  },
  {
    key: 'health',
    name: '运动健康',
    emoji: '🏃',
    items: [
      { key: 'health-outdoor', name: '户外活动30分钟', emoji: '🌳', points: 1 },
      { key: 'health-rope', name: '跳绳100下', emoji: '🪢', points: 1 },
      { key: 'health-ball', name: '拍球/打球', emoji: '🏀', points: 1 },
      { key: 'health-bike', name: '骑车20分钟', emoji: '🚲', points: 1 },
      { key: 'health-swim', name: '游泳', emoji: '🏊', points: 2 },
      { key: 'health-brush', name: '认真刷牙', emoji: '🪥', points: 1 },
      { key: 'health-bath', name: '自己洗澡', emoji: '🛁', points: 1 },
      { key: 'health-veg', name: '吃蔬菜', emoji: '🥦', points: 1 },
      { key: 'health-water', name: '喝够水', emoji: '💧', points: 1 },
    ],
  },
  {
    key: 'manner',
    name: '品格礼貌',
    emoji: '🌟',
    items: [
      { key: 'manner-greet', name: '主动打招呼', emoji: '👋', points: 1 },
      { key: 'manner-thanks', name: '说谢谢', emoji: '🙏', points: 1 },
      { key: 'manner-help', name: '帮助别人', emoji: '🤝', points: 1 },
      { key: 'manner-sorry', name: '主动道歉', emoji: '💬', points: 1 },
      { key: 'manner-share', name: '分享玩具', emoji: '🧸', points: 1 },
      { key: 'manner-sibling', name: '照顾弟弟妹妹', emoji: '👧', points: 1 },
      { key: 'manner-honest', name: '诚实不说谎', emoji: '💛', points: 1 },
    ],
  },
  {
    key: 'growth',
    name: '情绪自理',
    emoji: '🧠',
    items: [
      { key: 'growth-feeling', name: '说出自己的感受', emoji: '💬', points: 1 },
      { key: 'growth-persist', name: '遇到困难不放弃', emoji: '💪', points: 2 },
      { key: 'growth-room', name: '自己整理房间', emoji: '🛏️', points: 2 },
      { key: 'growth-alone', name: '独立完成一件事', emoji: '✅', points: 2 },
      { key: 'growth-calm', name: '生气时先冷静', emoji: '🧘', points: 1 },
      { key: 'growth-tidy', name: '自己收好物品', emoji: '🧺', points: 1 },
    ],
  },
];

export const REWARD_PRESETS: RewardPreset[] = REWARD_PRESET_CATEGORIES.flatMap((c) => c.items);

export function findRewardPreset(key: string): RewardPreset | null {
  return REWARD_PRESETS.find((p) => p.key === key) ?? null;
}
