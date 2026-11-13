/**
 * 管理端：登录（admin/admin123）/ 侧边栏后台
 * 模块：班级管理（班级列表 → 班级学生详情）、教师管理、作业管理、操作日志
 */
import {useMemo, useState} from 'react';
import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Center} from '@astryxdesign/core/Center';
import {DateInput} from '@astryxdesign/core/DateInput';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Heading} from '@astryxdesign/core/Heading';
import {Layout, LayoutContent, LayoutFooter, LayoutHeader} from '@astryxdesign/core/Layout';
import {MultiSelector} from '@astryxdesign/core/MultiSelector';
import {Selector} from '@astryxdesign/core/Selector';
import {Stack} from '@astryxdesign/core/Stack';
import {Table, proportional} from '@astryxdesign/core/Table';
import {Text} from '@astryxdesign/core/Text';
import {TextArea} from '@astryxdesign/core/TextArea';
import {TextInput} from '@astryxdesign/core/TextInput';
import {useToast} from '@astryxdesign/core/Toast';
import {useStore} from '../store';

export function AdminLogin() {
  const {login} = useStore();
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = () => {
    if (account !== 'admin' || password !== 'admin123') {
      setError('账号或密码不正确');
      return;
    }
    login({role: 'admin', id: 'admin'});
  };

  return (
    <Center minHeight="100vh" padding={4}>
      <Card padding={6} width={380}>
        <Stack gap={4}>
          <Heading level={2}>管理端登录</Heading>
          <TextInput label="账号" value={account} onChange={setAccount} placeholder="请输入管理员账号" />
          <TextInput label="密码" type="password" value={password} onChange={setPassword} placeholder="请输入密码" />
          {error && <Text size="sm">⚠️ {error}</Text>}
          <Button label="登录" variant="primary" onClick={submit} />
          <Text size="sm" color="secondary">
            演示账号：admin / admin123
          </Text>
        </Stack>
      </Card>
    </Center>
  );
}

const NAV = [
  ['classes', '班级管理'],
  ['teachers', '教师管理'],
  ['assignments', '作业管理'],
  ['logs', '操作日志'],
] as const;

export function Admin() {
  const {logout} = useStore();
  const [tab, setTab] = useState<string>('classes');
  const [detailClassId, setDetailClassId] = useState('');
  return (
    <Layout
      header={
        <LayoutHeader>
          <Stack direction="horizontal" justify="between" align="center" padding={3} paddingInline={6}>
            <Heading level={3}>博雅表达力 · 管理后台</Heading>
            <Button label="退出登录" variant="ghost" size="sm" onClick={logout} />
          </Stack>
        </LayoutHeader>
      }
    >
      <LayoutContent>
        <div className="side-shell">
          <nav className="side-nav">
            {NAV.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`side-nav-item${tab === key ? ' active' : ''}`}
                onClick={() => {
                  setTab(key);
                  setDetailClassId('');
                }}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="side-main">
            {tab === 'classes' &&
              (detailClassId ? (
                <ClassDetailPanel classId={detailClassId} onBack={() => setDetailClassId('')} />
              ) : (
                <ClassPanel onOpenDetail={setDetailClassId} />
              ))}
            {tab === 'teachers' && <TeacherPanel />}
            {tab === 'assignments' && <AssignmentPanel />}
            {tab === 'logs' && <LogPanel />}
          </div>
        </div>
      </LayoutContent>
    </Layout>
  );
}

