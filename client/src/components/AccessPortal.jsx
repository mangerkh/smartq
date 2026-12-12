import React, { useState } from 'react';
import { Ticket } from 'lucide-react';
import { requestJson } from '../utils/api';

export function StudentSupport({ name, token }) {
  const [open, setOpen] = useState(false);
  const [tickets, setTickets] = useState([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({});
  const storageKey = 'smartquiz_ticket_receipts_' + name.toLowerCase();

  async function run(action) {
    setBusy(true);
    setFeedback({});
    try {
      setFeedback({ message: await action() });
    } catch (error) {
      setFeedback({ error: error.message });
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    const ids = JSON.parse(localStorage.getItem(storageKey) || '[]');
    const data = await requestJson('/api/support/status', { body: { ids }, token });
    setTickets(data.tickets);
  }

  return (
    <section className="portal glass-panel rounded-2xl p-5 space-y-4">
      <button className="portal-secondary rounded-xl px-4 py-2 font-bold" aria-expanded={open} onClick={() => {
        setOpen(!open);
        if (!open && token) run(refresh);
      }}><Ticket className="inline" size={18} /> اسأل المدرّس</button>
      {open && !token && <p role="status">اتصل بالخادم لعرض التذاكر وإرسال سؤال.</p>}
      {open && token && <>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const body = Object.fromEntries(new FormData(form));
          run(async () => {
            await requestJson('/api/support/tickets', { body, token });
            form.reset();
            await refresh();
            return 'أُرسلت التذكرة';
          });
        }}>
          <label className="block">الموضوع<input name="subject" maxLength={150} required /></label>
          <label className="block">بريدك للرد (اختياري)<input name="email" type="email" maxLength={254} /></label>
          <label className="block">سؤالك<textarea name="message" maxLength={3000} required /></label>
          <button className="btn-radiant rounded-xl px-4 py-2 font-bold" disabled={busy}>إرسال تذكرة</button>
        </form>
        <button className="portal-secondary rounded-xl px-4 py-2 font-bold" disabled={busy} onClick={() => run(refresh)}>تحديث الردود</button>
        <p role={feedback.error ? 'alert' : 'status'}>{busy ? 'جارٍ التنفيذ…' : feedback.error || feedback.message}</p>
        {tickets.map((ticket) => <article className="portal-item whitespace-pre-wrap break-words" key={ticket.id}>
          <h3 className="font-bold">{ticket.subject || 'سؤال للمدرّس'}</h3>
          <p>{ticket.message}</p>
          <p>{ticket.reply || 'بانتظار رد المدرّس'}</p>
        </article>)}
      </>}
    </section>
  );
}
