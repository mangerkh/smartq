import React, { useState } from 'react';
import { dateLabel, ExportButtons, Feedback, matches, Table, useConfirmation, useLoad, useMutation } from './StaffUi';

function AccountFilter({ search, setSearch, status, setStatus, placeholder }) {
  return <div className="admin-toolbar">
    <input type="search" aria-label={placeholder} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={placeholder} />
    <select aria-label="حالة الحساب" value={status} onChange={(e) => setStatus(e.target.value)}>
      <option value="">كل الحالات</option><option value="active">نشط</option><option value="disabled">موقوف</option>
    </select>
  </div>;
}

function correctStatus(status, record) {
  return !status || record.disabled === (status === 'disabled');
}

function TeacherEditor({ teacher, accounts, request, onSaved, onCancel }) {
  const [showPassword, setShowPassword] = useState(false);
  const [assigned, setAssigned] = useState(teacher?.studentIds || []);
  const [feedback, run] = useMutation();
  return <form className="admin-card admin-flow" onSubmit={(event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    run(async () => {
      const result = await request('/api/staff/teachers' + (teacher ? '/' + teacher.id : ''), { ...data, studentIds: assigned });
      onSaved(result);
    });
  }}>
    <h2>{teacher ? 'تعديل حساب المدرّس' : 'إنشاء حساب مدرّس'}</h2>
    <div className="admin-fields">
      <label>الاسم الكامل<input name="name" defaultValue={teacher?.name} required maxLength={120} /></label>
      <label>التخصص (اختياري)<input name="specialization" defaultValue={teacher?.specialization} maxLength={150} /></label>
    </div>
    <div className="admin-fields">
      <label>{teacher ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور (اتركها فارغة للتوليد التلقائي)'}
        <input type={showPassword ? 'text' : 'password'} name="password" autoComplete="new-password"
          minLength={6} maxLength={256} aria-describedby="teacher-password-help" />
      </label>
      <div className="admin-actions">
        <button type="button" aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
          {showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
        </button>
      </div>
      <p id="teacher-password-help">6 محارف على الأقل. يمكنك استخدام أرقام فقط أو حروف فقط.</p>
    </div>
    <fieldset className="admin-assignment">
      <legend>الطلبة المعيّنون لهذا المدرّس</legend>
      {accounts.map((account) => <label key={account.id}>
        <input type="checkbox" checked={assigned.includes(account.id)} onChange={(e) =>
          setAssigned((ids) => e.target.checked ? [...ids, account.id] : ids.filter((id) => id !== account.id))} />
        {account.name} {account.number && <bdi>({account.number})</bdi>}
      </label>)}
      {!accounts.length && <p>لا توجد حسابات طلبة للتعيين.</p>}
    </fieldset>
    <div className="admin-actions">
      <button className="admin-primary" disabled={feedback.busy}>{teacher ? 'حفظ التعديلات' : 'إنشاء الحساب'}</button>
      <button type="button" onClick={onCancel}>إلغاء</button>
    </div>
    <Feedback state={feedback} />
  </form>;
}

export function Teachers({ request }) {
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(null);
  const [credential, setCredential] = useState(null);
  const [showCredential, setShowCredential] = useState(false);
  const [feedback, run] = useMutation();
  const [confirm, confirmation] = useConfirmation();
  const listing = useLoad(request, '/api/staff/teachers', revision);
  const accounts = useLoad(request, '/api/staff/accounts');

  function changed({ teacher, password }) {
    if (password) {
      setCredential({ id: teacher.id, name: teacher.name, password });
      setShowCredential(false);
    }
    setRevision((v) => v + 1);
    setEditing(null);
  }

  if (editing) return <TeacherEditor key={editing.id || 'new'} teacher={editing.id ? editing : null}
    accounts={accounts.data?.accounts || []} request={request} onSaved={changed} onCancel={() => setEditing(null)} />;

  const rows = (listing.data?.teachers || []).filter((teacher) => correctStatus(status, teacher) &&
    matches(search, teacher.name, teacher.specialization));
  return <div className="admin-flow">
    {confirmation}
    {credential && <section className="admin-card admin-flow" role="status">
      <h2>كلمة مرور {credential.name}</h2>
      <code dir="ltr" className="admin-secret">{showCredential ? credential.password : '••••••'}</code>
      <div className="admin-actions">
        <button aria-pressed={showCredential} onClick={() => setShowCredential(!showCredential)}>
          {showCredential ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
        </button>
        <button onClick={() => setCredential(null)}>تم</button>
      </div>
    </section>}
    <section className="admin-card admin-flow">
      <AccountFilter placeholder="بحث باسم المدرّس أو تخصصه" {...{ search, setSearch, status, setStatus }} />
      <button className="admin-primary admin-button" onClick={() => { setCredential(null); setEditing({}); }}>إنشاء حساب مدرّس</button>
      <Feedback state={listing} /><Feedback state={feedback} />
      {listing.data && (rows.length ? <Table columns={['الاسم', 'التخصص', 'الحالة', 'الطلبة', 'تاريخ الإنشاء', 'آخر دخول', 'الإجراءات']}>
        {rows.map((teacher) => <tr key={teacher.id}>
          <td>{teacher.name}</td><td>{teacher.specialization || '—'}</td>
          <td>{teacher.disabled ? 'موقوف' : 'نشط'}</td><td>{teacher.studentIds.length}</td>
          <td>{dateLabel(teacher.createdAt)}</td><td>{dateLabel(teacher.lastLoginAt)}</td>
          <td><div className="admin-actions">
            <button onClick={() => { setCredential(null); setEditing(teacher); }}>تعديل وتعيين الطلبة</button>
            <button disabled={feedback.busy} onClick={() => {
              const change = () => run(async () => {
                changed(await request('/api/staff/teachers/' + teacher.id, { disabled: !teacher.disabled }));
                return 'حُدّثت حالة الحساب';
              });
              if (teacher.disabled) change();
              else confirm('إيقاف هذا الحساب وإنهاء جلساته؟', change);
            }}>{teacher.disabled ? 'إعادة التفعيل' : 'إيقاف'}</button>
            <button disabled={feedback.busy} onClick={() => {
              confirm('إعادة تعيين كلمة المرور وإنهاء جلسات المدرّس؟', () => run(async () => {
                changed(await request('/api/staff/teachers/' + teacher.id, { resetPassword: true }));
                return 'أُعيد تعيين كلمة المرور';
              }));
            }}>إعادة تعيين كلمة المرور</button>
            <button className="admin-danger" disabled={feedback.busy} onClick={() => {
              confirm('حذف حساب المدرّس «' + teacher.name + '» وإنهاء جلساته؟', () => run(async () => {
                await request('/api/staff/teachers/' + encodeURIComponent(teacher.id) + '/delete', {});
                if (credential?.id === teacher.id) setCredential(null);
                setRevision((value) => value + 1);
                return 'حُذف حساب المدرّس';
              }));
            }}>حذف المدرّس</button>
          </div></td>
        </tr>)}
      </Table> : <p className="admin-empty">لا توجد حسابات مدرّسين مطابقة.</p>)}
    </section>
  </div>;
}

function StudentDetails({ id, request, developer, onChanged, onBack }) {
  const details = useLoad(request, '/api/staff/accounts/' + encodeURIComponent(id));
  const [feedback, run] = useMutation();
  const student = details.data?.student;
  return <section className="admin-card admin-flow">
    <button className="admin-button" onClick={onBack}>رجوع إلى الطلبة</button>
    <Feedback state={details} />
    {student && <>
      <h2>{student.name}</h2>
      <dl className="admin-meta">
        <div><dt>رقم الطالب</dt><dd>{student.number || 'سجل قديم'}</dd></div>
        <div><dt>تاريخ التسجيل</dt><dd>{dateLabel(student.createdAt)}</dd></div>
        <div><dt>آخر نشاط</dt><dd>{dateLabel(student.lastSeenAt)}</dd></div>
        <div><dt>الاختبارات المكتملة</dt><dd>{student.sessionsCompleted || 0}</dd></div>
        <div><dt>النقاط</dt><dd>{student.xp || 0}</dd></div>
      </dl>
      {!!student.assessments?.length && <Table columns={['التاريخ', 'عدد الأسئلة', 'الإجابات الصحيحة', 'النتيجة']}>
        {student.assessments.map((item) => <tr key={item.id}>
          <td>{dateLabel(item.completedAt)}</td><td>{item.total}</td><td>{item.correct}</td><td>{item.percent}%</td>
        </tr>)}
      </Table>}
      {developer && <form className="admin-flow" onSubmit={(event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        run(async () => { await request('/api/staff/accounts/' + encodeURIComponent(id), fields); onChanged(); });
      }}>
        <div className="admin-fields">
          <label>الاسم الكامل<input name="name" defaultValue={student.name} required maxLength={120} /></label>
          <label>رقم الطالب<input name="number" inputMode="numeric" defaultValue={student.number} required maxLength={32} /></label>
        </div>
        <button className="admin-primary admin-button" disabled={feedback.busy}>حفظ بيانات الطالب</button>
      </form>}
      <Feedback state={feedback} />
    </>}
  </section>;
}

export function Students({ request, developer }) {
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(null);
  const [feedback, run] = useMutation();
  const [confirm, confirmation] = useConfirmation();
  const listing = useLoad(request, '/api/staff/accounts', revision);
  const rows = (listing.data?.accounts || []).filter((account) =>
    correctStatus(status, account) && matches(search, account.name, account.number));

  if (selected) return <StudentDetails id={selected} request={request} developer={developer}
    onBack={() => setSelected(null)} onChanged={() => { setRevision((v) => v + 1); setSelected(null); }} />;

  return <section className="admin-card admin-flow">
    {confirmation}
    <AccountFilter placeholder="بحث باسم الطالب أو رقمه" {...{ search, setSearch, status, setStatus }} />
    <ExportButtons filename="smartquiz-students" title="سجل الطلبة"
      columns={['الاسم الكامل', 'رقم الطالب', 'الحالة', 'تاريخ التسجيل', 'آخر نشاط', 'الاختبارات المكتملة', 'المستوى']}
      rows={rows.map((account) => [account.name, account.number, account.disabled ? 'موقوف' : 'نشط',
        dateLabel(account.createdAt), dateLabel(account.lastSeenAt), account.sessionsCompleted, account.level])} />
    <Feedback state={listing} /><Feedback state={feedback} />
    {listing.data && (rows.length ? <Table columns={['الاسم', 'رقم الطالب', 'الحالة', 'التسجيل', 'آخر نشاط', 'الاختبارات', 'المستوى', 'الإجراءات']}>
      {rows.map((account) => <tr key={account.id}>
        <td>{account.name}</td><td><bdi>{account.number || '—'}</bdi></td><td>{account.disabled ? 'موقوف' : 'نشط'}</td>
        <td>{dateLabel(account.createdAt)}</td><td>{dateLabel(account.lastSeenAt)}</td><td>{account.sessionsCompleted}</td><td>{account.level || '—'}</td>
        <td><div className="admin-actions">
          <button onClick={() => setSelected(account.id)}>التفاصيل</button>
          {developer && <button disabled={feedback.busy} onClick={() => {
            const change = () => run(async () => {
              await request('/api/staff/accounts/status', { id: account.id, disabled: !account.disabled });
              setRevision((v) => v + 1);
              return 'حُدّثت حالة الحساب';
            });
            if (account.disabled) change();
            else confirm('إيقاف حساب الطالب وإنهاء جلساته؟', change);
          }}>{account.disabled ? 'إعادة التفعيل' : 'إيقاف'}</button>}
          {developer && <button className="admin-danger" disabled={feedback.busy} onClick={() => {
            confirm('حذف حساب الطالب «' + account.name + '» وإنهاء جلساته؟ تبقى نتائجه السابقة محفوظة.', () => run(async () => {
              await request('/api/staff/accounts/' + encodeURIComponent(account.id) + '/delete', {});
              setRevision((value) => value + 1);
              return 'حُذف حساب الطالب';
            }));
          }}>حذف الطالب</button>}
        </div></td>
      </tr>)}
    </Table> : <p className="admin-empty">لا توجد حسابات مطابقة. يرى المدرّس الطلبة المعيّنين له فقط.</p>)}
  </section>;
}