/** 通用弹框壳：标题 + 内容 + 底部按钮 */
function FormDialog({
  title,
  isOpen,
  onClose,
  onSubmit,
  submitLabel = '确定',
  submitDisabled = false,
  width = 480,
  children,
}: {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel?: string;
  submitDisabled?: boolean;
  width?: number;
  children: React.ReactNode;
}) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onClose()} width={width} purpose="form">
      <Layout
        header={<DialogHeader title={title} onOpenChange={(open) => !open && onClose()} />}
        content={
          <LayoutContent padding={4}>
            <Stack gap={4}>{children}</Stack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <Stack direction="horizontal" gap={3} justify="end" padding={3}>
              <Button label="取消" variant="ghost" onClick={onClose} />
              <Button label={submitLabel} variant="primary" isDisabled={submitDisabled} onClick={onSubmit} />
            </Stack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

// ============================= 班级管理 =============================

interface ClassRow extends Record<string, unknown> {
  id: string;
  name: string;
  teacherNames: string;
  createdAt: string;
  studentCount: number;
}

/** 导入预览行：解析 + 校验结果；editing 时该行变为可编辑输入 */
interface ImportPreviewRow extends Record<string, unknown> {
  key: string;
  phone: string;
  name: string;
  studentNo: string;
  ok: boolean;
  reason: string;
  editing: boolean;
}

function ClassPanel({onOpenDetail}: {onOpenDetail: (classId: string) => void}) {
  const {state, addClass, updateClass, removeClass, addStudent} = useStore();
  const toast = useToast();
  const [dialog, setDialog] = useState<'add' | 'edit' | 'import' | ''>('');
  const [editId, setEditId] = useState('');
  const [form, setForm] = useState({name: '', teacherIds: [] as string[]});
  const [importText, setImportText] = useState('');
  const [preview, setPreview] = useState<ImportPreviewRow[] | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ClassRow | null>(null);
  const [keyword, setKeyword] = useState('');

  const rows = useMemo<ClassRow[]>(
    () =>
      [...state.classes]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((c) => ({
          id: c.id,
          name: c.name,
          teacherNames:
            c.teacherIds
              .map((id) => state.teachers.find((t) => t.id === id)?.name)
              .filter(Boolean)
              .join('、') || '—',
          createdAt: new Date(c.createdAt).toLocaleString('zh-CN'),
          studentCount: state.students.filter((s) => s.className === c.name).length,
        }))
        .filter((r) => !keyword || r.name.includes(keyword)),
    [state.classes, state.teachers, state.students, keyword],
  );

  const close = () => {
    setDialog('');
    setPreview(null);
  };

  const openEdit = (row: ClassRow) => {
    const c = state.classes.find((x) => x.id === row.id)!;
    setEditId(c.id);
    setForm({name: c.name, teacherIds: [...c.teacherIds]});
    setDialog('edit');
  };

  const submit = () => {
    const name = form.name.trim();
    if (!name) {
      toast({body: '请输入班级名称', type: 'error'});
      return;
    }
    if (state.classes.some((c) => c.name === name && c.id !== editId)) {
      toast({body: '该班级已存在', type: 'error'});
      return;
    }
    if (dialog === 'edit') {
      updateClass(editId, {name, teacherIds: form.teacherIds});
      toast({body: '班级信息已更新'});
    } else {
      addClass(name, form.teacherIds);
      toast({body: `班级「${name}」已创建`});
    }
    setForm({name: '', teacherIds: []});
    close();
  };

  /** 第一步：解析并校验，生成可编辑预览 */
  const doPreview = () => {
    const lines = importText.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      toast({body: '请先粘贴名单内容', type: 'error'});
      return;
    }
    const draft = lines.map((line, i) => {
      const [phone = '', name = '', studentNo = ''] = line.split(/[,，]/).map((x) => x.trim());
      return {key: `${i}-${phone}`, phone, name, studentNo, ok: false, reason: '', editing: false};
    });
    setPreview(validateRows(draft));
  };

  /** 校验全部预览行（格式 / 已存在 / 名单内重复），编辑后实时调用 */
  const validateRows = (draft: ImportPreviewRow[]): ImportPreviewRow[] => {
    const counts = new Map<string, number>();
    draft.forEach((r) => counts.set(r.phone, (counts.get(r.phone) ?? 0) + 1));
    return draft.map((r) => {
      let reason = '可导入';
      if (!/^1\d{10}$/.test(r.phone) || !r.name.trim()) reason = '格式错误（需 11 位手机号 + 姓名）';
      else if (state.students.some((s) => s.phone === r.phone)) reason = '手机号已存在';
      else if ((counts.get(r.phone) ?? 0) > 1) reason = '名单内手机号重复';
      return {...r, ok: reason === '可导入', reason};
    });
  };

  const updatePreviewRow = (key: string, patch: Partial<ImportPreviewRow>) =>
    setPreview((prev) => prev && validateRows(prev.map((r) => (r.key === key ? {...r, ...patch} : r))));

  const removePreviewRow = (key: string) =>
    setPreview((prev) => prev && validateRows(prev.filter((r) => r.key !== key)));

  const toggleEditRow = (key: string, editing: boolean) =>
    setPreview((prev) => prev && prev.map((r) => (r.key === key ? {...r, editing} : r)));

  /** 第二步：确认后仅导入校验通过的行 */
  const doImport = () => {
    const cls = state.classes.find((c) => c.id === editId);
    if (!cls || !preview) return;
    const okRows = preview.filter((r) => r.ok);
    okRows.forEach((r) => addStudent({phone: r.phone, name: r.name, studentNo: r.studentNo, className: cls.name, active: true}));
    toast({body: `已导入 ${okRows.length} 名学生到「${cls.name}」，跳过 ${preview.length - okRows.length} 条`});
    setImportText('');
    close();
  };

  const doRemove = (row: ClassRow) => {
    if (row.studentCount > 0) {
      toast({body: `「${row.name}」下还有 ${row.studentCount} 名学生，请先移出或删除学生`, type: 'error'});
      return;
    }
    setRemoveTarget(row);
  };

  const confirmRemoveClass = () => {
    if (!removeTarget) return;
    removeClass(removeTarget.id);
    toast({body: `班级「${removeTarget.name}」已删除`});
    setRemoveTarget(null);
  };

  const okCount = preview?.filter((r) => r.ok).length ?? 0;

  const teacherPicker = (
    <MultiSelector
      label="授课老师（选填）"
      options={state.teachers.map((t) => ({value: t.id, label: t.name}))}
      value={form.teacherIds}
      onChange={(values) => setForm((p) => ({...p, teacherIds: values}))}
      triggerDisplay="labels"
      placeholder="选择授课老师（可多选）"
      description="学生报告进入待批改后将通知授课老师"
      hasClear
    />
  );

  return (
    <Stack gap={4}>
      <Stack direction="horizontal" justify="between" align="center">
        <Heading level={3}>班级管理</Heading>
        <Button label="创建班级" variant="primary" onClick={() => { setForm({name: '', teacherIds: []}); setDialog('add'); }} />
      </Stack>
      <TextInput label="班级名称" isLabelHidden value={keyword} onChange={setKeyword} placeholder="按班级名称搜索" width={260} />

      <Table<ClassRow>
        data={rows}
        idKey="id"
        isStriped
        columns={[
          {key: 'name', header: '班级名称', width: proportional(1.2)},
          {key: 'teacherNames', header: '授课老师', width: proportional(1.2)},
          {key: 'createdAt', header: '创建时间', width: proportional(1.2)},
          {key: 'studentCount', header: '学生数', width: proportional(0.6)},
          {
            key: 'actions',
            header: '操作',
            width: proportional(2.2),
            renderCell: (row) => (
              <Stack direction="horizontal" gap={2}>
                <Button label="编辑" variant="ghost" size="sm" onClick={() => openEdit(row)} />
                <Button
                  label="导入学生"
                  variant="ghost"
                  size="sm"
                  onClick={() => { setEditId(row.id); setImportText(''); setPreview(null); setDialog('import'); }}
                />
                <Button label="班级详情" variant="ghost" size="sm" onClick={() => onOpenDetail(row.id)} />
                <Button label="删除" variant="ghost" size="sm" onClick={() => doRemove(row)} />
              </Stack>
            ),
          },
        ]}
      />
      {rows.length === 0 && <EmptyState title="暂无班级" description="点击「创建班级」建立第一个班级" />}

      <FormDialog title={dialog === 'edit' ? '编辑班级' : '创建班级'} isOpen={dialog === 'add' || dialog === 'edit'} onClose={close} onSubmit={submit} submitLabel={dialog === 'edit' ? '保存' : '创建'}>
        <TextInput label="班级名称" value={form.name} onChange={(v) => setForm((p) => ({...p, name: v}))} placeholder="如：博雅3班" />
        {teacherPicker}
      </FormDialog>

      <FormDialog
        title={`导入学生到「${state.classes.find((c) => c.id === editId)?.name ?? ''}」`}
        isOpen={dialog === 'import'}
        onClose={close}
        onSubmit={preview ? doImport : doPreview}
        submitLabel={preview ? `确认导入（${okCount} 条）` : '预览名单'}
        submitDisabled={preview !== null && okCount === 0}
        width={preview ? 1080 : 480}
      >
        {preview === null ? (
          <>
            <Text size="sm" color="secondary">
              每行一条，格式：手机号，姓名，学号（学号可空）。点击「预览名单」先校验，可直接在预览中编辑修正后再导入。
            </Text>
            <TextArea
              label="导入内容"
              isLabelHidden
              value={importText}
              onChange={setImportText}
              placeholder={'13800000010，陈七，20260301\n13800000011，周八'}
            />
          </>
        ) : (
          <>
            <Text size="sm" color="secondary">
              共 {preview.length} 条：{okCount} 条可导入，{preview.length - okCount} 条待修正（点击「编辑」修改该行）
            </Text>
            <Table<ImportPreviewRow>
              data={preview}
              idKey="key"
              isStriped
              columns={[
                {
                  key: 'phone',
                  header: '手机号',
                  width: proportional(1.2),
                  renderCell: (row) =>
                    row.editing ? (
                      <TextInput
                        label="手机号"
                        isLabelHidden
                        size="sm"
                        value={row.phone}
                        onChange={(v) => updatePreviewRow(row.key, {phone: v})}
                      />
                    ) : (
                      row.phone || '—'
                    ),
                },
                {
                  key: 'name',
                  header: '姓名',
                  width: proportional(0.8),
                  renderCell: (row) =>
                    row.editing ? (
                      <TextInput
                        label="姓名"
                        isLabelHidden
                        size="sm"
                        value={row.name}
                        onChange={(v) => updatePreviewRow(row.key, {name: v})}
                      />
                    ) : (
                      row.name || '—'
                    ),
                },
                {
                  key: 'studentNo',
                  header: '学号',
                  width: proportional(1),
                  renderCell: (row) =>
                    row.editing ? (
                      <TextInput
                        label="学号"
                        isLabelHidden
                        size="sm"
                        value={row.studentNo}
                        onChange={(v) => updatePreviewRow(row.key, {studentNo: v})}
                      />
                    ) : (
                      row.studentNo || '—'
                    ),
                },
                {
                  key: 'reason',
                  header: '校验结果',
                  width: proportional(1.6),
                  renderCell: (row) =>
                    row.ok ? <Badge variant="success" label="可导入" /> : <Badge variant="error" label={row.reason} />,
                },
                {
                  key: 'actions',
                  header: '操作',
                  width: proportional(0.9),
                  renderCell: (row) => (
                    <Stack direction="horizontal" gap={2}>
                      {row.editing ? (
                        <Button label="完成" variant="ghost" size="sm" onClick={() => toggleEditRow(row.key, false)} />
                      ) : (
                        <Button label="编辑" variant="ghost" size="sm" onClick={() => toggleEditRow(row.key, true)} />
                      )}
                      <Button label="移除" variant="ghost" size="sm" onClick={() => removePreviewRow(row.key)} />
                    </Stack>
                  ),
                },
              ]}
            />
          </>
        )}
      </FormDialog>

      <AlertDialog
        isOpen={!!removeTarget}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={`删除班级「${removeTarget?.name ?? ''}」？`}
        description="删除后不可恢复，请确认该班级下已没有学生。"
        actionLabel="删除"
        cancelLabel="取消"
        onAction={confirmRemoveClass}
      />
    </Stack>
  );
}

