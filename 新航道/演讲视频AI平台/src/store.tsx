/**
 * 全局数据层：React Context + localStorage 持久化（演示无后端）。
 * 登录为前端模拟：学生=白名单手机号+短信码（toast 模拟下发），教师/管理员=账号密码。
 */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {ALL_ITEMS, RUBRIC, aiComment, gradeFromAverage} from './rubric';

export const SAMPLE_VIDEO =
  'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4';

/** 上传文件的内存级 objectURL（不持久化，刷新后回退到示例视频） */
const objectUrls = new Map<string, string>();
export function registerVideoFile(reportId: string, file: File) {
  objectUrls.set(reportId, URL.createObjectURL(file));
}
export function videoUrlOf(reportId: string): string {
  return objectUrls.get(reportId) ?? SAMPLE_VIDEO;
}

export interface Student {
  id: string;
  phone: string;
  name: string;
  studentNo: string;
  className: string;
  active: boolean;
}

export interface Teacher {
  id: string;
  phone: string;
  name: string;
  active: boolean;
}

/** 班级：管理端维护；授课老师为教师 id 列表（可多选，非必填） */
export interface ClassInfo {
  id: string;
  name: string;
  teacherIds: string[];
  createdAt: string;
}

export interface LogEntry {
  id: string;
  time: string;
  actor: string;
  /** 操作模块：学生端 / 报告批改 / 管理后台 / 系统通知 */
  module: string;
  /** 操作分类：上传视频 / 删除视频 / 打开锁定 / 修改报告 / 提交报告 / 编辑学生账号 / 编辑教师账号 / 编辑班级管理 / 编辑作业 / 飞书提醒 */
  category: string;
  detail: string;
}

export interface Assignment {
  id: string;
  name: string;
  createdAt: string;
  /** 截止日期（ISO），过期后作业状态为已结束；可空表示长期有效 */
  deadline?: string;
}

export type ReportStatus = 'generating' | 'pending' | 'grading' | 'final';

export interface ItemScore {
  score: number;
  comment: string;
}

export interface ReportMetrics {
  duration: string;
  speechRatio: string;
  pauseCount: number;
  wpm: number;
  longestPause: string;
}

export interface Report {
  id: string;
  studentId: string;
  assignmentId: string;
  title: string;
  fileName: string;
  uploadedAt: string;
  status: ReportStatus;
  graderId?: string;
  firstOpenedAt?: string;
  finalizedAt?: string;
  grade: string;
  items: Record<string, ItemScore>;
  /** AI 初稿分值快照（key=itemKey），用于修订对照 */
  aiScores: Record<string, number>;
  dimSummaries: Record<string, string>;
  overall: {summary: string; strengths: string; improvements: string};
  metrics: ReportMetrics;
}

interface State {
  students: Student[];
  teachers: Teacher[];
  reports: Report[];
  logs: LogEntry[];
  /** 班级列表（管理端维护；学生按班级名称归属，授课老师在班级上维护） */
  classes: ClassInfo[];
  /** 作业列表（管理端创建；学生按作业上传，每个作业仅可上传一次） */
  assignments: Assignment[];
}

interface Session {
  role: 'student' | 'teacher' | 'admin';
  id: string;
}

const STORE_KEY = 'speech-demo-v7';
const SESSION_KEY = 'speech-demo-session-v1';

const now = () => new Date().toISOString();

