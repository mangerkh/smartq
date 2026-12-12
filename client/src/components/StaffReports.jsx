import React, { useState } from 'react';
import { dateLabel, difficulties, ExportButtons, Feedback, matches, Table, useLoad } from './StaffUi';

function Bars({ title, values, percent = false }) {
  const max = percent ? 100 : Math.max(1, ...values.map((entry) => entry.value));
  return <section className="admin-card admin-flow">
    <h2>{title}</h2>
    {values.length ? values.map(({ name, value }) => <div className="admin-bar" key={name}>
      <span>{name}</span><meter min="0" max={max} value={value} aria-label={name} />
      <strong>{value}{percent ? '%' : ''}</strong>
    </div>) : <p className="admin-empty">لا توجد نتائج متاحة للتحليل.</p>}
  </section>;
}

function EducationalCharts({ assessments, topics }) {
  const levels = new Map();
  const results = new Map();
  const difficultyResults = new Map();
  for (const assessment of assessments) {
    levels.set(assessment.level, (levels.get(assessment.level) || 0) + 1);
    for (const answer of assessment.answers) {
      for (const [set, key] of [[results, answer.topicId], [difficultyResults, answer.difficulty]]) {
        const value = set.get(key) || { correct: 0, count: 0 };
        value.count += 1;
        value.correct += Number(answer.correct);
        set.set(key, value);
      }
    }
  }
  const convert = (map, label) => [...map].map(([key, value]) =>
    ({ name: label(key), value: Math.round(value.correct * 100 / value.count) }));
  return <div className="admin-grid">
    <Bars title="توزيع مستويات بداية الاختبار" values={[...levels].map(([name, value]) => ({ name, value }))} />
    <Bars title="نسبة الإجابات الصحيحة حسب الموضوع" percent
      values={convert(results, (key) => topics.find((topic) => topic.id === key)?.shortTitle || key)} />
    <Bars title="نسبة الإجابات الصحيحة حسب الصعوبة" percent values={convert(difficultyResults, (key) => difficulties[key] || key)} />
  </div>;
}

export function Overview({ request, staff, topics, navigate }) {
  const listing = useLoad(request, '/api/staff/results');
  const system = useLoad(request, staff.role === 'developer' ? '/api/staff/system' : '/api/staff/results');
  const counts = listing.data?.overview;
  const developer = staff.role === 'developer';
  return <div className="admin-flow">
    {!developer && <div className="admin-card"><h2>أهلاً، {staff.profile.name}</h2></div>}
    <Feedback state={listing} />
    {counts && <>
      <div className="admin-metrics">
        {[
          ['الطلبة', counts.students], ['الطلبة النشطون', counts.activeStudents], ['الطلبة الموقوفون', counts.suspendedStudents],
          ['المدرّسون', counts.teachers], ['المدرّسون النشطون', counts.activeTeachers], ['الأسئلة المنشورة', counts.questions],
          ['الاختبارات المكتملة', counts.completed], ['جلسات الاختبار النشطة', counts.activeAssessments],
          ['متوسط الأداء المسجّل', counts.average === null ? '—' : counts.average + '%']
        ].filter(([, value]) => value !== undefined).map(([label, value]) => <article className="admin-card admin-metric" key={label}>
          <p>{label}</p><strong>{value}</strong>
        </article>)}
      </div>
      <div className="admin-actions">
        <button onClick={() => navigate(developer ? 'teachers' : 'add')}>{developer ? 'إدارة المدرّسين' : 'إضافة سؤال'}</button>
        <button onClick={() => navigate(developer ? 'reports' : 'tickets')}>{developer ? 'الإحصائيات والتقارير' : 'التذاكر'}</button>
      </div>
      {developer && system.data?.gemini && <section className="admin-card">
        <h2>حالة الخدمات</h2>
        <p>الخادم متصل · البيانات قابلة للقراءة · Gemini {system.data.gemini.connected === true ? 'متصل' :
          system.data.gemini.connected === false ? 'تعذّر الاتصال' : 'بانتظار اختبار الاتصال'}</p>
      </section>}
      <EducationalCharts assessments={listing.data.assessments} topics={topics} />
      <section className="admin-card admin-flow">
        <h2>آخر الأنشطة</h2>
        {listing.data.activity.length ? <Table columns={['النشاط', 'التاريخ']}>{listing.data.activity.map((entry, index) =>
          <tr key={index}><td>{entry.action} {developer ? '' : entry.item}</td><td>{dateLabel(entry.date)}</td></tr>
        )}</Table> : <p className="admin-empty">لا توجد أنشطة مسجّلة.</p>}
      </section>
    </>}
  </div>;
}