// ============================= 班级学生详情 =============================

interface ClassStudentRow extends Record<string, unknown> {
  id: string;
  phone: string;
  name: string;
  studentNo: string;
}

function ClassDetailPanel({classId, onBack}: {classId: string; onBack: () => void}) {
  const {state, addStudent, removeStudent} = useStore();
  const toast = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({phone: '', name: '', studentNo: ''});
  const [removeTarget, setRemoveTarget] = useState<ClassStudentRow | null>(null);
  const [keyword, setKeyword] = useState('');

  const cls = state.classes.find((c) => c.id === classId);
  const rows = useMemo<ClassStudentRow[]>(
    () =>
      cls
        ? state.students
            .filter((s) => s.className === cls.name)
            .map((s) => ({...s}))
            .filter((r) => !keyword || r.name.includes(keyword))
        : [],
    [state.students, cls, keyword],
  );

  if (!cls) {
    return <EmptyState title="班级不存在" actions={<Button label="返回班级列表" onClick={onBack} />} />;
  }

  const submitAdd = () => {
    if (!/^1\d{10}$/.test(form.phone) || !form.name.trim()) {
      toast({body: '请填写 11 位手机号与姓名', type: 'error'});
      return;
    }
    if (state.students.some((s) => s.phone === form.phone)) {
      toast({body: '该手机号已存在', type: 'error'});
      return;
    }
    addStudent({phone: form.phone, name: form.name.trim(), studentNo: form.studentNo.trim(), className: cls.name, active: true});
    toast({body: '学生已加入班级'});
    setForm({phone: '', name: '', studentNo: ''});
    setDialogOpen(false);
  };

  const confirmRemove = () => {
    if (!removeTarget) return;
    removeStudent(removeTarget.id);
    toast({body: `学生「${removeTarget.name}」已删除`});
    setRemoveTarget(null);
  };

  return (
    <Stack gap={4}>
      <Stack direction="horizontal" justify="between" align="center">
        <Stack direction="horizontal" gap={3} align="center">
          <Button label="← 返回" variant="ghost" size="sm" onClick={onBack} />
          <Heading level={3}>{cls.name} · 学生列表</Heading>
          <Badge variant="neutral" label={`${rows.length} 人`} />
        </Stack>
        <Button label="新增学生" variant="primary" onClick={() => { setForm({phone: '', name: '', studentNo: ''}); setDialogOpen(true); }} />
      </Stack>
      <TextInput label="学生姓名" isLabelHidden value={keyword} onChange={setKeyword} placeholder="按学生姓名搜索" width={260} />

      <Table<ClassStudentRow>
        data={rows}
        idKey="id"
        isStriped
        columns={[
          {key: 'phone', header: '手机号', width: proportional(1.2)},
          {key: 'name', header: '姓名', width: proportional(0.9)},
          {key: 'studentNo', header: '学号', width: proportional(1)},
          {
            key: 'actions',
            header: '操作',
            width: proportional(0.7),
            renderCell: (row) => (
              <Button label="删除" variant="ghost" size="sm" onClick={() => setRemoveTarget(row)} />
            ),
          },
        ]}
      />
      {rows.length === 0 && <EmptyState title="班级暂无学生" description="点击「新增学生」或返回列表批量导入" />}

      <FormDialog title={`新增学生到「${cls.name}」`} isOpen={dialogOpen} onClose={() => setDialogOpen(false)} onSubmit={submitAdd} submitLabel="创建">
        <TextInput label="手机号（登录账号）" value={form.phone} onChange={(v) => setForm((p) => ({...p, phone: v}))} />
        <TextInput label="姓名" value={form.name} onChange={(v) => setForm((p) => ({...p, name: v}))} />
        <TextInput label="学号（选填）" value={form.studentNo} onChange={(v) => setForm((p) => ({...p, studentNo: v}))} />
      </FormDialog>

      <AlertDialog
        isOpen={!!removeTarget}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={`删除学生「${removeTarget?.name ?? ''}」？`}
        description="删除后该学生的账号与全部报告将一并移除，不可恢复。"
        actionLabel="删除"
        cancelLabel="取消"
        onAction={confirmRemove}
      />
    </Stack>
  );
}

