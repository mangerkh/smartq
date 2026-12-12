import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Copy, Pencil, Plus, Sparkles } from 'lucide-react';
import { difficulties, ExportButtons, Feedback, matches, questionStates, Table, useConfirmation, useLoad, useMutation } from './StaffUi';

const pageSize = 12;
const emptyQuestion = { topicId: '', difficulty: 'intermediate', concept: '', prompt: '', options: ['', '', '', ''],
  correctIndex: 0, referenceExplanation: '', referenceContent: '', status: 'draft' };

function TopicSelect({ topics, value, onChange, filter = false }) {
  return <select value={value} onChange={(event) => onChange(event.target.value)} required={!filter}>
    <option value="">{filter ? 'كل الموضوعات' : 'اختر الموضوع'}</option>
    {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.shortTitle || topic.title}</option>)}
  </select>;
}

function DifficultySelect({ value, onChange, filter = false }) {
  return <select value={value} onChange={(event) => onChange(event.target.value)}>
    {filter && <option value="">كل المستويات</option>}
    {Object.entries(difficulties).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
  </select>;
}

function QuestionForm({ initial, topics, request, onSaved }) {
  const [draft, setDraft] = useState({ ...emptyQuestion, topicId: topics[0]?.id || '', ...initial });
  const [feedback, run] = useMutation();
  const [confirm, confirmation] = useConfirmation();
  const update = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const field = (key) => ({ value: draft[key], onChange: (event) => update(key, event.target.value) });
  return <>
    {confirmation}
    <form className="admin-card admin-flow" onSubmit={(event) => {
    event.preventDefault();
    const status = event.nativeEvent.submitter?.value || 'draft';
    const save = () => run(async () => {
      const { question } = await request('/api/staff/questions', { ...draft, status });
      setDraft(question);
      onSaved(question);
      return status === 'published' ? 'نُشر السؤال في بنك الأسئلة' : status === 'archived' ? 'أُرشف السؤال' : 'حُفظت المسودة';
    });
    if (status === 'archived') confirm('أرشفة هذا السؤال وإخفاؤه من الاختبارات الجديدة؟', save);
    else save();
  }}>
    <div className="admin-fields">
      <label>الموضوع<TopicSelect value={draft.topicId} onChange={(value) => update('topicId', value)} topics={topics} /></label>
      <label>الصعوبة<DifficultySelect value={draft.difficulty} onChange={(value) => update('difficulty', value)} /></label>
      <label>المفهوم<input {...field('concept')} maxLength={150} required /></label>
      <label>مستوى بلوم<select value={draft.bloom || ''} onChange={(event) => update('bloom', event.target.value)}>
        <option value="">تلقائي حسب الصعوبة</option><option>تذكر</option><option>فهم</option><option>تطبيق</option>
      </select></label>
    </div>
    <label>نص السؤال<textarea {...field('prompt')} maxLength={1500} required /></label>
    <div className="admin-fields">
      {draft.options.map((option, index) => <label key={index}>الخيار {index + 1}<input value={option} maxLength={300} required
        onChange={(event) => update('options', draft.options.map((value, i) => i === index ? event.target.value : value))} /></label>)}
    </div>
    <label>الإجابة الصحيحة<select value={draft.correctIndex} onChange={(event) => update('correctIndex', Number(event.target.value))}>
      {draft.options.map((_, index) => <option key={index} value={index}>الخيار {index + 1}</option>)}</select></label>
    <label>شرح الإجابة<textarea {...field('referenceExplanation')} maxLength={1500} required /></label>
    <label>المحتوى المرجعي (اختياري)<textarea {...field('referenceContent')} maxLength={3000} /></label>
    <div className="admin-actions">
      <button value="published" className="admin-primary" disabled={feedback.busy}>{draft.status === 'published' ? 'حفظ التعديلات' : 'اعتماد ونشر'}</button>
      <button value="draft" disabled={feedback.busy}>حفظ كمسودة</button>
      {draft.id && draft.status !== 'archived' && <button value="archived" disabled={feedback.busy}>أرشفة</button>}
    </div>
    <Feedback state={feedback} />
    </form>
  </>;
}

function Generator({ topics, request, choose }) {
  const [drafts, setDrafts] = useState([]);
  const [feedback, run] = useMutation();
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  return <div className="admin-flow">
    <form className="admin-card admin-flow" onSubmit={(event) => {
      event.preventDefault();
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      const signal = new AbortController();
      controller.current = signal;
      run(async () => {
        try {
          const result = await request('/api/staff/generate', { ...fields, count: Number(fields.count) }, signal.signal);
          setDrafts(result.drafts);
          return 'المسودات جاهزة للمراجعة';
        } catch (error) {
          if (error.name === 'AbortError') return 'أُلغي انتظار نتيجة التوليد';
          throw error;
        }
      });
    }}>
      <div className="admin-fields">
        <label>الموضوع<select name="topicId" required>
          {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.shortTitle || topic.title}</option>)}
        </select></label>
        <label>الصعوبة<select name="difficulty" defaultValue="intermediate">
          {Object.entries(difficulties).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
        </select></label>
        <label>المفهوم<input name="concept" maxLength={150} required /></label>
        <label>عدد الأسئلة<input type="number" name="count" min="1" max="5" defaultValue="1" required /></label>
      </div>
      <div className="admin-actions">
        <button className="admin-primary" disabled={feedback.busy || !topics.length}><Sparkles size={17} /> توليد مسودات</button>
        {feedback.busy && <button type="button" onClick={() => controller.current?.abort()}>إلغاء الانتظار</button>}
      </div>
      <Feedback state={feedback} />
    </form>
    {drafts.map((draft, index) => <article className="admin-card admin-flow" key={index}>
      <h3>{draft.prompt}</h3>
      <p>{draft.concept} · {difficulties[draft.difficulty]}</p>
      <button className="admin-button" onClick={() => choose(draft, () => setDrafts((current) => current.filter((_, i) => i !== index)))}>
        مراجعة وتعديل <ArrowLeft size={17} />
      </button>
    </article>)}
  </div>;
}

