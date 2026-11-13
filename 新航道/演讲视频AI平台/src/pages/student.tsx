/**
 * 学生端：登录（手机号+短信码，白名单校验）
 * 菜单：上传视频（按作业上传，每作业一次）/ 查看报告（按作业、状态过滤；仅待批改可删除重传，批改中/已完成不可删）
 */
import {useMemo, useState} from 'react';
import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Center} from '@astryxdesign/core/Center';
import {Divider} from '@astryxdesign/core/Divider';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {FileInput} from '@astryxdesign/core/FileInput';
import {Heading} from '@astryxdesign/core/Heading';
import {Layout, LayoutContent, LayoutHeader} from '@astryxdesign/core/Layout';
import {Selector} from '@astryxdesign/core/Selector';
import {Stack} from '@astryxdesign/core/Stack';
import {Table, proportional} from '@astryxdesign/core/Table';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {useToast} from '@astryxdesign/core/Toast';
import {navigate} from '../App';
import {GRADE_LABELS, RUBRIC} from '../rubric';
import {averageOf, useStore, videoUrlOf, type Report} from '../store';

const DEMO_SMS_CODE = '246810';

export function StudentLogin() {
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
    const student = state.students.find((s) => s.phone === phone);
    if (!student || !student.active) {
      setError('该手机号未开通课程权限，请联系课程顾问');
      return;
    }
    if (code !== DEMO_SMS_CODE) {
      setError('验证码不正确');
      return;
    }
    login({role: 'student', id: student.id});
  };

  return (
    <Stack direction="horizontal" className="login-split" wrap="nowrap">
      <Stack className="login-brand" gap={3}>
        <Stack gap={3} maxWidth={420}>
          <Heading level={1} type="display-2">
            博雅表达力
          </Heading>
          <Text type="large" color="secondary">
            每一次开口，都有专业反馈
          </Text>
        </Stack>
      </Stack>
      <Stack className="login-panel">
        <Card padding={6} width={360}>
          <Stack gap={4}>
            <Heading level={2}>学生登录</Heading>
            <TextInput
              label="手机号"
              value={phone}
              onChange={setPhone}
              placeholder="请输入已购课手机号"
            />
            <Stack direction="horizontal" gap={3} align="end" wrap="nowrap" className="sms-row">
              <TextInput
                label="短信验证码"
                value={code}
                onChange={setCode}
                placeholder="6 位验证码"
              />
              <Button
                label={countdown > 0 ? `${countdown}s 后重发` : '获取验证码'}
                variant="secondary"
                isDisabled={countdown > 0}
                onClick={sendCode}
              />
            </Stack>
            {error && (
              <Text color="primary" size="sm">
                ⚠️ {error}
              </Text>
            )}
            <Button label="登录" variant="primary" onClick={submit} />
            <Text size="sm" color="secondary">
              未开通课程权限？请联系课程顾问或授课老师
            </Text>
            <Divider />
            <Text size="sm" color="secondary">
              演示账号：13800000001（张三）· 验证码点「获取验证码」查看
            </Text>
          </Stack>
        </Card>
      </Stack>
    </Stack>
  );
}

