import React, { useCallback, useState } from 'react';
import {
  Activity, BarChart3, BookOpen, ClipboardList, Cpu, DatabaseBackup, Gauge, LayoutDashboard,
  LogOut, Menu, PlusCircle, Settings, Sparkles, Ticket, UserRound, Users
} from 'lucide-react';
import { requestJson } from '../utils/api';
import { Students, Teachers } from './StaffAccounts';
import StaffQuestions from './StaffQuestions';
import AiConfiguration from './AiConfiguration';
import { Overview, Results } from './StaffReports';
import { dateLabel, download, Feedback, matches, Table, ticketStates, useLoad, useMutation } from './StaffUi';

const developerNav = [
  ['overview', 'نظرة عامة', LayoutDashboard], ['teachers', 'إدارة المدرّسين', UserRound],
  ['students', 'إدارة الطلبة', Users], ['bank', 'بنك الأسئلة', BookOpen], ['adaptive', 'إدارة الاختبارات', Gauge],
  ['ai', 'إعدادات الذكاء الاصطناعي', Cpu], ['reports', 'الإحصائيات والتقارير', BarChart3],
  ['tickets', 'التذاكر والملاحظات', Ticket], ['backup', 'النسخ الاحتياطي', DatabaseBackup], ['audit', 'سجل النشاط', Activity], ['settings', 'إعدادات النظام', Settings]
];

const teacherNav = [
  ['overview', 'الرئيسية', LayoutDashboard], ['students', 'إدارة الطلبة', Users], ['bank', 'بنك الأسئلة', BookOpen],
  ['add', 'إضافة سؤال', PlusCircle], ['generate', 'توليد الأسئلة بالذكاء الاصطناعي', Sparkles],
  ['adaptive', 'الاختبارات التكيفية', Gauge], ['results', 'نتائج الطلبة', ClipboardList], ['analytics', 'التحليل التعليمي', BarChart3],
  ['tickets', 'التذاكر والملاحظات', Ticket], ['reports', 'التقارير', ClipboardList], ['profile', 'إعدادات الحساب', Settings]
];

