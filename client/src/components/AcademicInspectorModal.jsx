import React, { useEffect, useState } from 'react';
import {
  X,
  GraduationCap,
  Database,
  Cpu,
  ShieldCheck,
  CheckCircle2,
  ThumbsUp,
  ThumbsDown,
  Layers,
  Trophy,
  FileDown
} from 'lucide-react';
import { api } from '../utils/api';

export default function AcademicInspectorModal({
  open,
  onClose,
  bankData,
  auditLog = []
}) {
  const [tab, setTab] = useState('overview');
  const [topicFilter, setTopicFilter] = useState('all');
  const [diffFilter, setDiffFilter] = useState('all');
  const [students, setStudents] = useState([]);

  useEffect(() => {
    if (open && tab === 'students') {
      api
        .getLeaderboard()
        .then((d) => setStudents(d.students || []))
        .catch(() => {});
    }
  }, [open, tab]);

  if (!open) return null;

  const questions = bankData?.questions || [];
  const filteredQuestions = questions.filter((q) => {
    const matchTopic = topicFilter === 'all' || q.topicId === topicFilter;
    const matchDiff = diffFilter === 'all' || q.difficulty === diffFilter;
    return matchTopic && matchDiff;
  });

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6">
      <div className="agent-drawer-surface rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden text-slate-100">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-white/15 flex flex-wrap items-center justify-between gap-3 bg-[#0d1433]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-fuchsia-500 flex items-center justify-center text-slate-950">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-black text-base sm:text-lg">
                بوابة التحقق الأكاديمي وقاعدة بيانات الطلبة
              </h2>
              <p className="text-xs opacity-80">
                إعداد الطالب: محمد محسن موسى • إشراف: د.م. عبدالعزيز عصام خليل • 2026–2027م
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/api/project-pdf"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-xs font-bold hover:bg-emerald-500/30"
            >
              <FileDown className="w-4 h-4" />
              <span>دليل المشروع PDF</span>
            </a>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-rose-500/25 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 pt-3 flex flex-wrap gap-2 border-b border-white/10 pb-3 bg-[#090e26]">
          {[
            { id: 'overview', label: 'المعمارية وقواعد التكيف', icon: Cpu },
            { id: 'bank', label: `بنك الأسئلة (${questions.length})`, icon: Database },
            { id: 'students', label: 'قاعدة بيانات الطلبة', icon: Trophy },
            { id: 'audit', label: `سجل مراجعة AI (${auditLog.length})`, icon: ShieldCheck }
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                  tab === t.id
                    ? 'bg-gradient-to-r from-cyan-400 to-fuchsia-500 text-slate-950'
                    : 'bg-white/5 hover:bg-white/10 border border-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto dark-scroll space-y-5 text-xs sm:text-sm">
          {tab === 'overview' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
                <h3 className="font-black text-cyan-300 flex items-center gap-1.5">
                  <Layers className="w-4 h-4" />
                  المعمارية التقنية لمقرر «مقدمة في الحاسوب»
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center text-xs">
                  <div className="rounded-xl bg-cyan-500/15 border border-cyan-400/35 p-3">
                    <div className="font-black text-cyan-300">1. واجهة الهاتف (React)</div>
                    <p className="opacity-85 mt-1">
                      واجهة عربية متجاوبة + رصد سياق التعلم النقال + فقاعة وصفحة الوكيل الذكي.
                    </p>
                  </div>
                  <div className="rounded-xl bg-violet-500/15 border border-violet-400/35 p-3">
                    <div className="font-black text-violet-300">2. خادم التطبيق (Express)</div>
                    <p className="opacity-85 mt-1">
                      يصحح برمجياً من JSON ويحفظ ملفات الطلبة في students_db.json ويخفي مفتاح Gemini.
                    </p>
                  </div>
                  <div className="rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/35 p-3">
                    <div className="font-black text-fuchsia-300">3. Gemini + المرجع المحلي</div>
                    <p className="opacity-85 mt-1">
                      يولّد شروحات سياقية وعيادة مفاهيم مع رجوع فوري للمرجع المحلي دون إنترنت.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
                <h3 className="font-black text-amber-300">
                  عتبات تحديد المستوى وقواعد التكيف المعلنة
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  {(bankData?.adaptationRules || []).map((rule) => (
                    <div
                      key={rule.range}
                      className="rounded-xl bg-slate-950/60 border border-white/15 p-3 space-y-1"
                    >
                      <div className="font-black text-cyan-300">{rule.range}</div>
                      <div className="font-bold">المستوى: {rule.label}</div>
                      <p className="opacity-80">
                        يضبط نقطة بداية المتابعة على صعوبة «{rule.targetDifficulty === 'beginner' ? 'مبتدئ' : rule.targetDifficulty === 'intermediate' ? 'متوسط' : 'متقدم'}»، ثم يتكيف مع الأداء والزمن والسياق.
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'bank' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <select
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  className="rounded-xl bg-slate-900 border border-white/20 px-3 py-2 text-xs"
                >
                  <option value="all">جميع الموضوعات (3)</option>
                  {(bankData?.topics || []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.shortTitle}
                    </option>
                  ))}
                </select>

                <select
                  value={diffFilter}
                  onChange={(e) => setDiffFilter(e.target.value)}
                  className="rounded-xl bg-slate-900 border border-white/20 px-3 py-2 text-xs"
                >
                  <option value="all">كل المستويات</option>
                  <option value="beginner">مبتدئ</option>
                  <option value="intermediate">متوسط</option>
                  <option value="advanced">متقدم</option>
                </select>
              </div>

              <div className="space-y-2.5">
                {filteredQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="rounded-2xl bg-white/5 border border-white/10 p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-cyan-300">
                        #{idx + 1} • {q.concept}
                      </span>
                      <div className="flex gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-white/10">{q.difficultyLabel}</span>
                        <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300">
                          {q.bloom}
                        </span>
                      </div>
                    </div>
                    <p className="font-bold">{q.prompt}</p>
                    <div className="text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      {Number.isInteger(q.correctIndex) && <span>الإجابة المعتمدة: {q.options[q.correctIndex]}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'students' && (
            <div className="space-y-3">
              <p className="text-xs opacity-80">
                السجل المحفوظ في قاعدة بيانات الطلبة المحلية (<code className="text-cyan-300">students_db.json</code>):
              </p>
              {students.length === 0 ? (
                <div className="rounded-2xl bg-white/5 border border-white/10 p-6 text-center text-xs opacity-75">
                  لم يُسجّل أي طالب بعد. أدخل اسمك في الصفحة الرئيسية واضغط «ابدأ» لحفظ ملفك وإنجازاتك هنا.
                </div>
              ) : (
                <div className="space-y-2">
                  {students.map((st, idx) => (
                    <div
                      key={st.id}
                      className="rounded-2xl bg-white/5 border border-white/15 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-cyan-400 to-fuchsia-500 text-slate-950 font-black flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-black text-sm text-cyan-200">{st.name}</div>
                          <div className="text-[11px] opacity-75">
                            الجلسات: {st.sessionsCompleted || 0} • أفضل سلسلة: {st.bestStreak || 0} 🔥
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {(st.achievements || []).map((a) => (
                          <span key={a.id} className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 text-[10px] font-bold">
                            {a.icon} {a.title}
                          </span>
                        ))}
                        <span className="px-3 py-1 rounded-xl bg-cyan-500/20 border border-cyan-400/40 font-black text-cyan-200">
                          {st.xp || 0} XP
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'audit' && (
            <div className="space-y-3">
              <p className="text-xs opacity-80">
                سجل مراجعة الأسئلة المولّدة بالذكاء الاصطناعي (اعتماد المخرجات الدقيقة أو رفض غير الدقيقة):
              </p>

              {auditLog.length === 0 ? (
                <div className="rounded-2xl bg-white/5 border border-white/10 p-6 text-center text-xs opacity-75">
                  لم تُسجّل مراجعات لأسئلة مولّدة بعد.
                </div>
              ) : (
                auditLog.map((entry, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-white/5 border border-white/10 p-3.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-cyan-300">
                        {entry.concept} ({entry.model})
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold ${
                          entry.decision === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {entry.decision === 'approved' ? (
                          <>
                            <ThumbsUp className="w-3 h-3" /> معتمد
                          </>
                        ) : (
                          <>
                            <ThumbsDown className="w-3 h-3" /> مرفوض لعدم الدقة
                          </>
                        )}
                      </span>
                    </div>
                    <p className="opacity-90">{entry.prompt}</p>
                    <div className="text-[10px] opacity-60">الوقت: {entry.timestamp}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