// ============================= 教师管理 =============================

interface TeacherRow extends Record<string, unknown> {
  id: string;
  phone: string;
  name: string;
}

function TeacherPanel() {
  const {state, addTeacher, removeTeacher} = useStore();
  const toast = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({phone: '', name: ''});
  const [removeTarget, setRemoveTarget] = useState<TeacherRow | null>(null);
  const [keyword, setKeyword] = useState('');

  const rows = useMemo<TeacherRow[]>(
    () => state.teachers.map((t) => ({...t})).filter((r) => !keyword || r.name.includes(keyword)),
    [state.teachers, keyword],
  );

  const submit = () => {
    if (!/^1\d{10}$/.test(form.phone) || !form.name.trim()) {
      toast({body: '请填写 11 位手机号与姓名', type: 'error'});
      return;
    }
    if (state.teachers.some((t) => t.phone === form.phone)) {
      toast({body: '该手机号已存在', type: 'error'});
      return;
    }
    addTeacher({phone: form.phone, name: form.name.trim(), active: true});
    toast({body: '教师账号已创建'});
    setForm({phone: '', name: ''});
    setDialogOpen(false);
  };

  const confirmRemove = () => {
    if (!removeTarget) return;
    removeTeacher(removeTarget.id);
    toast({body: `教师「${removeTarget.name}」已删除`});
    setRemoveTarget(null);
  };

  return (
    <Stack gap={4}>
      <Stack direction="horizontal" justify="between" align="center">
        <Heading level={3}>教师管理</Heading>
        <Button label="新增教师" variant="primary" onClick={() => { setForm({phone: '', name: ''}); setDialogOpen(true); }} />
      </Stack>
      <Text color="secondary" size="sm">
        教师使用手机号 + 短信验证码登录；授课班级在「班级管理」中绑定。
      </Text>
      <TextInput label="教师姓名" isLabelHidden value={keyword} onChange={setKeyword} placeholder="按教师姓名搜索" width={260} />

      <Table<TeacherRow>
        data={rows}
        idKey="id"
        isStriped
        columns={[
          {key: 'phone', header: '手机号', width: proportional(1.2)},
          {key: 'name', header: '姓名', width: proportional(1)},
          {
            key: 'actions',
            header: '操作',
            width: proportional(0.7),
            renderCell: (row) => (
              <Button label="删除" variant="ghost" size="sm" onClick={() => setRemoveTarget(row)} />
            ),
          },
        ]}
      />
      {rows.length === 0 && <EmptyState title="暂无教师账号" description="点击「新增教师」创建" />}

      <FormDialog title="新增教师" isOpen={dialogOpen} onClose={() => setDialogOpen(false)} onSubmit={submit} submitLabel="创建">
        <TextInput label="手机号（登录账号）" value={form.phone} onChange={(v) => setForm((p) => ({...p, phone: v}))} />
        <TextInput label="姓名" value={form.name} onChange={(v) => setForm((p) => ({...p, name: v}))} />
      </FormDialog>

      <AlertDialog
        isOpen={!!removeTarget}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={`删除教师「${removeTarget?.name ?? ''}」？`}
        description="删除后其在各班级的授课绑定将一并解除，不可恢复。"
        actionLabel="删除"
        cancelLabel="取消"
        onAction={confirmRemove}
      />
    </Stack>
  );
}

