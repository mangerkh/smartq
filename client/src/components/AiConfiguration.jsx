import React, { useEffect, useState } from 'react';
import { Activity, Cpu, Eye, EyeOff, KeyRound, Shield, TestTubeDiagonal } from 'lucide-react';
import { dateLabel, Feedback, Table, useConfirmation, useLoad, useMutation } from './StaffUi';

const root = '/api/staff/ai';
const operations = { generation: 'توليد', test: 'اختبار اتصال', models: 'جلب النماذج' };

function KeyForm({ request, current, onSaved, onCancel }) {
  const [name, setName] = useState(current?.name || '');
  const [key, setKey] = useState('');
  const [model, setModel] = useState('');
  const [visible, setVisible] = useState(false);
  const [primary, setPrimary] = useState(false);
  const [models, setModels] = useState([]);
  const [feedback, run] = useMutation();
  const fields = { id: current?.id, name, key, model, makePrimary: primary };
  return <form id="ai-key-editor" className="admin-card admin-flow" onSubmit={(e) => {
    e.preventDefault();
    run(async () => {
      const result = await request(root + '/keys', fields);
      setKey('');
      setVisible(false);
      onSaved(result);
    });
  }}>
    <h3>{current ? 'استبدال مفتاح ' + current.name : 'إضافة مفتاح Gemini'}</h3>
    <div className="admin-fields">
      <label>اسم المفتاح<input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} /></label>
      <label>مفتاح API
        <span className="ai-secret-input">
          <input value={key} onChange={(e) => setKey(e.target.value)} type={visible ? 'text' : 'password'}
            required minLength={16} maxLength={512} autoComplete="off" spellCheck={false} dir="ltr" />
          <button type="button" className="admin-button" aria-label={visible ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
            onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        </span>
      </label>
      <label>النموذج للاختبار<input value={model} onChange={(e) => setModel(e.target.value)} dir="ltr"
        list="ai-key-models" placeholder="النموذج المهيّأ حالياً" /></label>
      <datalist id="ai-key-models">{models.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</datalist>
      <label className="ai-check"><input type="checkbox" checked={primary} onChange={(e) => setPrimary(e.target.checked)} /> تعيينه مفتاحاً أساسياً عند الحفظ</label>
    </div>
    <div className="admin-actions">
      <button type="button" disabled={!key.trim() || feedback.busy} onClick={() => run(async () => {
        const result = await request(root + '/models', { key });
        setModels(result.models);
        return result.models.length ? 'تم جلب النماذج التي تدعم التوليد' : 'لا توجد نماذج Gemini للتوليد بهذا المفتاح';
      })}>جلب نماذج المفتاح</button>
      <button type="button" disabled={!key.trim() || feedback.busy} onClick={() => run(async () => {
        const result = await request(root + '/test', { key, model });
        return 'نجح اختبار المفتاح والنموذج ' + result.model;
      })}><TestTubeDiagonal size={17} /> اختبار قبل الحفظ</button>
      <button className="admin-primary" disabled={feedback.busy}>{current ? 'اختبار واستبدال' : 'اختبار وحفظ'}</button>
      <button type="button" onClick={onCancel}>إلغاء</button>
    </div>
    <Feedback state={feedback} />
  </form>;
}

function KeyTable({ keys, activeId, onEdit, onAction, busy }) {
  if (!keys.length) return <p className="admin-empty">لا توجد مفاتيح في هذا القسم.</p>;
  return <Table columns={['المفتاح', 'الحالة', 'آخر نموذج مختبَر', 'تاريخ الإضافة', 'آخر استخدام', 'الإجراءات']}>
    {keys.map((key) => <tr key={key.id}>
      <td>{key.name}<br /><bdi>{key.masked}</bdi></td>
      <td>{key.id === activeId ? 'أساسي' : key.enabled ? 'احتياطي متاح' : 'معطّل'}</td>
      <td><bdi>{key.validatedModel || '—'}</bdi></td><td>{dateLabel(key.createdAt)}</td><td>{dateLabel(key.lastUsedAt)}</td>
      <td><div className="admin-actions">
        {key.id !== activeId && key.enabled && <button disabled={busy} onClick={() => onAction(key, 'activate')}>تعيين كأساسي</button>}
        {!key.environment && <>
          <button disabled={busy} onClick={() => onEdit(key)}>استبدال</button>
          <button disabled={busy} onClick={() => onAction(key, key.enabled ? 'disable' : 'enable')}>{key.enabled ? 'تعطيل' : 'تفعيل'}</button>
          <button disabled={busy} onClick={() => onAction(key, 'delete')}>حذف</button>
        </>}
      </div></td>
    </tr>)}
  </Table>;
}

export default function AiConfiguration({ request }) {
  const listing = useLoad(request, root);
  const [settings, setSettings] = useState(null);
  const [editing, setEditing] = useState(null);
  const [models, setModels] = useState([]);
  const [model, setModel] = useState('');
  const [feedback, run] = useMutation();
  const [confirm, confirmation] = useConfirmation();

  useEffect(() => {
    if (listing.data) {
      setSettings(listing.data);
      setModel(listing.data.model);
    }
  }, [listing.data]);

  if (!settings) return <Feedback state={listing} />;

  const active = settings.keys.filter((key) => key.id === settings.activeId);
  const reserves = settings.keys.filter((key) => key.id !== settings.activeId);
  async function refresh() { setSettings(await request(root)); }
  function action(key, operation) {
    const perform = () => run(async () => {
      try {
        const result = await request(root + '/keys/' + encodeURIComponent(key.id), {
          action: operation, ...(operation === 'activate' && model && model !== settings.model ? { model } : {})
        });
        setSettings(result);
        setModel(result.model);
        setModels([]);
        return 'حُدّثت إعدادات المفتاح';
      } catch (error) {
        await refresh().catch(() => {});
        throw error;
      }
    });
    if (operation === 'delete' || operation === 'disable') {
      const note = key.id === settings.activeId ? ' سيعود الاتصال إلى إعداد بيئة الخادم إذا كان متاحاً.' : '';
      confirm((operation === 'delete' ? 'حذف مفتاح ' : 'تعطيل مفتاح ') + key.name + '؟' + note, perform);
    } else perform();
  }
  return <div className="admin-flow ai-center">
    {confirmation}
    <div className="ai-toast"><Feedback state={feedback} /></div>
    <section className="admin-card admin-flow">
      <h2><Activity size={20} /> حالة خدمة الذكاء الاصطناعي</h2>
      <div className="ai-connection" data-state={settings.connected === true ? 'online' : settings.connected === false ? 'offline' : 'unknown'}>
        <span aria-hidden="true" /> {settings.connected === true ? 'متصل' : settings.connected === false ? 'تعذّر الاتصال' :
          settings.configured ? 'بانتظار اختبار الاتصال' : 'لا يوجد مفتاح مهيّأ'}
      </div>
      <dl className="admin-meta">
        <div><dt>النموذج المهيّأ</dt><dd><bdi>{settings.model}</bdi></dd></div>
        <div><dt>النموذج في آخر اختبار أو طلب نشط</dt><dd><bdi>{settings.activeModel || '—'}</bdi></dd></div>
        <div><dt>المفتاح النشط</dt><dd>{settings.activeKey ? <>{settings.activeKey.name} <bdi>{settings.activeKey.masked}</bdi></> : '—'}</dd></div>
        <div><dt>آخر اتصال ناجح</dt><dd>{dateLabel(settings.lastSuccessAt)}</dd></div>
        <div><dt>آخر اتصال فاشل</dt><dd>{dateLabel(settings.lastFailureAt)}</dd></div>
      </dl>
      <div className="admin-actions">
        <button className="admin-primary" disabled={feedback.busy || !settings.configured} onClick={() => run(async () => {
          try { const result = await request(root + '/test', {}); return 'نجح الاتصال عبر ' + result.model; }
          finally { await refresh().catch(() => {}); }
        })}><TestTubeDiagonal size={17} /> اختبار الاتصال</button>
        <button disabled={feedback.busy} onClick={() => run(refresh)}>تحديث المراقبة</button>
      </div>
    </section>
    <section className="admin-card admin-flow">
      <h2><KeyRound size={20} /> إدارة مفاتيح API</h2>
      <KeyTable keys={active} activeId={settings.activeId} onEdit={setEditing} onAction={action} busy={feedback.busy} />
      <button className="admin-button" onClick={() => setEditing({})}>إضافة مفتاح</button>
      {editing && <KeyForm key={editing.id || 'new'} request={request} current={editing.id ? editing : null}
        onCancel={() => { setEditing(null); refresh().catch(() => {}); }}
        onSaved={(result) => {
          setSettings(result);
          setModel(result.model);
          setModels([]);
          setEditing(null);
          run(() => 'حُفظ المفتاح بعد اختباره');
        }} />}
    </section>
    <section className="admin-card admin-flow">
      <h2><Cpu size={20} /> إدارة النماذج</h2>
      <div className="admin-fields">
        <label>النماذج المتاحة<select value={models.some((item) => item.id === model) ? model : ''}
          onChange={(e) => { if (e.target.value) setModel(e.target.value); }}>
          <option value="">اختر بعد جلب القائمة</option>
          {models.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.id})</option>)}
        </select></label>
        <label>اسم النموذج<input value={model} onChange={(e) => setModel(e.target.value)} dir="ltr" /></label>
      </div>
      <div className="admin-actions">
        <button disabled={feedback.busy || !settings.configured} onClick={() => run(async () => {
          try {
            const result = await request(root + '/models', {});
            setModels(result.models);
            return result.models.length ? 'تم جلب النماذج التي تدعم التوليد' : 'لا توجد نماذج Gemini للتوليد بهذا المفتاح';
          } finally { await refresh().catch(() => {}); }
        })}>جلب نماذج المفتاح النشط</button>
        <button disabled={feedback.busy || !settings.configured || !model.trim()} onClick={() => run(async () => {
          try { await request(root + '/test', { model }); return 'نجح اختبار النموذج'; }
          finally { await refresh().catch(() => {}); }
        })}>اختبار النموذج</button>
        <button disabled={feedback.busy || !settings.configured || !model.trim()} className="admin-primary" onClick={() => run(async () => {
          try {
            const result = await request(root + '/model', { model });
            setSettings(result);
            setModel(result.model);
            return 'اعتُمد النموذج للطلبات التالية';
          } finally { await refresh().catch(() => {}); }
        })}>اختبار واعتماد النموذج</button>
      </div>
    </section>
    <section className="admin-card admin-flow">
      <h2><Activity size={20} /> مراقبة الاستهلاك</h2>
      <div className="admin-metrics">
        {[
          ['طلبات ناجحة', settings.usage.success], ['طلبات فاشلة', settings.usage.failed],
          ['متوسط زمن الاستجابة', settings.usage.averageMs === null ? '—' : settings.usage.averageMs + ' مللي ثانية'],
          ['التوكنات المبلّغ عنها', settings.usage.tokens ?? '—'], ['أخطاء الحصة', settings.usage.quota],
          ['أخطاء معدل الطلبات', settings.usage.rateLimit]
        ].map(([label, value]) => <article className="admin-card admin-metric" key={label}><p>{label}</p><strong>{value}</strong></article>)}
      </div>
      <p>تشمل العدادات طلبات Gemini الفعلية، بما فيها الاختبار وجلب النماذج وإعادة المحاولة.</p>
    </section>
    <section className="admin-card admin-flow">
      <h2><Shield size={20} /> المفاتيح الاحتياطية</h2>
      <KeyTable keys={reserves} activeId={settings.activeId} onEdit={setEditing} onAction={action} busy={feedback.busy} />
      {editing?.id && reserves.some((key) => key.id === editing.id) && <a href="#ai-key-editor">انتقل إلى نموذج الاستبدال</a>}
    </section>
    <section className="admin-card admin-flow">
      <h2>سجل الأخطاء والعمليات</h2>
      {settings.errors.length ? <Table columns={['التاريخ', 'العملية', 'النموذج', 'الخطأ']}>
        {settings.errors.map((entry, index) => <tr key={index}><td>{dateLabel(entry.date)}</td><td>{operations[entry.operation]}</td>
          <td><bdi>{entry.model || '—'}</bdi></td><td>{entry.message} {entry.status && <bdi>({entry.status})</bdi>}</td></tr>)}
      </Table> : <p className="admin-empty">لا توجد أخطاء مسجّلة.</p>}
      {settings.audit.length ? <Table columns={['التاريخ', 'إجراء المطوّر']}>
        {settings.audit.map((entry, index) => <tr key={index}><td>{dateLabel(entry.date)}</td><td>{entry.action}</td></tr>)}
      </Table> : <p className="admin-empty">لا توجد تغييرات إدارية مسجّلة.</p>}
    </section>
  </div>;
}