function AssessmentDetails({ assessment }) {
  const strengths = [...new Set(assessment.answers.filter((answer) => answer.correct).map((answer) => answer.concept))];
  const weaknesses = [...new Set(assessment.answers.filter((answer) => !answer.correct).map((answer) => answer.concept))];
  const difficulty = assessment.answers.at(-1)?.transition?.nextDifficulty || assessment.answers.at(-1)?.difficulty;
  return <div className="admin-flow">
    <dl className="admin-meta">
      <div><dt>مستوى البداية</dt><dd>{assessment.level || 'لم يُصحّح التشخيص بعد'}</dd></div>
      <div><dt>الصعوبة التالية</dt><dd>{difficulties[difficulty] || '—'}</dd></div>
      <div><dt>نقاط القوة في الجلسة</dt><dd>{strengths.join('، ') || '—'}</dd></div>
      <div><dt>مفاهيم تحتاج إلى مراجعة</dt><dd>{weaknesses.join('، ') || '—'}</dd></div>
    </dl>
    <Table columns={['المفهوم', 'المرحلة', 'الصعوبة', 'الإجابة', 'سبب الانتقال']}>{assessment.answers.map((answer, index) =>
      <tr key={index}><td>{answer.concept}</td><td>{answer.phase === 'diagnostic' ? 'تشخيص' : 'متابعة'}</td>
        <td>{difficulties[answer.difficulty]}</td><td>{answer.correct ? 'صحيحة' : 'غير صحيحة'}</td>
        <td>{answer.transition?.reason || '—'}</td></tr>
    )}</Table>
  </div>;
}

export function Results({ request, topics, mode }) {
  const listing = useLoad(request, '/api/staff/results');
  const [search, setSearch] = useState('');
  const [topic, setTopic] = useState('');
  const [selected, setSelected] = useState(null);
  const [compareId, setCompareId] = useState('');
  const assessments = (listing.data?.assessments || []).filter((item) =>
    matches(search, item.name, item.number) && (!topic || topic === item.topicId));
  const candidates = selected ? assessments.filter((item) => item.studentId === selected.studentId && item.id !== selected.id) : [];
  const compared = candidates.find((item) => item.id === compareId);
  const active = (listing.data?.active || []).filter((item) => matches(search, item.name, item.number) && (!topic || topic === item.topicId));
  const topicName = (id) => topics.find((item) => item.id === id)?.shortTitle || (id === 'all' ? 'كل الوحدات' : id);
  const columns = ['الطالب', 'رقم الطالب', 'الموضوع', 'التاريخ', 'الأسئلة', 'صحيحة', 'غير صحيحة', 'النتيجة', 'المستوى', 'المدة (ثانية)'];
  const data = (item) => [item.name, item.number, topicName(item.topicId), dateLabel(item.completedAt), item.total,
    item.correct, item.incorrect, item.percent + '%', item.level, item.durationSeconds];
  return <div className="admin-flow">
    <section className="admin-card admin-flow">
      <div className="admin-toolbar">
        <input type="search" aria-label="بحث في النتائج" placeholder="اسم الطالب أو رقمه" value={search}
          onChange={(e) => { setSearch(e.target.value); setSelected(null); }} />
        <select aria-label="موضوع الاختبار" value={topic} onChange={(e) => { setTopic(e.target.value); setSelected(null); }}>
          <option value="">كل الموضوعات</option><option value="all">الاختبار الشامل</option>
          {topics.map((item) => <option key={item.id} value={item.id}>{item.shortTitle || item.title}</option>)}
        </select>
      </div>
      <Feedback state={listing} />
      {listing.data && mode === 'adaptive' && <>
        <h2>الجلسات النشطة</h2>
        {active.length ? active.map((item) => <details className="admin-flow" key={item.id}>
          <summary>{item.name} · {topicName(item.topicId)} · {item.answers.length} إجابة</summary>
          <AssessmentDetails assessment={item} />
        </details>) : <p className="admin-empty">لا توجد جلسات نشطة مطابقة.</p>}
      </>}
      {listing.data && mode !== 'analytics' && <>
        <h2>الاختبارات المكتملة</h2>
        <ExportButtons filename="smartquiz-results" title="نتائج الاختبارات التكيفية" columns={columns} rows={assessments.map(data)} />
        {assessments.length ? <Table columns={[...columns, 'تفاصيل']}>
          {assessments.map((item) => <tr key={item.id}>
            {data(item).map((value, index) => <td key={index}>{value ?? '—'}</td>)}
            <td><button className="admin-button" aria-expanded={selected?.id === item.id}
              onClick={() => { setCompareId(''); setSelected(selected?.id === item.id ? null : item); }}>عرض</button></td>
          </tr>)}
        </Table> : <p className="admin-empty">لا توجد نتائج تفصيلية مطابقة. تظهر تفاصيل الاختبارات الجديدة عند إكمالها.</p>}
      </>}
      {selected && <>
        <AssessmentDetails assessment={selected} />
        {!!candidates.length && <label>مقارنة مع جلسة أخرى للطالب<select value={compareId} onChange={(e) => setCompareId(e.target.value)}>
          <option value="">اختر جلسة</option>
          {candidates.map((item) => <option key={item.id} value={item.id}>{dateLabel(item.completedAt)} · {topicName(item.topicId)}</option>)}
        </select></label>}
        {compared && <Table columns={['الجلسة', 'الموضوع', 'صحيحة', 'غير صحيحة', 'النتيجة', 'مستوى البداية']}>
          {[selected, compared].map((item) => <tr key={item.id}><td>{dateLabel(item.completedAt)}</td><td>{topicName(item.topicId)}</td>
            <td>{item.correct}</td><td>{item.incorrect}</td><td>{item.percent}%</td><td>{item.level}</td></tr>)}
        </Table>}
      </>}
    </section>
    {listing.data && ['analytics', 'reports'].includes(mode) && <EducationalCharts assessments={assessments} topics={topics} />}
  </div>;
}