function fmtTitle(s: Student, at: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}`;
  return `${s.studentNo || s.phone}-${s.className}-${stamp}`;
}

/** 生成一份 AI 初稿（演示：高档表现，确定性伪随机） */
function makeAiDraft(seed: string): Pick<Report, 'items' | 'aiScores' | 'dimSummaries' | 'overall' | 'metrics' | 'grade'> {
  const items: Record<string, ItemScore> = {};
  const aiScores: Record<string, number> = {};
  let hash = seed.length;
  for (const ch of seed) hash = (hash * 33 + ch.charCodeAt(0)) % 9973;
  for (const it of ALL_ITEMS) {
    const ratio = 0.82 + ((hash = (hash * 33 + 7) % 9973) % 16) / 100; // 0.82–0.97
    const score = Math.max(1, Math.round(it.max * ratio));
    items[it.id] = {score, comment: aiComment(it.id + seed, ratio)};
    aiScores[it.id] = score;
  }
  const scoreMap = Object.fromEntries(ALL_ITEMS.map((it) => [it.id, items[it.id].score]));
  const dimTotal = (dimId: string) =>
    RUBRIC.find((d) => d.id === dimId)!.items.reduce((s, it) => s + scoreMap[it.id], 0);
  const d1 = dimTotal('fluency');
  const d2 = dimTotal('expression');
  const d3 = dimTotal('logic');
  const average = (d1 + d2 + d3) / 3;
  return {
    items,
    aiScores,
    dimSummaries: {
      fluency: `语言流畅度整体达到高档水平（${d1}/100）。语流连贯自然，重音与停顿有效配合内容推进；仅在少量长句中出现轻微口头重启。`,
      expression: `表达技巧维度表现突出（${d2}/100）。综合运用提问互动、案例对比与实物演示，证据链扎实；首尾呼应清晰。`,
      logic: `逻辑与思辨维度扎实（${d3}/100）。主线明确，故事链条完整，主动回应现实约束；论证层级可再展开。`,
    },
    overall: {
      summary:
        '这是一场结构清晰、兼具个人温度与逻辑推进的演讲。讲者以真实经历切入，主线层层递进，证据与演示配合自然。全片语流高度连贯，语法与词汇准确。主要提升空间在于高密度信息段的节奏分配，以及个别措辞的精炼度。',
      strengths:
        '叙事与论证融合紧密，主线推进层层递进。\n现场演示与视觉材料配合娴熟，直观支撑核心观点。\n语言流畅准确，填充词极少，表达地道自然。',
      improvements:
        '信息密集段落适当放慢，给听众留出消化停顿。\n精简高频口头过渡词，让关键数据与结论更突出。\n收尾前回扣开场细节，首尾闭环更完整。',
    },
    metrics: {
      duration: '05:37.8',
      speechRatio: '80.4%',
      pauseCount: 10,
      wpm: 179,
      longestPause: '3.42 秒',
    },
    grade: gradeFromAverage(average),
  };
}

function seedState(): State {
  const students: Student[] = [
    {id: 's1', phone: '13800000001', name: '张三', studentNo: '20260101', className: '博雅1班', active: true},
    {id: 's2', phone: '13800000002', name: '李四', studentNo: '20260102', className: '博雅1班', active: true},
    {id: 's3', phone: '13800000003', name: '王五', studentNo: '20260201', className: '博雅2班', active: true},
    {id: 's4', phone: '13800000004', name: '赵六', studentNo: '20260202', className: '博雅2班', active: true},
  ];
  const teachers: Teacher[] = [
    {id: 't1', phone: '13810000001', name: '严安', active: true},
    {id: 't2', phone: '13810000002', name: '姜培达', active: true},
  ];
  const t = (d: number, h = 10) => new Date(Date.now() - d * 86400000 + h * 3600000).toISOString();

  const assignments: Assignment[] = [
    {id: 'a1', name: '第1次 · 自我介绍', createdAt: t(30), deadline: t(23)},
    {id: 'a2', name: '第2次 · 我的偶像', createdAt: t(20), deadline: t(13)},
    {id: 'a3', name: '第3次 · 环保倡议', createdAt: t(10), deadline: t(3)},
    {id: 'a4', name: '第4次 · 读书分享', createdAt: t(2), deadline: t(-7)},
    {id: 'a5', name: '第5次 · 即兴演讲', createdAt: t(1), deadline: t(-14)},
  ];

  // 张三的三份已定稿（分属三个作业，学生视图趋势图演示）
  const r5draft = makeAiDraft('s1-final-2');
  const r5: Report = {
    id: 'r5', studentId: 's1', assignmentId: 'a1', title: '20260101-博雅1班-20261013-1600', fileName: 'speech0.mp4',
    uploadedAt: t(29), status: 'final', graderId: 't1', firstOpenedAt: t(29, 18), finalizedAt: t(28),
    ...r5draft,
  };
  const r6draft = makeAiDraft('s1-final-3');
  const r6: Report = {
    id: 'r6', studentId: 's1', assignmentId: 'a2', title: '20260101-博雅1班-20261026-1530', fileName: 'speech1b.mp4',
    uploadedAt: t(16), status: 'final', graderId: 't1', firstOpenedAt: t(16, 17), finalizedAt: t(15),
    ...r6draft,
  };
  const r1draft = makeAiDraft('s1-final');
  const r1: Report = {
    id: 'r1', studentId: 's1', assignmentId: 'a3', title: '20260101-博雅1班-20261102-1030', fileName: 'speech1.mp4',
    uploadedAt: t(9), status: 'final', graderId: 't1', firstOpenedAt: t(9, 12), finalizedAt: t(8),
    ...r1draft,
  };
  const r2draft = makeAiDraft('s1-pending');
  const r2: Report = {
    id: 'r2', studentId: 's1', assignmentId: 'a4', title: '20260101-博雅1班-20261111-0915', fileName: 'speech2.mp4',
    uploadedAt: t(0, -3), status: 'pending', ...r2draft,
  };
  const r3draft = makeAiDraft('s3-grading');
  const r3: Report = {
    id: 'r3', studentId: 's3', assignmentId: 'a1', title: '20260201-博雅2班-20261110-1420', fileName: 'speech3.mp4',
    uploadedAt: t(1), status: 'grading', graderId: 't1', firstOpenedAt: t(1, 13), ...r3draft,
  };
  const r4draft = makeAiDraft('s4-gen');
  const r4: Report = {
    id: 'r4', studentId: 's4', assignmentId: 'a1', title: '20260202-博雅2班-20261112-0905', fileName: 'speech4.mp4',
    uploadedAt: t(0, -1), status: 'generating', ...r4draft,
  };
  // 待批改队列演示数据（李四两次、赵六一次，均未被老师打开）
  const r7draft = makeAiDraft('s2-pending-a2');
  const r7: Report = {
    id: 'r7', studentId: 's2', assignmentId: 'a2', title: '20260102-博雅1班-20261111-1930', fileName: 'speech5.mp4',
    uploadedAt: t(0, -20), status: 'pending', ...r7draft,
  };
  const r8draft = makeAiDraft('s2-pending-a3');
  const r8: Report = {
    id: 'r8', studentId: 's2', assignmentId: 'a3', title: '20260102-博雅1班-20261112-0810', fileName: 'speech6.mp4',
    uploadedAt: t(0, -2), status: 'pending', ...r8draft,
  };
  const r9draft = makeAiDraft('s4-pending-a2');
  const r9: Report = {
    id: 'r9', studentId: 's4', assignmentId: 'a2', title: '20260202-博雅2班-20261111-2045', fileName: 'speech7.mp4',
    uploadedAt: t(0, -18), status: 'pending', ...r9draft,
  };
  // 张三的批改中（教师已打开锁定，学生端演示「批改中不可删除」）
  const r10draft = makeAiDraft('s1-grading');
  const r10: Report = {
    id: 'r10', studentId: 's1', assignmentId: 'a5', title: '20260101-博雅1班-20261112-1930', fileName: 'speech8.mp4',
    uploadedAt: t(0, -2), status: 'grading', graderId: 't1', firstOpenedAt: t(0, -1), ...r10draft,
  };

  return {
    students,
    teachers,
    reports: [r1, r2, r3, r4, r5, r6, r7, r8, r9, r10],
    logs: [
      {id: 'l1', time: t(9, 12), actor: '严安', module: '报告批改', category: '打开锁定', detail: '20260101-博雅1班-20261102-1030'},
      {id: 'l2', time: t(8), actor: '严安', module: '报告批改', category: '提交报告', detail: '20260101-博雅1班-20261102-1030（平均分 91.3，E6）'},
      {id: 'l3', time: t(1, 13), actor: '严安', module: '报告批改', category: '打开锁定', detail: '20260201-博雅2班-20261110-1420'},
      {id: 'l4', time: t(0, -20), actor: '系统', module: '系统通知', category: '飞书提醒', detail: '「第2次 · 我的偶像」新报告进入待批改，已通知对应班级老师（博雅1班）'},
      {id: 'l5', time: t(0, -3), actor: '系统', module: '系统通知', category: '飞书提醒', detail: '「第4次 · 读书分享」新报告进入待批改，已通知对应班级老师（博雅1班）'},
      {id: 'l6', time: t(0, -2), actor: '系统', module: '系统通知', category: '飞书提醒', detail: '20260201-博雅2班-20261110-1420 锁定超 1 天，提醒批改人严安'},
    ],
    classes: [
      {id: 'c1', name: '博雅1班', teacherIds: ['t1'], createdAt: t(35)},
      {id: 'c2', name: '博雅2班', teacherIds: ['t1', 't2'], createdAt: t(34)},
    ],
    assignments,
  };
}

function loadState(): State {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      // 结构校验：陈旧缓存（如 classes 为旧字符串数组）直接回退种子数据
      if (Array.isArray(parsed.classes) && parsed.classes.every((c) => typeof c === 'object' && c !== null && 'createdAt' in c)) {
        return parsed;
      }
    }
  } catch {
    /* ignore */
  }
  return seedState();
}

interface Store {
  state: State;
  session: Session | null;
  login: (s: Session) => void;
  logout: () => void;
  addStudent: (s: Omit<Student, 'id'>) => void;
  updateStudent: (id: string, patch: Partial<Student>) => void;
  removeStudent: (id: string) => void;
  addTeacher: (t: Omit<Teacher, 'id'>) => void;
  updateTeacher: (id: string, patch: Partial<Teacher>) => void;
  removeTeacher: (id: string) => void;
  addClass: (name: string, teacherIds: string[]) => void;
  updateClass: (id: string, patch: Partial<Pick<ClassInfo, 'name' | 'teacherIds'>>) => void;
  removeClass: (id: string) => void;
  addAssignment: (name: string, deadline?: string) => void;
  updateAssignment: (id: string, patch: Partial<Pick<Assignment, 'name' | 'deadline'>>) => void;
  uploadReport: (studentId: string, assignmentId: string, file: File) => Report;
  openReport: (reportId: string, teacherId: string) => void;
  saveDraft: (reportId: string, patch: Partial<Report>, teacherName: string) => void;
  finalizeReport: (reportId: string, teacherId: string) => void;
  deleteReport: (reportId: string, actorName: string) => void;
  resetAll: () => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({children}: {children: ReactNode}) {
  const [state, setState] = useState<State>(loadState);
  const [session, setSession] = useState<Session | null>(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      return null;
    }
  });
  const timers = useRef<number[]>([]);

  useEffect(() => {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  }, [state]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const store = useMemo<Store>(() => {
    const log = (actor: string, module: string, category: string, detail: string) =>
      setState((prev) => ({
        ...prev,
        logs: [{id: 'l' + Date.now() + Math.random().toString(36).slice(2, 6), time: now(), actor, module, category, detail}, ...prev.logs],
      }));

    return {
      state,
      session,
      login: (s) => {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
        setSession(s);
      },
      logout: () => {
        sessionStorage.removeItem(SESSION_KEY);
        setSession(null);
      },
      addStudent: (s) => {
        setState((prev) => ({
          ...prev,
          students: [...prev.students, {...s, id: 's' + Date.now()}],
        }));
        log('管理员', '管理后台', '编辑学生账号', `新增学生 ${s.name}（${s.phone}，${s.className}）`);
      },
      updateStudent: (id, patch) => {
        setState((prev) => ({
          ...prev,
          students: prev.students.map((s) => (s.id === id ? {...s, ...patch} : s)),
        }));
        const stu = state.students.find((s) => s.id === id);
        log('管理员', '管理后台', '编辑学生账号', `修改 ${stu?.name ?? id}：${Object.keys(patch).join('、')}`);
      },
      removeStudent: (id) => {
        const stu = state.students.find((s) => s.id === id);
        setState((prev) => ({
          ...prev,
          students: prev.students.filter((s) => s.id !== id),
        }));
        log('管理员', '管理后台', '编辑学生账号', `删除学生 ${stu?.name ?? id}`);
      },
      addTeacher: (t) => {
        setState((prev) => ({
          ...prev,
          teachers: [...prev.teachers, {...t, id: 't' + Date.now()}],
        }));
        log('管理员', '管理后台', '编辑教师账号', `新增教师 ${t.name}（${t.phone}）`);
      },
      updateTeacher: (id, patch) => {
        setState((prev) => ({
          ...prev,
          teachers: prev.teachers.map((t) => (t.id === id ? {...t, ...patch} : t)),
        }));
        const tea = state.teachers.find((t) => t.id === id);
        log('管理员', '管理后台', '编辑教师账号', `修改 ${tea?.name ?? id}：${Object.keys(patch).join('、')}`);
      },
      removeTeacher: (id) => {
        const tea = state.teachers.find((t) => t.id === id);
        setState((prev) => ({
          ...prev,
          teachers: prev.teachers.filter((t) => t.id !== id),
          classes: prev.classes.map((c) => ({...c, teacherIds: c.teacherIds.filter((tid) => tid !== id)})),
        }));
        log('管理员', '管理后台', '编辑教师账号', `删除教师 ${tea?.name ?? id}`);
      },
      addClass: (name, teacherIds) => {
        setState((prev) =>
          prev.classes.some((c) => c.name === name)
            ? prev
            : {...prev, classes: [...prev.classes, {id: 'c' + Date.now(), name, teacherIds, createdAt: now()}]},
        );
        log('管理员', '管理后台', '编辑班级管理', `新增班级「${name}」`);
      },
      updateClass: (id, patch) => {
        const cls = state.classes.find((c) => c.id === id);
        setState((prev) => ({
          ...prev,
          classes: prev.classes.map((c) => (c.id === id ? {...c, ...patch} : c)),
          // 班级改名时同步学生归属
          students:
            patch.name && cls && patch.name !== cls.name
              ? prev.students.map((s) => (s.className === cls.name ? {...s, className: patch.name!} : s))
              : prev.students,
        }));
        log('管理员', '管理后台', '编辑班级管理', `修改班级「${cls?.name ?? id}」：${Object.keys(patch).join('、')}`);
      },
      removeClass: (id) => {
        const cls = state.classes.find((c) => c.id === id);
        setState((prev) => ({
          ...prev,
          classes: prev.classes.filter((c) => c.id !== id),
        }));
        log('管理员', '管理后台', '编辑班级管理', `删除班级「${cls?.name ?? id}」`);
      },
      addAssignment: (name, deadline) => {
        setState((prev) => ({
          ...prev,
          assignments: [...prev.assignments, {id: 'a' + Date.now(), name, createdAt: now(), deadline}],
        }));
        log('管理员', '管理后台', '编辑作业', `创建作业「${name}」${deadline ? `（截止 ${deadline.slice(0, 10)}）` : ''}`);
      },
      updateAssignment: (id, patch) => {
        const assignment = state.assignments.find((a) => a.id === id);
        setState((prev) => ({
          ...prev,
          assignments: prev.assignments.map((a) => (a.id === id ? {...a, ...patch} : a)),
        }));
        log('管理员', '管理后台', '编辑作业', `修改作业「${assignment?.name ?? id}」：${Object.keys(patch).join('、')}`);
      },
      uploadReport: (studentId, assignmentId, file) => {
        const student = state.students.find((s) => s.id === studentId)!;
        const assignment = state.assignments.find((a) => a.id === assignmentId);
        const at = new Date();
        const id = 'r' + Date.now();
        registerVideoFile(id, file);
        const report: Report = {
          id,
          studentId,
          assignmentId,
          title: fmtTitle(student, at),
          fileName: file.name,
          uploadedAt: at.toISOString(),
          status: 'generating',
          ...makeAiDraft(id),
        };
        setState((prev) => ({...prev, reports: [report, ...prev.reports]}));
        log(student.name, '学生端', '上传视频', `「${assignment?.name ?? assignmentId}」${report.title}，AI 打分中`);
        // 模拟 AI 打分流水线：6 秒后进入待批改并"飞书通知"对应班级老师
        const timer = window.setTimeout(() => {
          setState((prev) => ({
            ...prev,
            reports: prev.reports.map((r) => (r.id === id ? {...r, status: 'pending'} : r)),
          }));
          log('系统', '系统通知', '飞书提醒', `「${assignment?.name ?? ''}」新报告进入待批改，已通知对应班级老师（${student.className}）`);
        }, 6000);
        timers.current.push(timer);
        return report;
      },
      openReport: (reportId, teacherId) => {
        setState((prev) => ({
          ...prev,
          reports: prev.reports.map((r) =>
            r.id === reportId && r.status === 'pending'
              ? {...r, status: 'grading', graderId: teacherId, firstOpenedAt: now()}
              : r,
          ),
        }));
        const teacher = state.teachers.find((t) => t.id === teacherId);
        const report = state.reports.find((r) => r.id === reportId);
        if (teacher && report && report.status === 'pending') {
          log(teacher.name, '报告批改', '打开锁定', report.title);
        }
      },
      saveDraft: (reportId, patch, teacherName) => {
        setState((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === reportId ? {...r, ...patch} : r)),
        }));
        const report = state.reports.find((r) => r.id === reportId);
        log(teacherName, '报告批改', '修改报告', report?.title ?? reportId);
      },
      finalizeReport: (reportId, teacherId) => {
        const teacher = state.teachers.find((t) => t.id === teacherId);
        setState((prev) => ({
          ...prev,
          reports: prev.reports.map((r) =>
            r.id === reportId ? {...r, status: 'final', finalizedAt: now()} : r,
          ),
        }));
        const report = state.reports.find((r) => r.id === reportId);
        log(teacher?.name ?? teacherId, '报告批改', '提交报告', report?.title ?? reportId);
      },
      deleteReport: (reportId, actorName) => {
        const report = state.reports.find((r) => r.id === reportId);
        setState((prev) => ({...prev, reports: prev.reports.filter((r) => r.id !== reportId)}));
        log(actorName, '学生端', '删除视频', report?.title ?? reportId);
      },
      resetAll: () => {
        localStorage.removeItem(STORE_KEY);
        setState(seedState());
      },
    };
  }, [state, session]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}

export function averageOf(report: Report): number {
  const sum = RUBRIC.reduce(
    (s, dim) => s + dim.items.reduce((x, it) => x + (report.items[it.id]?.score ?? 0), 0),
    0,
  );
  return Math.round((sum / 3) * 10) / 10;
}

export function classNamesOf(students: Student[]): string[] {
  return [...new Set(students.map((s) => s.className).filter(Boolean))];
}