// ============================= 作业管理 =============================

interface AssignmentRow extends Record<string, unknown> {
  id: string;
  name: string;
  createdAt: string;
  submitCount: number;
  finalCount: number;
}

interface AssignmentRow extends Record<string, unknown> {
  id: string;
  name: string;
  createdAt: string;
  deadline: string;
  expired: boolean;
  submitCount: number;
  finalCount: number;
}

function AssignmentPanel() {
  const {state, addAssignment, updateAssignment} = useStore();
  const toast = useToast();
  const [dialog, setDialog] = useState<'add' | 'edit' | ''>('');
  const [editId, setEditId] = useState('');
  const [form, setForm] = useState({name: '', deadline: ''});
  const [keyword, setKeyword] = useState('');

  const rows = useMemo<AssignmentRow[]>(
    () =>
      [...state.assignments]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((a) => {
          const related = state.reports.filter((r) => r.assignmentId === a.id);
          return {
            id: a.id,
            name: a.name,
            createdAt: new Date(a.createdAt).toLocaleString('zh-CN'),
            deadline: a.deadline ?? '',
            expired: !!a.deadline && new Date(a.deadline).getTime() < Date.now(),
            submitCount: related.length,
            finalCount: related.filter((r) => r.status === 'final').length,
          };
        })
        .filter((r) => !keyword || r.name.includes(keyword)),
    [state.assignments, state.reports, keyword],
  );

  const close = () => setDialog('');

  const openEdit = (row: AssignmentRow) => {
    setEditId(row.id);
    setForm({name: row.name, deadline: row.deadline ? row.deadline.slice(0, 10) : ''});
    setDialog('edit');
  };

  const submit = () => {
    const name = form.name.trim();
    if (!name) {
      toast({body: '请输入作业名称', type: 'error'});
      return;
    }
    if (state.assignments.some((a) => a.name === name && a.id !== editId)) {
      toast({body: '该作业名称已存在', type: 'error'});
      return;
    }
    const deadline = form.deadline ? new Date(`${form.deadline}T23:59:59`).toISOString() : undefined;
    if (dialog === 'edit') {
      updateAssignment(editId, {name, deadline});
      toast({body: '作业已更新'});
    } else {
      addAssignment(name, deadline);
      toast({body: `作业「${name}」已创建，学生端可选择上传`});
    }
    setForm({name: '', deadline: ''});
    close();
  };

  return (
    <Stack gap={4}>
      <Stack direction="horizontal" justify="between" align="center">
        <Heading level={3}>作业管理</Heading>
        <Button label="创建作业" variant="primary" onClick={() => { setForm({name: '', deadline: ''}); setDialog('add'); }} />
      </Stack>
      <Text color="secondary" size="sm">
        作业创建后，学生上传视频时可选择对应作业；每个作业每位学生仅可上传一次。超过截止日期后作业自动转为「已结束」。
      </Text>
      <TextInput label="作业名称" isLabelHidden value={keyword} onChange={setKeyword} placeholder="按作业名称搜索" width={260} />

      <Table<AssignmentRow>
        data={rows}
        idKey="id"
        isStriped
        columns={[
          {key: 'name', header: '作业名称', width: proportional(1.8)},
          {key: 'createdAt', header: '创建时间', width: proportional(1.2)},
          {
            key: 'deadline',
            header: '截止日期',
            width: proportional(1),
            renderCell: (row) => (row.deadline ? new Date(row.deadline).toLocaleDateString('zh-CN') : '长期有效'),
          },
          {
            key: 'expired',
            header: '状态',
            width: proportional(0.8),
            renderCell: (row) =>
              row.expired ? <Badge variant="neutral" label="已结束" /> : <Badge variant="success" label="进行中" />,
          },
          {key: 'submitCount', header: '已提交', width: proportional(0.7)},
          {key: 'finalCount', header: '已定稿', width: proportional(0.7)},
          {
            key: 'actions',
            header: '操作',
            width: proportional(0.7),
            renderCell: (row) => (
              <Button label="编辑" variant="ghost" size="sm" onClick={() => openEdit(row)} />
            ),
          },
        ]}
      />
      {rows.length === 0 && <EmptyState title="暂无作业" description="点击「创建作业」发布第一次演讲任务" />}

      <FormDialog
        title={dialog === 'edit' ? '编辑作业' : '创建作业'}
        isOpen={dialog !== ''}
        onClose={close}
        onSubmit={submit}
        submitLabel={dialog === 'edit' ? '保存' : '创建'}
      >
        <TextInput label="作业名称" value={form.name} onChange={(v) => setForm((p) => ({...p, name: v}))} placeholder="如：第5次 · 我的家乡" />
        <DateInput
          label="截止日期（选填）"
          value={form.deadline as `${number}${number}${number}${number}-${number}${number}-${number}${number}`}
          onChange={(v) => setForm((p) => ({...p, deadline: v ?? ''}))}
          description="不填则长期有效；截止当天 23:59 后作业转为已结束"
          placeholder="选择截止日期"
        />
      </FormDialog>
    </Stack>
  );
}

