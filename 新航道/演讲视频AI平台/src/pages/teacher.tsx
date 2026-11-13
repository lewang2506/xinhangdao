/**
 * 教师端：登录 / 批改工作台（待批改、已定稿，按班级区分）/ 批改页（首开锁定+草稿+定稿）/ 学生视图
 */
import {useMemo, useRef, useState} from 'react';
import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Center} from '@astryxdesign/core/Center';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {Divider} from '@astryxdesign/core/Divider';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Heading} from '@astryxdesign/core/Heading';
import {Layout, LayoutContent, LayoutHeader} from '@astryxdesign/core/Layout';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {Selector} from '@astryxdesign/core/Selector';
import {Stack} from '@astryxdesign/core/Stack';
import {Tab, TabList} from '@astryxdesign/core/TabList';
import {Table, proportional} from '@astryxdesign/core/Table';
import {Text} from '@astryxdesign/core/Text';
import {TextArea} from '@astryxdesign/core/TextArea';
import {TextInput} from '@astryxdesign/core/TextInput';
import {useToast} from '@astryxdesign/core/Toast';
import {navigate} from '../App';
import {GRADE_LABELS, RUBRIC, dimensionTotal, gradeFromAverage} from '../rubric';
import {averageOf, useStore, videoUrlOf, type Report} from '../store';
import {ReportView} from './student';

const DEMO_SMS_CODE = '246810';

export function TeacherLogin() {
  const {state, login} = useStore();
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState('');

  const sendCode = () => {
    if (!/^1\d{10}$/.test(phone)) {
      setError('请输入 11 位手机号');
      return;
    }
    setError('');
    setCountdown(60);
    const timer = setInterval(() => setCountdown((c) => (c <= 1 ? (clearInterval(timer), 0) : c - 1)), 1000);
    toast({body: `【模拟短信】您的验证码是 ${DEMO_SMS_CODE}`});
  };

  const submit = () => {
    const teacher = state.teachers.find((t) => t.phone === phone);
    if (!teacher || !teacher.active) {
      setError('该手机号未开通教师权限，请联系姜培达');
      return;
    }
    if (code !== DEMO_SMS_CODE) {
      setError('验证码不正确');
      return;
    }
    login({role: 'teacher', id: teacher.id});
  };

  return (
    <Center minHeight="100vh" padding={4}>
      <Card padding={6} width={380}>
        <Stack gap={4}>
          <Heading level={2}>教师端登录</Heading>
          <TextInput label="手机号" value={phone} onChange={setPhone} placeholder="请输入已开通的手机号" />
          <Stack direction="horizontal" gap={3} align="end" wrap="nowrap" className="sms-row">
            <TextInput label="短信验证码" value={code} onChange={setCode} placeholder="6 位验证码" />
            <Button
              label={countdown > 0 ? `${countdown}s 后重发` : '获取验证码'}
              variant="secondary"
              isDisabled={countdown > 0}
              onClick={sendCode}
            />
          </Stack>
          {error && <Text size="sm">⚠️ {error}</Text>}
          <Button label="登录" variant="primary" onClick={submit} />
          <Text size="sm" color="secondary">
            演示账号：13810000001（严安）· 验证码点「获取验证码」查看
          </Text>
        </Stack>
      </Card>
    </Center>
  );
}

/** 教师端外壳：顶栏 + 左侧导航（对齐在线辅导平台后台布局） */
function TeacherShell({tab, children}: {tab: string; children: React.ReactNode}) {
  const {state, session, logout} = useStore();
  const teacher = state.teachers.find((t) => t.id === session?.id);
  return (
    <Layout
      header={
        <LayoutHeader>
          <Stack direction="horizontal" justify="between" align="center" padding={3} paddingInline={6}>
            <Heading level={3}>博雅表达力 · 教师工作台</Heading>
            <Stack direction="horizontal" gap={3} align="center">
              <Text size="sm" color="secondary">{teacher?.name}</Text>
              <Button label="退出登录" variant="ghost" size="sm" onClick={logout} />
            </Stack>
          </Stack>
        </LayoutHeader>
      }
    >
      <LayoutContent>
        <div className="side-shell">
          <nav className="side-nav">
            <button
              type="button"
              className={`side-nav-item${tab === 'workbench' ? ' active' : ''}`}
              onClick={() => navigate('/teacher')}
            >
              批改工作台
            </button>
            <button
              type="button"
              className={`side-nav-item${tab === 'students' ? ' active' : ''}`}
              onClick={() => navigate('/teacher/students')}
            >
              学生视图
            </button>
          </nav>
          <div className="side-main">{children}</div>
        </div>
      </LayoutContent>
    </Layout>
  );
}

interface Row extends Record<string, unknown> {
  id: string;
  student: string;
  className: string;
  assignment: string;
  assignmentId: string;
  title: string;
  uploadedAt: string;
  status: Report['status'];
  graderName: string;
  avg: number | null;
  finalizedAt: string;
}

