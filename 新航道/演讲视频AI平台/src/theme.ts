/**
 * 博雅（boya）主题 —— 小清新风格，对齐在线辅导平台视觉语言。
 * 以 neutral 为基底（干净的灰色系统），只覆盖品牌色 / 状态色 / 圆角 / 字体。
 *
 * 标准（源自 在线辅导平台 demo）：
 *   主色 #5B8DEF（柔和蓝）  成功 #6BBF8E  警告 #FAAD14  错误 #E07070
 *   背景 #F7F8FA  卡片 #FFFFFF  边框 #E4E6EB
 *   文字 #2C3340 / #5A6270 / #8E96A3
 *   圆角：控件 10px、卡片 12px（不用胶囊按钮）
 */
import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral';

export const boyaTheme = defineTheme({
  name: 'boya',
  extends: neutralTheme,

  // HCT 从主色种子生成整套 accent 梯度
  color: {accent: '#5B8DEF', neutralStyle: 'cool'},

  typography: {
    scale: {base: 14, ratio: 1.25},
    body: {
      family: '-apple-system',
      fallbacks:
        'BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    },
    heading: {
      weights: {3: 'bold', 4: 'bold'},
    },
  },

  tokens: {
    // 页面背景 / 卡片 / 边框
    '--color-background-body': ['#F7F8FA', '#15181e'],
    '--color-background-surface': ['#FFFFFF', '#1d2129'],
    '--color-background-card': ['#FFFFFF', '#1d2129'],
    '--color-border': ['#E4E6EB', '#3a3f4a'],
    '--color-border-emphasized': ['#D1D5DB', '#4b5160'],

    // 状态色对齐参考平台
    '--color-success': ['#6BBF8E', '#7fcd9f'],
    '--color-success-muted': ['#6BBF8E24', '#7fcd9f24'],
    '--color-warning': ['#FAAD14', '#fbbf3c'],
    '--color-warning-muted': ['#FAAD1424', '#fbbf3c24'],
    '--color-error': ['#E07070', '#e88585'],
    '--color-error-muted': ['#E0707024', '#e8858524'],
  },

  components: {
    button: {
      base: {borderRadius: '10px'},
    },
    card: {
      base: {borderRadius: '12px'},
    },
  },
});