// ============================= 操作日志 =============================

const LOG_MODULES = ['学生端', '报告批改', '管理后台', '系统通知'];

interface LogRow extends Record<string, unknown> {
  id: string;
  time: string;
  actor: string;
  module: string;
  category: string;
}

function LogPanel() {
  const {state} = useStore();
  const [moduleFilter, setModuleFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const categories = useMemo(
    () => [...new Set(state.logs.map((l) => l.category))],
    [state.logs],
  );

  const rows = useMemo<LogRow[]>(
    () =>
      state.logs
        .filter((l) => !moduleFilter || l.module === moduleFilter)
        .filter((l) => !categoryFilter || l.category === categoryFilter)
        .map((l) => ({id: l.id, time: new Date(l.time).toLocaleString('zh-CN'), actor: l.actor, module: l.module, category: l.category})),
    [state.logs, moduleFilter, categoryFilter],
  );

  return (
    <Stack gap={4}>
      <Heading level={3}>操作日志</Heading>
      <Stack direction="horizontal" gap={4} align="end" wrap="wrap">
        <Selector
          label="操作模块"
          options={LOG_MODULES}
          value={moduleFilter}
          onChange={(v) => setModuleFilter(v ?? '')}
          hasClear
          placeholder="全部模块"
          width={180}
        />
        <Selector
          label="操作分类"
          options={categories}
          value={categoryFilter}
          onChange={(v) => setCategoryFilter(v ?? '')}
          hasClear
          placeholder="全部分类"
          width={180}
        />
      </Stack>
      <Table<LogRow>
        data={rows}
        idKey="id"
        isStriped
        columns={[
          {key: 'time', header: '时间', width: proportional(1.4)},
          {key: 'actor', header: '操作人', width: proportional(0.8)},
          {
            key: 'module',
            header: '操作模块',
            width: proportional(1),
            renderCell: (row) => <Badge variant="neutral" label={row.module} />,
          },
          {
            key: 'category',
            header: '操作分类',
            width: proportional(1),
            renderCell: (row) => <Badge variant="info" label={row.category} />,
          },
        ]}
      />
      {rows.length === 0 && <EmptyState title="暂无日志" description="可调整筛选条件" />}
    </Stack>
  );
}