function TicketForm({ ticket, request, onUpdated }) {
  const [reply, setReply] = useState(ticket.reply || '');
  const [status, setStatus] = useState(ticket.status || 'open');
  const [feedback, run] = useMutation();
  const mail = 'mailto:' + encodeURIComponent(ticket.email) + '?subject=' +
    encodeURIComponent('رد على: ' + (ticket.subject || 'سؤال في SmartQuiz AI')) + '&body=' + encodeURIComponent(reply);
  return <form className="admin-flow" onSubmit={(event) => {
    event.preventDefault();
    run(async () => {
      const { ticket: updated } = await request('/api/staff/tickets/' + ticket.id, { reply, status });
      onUpdated(updated);
      return 'حُدّثت التذكرة';
    });
  }}>
    <p className="admin-ticket-message">{ticket.message}</p>
    <label>رد المدرّس<textarea value={reply} onChange={(event) => setReply(event.target.value)} maxLength={3000} /></label>
    <label>حالة التذكرة<select value={status} onChange={(event) => setStatus(event.target.value)}>
      {Object.entries(ticketStates).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    <div className="admin-actions">
      <button className="admin-primary" disabled={feedback.busy}>حفظ التذكرة</button>
      {ticket.email && <a className="admin-button" href={mail}>فتح مسودة بريد</a>}
    </div>
    <Feedback state={feedback} />
  </form>;
}

function Tickets({ request }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [changes, setChanges] = useState({});
  const listing = useLoad(request, '/api/staff/tickets');
  const tickets = (listing.data?.tickets || []).map((ticket) => changes[ticket.id] || ticket);
  const filtered = tickets.filter((ticket) =>
    matches(search, ticket.name, ticket.number, ticket.subject, ticket.message) &&
    (!status || (status === 'unread' ? ticket.unread : (ticket.status || 'open') === status)));
  return <section className="admin-card admin-flow">
    <div className="admin-toolbar">
      <input type="search" aria-label="بحث في التذاكر" placeholder="الطالب أو موضوع التذكرة" value={search} onChange={(e) => setSearch(e.target.value)} />
      <select value={status} aria-label="تصفية التذاكر" onChange={(e) => setStatus(e.target.value)}>
        <option value="">كل الحالات</option><option value="unread">غير مقروءة</option>
        {Object.entries(ticketStates).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    <Feedback state={listing} />
    {listing.data && (filtered.length ? filtered.map((ticket) => <details className="admin-ticket" key={ticket.id}>
      <summary><strong>{ticket.subject || 'سؤال للمدرّس'}</strong> · {ticket.name} {ticket.number && <bdi>({ticket.number})</bdi>}
        {' · '}{ticketStates[ticket.status || 'open']} {ticket.unread && <span className="admin-unread">غير مقروءة</span>}
        <time>{dateLabel(ticket.createdAt)}</time>
      </summary>
      <TicketForm ticket={ticket} request={request} onUpdated={(updated) => setChanges((current) => ({ ...current, [updated.id]: updated }))} />
    </details>) : <p className="admin-empty">لا توجد تذاكر مطابقة.</p>)}
  </section>;
}

function System({ request }) {
  const listing = useLoad(request, '/api/staff/system');
  const data = listing.data;
  return <section className="admin-card admin-flow">
    <Feedback state={listing} />
    {data && <dl className="admin-meta">
      <div><dt>الخادم</dt><dd>{data.backend ? 'يستجيب' : 'غير متاح'}</dd></div>
      <div><dt>قاعدة البيانات</dt><dd>{data.database ? 'قابلة للقراءة' : 'غير متاحة'}</dd></div>
      <div><dt>نوع التخزين</dt><dd>{data.storage}</dd></div>
      <div><dt>مدة الجلسة</dt><dd>{data.sessionHours} ساعات</dd></div>
      <div><dt>تغيير إعدادات التشغيل</dt><dd>تُدار القيم من بيئة الخادم.</dd></div>
    </dl>}
  </section>;
}

function Backups({ request, token, onBankChanged }) {
  const [revision, setRevision] = useState(0);
  const [candidate, setCandidate] = useState(null);
  const [feedback, run] = useMutation();
  const listing = useLoad(request, '/api/staff/backups', revision);
  return <div className="admin-flow">
    <section className="admin-card admin-flow">
      <button className="admin-primary admin-button" disabled={feedback.busy} onClick={() => run(async () => {
        await request('/api/staff/backups', {});
        setRevision((value) => value + 1);
        return 'أُنشئت النسخة الاحتياطية';
      })}>إنشاء نسخة احتياطية</button>
      <Feedback state={listing} />
      {listing.data && (listing.data.backups.length ? <Table columns={['النسخة', 'التاريخ', 'الحجم', 'التصدير']}>
        {listing.data.backups.map((file) => <tr key={file.id}><td><bdi>{file.id}</bdi></td><td>{dateLabel(file.date)}</td>
          <td>{Math.max(1, Math.round(file.bytes / 1024))} كيلوبايت</td><td><button className="admin-button" disabled={feedback.busy}
            onClick={() => run(async () => {
              const response = await fetch('/api/staff/backups/' + file.id, { headers: { Authorization: 'Bearer ' + token } });
              if (!response.ok) throw new Error('تعذّر تنزيل النسخة');
              download(await response.blob(), 'smartquiz-backup-' + file.id + '.json');
              return 'تم تجهيز التنزيل';
            })}>تنزيل</button></td></tr>)}
      </Table> : <p className="admin-empty">لا توجد نسخ احتياطية بعد.</p>)}
    </section>
    <section className="admin-card admin-flow">
      <h2>التحقق من نسخة واستعادتها</h2>
      <label>ملف النسخة<input type="file" accept=".json,application/json" disabled={feedback.busy} onChange={(event) => {
        const file = event.target.files[0];
        setCandidate(null);
        if (!file) return;
        run(async () => {
          if (file.size > 29 * 1024 * 1024) throw new Error('ملف النسخة أكبر من الحد المسموح');
          let snapshot;
          try { snapshot = JSON.parse(await file.text()); }
          catch { throw new Error('الملف ليس بصيغة JSON صالحة'); }
          const info = await request('/api/staff/backups/restore', { snapshot });
          setCandidate({ snapshot, info });
          return 'اجتاز الملف التحقق';
        });
      }} /></label>
      {candidate && <form className="admin-flow" onSubmit={(event) => {
        event.preventDefault();
        const confirm = new FormData(event.currentTarget).get('confirm');
        if (confirm !== 'استعادة') return;
        run(async () => {
          await request('/api/staff/backups/restore', { snapshot: candidate.snapshot, confirm });
          setCandidate(null);
          setRevision((value) => value + 1);
          onBankChanged();
          return 'استُعيدت البيانات وحُفظت نسخة من الحالة السابقة';
        });
      }}>
        <p>{dateLabel(candidate.info.date)} · {candidate.info.students} حساب طالب</p>
        <label>اكتب «استعادة» لتأكيد استبدال البيانات الحالية<input required name="confirm" pattern="استعادة" /></label>
        <button className="admin-button admin-danger" disabled={feedback.busy}>استعادة النسخة</button>
      </form>}
      <Feedback state={feedback} />
    </section>
  </div>;
}

function Audit({ request }) {
  const listing = useLoad(request, '/api/staff/audit');
  return <section className="admin-card admin-flow">
    <Feedback state={listing} />
    {listing.data && (listing.data.entries.length ? <Table columns={['النشاط', 'الدور', 'التاريخ']}>
      {listing.data.entries.map((entry, index) => <tr key={index}>
        <td>{entry.action}</td><td>{{ developer: 'المطوّر', teacher: 'المدرّس', system: 'النظام' }[entry.role] || '—'}</td>
        <td>{dateLabel(entry.date)}</td>
      </tr>)}
    </Table> : <p className="admin-empty">لا توجد أنشطة محفوظة.</p>)}
  </section>;
}

export default function StaffPortal({ staff, topics, onExit, onQuestionSaved }) {
  const developer = staff.role === 'developer';
  const navigation = developer ? developerNav : teacherNav;
  const [active, setActive] = useState('overview');
  const [menu, setMenu] = useState(false);
  const request = useCallback((url, body, signal) => requestJson(url, { body, token: staff.token, signal }), [staff.token]);
  const title = navigation.find(([id]) => id === active)[1];
  function navigate(id) {
    setActive(id);
    setMenu(false);
  }

  let page;
  if (active === 'overview') page = <Overview {...{ request, staff, topics, navigate }} />;
  if (active === 'students') page = <Students {...{ request, developer }} />;
  if (active === 'teachers') page = <Teachers request={request} />;
  if (['bank', 'add', 'generate'].includes(active)) page = <StaffQuestions {...{ request, topics }} mode={active} onBankChanged={onQuestionSaved} />;
  if (['adaptive', 'results', 'analytics', 'reports'].includes(active)) page = <Results {...{ request, topics }} mode={active} />;
  if (active === 'tickets') page = <Tickets request={request} />;
  if (active === 'ai') page = <AiConfiguration request={request} />;
  if (active === 'settings') page = <System request={request} />;
  if (active === 'audit') page = <Audit request={request} />;
  if (active === 'backup') page = <Backups request={request} token={staff.token} onBankChanged={onQuestionSaved} />;
  if (active === 'profile') page = <section className="admin-card"><dl className="admin-meta">
    <div><dt>الاسم الكامل</dt><dd>{staff.profile.name}</dd></div>
    <div><dt>التخصص</dt><dd>{staff.profile.specialization || '—'}</dd></div>
    <div><dt>آخر دخول ناجح</dt><dd>{dateLabel(staff.profile.lastLoginAt)}</dd></div>
    <div><dt>إدارة كلمة المرور</dt><dd>يتولى المطوّر إعادة تعيينها.</dd></div>
  </dl></section>;

  return <div className="admin-app" dir="rtl">
    <aside className={'admin-sidebar' + (menu ? ' admin-sidebar-open' : '')}>
      <header className="admin-brand"><span className="login-mark"><Cpu size={23} /></span><div>
        <strong dir="ltr">SmartQuiz AI</strong><p>{developer ? 'لوحة المطوّر' : staff.profile.name}</p>
      </div></header>
      <nav id="staff-navigation" aria-label="أقسام لوحة التحكم">
        {navigation.map(([id, label, Icon]) => <button key={id} aria-current={active === id ? 'page' : undefined}
          onClick={() => navigate(id)}><Icon size={18} /><span>{label}</span></button>)}
      </nav>
      <button className="admin-button admin-logout" onClick={onExit}><LogOut size={18} /> تسجيل الخروج</button>
    </aside>
    <main className="admin-main">
      <header className="admin-heading">
        <button className="admin-button admin-menu-button" aria-label="القائمة" aria-controls="staff-navigation" aria-expanded={menu}
          onClick={() => setMenu(!menu)}><Menu size={22} /></button>
        <h1>{title}</h1>
        <button className="admin-button admin-mobile-logout" aria-label="تسجيل الخروج" onClick={onExit}><LogOut size={20} /></button>
      </header>
      <div key={active}>{page}</div>
    </main>
  </div>;
}