/** 学生端外壳：顶栏 + 左侧菜单（上传视频 / 查看报告） */
function StudentShell({tab, children}: {tab: 'upload' | 'reports'; children: React.ReactNode}) {
  const {state, session, logout} = useStore();
  const student = state.students.find((s) => s.id === session?.id);
  return (
    <Layout
      header={
        <LayoutHeader>
          <Stack direction="horizontal" justify="between" align="center" padding={3} paddingInline={6}>
            <Heading level={3}>博雅表达力测评中心</Heading>
            <Stack direction="horizontal" gap={3} align="center">
              <Text size="sm" color="secondary">
                {student?.name} · {student?.className}
              </Text>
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
              className={`side-nav-item${tab === 'upload' ? ' active' : ''}`}
              onClick={() => navigate('/student')}
            >
              上传视频
            </button>
            <button
              type="button"
              className={`side-nav-item${tab === 'reports' ? ' active' : ''}`}
              onClick={() => navigate('/student/reports')}
            >
              查看报告
            </button>
          </nav>
          <div className="side-main">{children}</div>
        </div>
      </LayoutContent>
    </Layout>
  );
}

/** 上传视频页：先选作业（每个作业仅可上传一次），成功自动跳转查看报告页 */
export function StudentUpload() {
  const {state, session, uploadReport} = useStore();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [assignmentId, setAssignmentId] = useState('');
  const student = state.students.find((s) => s.id === session?.id);

  if (!student) return null;

  const existing = state.reports.find((r) => r.studentId === student.id && r.assignmentId === assignmentId);
  const existingFinal = existing?.status === 'final';

  const doUpload = () => {
    if (!file || !assignmentId) return;
    const extOk = /\.(mp4|mov)$/i.test(file.name);
    if (!extOk) {
      toast({body: '仅支持 mp4 / mov 格式，请转码后上传', type: 'error'});
      return;
    }
    uploadReport(student.id, assignmentId, file);
    setFile(null);
    toast({body: '上传成功，报告生成后可在列表查看'});
    navigate('/student/reports');
  };

  return (
    <StudentShell tab="upload">
      <Stack gap={5}>
        <Heading level={2}>上传演讲视频</Heading>
        <Card padding={5}>
          <Stack gap={4}>
            <Selector
              label="选择作业"
              options={state.assignments.map((a) => ({value: a.id, label: a.name}))}
              value={assignmentId}
              onChange={(v) => setAssignmentId(v ?? '')}
              hasClear
              placeholder="请选择本次上传对应的作业"
            />
            {existing && (
              <Text size="sm" color={existingFinal ? 'primary' : 'secondary'}>
                {existingFinal
                  ? '⚠️ 该作业已完成测评（报告已定稿），不可重新上传'
                  : '⚠️ 该作业已上传过视频；如需修改，请先到「查看报告」删除原视频后再上传'}
              </Text>
            )}
            <FileInput
              label="演讲视频"
              mode="dropzone"
              accept="video/mp4,video/quicktime,.mp4,.mov"
              value={file}
              onChange={(f) => setFile(Array.isArray(f) ? (f[0] ?? null) : f)}
              description="支持 mp4 / mov；每个作业仅可上传一次"
            />
            <Stack direction="horizontal" gap={3}>
              <Button
                label="上传"
                variant="primary"
                isDisabled={!file || !assignmentId || !!existing}
                onClick={doUpload}
              />
            </Stack>
            <Divider />
            <Text size="sm" color="secondary">
              每个作业仅可上传一次；在老师批改前可以在「查看报告」中删除并重新上传。
            </Text>
          </Stack>
        </Card>
      </Stack>
    </StudentShell>
  );
}

interface Row extends Record<string, unknown> {
  id: string;
  assignment: string;
  title: string;
  uploadedAt: string;
  status: Report['status'];
  avg: number | null;
}

/** 查看报告页：作业 / 状态过滤；视频可播放；教师批改前可删除重传，批改中/已定稿不可删除 */
export function StudentReports() {
  const {state, session, deleteReport} = useStore();
  const toast = useToast();
  const [assignmentFilter, setAssignmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
  const student = state.students.find((s) => s.id === session?.id);

  const rows = useMemo<Row[]>(() => {
    const assignmentName = (id: string) => state.assignments.find((a) => a.id === id)?.name ?? '—';
    return state.reports
      .filter((r) => r.studentId === student?.id)
      .filter((r) => !assignmentFilter || r.assignmentId === assignmentFilter)
      .filter((r) => !statusFilter || r.status === statusFilter)
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      .map((r) => ({
        id: r.id,
        assignment: assignmentName(r.assignmentId),
        title: r.title,
        uploadedAt: new Date(r.uploadedAt).toLocaleString('zh-CN'),
        status: r.status,
        avg: r.status === 'final' ? averageOf(r) : null,
      }));
  }, [state.reports, state.assignments, student?.id, assignmentFilter, statusFilter]);

  if (!student) return null;

  const onDelete = (row: Row) => {
    if (row.status !== 'pending') {
      toast({body: '当前状态不可删除：仅「待批改」的视频可删除后重新上传', type: 'error'});
      return;
    }
    setDeleteTarget(row);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteReport(deleteTarget.id, student.name);
    toast({body: '视频已删除，可重新上传该作业'});
    setDeleteTarget(null);
  };

  return (
    <StudentShell tab="reports">
      <Stack gap={5}>
        <Heading level={2}>查看报告</Heading>
        <Stack direction="horizontal" gap={4} align="end" wrap="wrap">
          <Selector
            label="作业"
            options={state.assignments.map((a) => ({value: a.id, label: a.name}))}
            value={assignmentFilter}
            onChange={(v) => setAssignmentFilter(v ?? '')}
            hasClear
            placeholder="全部作业"
            width={220}
          />
          <Selector
            label="状态"
            options={[
              {value: 'pending', label: '待批改'},
              {value: 'grading', label: '教师批改中'},
              {value: 'generating', label: '报告生成中'},
              {value: 'final', label: '已完成'},
            ]}
            value={statusFilter}
            onChange={(v) => setStatusFilter(v ?? '')}
            hasClear
            placeholder="全部状态"
            width={180}
          />
        </Stack>
        <Table<Row>
          data={rows}
          idKey="id"
          isStriped
          columns={[
            {key: 'assignment', header: '作业', width: proportional(1.1)},
            {
              key: 'video',
              header: '视频',
              width: proportional(1.2),
              renderCell: (row) => (
                <video
                  className="cell-video"
                  controls
                  preload="metadata"
                  src={videoUrlOf(row.id)}
                  aria-label={`播放 ${row.title}`}
                />
              ),
            },
            {key: 'uploadedAt', header: '上传时间', width: proportional(1.1)},
            {
              key: 'status',
              header: '状态',
              width: proportional(0.9),
              renderCell: (row) =>
                row.status === 'final' ? (
                  <Badge variant="success" label="已完成" />
                ) : row.status === 'grading' ? (
                  <Badge variant="info" label="教师批改中" />
                ) : row.status === 'pending' ? (
                  <Badge variant="warning" label="待批改" />
                ) : (
                  <Badge variant="neutral" label="报告生成中" />
                ),
            },
            {
              key: 'avg',
              header: '总分',
              width: proportional(0.6),
              renderCell: (row) => (row.avg == null ? '—' : `${row.avg}`),
            },
            {
              key: 'actions',
              header: '操作',
              width: proportional(1.1),
              renderCell: (row) => (
                <Stack direction="horizontal" gap={2}>
                  <Button
                    label="查看报告"
                    variant="ghost"
                    size="sm"
                    isDisabled={row.status !== 'final'}
                    onClick={() => navigate(`/student/report?id=${row.id}`)}
                  />
                  <Button
                    label="删除"
                    variant="ghost"
                    size="sm"
                    isDisabled={row.status !== 'pending'}
                    onClick={() => onDelete(row)}
                  />
                </Stack>
              ),
            },
          ]}
        />
        {rows.length === 0 && (
          <EmptyState title="暂无记录" description="可调整筛选条件，或到「上传视频」提交新作业" />
        )}
      </Stack>

      <AlertDialog
        isOpen={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除已上传的视频？"
        description={`「${deleteTarget?.assignment ?? ''}」的视频删除后可重新上传，确定删除吗？`}
        actionLabel="删除"
        cancelLabel="取消"
        onAction={confirmDelete}
      />
    </StudentShell>
  );
}

/** 报告内容（学生端/教师端共用的只读视图） */
export function ReportView({report}: {report: Report}) {
  const {state} = useStore();
  const avg = averageOf(report);
  const grader = state.teachers.find((t) => t.id === report.graderId);
  const assignment = state.assignments.find((a) => a.id === report.assignmentId);
  return (
    <Stack gap={6}>
      <Card padding={6} variant="green">
        <Stack gap={3}>
          <Badge variant="success" label="本报告已经教师复核" />
          <Heading level={2}>{report.title}</Heading>
          <Text size="sm" color="secondary">作业：{assignment?.name ?? '—'}</Text>
          <Stack direction="horizontal" gap={6} wrap="wrap">
            <Stack gap={1}>
              <Text size="sm" color="secondary">总分（三维等权平均）</Text>
              <Heading level={1} type="display-2" color="accent">{avg}</Heading>
            </Stack>
            <Stack gap={1}>
              <Text size="sm" color="secondary">教师评定等级</Text>
              <Heading level={3}>{GRADE_LABELS[report.grade] ?? report.grade}</Heading>
              <Text size="sm" color="secondary">
                定稿教师：{grader?.name ?? '—'} · {report.finalizedAt ? new Date(report.finalizedAt).toLocaleString('zh-CN') : ''}
              </Text>
            </Stack>
          </Stack>
        </Stack>
      </Card>

      <Card padding={5}>
        <Stack gap={3}>
          <Heading level={3}>整体评估</Heading>
          <Text>{report.overall.summary}</Text>
          <Divider />
          <Heading level={4}>值得保持的优势</Heading>
          <Text>{report.overall.strengths}</Text>
          <Heading level={4}>还可以更进一步</Heading>
          <Text>{report.overall.improvements}</Text>
        </Stack>
      </Card>

      {RUBRIC.map((dim) => {
        const total = dim.items.reduce((s, it) => s + (report.items[it.id]?.score ?? 0), 0);
        return (
          <Card key={dim.id} padding={5}>
            <Stack gap={3}>
              <Stack direction="horizontal" justify="between" align="center">
                <Heading level={3}>{dim.name}</Heading>
                <Heading level={3} color="accent">{total} / 100</Heading>
              </Stack>
              <Stack gap={2}>
                {dim.items.map((it) => (
                  <Stack key={it.id} direction="horizontal" justify="between">
                    <Text>{it.name}</Text>
                    <Text weight="semibold">
                      {report.items[it.id]?.score ?? 0} / {it.max}
                    </Text>
                  </Stack>
                ))}
              </Stack>
              <Divider />
              <Text size="sm" color="secondary">{report.dimSummaries[dim.id]}</Text>
            </Stack>
          </Card>
        );
      })}
    </Stack>
  );
}

/** 学生可见的精简版报告（对齐 7 页样例结构） */
export function StudentReport({reportId}: {reportId: string}) {
  const {state, session} = useStore();
  const report = state.reports.find((r) => r.id === reportId);
  const student = state.students.find((s) => s.id === session?.id);
  if (!report || !student || report.studentId !== student.id || report.status !== 'final') {
    return (
      <Center minHeight="100vh">
        <EmptyState title="报告不存在或尚未完成" actions={<Button label="返回列表" onClick={() => navigate('/student/reports')} />} />
      </Center>
    );
  }
  return (
    <Layout
      header={
        <LayoutHeader>
          <Stack direction="horizontal" justify="between" align="center" padding={3} paddingInline={6}>
            <Button label="← 返回" variant="ghost" size="sm" onClick={() => navigate('/student/reports')} />
            <Text size="sm" color="secondary">
              {student.name} · {student.className}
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
