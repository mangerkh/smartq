import React, { useEffect, useRef, useState } from 'react';

export function useLoad(request, url, revision = 0) {
  const [state, setState] = useState({ busy: true });
  useEffect(() => {
    const controller = new AbortController();
    setState({ busy: true });
    request(url, undefined, controller.signal).then((data) => {
      if (!controller.signal.aborted) setState({ data });
    }).catch((error) => {
      if (!controller.signal.aborted) setState({ error: error.message });
    });
    return () => controller.abort();
  }, [request, url, revision]);
  return state;
}

export function useMutation() {
  const [state, setState] = useState({});
  async function run(action) {
    setState({ busy: true });
    try {
      setState({ message: await action() });
    } catch (error) {
      setState({ error: error.message });
    }
  }
  return [state, run];
}

export function Feedback({ state }) {
  if (state.busy) return <div className="admin-loading" role="status">جارٍ التحميل…</div>;
  if (state.error) return <p className="admin-error" role="alert">{state.error}</p>;
  if (state.message) return <p className="admin-success" role="status">{state.message}</p>;
  return null;
}

export function dateLabel(value) {
  if (!value || Number.isNaN(Date.parse(value))) return '—';
  return new Date(value).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' });
}

export const difficulties = { beginner: 'سهل', intermediate: 'متوسط', advanced: 'صعب' };
export const questionStates = { published: 'منشور', draft: 'مسودة', archived: 'مؤرشف' };
export const ticketStates = { open: 'مفتوحة', pending: 'قيد المتابعة', closed: 'مغلقة' };
function searchable(value) {
  return String(value ?? '').normalize('NFC').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[٠-٩۰-۹]/gu, (digit) => String(digit.codePointAt(0) & 15)).trim();
}

export const matches = (search, ...fields) => fields.some((value) => searchable(value).includes(searchable(search)));

export function useConfirmation() {
  const [pending, setPending] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    if (pending && !ref.current.open) ref.current.showModal();
  }, [pending]);
  const dialog = pending && <dialog ref={ref} className="admin-confirm" aria-label="تأكيد الإجراء" onClose={(event) => {
    const confirmed = event.currentTarget.returnValue === 'confirm';
    setPending(null);
    if (confirmed) pending.action();
  }}>
    <form method="dialog" className="admin-flow">
      <h2>تأكيد الإجراء</h2>
      <p>{pending.text}</p>
      <div className="admin-actions">
        <button type="submit" value="cancel" autoFocus>إلغاء</button>
        <button type="submit" value="confirm" className="admin-danger">تأكيد</button>
      </div>
    </form>
  </dialog>;
  return [(text, action) => setPending({ text, action }), dialog];
}

export function Table({ columns, children }) {
  return <div className="admin-table"><table><thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{children}</tbody></table></div>;
}

export function download(contents, filename, type) {
  const blob = contents instanceof Blob ? contents : new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function csvCell(value) {
  const text = String(value ?? '');
  const escaped = /^[\s]*[=+\-@\t\r\n]/u.test(text) ? "'" + text : text;
  return '"' + escaped.replace(/"/g, '""') + '"';
}

function xmlText(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[<>&"']/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char]);
}

export function ExportButtons({ filename, title = filename, columns, rows }) {
  function csv() {
    download('\ufeff' + [columns, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n'), filename + '.csv', 'text/csv;charset=utf-8');
  }
  function excel() {
    const data = [columns, ...rows].map((row) => '<Row>' + row.map((value) =>
      '<Cell><Data ss:Type="' + (typeof value === 'number' ? 'Number' : 'String') + '">' + xmlText(value) + '</Data></Cell>').join('') + '</Row>').join('');
    download('<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Worksheet ss:Name="SmartQuiz" ss:RightToLeft="1"><Table>' + data + '</Table></Worksheet></Workbook>',
      filename + '.xml', 'application/vnd.ms-excel');
  }
  function pdf() {
    const frame = document.createElement('iframe');
    frame.title = 'معاينة التقرير للطباعة';
    frame.style.cssText = 'position:fixed;width:1px;height:1px;bottom:0;right:0;opacity:0';
    frame.srcdoc = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>' + xmlText(title) +
      '</title><style>@page{margin:12mm}body{font:13px Tahoma,sans-serif;color:#172033}table{width:100%;border-collapse:collapse}' +
      'td,th{border:1px solid #cbd5e1;padding:6px;text-align:start;overflow-wrap:anywhere}th{background:#edf2fa}tr{break-inside:avoid}</style>' +
      '<h1>' + xmlText(title) + '</h1><table><thead><tr>' + columns.map((column) => '<th>' + xmlText(column) + '</th>').join('') +
      '</tr></thead><tbody>' + rows.map((row) => '<tr>' + row.map((value) => '<td>' + xmlText(value) + '</td>').join('') +
        '</tr>').join('') + '</tbody></table></html>';
    frame.onload = () => {
      frame.contentWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
      frame.contentWindow.focus();
      frame.contentWindow.print();
      setTimeout(() => frame.remove(), 120000);
    };
    document.body.append(frame);
  }
  return <div className="admin-actions">
    <button type="button" disabled={!rows.length} onClick={pdf}>طباعة / PDF</button>
    <button type="button" disabled={!rows.length} onClick={excel}>Excel</button>
    <button type="button" disabled={!rows.length} onClick={csv}>CSV</button>
  </div>;
}
