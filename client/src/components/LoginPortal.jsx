import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Code2, Cpu, Eye, EyeOff, GraduationCap, LockKeyhole, X } from 'lucide-react';
import { normalizeStudentName, normalizeStudentNumber, studentNameError, studentNumberError } from '../../../shared/studentIdentity.mjs';
import { requestJson } from '../utils/api';

function PasswordField({ id }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="login-password">
      <input id={id} name="password" type={visible ? 'text' : 'password'} required
        autoComplete="current-password" maxLength={256} dir="auto" />
      <button className="login-icon" type="button" aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
        onClick={() => setVisible(!visible)}><Icon size={18} /></button>
    </div>
  );
}

function LoginForm({ role, onStudent, onStaff }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  const student = role === 'student';
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      if (student) {
        const name = normalizeStudentName(fields.get('name'));
        const number = normalizeStudentNumber(fields.get('number'));
        if (!name) throw new Error(studentNameError);
        if (!number) throw new Error(studentNumberError);
        await onStudent(name, number);
      } else {
        const controller = new AbortController();
        pending.current = controller;
        const data = await requestJson('/api/staff/login', {
          body: { role, password: fields.get('password') }, signal: controller.signal
        });
        if (!controller.signal.aborted) onStaff({ role, ...data });
      }
    } catch (failure) {
      if (failure.name !== 'AbortError') {
        setError(failure instanceof TypeError ? 'تعذّر الاتصال بالخادم. أعد المحاولة.' : failure.message);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="login-form" onSubmit={submit}>
      {student ? <>
        <label htmlFor="student-name">اسم الطالب الكامل</label>
        <input id="student-name" name="name" autoComplete="name" maxLength={120} required
          placeholder="مثال: محمد أحمد موسى" />
        <label htmlFor="student-number">رقم الطالب</label>
        <input id="student-number" name="number" inputMode="numeric" autoComplete="username"
          maxLength={32} required />
      </> : <>
        <label htmlFor={role + '-password'}>كلمة المرور</label>
        <PasswordField id={role + '-password'} />
      </>}
      {error && <p role="alert" className="login-error">{error}</p>}
      <button type="submit" className="login-submit" disabled={busy}>{busy ? 'جارٍ التحقق…' : 'تسجيل الدخول'}<ArrowLeft size={19} /></button>
    </form>
  );
}

export default function LoginPortal({ onStudent, onStaff }) {
  const [role, setRole] = useState('student');
  const [developerOpen, setDeveloperOpen] = useState(false);
  const modal = useRef(null);
  const developerButton = useRef(null);

  useEffect(() => {
    if (developerOpen && !modal.current.open) modal.current.showModal();
  }, [developerOpen]);

  return (
    <main className="login-screen" dir="rtl">
      <div className="login-grid" aria-hidden="true" />
      <div className="login-layout">
        <section className="login-art">
          <img src="/images/smartquiz-processor.jpg" alt="" fetchPriority="high" decoding="async" />
          <div className="login-brand">
            <span className="login-mark"><Cpu size={24} aria-hidden="true" /></span>
            <strong dir="ltr">SmartQuiz AI</strong>
          </div>
          <div className="login-intro">
            <h1>تعلّم بذكاء، <span>وتقدّم بثقة</span></h1>
            <p>منصة تعليمية ذكية للاختبارات التكيفية، تساعدك على تطوير مهاراتك والتعلّم وفق مستواك وقدراتك.</p>
          </div>
        </section>

        <section className="login-panel" aria-labelledby="login-title">
          <header className="login-heading">
            <h2 id="login-title">تسجيل الدخول</h2>
            <button ref={developerButton} type="button" className="login-icon" aria-label="دخول المطوّر"
              title="دخول المطوّر" onClick={() => setDeveloperOpen(true)}><Code2 size={22} /></button>
          </header>
          <div className="login-roles" aria-label="نوع الحساب">
            <button type="button" aria-pressed={role === 'student'} onClick={() => setRole('student')}><GraduationCap size={20} /> الطالب</button>
            <button type="button" aria-pressed={role === 'teacher'} onClick={() => setRole('teacher')}><BookOpen size={19} /> المدرّس</button>
          </div>
          <LoginForm key={role} role={role} onStudent={onStudent} onStaff={onStaff} />
        </section>
      </div>

      <dialog ref={modal} className="login-modal" aria-labelledby="developer-title" onClose={() => {
        setDeveloperOpen(false);
        developerButton.current?.focus();
      }}>
        <header className="login-heading">
          <h2 id="developer-title"><LockKeyhole size={21} /> دخول المطوّر</h2>
          <button type="button" className="login-icon" aria-label="إغلاق" onClick={() => modal.current.close()}><X size={20} /></button>
        </header>
        {developerOpen && <LoginForm role="developer" onStaff={onStaff} />}
        <button type="button" className="login-cancel" onClick={() => modal.current.close()}>إلغاء</button>
      </dialog>
    </main>
  );
}
