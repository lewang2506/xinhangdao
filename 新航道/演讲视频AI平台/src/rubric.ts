/**
 * Rubric V3.2 评分结构：3 维度 × 6 项 = 18 评分项，每维度 100 分。
 * 等级按三维等权平均分区间判定（重叠/空档取高等级，对齐报告样例口径）。
 */

export interface RubricItem {
  id: string;
  name: string;
  max: number;
}

export interface RubricDimension {
  id: string;
  name: string;
  items: RubricItem[];
}

export const RUBRIC: RubricDimension[] = [
  {
    id: 'fluency',
    name: '语言流畅度',
    items: [
      {id: 'duration', name: '时长与内容密度', max: 15},
      {id: 'fluency', name: '流畅与自我修正', max: 25},
      {id: 'rhythm', name: '节奏与韵律', max: 15},
      {id: 'eyeContact', name: '眼神交流与台风', max: 15},
      {id: 'grammar', name: '语法准确性', max: 15},
      {id: 'precision', name: '语言精确度', max: 15},
    ],
  },
  {
    id: 'expression',
    name: '表达技巧',
    items: [
      {id: 'variety', name: '形式多样性', max: 15},
      {id: 'vocab', name: '词汇与话题范围', max: 15},
      {id: 'evidence', name: '说服力与证据阶梯', max: 15},
      {id: 'audience', name: '听众意识与互动', max: 20},
      {id: 'resonance', name: '共鸣与连接', max: 15},
      {id: 'ending', name: '收尾与结构完整性', max: 20},
    ],
  },
  {
    id: 'logic',
    name: '逻辑与思辨',
    items: [
      {id: 'topic', name: '立意与切题', max: 18},
      {id: 'completeness', name: '内容完整性', max: 18},
      {id: 'argument', name: '论证阶梯', max: 18},
      {id: 'cohesion', name: '衔接与连贯手段', max: 16},
      {id: 'problemSolving', name: '问题解决能力', max: 15},
      {id: 'reflection', name: '个人反思与综合', max: 15},
    ],
  },
];

export const ALL_ITEMS: RubricItem[] = RUBRIC.flatMap((d) => d.items);

export const GRADES = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'] as const;

export const GRADE_LABELS: Record<string, string> = {
  E1: 'E1 敢说',
  E2: 'E2 会说',
  E3: 'E3 有条理',
  E4: 'E4 有观点',
  E5: 'E5 论得清',
  E6: 'E6 控全场',
};

/** 等级区间下限（平均分 0–100 制，重叠与空档取较高等级，对齐样例报告口径） */
const GRADE_FLOORS: Array<[string, number]> = [
  ['E6', 88.7],
  ['E5', 75.3],
  ['E4', 52],
  ['E3', 37],
  ['E2', 12],
];

export function gradeFromAverage(avg: number): string {
  for (const [g, floor] of GRADE_FLOORS) {
    if (avg >= floor) return g;
  }
  return 'E1';
}

export function dimensionTotal(items: Record<string, number>, dim: RubricDimension): number {
  return dim.items.reduce((sum, it) => sum + (items[it.id] ?? 0), 0);
}

/** AI 初稿评语模板（演示用，按档位生成确定性文案） */
const COMMENT_POOL: Record<string, string[]> = {
  high: [
    '表现稳定，达到本级上限要求，可向下个等级的行为描述对齐。',
    '完成度高，证据充分，仅在个别片段有轻微提升空间。',
    '该项发挥出色，语流/结构控制成熟，继续保持。',
  ],
  mid: [
    '基本达到本级要求，关键片段仍有波动，建议针对性复盘。',
    '整体可接受，高密度信息段略显吃力，注意节奏分配。',
    '达成本级标准，但稳定性不足，偶发失分点见时间码标注。',
  ],
};

export function aiComment(seedKey: string, ratio: number): string {
  const pool = ratio >= 0.85 ? COMMENT_POOL.high : COMMENT_POOL.mid;
  let hash = 0;
  for (const ch of seedKey) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  return pool[hash % pool.length];
}