export function TeacherWorkbench() {
  const {state, session} = useStore();
  const [tab, setTab] = useState('pending');
  const [classFilter, setClassFilter] = useState('');
  const [assignmentFilter, setAssignmentFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const me = session?.id;

  const studentOf = (id: string) => state.students.find((s) => s.id === id);
  const teacherOf = (id?: string) => state.teachers.find((t) => t.id === id);
  const assignmentOf = (id: string) => state.assignments.find((a) => a.id === id)?.name ?? '—';
  const classes = state.classes.map((c) => c.name);

  const rows = useMemo<Row[]>(() => {
    return state.reports
      .filter((r) => r.status !== 'generating')
      .filter((r) =>
        tab === 'pending' ? r.status === 'pending' : tab === 'grading' ? r.status === 'grading' : r.status === 'final',
      )
      .map((r) => {
        const st = studentOf(r.studentId);
        return {
          id: r.id,
          student: st?.name ?? '—',
          className: st?.className ?? '—',
          assignment: assignmentOf(r.assignmentId),
          assignmentId: r.assignmentId,
          title: r.title,
          uploadedAt: r.uploadedAt,
          status: r.status,
          graderName: teacherOf(r.graderId)?.name ?? '',
          avg: r.status === 'final' ? averageOf(r) : null,
          finalizedAt: r.finalizedAt ?? '',
        };
      })
      .filter((r) => !classFilter || r.className === classFilter)
      .filter((r) => !assignmentFilter || r.assignmentId === assignmentFilter)
      .filter((r) => !keyword || r.student.includes(keyword))
      .sort((a, b) =>
        tab === 'final' ? b.finalizedAt.localeCompare(a.finalizedAt) : a.uploadedAt.localeCompare(b.uploadedAt),
      )
      .map((r) => ({...r, uploadedAt: new Date(r.uploadedAt).toLocaleString('zh-CN')}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.reports, tab, classFilter, assignmentFilter, keyword]);

  const pendingCount = state.reports.filter((r) => r.status === 'pending').length;
  const gradingCount = state.reports.filter((r) => r.status === 'grading').length;

  const assignmentCol = {key: 'assignment', header: '作业', width: proportional(1.2)};
  const studentCol = {key: 'student', header: '学生', width: proportional(0.7)};
  const classCol = {key: 'className', header: '班级', width: proportional(0.8)};

  return (
    <TeacherShell tab="workbench">
      <Stack gap={5}>
        <Stack direction="horizontal" gap={4} align="end" wrap="wrap">
          <Selector
            label="班级"
            options={classes}
            value={classFilter}
            onChange={(v) => setClassFilter(v ?? '')}
            hasClear
            placeholder="全部班级"
            width={200}
          />
          <Selector
            label="作业"
            options={state.assignments.map((a) => ({value: a.id, label: a.name}))}
            value={assignmentFilter}
            onChange={(v) => setAssignmentFilter(v ?? '')}
            hasClear
            placeholder="全部作业"
            width={220}
          />
          <TextInput label="学生姓名" value={keyword} onChange={setKeyword} placeholder="搜索" width={220} />
        </Stack>
        <TabList value={tab} onChange={setTab} hasDivider>
          <Tab value="pending" label="待批改" endContent={<Badge variant="warning" label={pendingCount} />} />
          <Tab value="grading" label="批改中" endContent={<Badge variant="info" label={gradingCount} />} />
          <Tab value="final" label="已完成" />
        </TabList>
        <Table<Row>
          data={rows}
          idKey="id"
          isStriped
          columns={
            tab === 'pending'
              ? [
                  studentCol,
                  classCol,
                  assignmentCol,
                  {key: 'uploadedAt', header: '上传时间', width: proportional(1.2)},
                  {
                    key: 'actions',
                    header: '操作',
                    width: proportional(0.8),
                    renderCell: (row) => (
                      <Button
                        label="去批改"
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/teacher/grading?id=${row.id}`)}
                      />
                    ),
                  },
                ]
              : tab === 'grading'
                ? [
                    studentCol,
                    classCol,
                    assignmentCol,
                    {key: 'uploadedAt', header: '上传时间', width: proportional(1.1)},
                    {
                      key: 'graderName',
                      header: '批改老师',
                      width: proportional(0.9),
                      renderCell: (row) => <Badge variant="warning" label={row.graderName} />,
                    },
                    {
                      key: 'actions',
                      header: '操作',
                      width: proportional(0.9),
                      renderCell: (row) => {
                        const mine = state.reports.find((r) => r.id === row.id)?.graderId === me;
                        return (
                          <Button
                            label="继续批改"
                            variant="ghost"
                            size="sm"
                            isDisabled={!mine}
                            tooltip={mine ? undefined : `仅 ${row.graderName} 本人可继续批改`}
                            onClick={() => navigate(`/teacher/grading?id=${row.id}`)}
                          />
                        );
                      },
                    },
                  ]
                : [
                    studentCol,
                    classCol,
                    assignmentCol,
                    {key: 'avg', header: '总分', width: proportional(0.6)},
                    {key: 'graderName', header: '定稿人', width: proportional(0.8)},
                    {
                      key: 'finalizedAt',
                      header: '定稿时间',
                      width: proportional(1.1),
                      renderCell: (row) => (row.finalizedAt ? new Date(row.finalizedAt).toLocaleString('zh-CN') : '—'),
                    },
                    {
                      key: 'actions',
                      header: '操作',
                      width: proportional(1.3),
                      renderCell: (row) => (
                        <Stack direction="horizontal" gap={2}>
                          <Button
                            label="教师报告"
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/teacher/grading?id=${row.id}`)}
                          />
                          <Button
                            label="学生报告"
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/teacher/report?id=${row.id}`)}
                          />
                        </Stack>
                      ),
                    },
                  ]
          }
        />
        {rows.length === 0 && (
          <EmptyState
            title="暂无记录"
            description={tab === 'pending' ? '待批改队列为空' : tab === 'grading' ? '没有正在批改的报告' : '还没有已完成的报告'}
          />
        )}
      </Stack>
    </TeacherShell>
  );
}

/** 批改页：左视频 / 右可编辑报告；首开锁定，可多次保存草稿，提交定稿二次确认 */
export function TeacherGrading({reportId}: {reportId: string}) {
  const {state, session, openReport, saveDraft, finalizeReport} = useStore();
  const toast = useToast();
  const report = state.reports.find((r) => r.id === reportId);
  const me = session?.id ?? '';
  const teacher = state.teachers.find((t) => t.id === me);

  // 首开锁定：进入页面时若仍是 pending 则认领
  const [locked] = useState(() => {
    if (report && report.status === 'pending' && me) {
      openReport(reportId, me);
      return true;
    }
    return false;
  });
  void locked;

  const [items, setItems] = useState(report?.items ?? {});
  const [overall, setOverall] = useState(report?.overall ?? {summary: '', strengths: '', improvements: ''});
  const [dimSummaries, setDimSummaries] = useState(report?.dimSummaries ?? {});
  const [grade, setGrade] = useState(report?.grade ?? 'E1');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const seekVideo = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = t;
    void v.play().catch(() => undefined);
  };

  if (!report || !teacher) {
    return (
      <Center minHeight="100vh">
        <EmptyState title="报告不存在" actions={<Button label="返回工作台" onClick={() => navigate('/teacher')} />} />
      </Center>
    );
  }

  const student = state.students.find((s) => s.id === report.studentId);
  const readOnly = report.status === 'final';
  const lockedByOther = report.status === 'grading' && report.graderId !== me;

  if (lockedByOther) {
    const grader = state.teachers.find((t) => t.id === report.graderId);
    return (
      <Center minHeight="100vh">
        <EmptyState
          title={`${grader?.name ?? '其他老师'} 正在批改该报告`}
          description="首个打开报告的老师独占批改，请待其定稿后再查看"
          actions={<Button label="返回工作台" onClick={() => navigate('/teacher')} />}
        />
      </Center>
    );
  }

  const scoreMap = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.score]));
  const dimTotals = RUBRIC.map((dim) => dim.items.reduce((s, it) => s + (scoreMap[it.id] ?? 0), 0));
  const avg = Math.round(((dimTotals[0] + dimTotals[1] + dimTotals[2]) / 3) * 10) / 10;
  const autoGrade = gradeFromAverage(avg);
  const changedItems = RUBRIC.flatMap((d) => d.items).filter(
    (it) => report.aiScores[it.id] !== undefined && report.aiScores[it.id] !== items[it.id]?.score,
  );

  const collectPatch = (): Partial<Report> => ({
    items,
    overall,
    dimSummaries,
    grade: grade === autoGrade ? autoGrade : grade,
  });

  const doSave = () => {
    saveDraft(reportId, collectPatch(), teacher.name);
    toast({body: '草稿已保存'});
  };

  const doFinalize = () => {
    saveDraft(reportId, collectPatch(), teacher.name);
    finalizeReport(reportId, me);
    toast({body: '已提交定稿，报告已对学生可见'});
    navigate('/teacher');
  };

  const setItemScore = (itemId: string, score: number, max: number) => {
    const clamped = Math.max(0, Math.min(max, Math.round(score)));
    setItems((prev) => ({...prev, [itemId]: {...prev[itemId], score: clamped}}));
  };

  return (
    <Layout
      header={
        <LayoutHeader>
          <Stack direction="horizontal" justify="between" align="center" padding={3} paddingInline={6}>
            <Stack direction="horizontal" gap={4} align="center">
              <Button label="← 返回" variant="ghost" size="sm" onClick={() => navigate('/teacher')} />
              <Heading level={3}>{report.title}</Heading>
              {readOnly && <Badge variant="success" label="已定稿" />}
            </Stack>
            {!readOnly && (
              <Stack direction="horizontal" gap={3}>
                <Button label="保存草稿" variant="secondary" onClick={doSave} />
                <Button label="提交定稿" variant="primary" onClick={() => setConfirmOpen(true)} />
              </Stack>
            )}
          </Stack>
        </LayoutHeader>
      }
    >
      <LayoutContent padding={6}>
        <div className="grading-grid">
          <Stack gap={4}>
            <video ref={videoRef} className="demo-video" controls src={videoUrlOf(report.id)} />
            <Card padding={4} variant="muted">
              <Stack gap={2}>
                <Text weight="semibold">学生信息</Text>
                <Text size="sm" color="secondary">
                  {student?.name} · {student?.className} · 上传于 {new Date(report.uploadedAt).toLocaleString('zh-CN')}
                </Text>
              </Stack>
            </Card>
            <TranscriptCard onSeek={seekVideo} />
            {changedItems.length > 0 && (
              <Card padding={4} variant="yellow">
                <Stack gap={2}>
                  <Text weight="semibold">AI 初稿与教师修订对照（{changedItems.length} 处）</Text>
                  {changedItems.map((it) => (
                    <Text key={it.id} size="sm">
                      {it.name}：AI {report.aiScores[it.id]} 分 → 修订 {items[it.id]?.score} 分
                    </Text>
                  ))}
                </Stack>
              </Card>
            )}
          </Stack>

          <Stack gap={5}>
            <Card padding={5}>
              <Stack direction="horizontal" gap={6} align="center" wrap="wrap">
                <Stack gap={1}>
                  <Text size="sm" color="secondary">平均分</Text>
                  <Heading level={2} color="accent">{avg}</Heading>
                </Stack>
                <Selector
                  label="评定等级"
                  options={['E1', 'E2', 'E3', 'E4', 'E5', 'E6'].map((g) => ({value: g, label: GRADE_LABELS[g]}))}
                  value={grade}
                  onChange={setGrade}
                  isDisabled={readOnly}
                  description={grade === autoGrade ? '按平均分自动判定' : `手动覆盖（自动判定为 ${GRADE_LABELS[autoGrade]}）`}
                  width={200}
                />
              </Stack>
            </Card>

            {RUBRIC.map((dim, di) => (
              <Card key={dim.id} padding={5}>
                <Stack gap={3}>
                  <Stack direction="horizontal" justify="between" align="center">
                    <Heading level={3}>{dim.name}</Heading>
                    <Heading level={3} color="accent">{dimTotals[di]} / 100</Heading>
                  </Stack>
                  {dim.items.map((it) => (
                    <Stack key={it.id} gap={2}>
                      <Stack direction="horizontal" gap={4} align="end">
                        <NumberInput
                          label={`${it.name}（满分 ${it.max}）`}
                          value={items[it.id]?.score ?? 0}
                          onChange={(v) => setItemScore(it.id, v, it.max)}
                          min={0}
                          max={it.max}
                          isDisabled={readOnly}
                          width={200}
                        />
                        {report.aiScores[it.id] !== items[it.id]?.score && (
                          <Badge variant="orange" label={`AI: ${report.aiScores[it.id]}`} />
                        )}
                      </Stack>
                      <TextArea
                        label={`${it.name}评语`}
                        isLabelHidden
                        value={items[it.id]?.comment ?? ''}
                        onChange={(v) => setItems((prev) => ({...prev, [it.id]: {...prev[it.id], comment: v}}))}
                        isDisabled={readOnly}
                      />
                      <Divider />
                    </Stack>
                  ))}
                  <TextArea
                    label={`${dim.name}·本维度总结`}
                    value={dimSummaries[dim.id] ?? ''}
                    onChange={(v) => setDimSummaries((prev) => ({...prev, [dim.id]: v}))}
                    isDisabled={readOnly}
                  />
                </Stack>
              </Card>
            ))}

            <Card padding={5}>
              <Stack gap={3}>
                <Heading level={3}>整体评估</Heading>
                <TextArea label="本次表现概览" value={overall.summary} onChange={(v) => setOverall((p) => ({...p, summary: v}))} isDisabled={readOnly} />
                <TextArea label="值得保持的优势" value={overall.strengths} onChange={(v) => setOverall((p) => ({...p, strengths: v}))} isDisabled={readOnly} />
                <TextArea label="还可以更进一步" value={overall.improvements} onChange={(v) => setOverall((p) => ({...p, improvements: v}))} isDisabled={readOnly} />
              </Stack>
            </Card>
          </Stack>
        </div>
      </LayoutContent>
      <AlertDialog
        isOpen={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="确认提交定稿？"
        description="提交后不可再修改，报告将对学生可见。"
        actionLabel="提交定稿"
        actionVariant="primary"
        cancelLabel="再检查一下"
        onAction={doFinalize}
      />
    </Layout>
  );
}

/** 教师端查看已定稿报告（与学生可见内容一致的只读视图） */
export function TeacherReportView({reportId}: {reportId: string}) {
  const {state} = useStore();
  const report = state.reports.find((r) => r.id === reportId);
  if (!report || report.status !== 'final') {
    return (
      <Center minHeight="100vh">
        <EmptyState title="报告不存在或尚未定稿" actions={<Button label="返回工作台" onClick={() => navigate('/teacher')} />} />
      </Center>
    );
  }
  const student = state.students.find((s) => s.id === report.studentId);
  return (
    <Layout
      header={
        <LayoutHeader>
          <Stack direction="horizontal" justify="between" align="center" padding={3} paddingInline={6}>
            <Button label="← 返回工作台" variant="ghost" size="sm" onClick={() => navigate('/teacher')} />
            <Text size="sm" color="secondary">
              {student?.name} · {student?.className}
            </Text>
          </Stack>
        </LayoutHeader>
      }
    >
      <LayoutContent padding={6}>
        <ReportView report={report} />
      </LayoutContent>
    </Layout>
  );
}

/** 学生视图：行=学生，列=作业（每次作业一列评分），操作可查看趋势（含作业名称与分数） */
export function TeacherStudents() {
  const {state} = useStore();
  const [classFilter, setClassFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [trendStudentId, setTrendStudentId] = useState('');
  const [detail, setDetail] = useState<{studentId: string; assignmentId: string} | null>(null);
  const classes = state.classes.map((c) => c.name);
  const assignments = [...state.assignments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const finalsOf = (studentId: string) =>
    state.reports.filter((r) => r.studentId === studentId && r.status === 'final');

  interface MatrixRow extends Record<string, unknown> {
    id: string;
    student: string;
    className: string;
  }

  const rows: MatrixRow[] = state.students
    .filter((s) => !classFilter || s.className === classFilter)
    .filter((s) => !keyword || s.name.includes(keyword))
    .map((s) => {
      const row: MatrixRow = {id: s.id, student: s.name, className: s.className};
      for (const a of assignments) {
        const r = finalsOf(s.id).find((x) => x.assignmentId === a.id);
        row[a.id] = r ? averageOf(r) : null;
      }
      return row;
    });

  const trendStudent = state.students.find((s) => s.id === trendStudentId);
  const trendPoints = trendStudent
    ? assignments
        .map((a) => {
          const r = finalsOf(trendStudent.id).find((x) => x.assignmentId === a.id);
          if (!r) return null;
          const scoreMap = Object.fromEntries(Object.entries(r.items).map(([k, v]) => [k, v.score]));
          return {
            label: a.name,
            grade: r.grade,
            values: [averageOf(r), ...RUBRIC.map((d) => dimensionTotal(scoreMap, d))],
          };
        })
        .filter((p): p is {label: string; grade: string; values: number[]} => p !== null)
    : [];

  const detailReport = detail
    ? state.reports.find(
        (r) => r.studentId === detail.studentId && r.assignmentId === detail.assignmentId && r.status === 'final',
      )
    : undefined;
  const detailStudent = detail ? state.students.find((s) => s.id === detail.studentId) : undefined;
  const detailAssignment = detail ? state.assignments.find((a) => a.id === detail.assignmentId) : undefined;

  return (
    <TeacherShell tab="students">
      <Stack gap={5}>
        <Stack direction="horizontal" gap={4} align="end" wrap="wrap">
          <Selector
            label="班级"
            options={classes}
            value={classFilter}
            onChange={(v) => setClassFilter(v ?? '')}
            hasClear
            placeholder="全部班级"
            width={200}
          />
          <TextInput label="学生姓名" value={keyword} onChange={setKeyword} placeholder="搜索" width={220} />
        </Stack>
        <Table<MatrixRow>
          data={rows}
          idKey="id"
          isStriped
          columns={[
            {key: 'student', header: '学生', width: proportional(0.8)},
            {key: 'className', header: '班级', width: proportional(0.9)},
            ...assignments.map((a) => ({
              key: a.id,
              header: a.name,
              width: proportional(1),
              renderCell: (row: MatrixRow) => {
                const v = row[a.id];
                return v == null ? (
                  <Text color="secondary">—</Text>
                ) : (
                  <Button
                    label={`${v}`}
                    variant="ghost"
                    size="sm"
                    tooltip="查看维度评分"
                    onClick={() => setDetail({studentId: row.id, assignmentId: a.id})}
                  />
                );
              },
            })),
            {
              key: 'actions',
              header: '操作',
              width: proportional(0.9),
              renderCell: (row: MatrixRow) => (
                <Button label="查看趋势" variant="ghost" size="sm" onClick={() => setTrendStudentId(row.id)} />
              ),
            },
          ]}
        />
        {rows.length === 0 && <EmptyState title="该班级暂无学生" />}
      </Stack>

      <Dialog isOpen={!!trendStudent} onOpenChange={(open) => !open && setTrendStudentId('')} width={960}>
        <Layout
          header={
            <DialogHeader
              title={trendStudent ? `${trendStudent.name} · 成绩看板` : ''}
              onOpenChange={(open) => !open && setTrendStudentId('')}
            />
          }
          content={
            <LayoutContent padding={4}>
              {trendPoints.length >= 1 ? (
                <Stack gap={4}>
                  {/* 大指标：最新平均分（环形）+ 等级 + 平均分趋势 */}
                  <Card padding={5} style={{border: '1px solid var(--color-border-emphasized)'}}>
                    <Stack direction="horizontal" gap={6} align="center" wrap="wrap">
                      <Stack gap={2} align="center">
                        <ScoreRing value={trendPoints[trendPoints.length - 1].values[0]} label="最新平均分" />
                        <Badge
                          variant="info"
                          label={
                            GRADE_LABELS[trendPoints[trendPoints.length - 1].grade] ??
                            trendPoints[trendPoints.length - 1].grade
                          }
                        />
                      </Stack>
                      <Stack gap={3} style={{flex: 1, minWidth: 300}}>
                        <Text weight="semibold">平均分趋势</Text>
                        <TrendLine
                          points={trendPoints.map((p) => ({label: p.label, value: p.values[0]}))}
                          color={TREND_SERIES[0].color}
                        />
                      </Stack>
                    </Stack>
                  </Card>

                  {/* 小指标：三个维度各一卡（最新得分 + 趋势图） */}
                  <Stack direction="horizontal" gap={4} wrap="wrap">
                    {RUBRIC.map((d, i) => {
                      const series = trendPoints.map((p) => p.values[i + 1]);
                      const latest = series[series.length - 1];
                      return (
                        <Card key={d.id} padding={4} style={{flex: 1, minWidth: 240}}>
                          <Stack gap={3}>
                            <Text size="sm" color="secondary">
                              {d.name}
                            </Text>
                            <Stack direction="horizontal" gap={1} align="end">
                              <Heading level={2} color="accent">
                                {latest}
                              </Heading>
                              <Text size="sm" color="secondary">
                                / 100
                              </Text>
                            </Stack>
                            <TrendLine
                              points={trendPoints.map((p) => ({label: p.label, value: p.values[i + 1]}))}
                              color={TREND_SERIES[i + 1].color}
                              minWidth={260}
                              perPoint={110}
                            />
                          </Stack>
                        </Card>
                      );
                    })}
                  </Stack>
                </Stack>
              ) : (
                <EmptyState title="暂无已定稿的成绩" description="该学生还没有完成的测评" />
              )}
            </LayoutContent>
          }
        />
      </Dialog>

      <Dialog isOpen={!!detailReport} onOpenChange={(open) => !open && setDetail(null)} width={640}>
        <Layout
          header={
            <DialogHeader
              title={
                detailReport
                  ? `${detailStudent?.name ?? ''} · ${detailAssignment?.name ?? ''} · 维度评分`
                  : ''
              }
              onOpenChange={(open) => !open && setDetail(null)}
            />
          }
          content={
            <LayoutContent padding={5}>
              {detailReport && (
                <Stack gap={4}>
                  <ReportBreakdown report={detailReport} />
                  <Stack direction="horizontal" justify="end">
                    <Button
                      label="查看完整报告"
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(`/teacher/report?id=${detailReport.id}`)}
                    />
                  </Stack>
                </Stack>
              )}
            </LayoutContent>
          }
        />
      </Dialog>
    </TeacherShell>
  );
}

/** 趋势图系列：平均分 + 三维度（颜色对齐主题语义色） */
const TREND_SERIES = [
  {name: '平均分', color: 'var(--color-accent)'},
  {name: RUBRIC[0].name, color: 'var(--color-success)'},
  {name: RUBRIC[1].name, color: 'var(--color-warning)'},
  {name: RUBRIC[2].name, color: 'var(--color-error)'},
];

/** 环形分数图：进度圆环 + 中心数值 */
function ScoreRing({value, label, size = 120}: {value: number; label: string; size?: number}) {
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`${label} ${value}`}>
      <circle cx={60} cy={60} r={r} fill="none" stroke="var(--color-border)" strokeWidth={10} />
      <circle
        cx={60}
        cy={60}
        r={r}
        fill="none"
        stroke="var(--color-accent)"
        strokeWidth={10}
        strokeLinecap="round"
        strokeDasharray={`${(value / 100) * c} ${c}`}
        transform="rotate(-90 60 60)"
      />
      <text x={60} y={56} textAnchor="middle" fontSize={26} fontWeight={700} fill="var(--color-accent)">
        {value}
      </text>
      <text x={60} y={76} textAnchor="middle" fontSize={11} fill="var(--color-text-secondary)">
        {label}
      </text>
    </svg>
  );
}

/** 单次作业维度评分卡：环形平均分 + 三维度进度条 + 教师评定等级（对齐报告样式） */
function ReportBreakdown({report}: {report: Report}) {
  const avg = averageOf(report);
  const scoreMap = Object.fromEntries(Object.entries(report.items).map(([k, v]) => [k, v.score]));
  const dimTotals = RUBRIC.map((d) => dimensionTotal(scoreMap, d));
  return (
    <Card padding={5}>
      <Stack gap={5}>
        <Stack direction="horizontal" gap={6} align="center" wrap="wrap">
          <Stack gap={2} align="center">
            <ScoreRing value={avg} label="平均分" />
          </Stack>
          <Stack gap={4} style={{flex: 1, minWidth: 260}}>
            {RUBRIC.map((d, i) => (
              <ProgressBar
                key={d.id}
                label={`${d.name} ${dimTotals[i]}/100`}
                value={dimTotals[i]}
                max={100}
                hasValueLabel
                formatValueLabel={(v) => `${v}`}
                variant={i === 0 ? 'success' : i === 1 ? 'warning' : 'error'}
              />
            ))}
          </Stack>
        </Stack>
        <Divider />
        <Stack direction="horizontal" gap={2} align="center">
          <Text size="sm" color="secondary">
            教师评定等级
          </Text>
          <Badge variant="info" label={GRADE_LABELS[report.grade] ?? report.grade} />
        </Stack>
      </Stack>
    </Card>
  );
}

/** 趋势折线图：x 轴为作业名称，单系列，点标注分数 */
function TrendLine({
  points,
  color,
  minWidth = 640,
  perPoint = 180,
}: {
  points: {label: string; value: number}[];
  color: string;
  minWidth?: number;
  perPoint?: number;
}) {
  const w = Math.max(minWidth, points.length * perPoint);
  const h = 220;
  const padX = 60;
  const padTop = 30;
  const padBottom = 56;
  const xs = points.map((_, i) =>
    points.length === 1 ? w / 2 : padX + (i * (w - padX * 2)) / (points.length - 1),
  );
  const ys = points.map((p) => padTop + (1 - p.value / 100) * (h - padTop - padBottom));
  const path = points.map((_, i) => `${i === 0 ? 'M' : 'L'}${xs[i]},${ys[i]}`).join(' ');
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="历次作业成绩趋势">
      {[0, 25, 50, 75, 100].map((g) => {
        const y = padTop + (1 - g / 100) * (h - padTop - padBottom);
        return (
          <g key={g}>
            <line x1={padX - 8} x2={w - padX + 8} y1={y} y2={y} stroke="var(--color-border)" strokeDasharray="3 4" />
            <text x={padX - 14} y={y + 4} textAnchor="end" fontSize={11} fill="var(--color-text-secondary)">
              {g}
            </text>
          </g>
        );
      })}
      <path d={path} fill="none" stroke={color} strokeWidth={2.5} />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={xs[i]} cy={ys[i]} r={4} fill={color} />
          <text x={xs[i]} y={ys[i] - 10} textAnchor="middle" fontSize={13} fontWeight={600} fill={color}>
            {p.value}
          </text>
          <text
            x={xs[i]}
            y={h - padBottom + 18}
            textAnchor="middle"
            fontSize={11}
            fill="var(--color-text-secondary)"
          >
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** 演讲实录（演示数据）：时间码 + 原声转写，填充词/重复自我修正/停顿标记 */
type TranscriptMark = 'filler' | 'repeat';
interface TranscriptPart {
  text: string;
  mark?: TranscriptMark;
}
interface TranscriptSeg {
  start: number;
  end: number;
  parts: TranscriptPart[];
  pauses?: number[];
}

const TRANSCRIPT: TranscriptSeg[] = [
  {
    start: 4.9,
    end: 10.2,
    parts: [{text: 'So can I get a show of hands, how many of you in this room have been in a plane in this past year?'}],
    pauses: [1.8],
  },
  {
    start: 11.7,
    end: 18.6,
    parts: [
      {text: "Yeah, that's pretty good. Well, it turns out that you share that experience with more than three billion people every year."},
    ],
  },
  {
    start: 18.9,
    end: 28.4,
    parts: [
      {text: 'And when we put so many people in all these metal tubes that fly all over the world, sometimes things like this can happen, and you get a disease epidemic.'},
    ],
    pauses: [2.1],
  },
  {
    start: 28.6,
    end: 33.4,
    parts: [{text: 'I first actually got into this topic when I heard about the Ebola outbreak last year.'}],
  },
  {
    start: 33.4,
    end: 42.3,
    parts: [
      {text: "And it's a big, big problem. Airplanes... "},
      {text: 'um', mark: 'filler'},
      {text: '... airplanes carry people and viruses across continents in just a few hours.'},
    ],
  },
  {
    start: 42.8,
    end: 51.0,
    parts: [
      {text: 'So, '},
      {text: 'uh', mark: 'filler'},
      {text: ', the question is: how do we stop the next outbreak before it becomes '},
      {text: 'a epidemic—sorry, an epidemic', mark: 'repeat'},
      {text: '?'},
    ],
  },
  {
    start: 51.6,
    end: 58.9,
    parts: [{text: 'First, we need faster detection. Second, we need better data sharing between countries.'}],
  },
  {
    start: 59.4,
    end: 66.2,
    parts: [
      {text: 'And finally, '},
      {text: 'we need... we need', mark: 'repeat'},
      {text: ' to invest in vaccines before the crisis, not after.'},
    ],
    pauses: [1.4],
  },
  {
    start: 66.8,
    end: 74.5,
    parts: [
      {text: 'Because, '},
      {text: 'you know', mark: 'filler'},
      {text: ', preparedness is always cheaper than panic. Thank you.'},
    ],
  },
];

/** 秒 → mm:ss.d（对齐实录时间码样式） */
function fmtTime(t: number): string {
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = (t % 60).toFixed(1).padStart(4, '0');
  return `${mm}:${ss}`;
}

const MARK_COLOR: Record<TranscriptMark, string> = {
  filler: 'var(--color-warning)',
  repeat: 'var(--color-accent)',
};

/** 演讲实录卡：表达标记图例 + 原声转写，点击时间码/标记定位回听 */
function TranscriptCard({onSeek}: {onSeek: (t: number) => void}) {
  return (
    <Card padding={4}>
      <Stack gap={3}>
        <Text weight="semibold">演讲实录</Text>
        <Text size="sm" color="secondary">
          保留本次实际表达，点击时间标记可定位回听。
        </Text>
        <Card padding={3} variant="muted">
          <Stack gap={2}>
            <Stack direction="horizontal" gap={4} wrap="wrap" align="center">
              <Text size="sm" weight="semibold">
                表达标记
              </Text>
              <Stack direction="horizontal" gap={1} align="center">
                <span style={{textDecoration: 'underline wavy var(--color-warning)', textUnderlineOffset: 3}}>Aa</span>
                <Text size="sm">填充词</Text>
              </Stack>
              <Stack direction="horizontal" gap={1} align="center">
                <span style={{textDecoration: 'underline wavy var(--color-accent)', textUnderlineOffset: 3}}>Aa</span>
                <Text size="sm">重复 / 自我修正</Text>
              </Stack>
              <Stack direction="horizontal" gap={1} align="center">
                <Badge variant="neutral" label="停顿" />
                <Text size="sm">· 标在片段附近</Text>
              </Stack>
            </Stack>
            <Text size="sm" color="secondary">
              填充词、重复及停顿标记可点击定位原声。停顿来自音轨检测，标在对应片段附近，并非逐词对齐。
            </Text>
          </Stack>
        </Card>
        <Divider />
        <Text weight="semibold" size="sm">
          原声转写
        </Text>
        <Stack gap={3}>
          {TRANSCRIPT.map((seg) => (
            <Stack key={seg.start} direction="horizontal" gap={3} align="start" wrap="nowrap">
              <span
                role="button"
                tabIndex={0}
                onClick={() => onSeek(seg.start)}
                onKeyDown={(e) => e.key === 'Enter' && onSeek(seg.start)}
                style={{color: 'var(--color-accent)', cursor: 'pointer', whiteSpace: 'nowrap', minWidth: 104, fontSize: 13}}
              >
                {fmtTime(seg.start)}–{fmtTime(seg.end)}
              </span>
              <Stack gap={1} style={{flex: 1}}>
                <Text size="sm">
                  {seg.parts.map((p, i) =>
                    p.mark ? (
                      <span
                        key={i}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSeek(seg.start)}
                        onKeyDown={(e) => e.key === 'Enter' && onSeek(seg.start)}
                        style={{
                          textDecoration: `underline wavy ${MARK_COLOR[p.mark]}`,
                          textUnderlineOffset: 3,
                          cursor: 'pointer',
                        }}
                      >
                        {p.text}
                      </span>
                    ) : (
                      p.text
                    ),
                  )}
                </Text>
                {seg.pauses && (
                  <Stack direction="horizontal" gap={2}>
                    {seg.pauses.map((p, i) => (
                      <span
                        key={i}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSeek(seg.start)}
                        onKeyDown={(e) => e.key === 'Enter' && onSeek(seg.start)}
                        style={{cursor: 'pointer'}}
                      >
                        <Badge variant="neutral" label={`停顿 ${p}s`} />
                      </span>
                    ))}
                  </Stack>
                )}
              </Stack>
            </Stack>
          ))}
        </Stack>
      </Stack>
    </Card>
  );
}
