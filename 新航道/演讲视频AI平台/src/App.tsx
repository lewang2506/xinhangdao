/**
 * 演讲视频AI打分平台 Demo
 * 三端：学生端（/student）、教师端（/teacher）、管理端（/admin），入口页（/）。
 * 主题：boya（自定义小清新，对齐在线辅导平台）；路由：轻量 hash 路由，无额外依赖。
 */
import {useEffect, useState} from 'react';
import {Theme} from '@astryxdesign/core/theme';
import {boyaTheme} from './theme';
import {StoreProvider, useStore} from './store';
import {Entry} from './pages/Entry';
import {StudentLogin, StudentReport, StudentReports, StudentUpload} from './pages/student';
import {TeacherGrading, TeacherLogin, TeacherReportView, TeacherStudents, TeacherWorkbench} from './pages/teacher';
import {Admin, AdminLogin} from './pages/admin';

function useHashRoute(): string {
  const [hash, setHash] = useState(() => window.location.hash || '#/');
  useEffect(() => {
    const onChange = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export function navigate(path: string) {
  window.location.hash = path;
}

function Router() {
  const hash = useHashRoute();
  const {session} = useStore();

  // 学生端
  if (hash.startsWith('#/student/reports')) {
    return session?.role === 'student' ? <StudentReports /> : <StudentLogin />;
  }
  if (hash.startsWith('#/student/report')) {
    const id = new URLSearchParams(hash.split('?')[1] ?? '').get('id') ?? '';
    return session?.role === 'student' ? <StudentReport reportId={id} /> : <StudentLogin />;
  }
  if (hash.startsWith('#/student')) {
    return session?.role === 'student' ? <StudentUpload /> : <StudentLogin />;
  }
  // 教师端
  if (hash.startsWith('#/teacher/grading')) {
    const id = new URLSearchParams(hash.split('?')[1] ?? '').get('id') ?? '';
    return session?.role === 'teacher' ? <TeacherGrading reportId={id} /> : <TeacherLogin />;
  }
  if (hash.startsWith('#/teacher/report')) {
    const id = new URLSearchParams(hash.split('?')[1] ?? '').get('id') ?? '';
    return session?.role === 'teacher' ? <TeacherReportView reportId={id} /> : <TeacherLogin />;
  }
  if (hash.startsWith('#/teacher/students')) {
    return session?.role === 'teacher' ? <TeacherStudents /> : <TeacherLogin />;
  }
  if (hash.startsWith('#/teacher')) {
    return session?.role === 'teacher' ? <TeacherWorkbench /> : <TeacherLogin />;
  }
  // 管理端
  if (hash.startsWith('#/admin')) {
    return session?.role === 'admin' ? <Admin /> : <AdminLogin />;
  }
  return <Entry />;
}

export default function App() {
  return (
    <Theme theme={boyaTheme} mode="light">
      <StoreProvider>
        <Router />
      </StoreProvider>
    </Theme>
  );
}