export default function StaffQuestions({ request, topics, mode, onBankChanged }) {
  const [editor, setEditor] = useState(null);
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const listing = useLoad(request, '/api/staff/questions', revision);
  function saved(question) {
    setRevision((v) => v + 1);
    onBankChanged();
    editor?.consume?.();
    if (editor?.consume) setEditor({ initial: question, key: editor.key });
  }
  const choose = (initial, consume) => setEditor({ initial, consume, key: Date.now() });
  const editorContent = <div className="admin-flow">
    {editor && <button className="admin-button" onClick={() => setEditor(null)}>رجوع <ArrowLeft size={17} /></button>}
    <QuestionForm key={editor?.key || 'new'} initial={editor?.initial} topics={topics} request={request} onSaved={saved} />
  </div>;
  if (mode === 'generate') return <>
    <div hidden={Boolean(editor)}><Generator topics={topics} request={request} choose={choose} /></div>
    {editor && editorContent}
  </>;
  if (editor || mode === 'add') return editorContent;
  const rows = (listing.data?.questions || []).filter((item) => matches(search, item.prompt, item.concept) &&
    (!topic || item.topicId === topic) && (!difficulty || item.difficulty === difficulty) && (!status || item.status === status));
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  const topicName = (id) => topics.find((item) => item.id === id)?.shortTitle || id;
  return <div className="admin-card admin-flow">
    <div className="admin-toolbar">
      <input aria-label="بحث في بنك الأسئلة" placeholder="ابحث بالنص أو المفهوم" value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
      <TopicSelect filter topics={topics} value={topic} onChange={(value) => { setTopic(value); setPage(0); }} />
      <DifficultySelect filter value={difficulty} onChange={(value) => { setDifficulty(value); setPage(0); }} />
      <select aria-label="حالة النشر" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
        <option value="">كل الحالات</option>
        {Object.entries(questionStates).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
      </select>
    </div>
    <div className="admin-actions"><button className="admin-primary" onClick={() => choose(emptyQuestion)}><Plus size={18} /> إضافة سؤال</button>
      <ExportButtons filename="smartquiz-questions" title="ملخص بنك الأسئلة"
        columns={['السؤال', 'المفهوم', 'الموضوع', 'الصعوبة', 'النشر']}
        rows={rows.map((q) => [q.prompt, q.concept, topicName(q.topicId), difficulties[q.difficulty], questionStates[q.status]])} />
    </div>
    <Feedback state={listing} />
    {listing.data && (rows.length ? <>
      <Table columns={['السؤال', 'الموضوع', 'الصعوبة', 'النشر', 'الإجراءات']}>
        {rows.slice(current * pageSize, (current + 1) * pageSize).map((q) => <tr key={q.id}>
          <td><details><summary>{q.prompt}</summary><ol className="admin-options">
            {q.options.map((option, index) => <li key={index}>{option}{index === q.correctIndex ? ' ✓' : ''}</li>)}
          </ol><p>{q.referenceExplanation}</p></details></td>
          <td>{topicName(q.topicId)}</td><td>{difficulties[q.difficulty]}</td><td>{questionStates[q.status]}</td>
          <td><div className="admin-actions"><button aria-label="تعديل السؤال" type="button" onClick={() => choose(q)}><Pencil size={16} /></button>
            <button aria-label="نسخ السؤال للتعديل" type="button" onClick={() => choose({ ...q, id: undefined, status: 'draft' })}><Copy size={16} /></button></div></td>
        </tr>)}
      </Table>
      <div className="admin-actions">
        <button disabled={!current} onClick={() => setPage(current - 1)}>السابق</button>
        <span>الصفحة {current + 1} من {Math.ceil(rows.length / pageSize)}</span>
        <button disabled={(current + 1) * pageSize >= rows.length} onClick={() => setPage(current + 1)}>التالي</button>
      </div>
    </> : <p className="admin-empty">لا توجد أسئلة مطابقة للفلاتر.</p>)}
  </div>;
}
