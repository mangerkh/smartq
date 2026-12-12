import React, { useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Loader2,
  Compass,
  X,
  WifiOff,
  BrainCircuit
} from 'lucide-react';
import { api } from '../utils/api';
import { playTone } from '../utils/soundAndSpeech';

const FEATURED_CONCEPTS = [
  { topicId: 'hardware-architecture', concept: 'وحدة الحساب والمنطق (ALU)', questionId: 'hw-b1' },
  { topicId: 'hardware-architecture', concept: 'الذاكرة المتطايرة (RAM)', questionId: 'hw-b3' },
  { topicId: 'hardware-architecture', concept: 'التدرج الهرمي للذاكرة (Cache vs RAM vs SSD)', questionId: 'hw-i1' },
  { topicId: 'hardware-architecture', concept: 'دورة الآلة (Fetch-Decode-Execute Cycle)', questionId: 'hw-a1' },
  { topicId: 'binary-data-logic', concept: 'البت والبايت (Bit & Byte)', questionId: 'bin-b1' },
  { topicId: 'binary-data-logic', concept: 'تحويل عشري إلى ثنائي', questionId: 'bin-i1' },
  { topicId: 'binary-data-logic', concept: 'بوابة XOR المنطقية', questionId: 'bin-i3' },
  { topicId: 'binary-data-logic', concept: 'التحويل من ثنائي إلى ست عشري', questionId: 'bin-a1' },
  { topicId: 'os-networks-software', concept: 'تعريف نظام التشغيل (Operating System)', questionId: 'os-b1' },
  { topicId: 'os-networks-software', concept: 'نظام أسماء النطاقات (DNS)', questionId: 'os-i2' },
  { topicId: 'os-networks-software', concept: 'الفرق بين المبدل (Switch) والموجه (Router)', questionId: 'os-i4' },
  { topicId: 'os-networks-software', concept: 'نموذج العميل والخادم (Client-Server)', questionId: 'os-a4' }
];

export default function ConceptMasteryMap({
  conceptStatus = {},
  context,
  simulateOffline,
  soundEnabled,
  isMobileLayout,
  onConceptMastered
}) {
  const [clinicData, setClinicData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedOpt, setSelectedOpt] = useState(null);

  const openClinic = async (item) => {
    playTone('click', soundEnabled);
    setLoading(true);
    setSelectedOpt(null);
    setClinicData({ concept: item.concept, loading: true });
    try {
      const res = await api.getConceptClinic({
        concept: item.concept,
        questionId: item.questionId,
        simulateOffline,
        context
      });
      setClinicData(res);
    } catch {
      setClinicData(null);
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerDrill = (idx) => {
    if (selectedOpt !== null || !clinicData) return;
    setSelectedOpt(idx);
    const ok = idx === clinicData.correctIndex;
    playTone(ok ? 'levelup' : 'wrong', soundEnabled);
    if (ok) {
      onConceptMastered(clinicData.concept);
    }
  };

  const masteredCount = FEATURED_CONCEPTS.filter(
    (c) => conceptStatus[c.concept] === 'mastered'
  ).length;

  return (
    <section className="glass-panel rounded-3xl p-4 sm:p-6 space-y-4 border border-violet-400/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-500/30 border border-violet-400/40 flex items-center justify-center">
            <BrainCircuit className="w-5 h-5 text-cyan-300" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black">
              خريطة المفاهيم التكيفية وعيادة الإتقان الذكية
            </h3>
            <p className="text-[11px] opacity-75">
              اضغط على أي مفهوم لفتح درس تشبيهي مصغّر + تمرين فوري يحوّل المفهوم إلى «متقن»
            </p>
          </div>
        </div>

        <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
          متقن: {masteredCount} / {FEATURED_CONCEPTS.length}
        </span>
      </div>

      {/* Interactive Concept Nodes */}
      <div
        className={`grid gap-2 ${
          isMobileLayout ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
        }`}
      >
        {FEATURED_CONCEPTS.map((item) => {
          const status = conceptStatus[item.concept];
          const isMastered = status === 'mastered';
          const needsSupport = status === 'needs-support';

          return (
            <button
              key={item.questionId}
              onClick={() => openClinic(item)}
              className={`text-right rounded-2xl p-3 border transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                isMastered
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                  : needsSupport
                  ? 'bg-rose-500/15 border-rose-400/55 text-rose-100 animate-pulse'
                  : 'bg-white/5 border-white/10 hover:border-cyan-400/50 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span>
                  {isMastered ? '🟢 متقن' : needsSupport ? '🔴 يحتاج دعماً' : '⚪ استكشف'}
                </span>
                <Sparkles className="w-3 h-3 text-cyan-300 opacity-75" />
              </div>
              <div className="text-xs font-extrabold leading-snug">{item.concept}</div>
            </button>
          );
        })}
      </div>

      {/* Clinic Interactive Drawer/Card */}
      {clinicData && (
        <div className="rounded-3xl bg-[#090f28] border-2 border-cyan-400/50 p-4 sm:p-5 space-y-3 text-slate-100 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-cyan-300" />
              <span className="font-black text-sm text-cyan-300">
                عيادة المفهوم: {clinicData.analogyTitle || clinicData.concept}
              </span>
            </div>
            <button
              onClick={() => setClinicData(null)}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-rose-500/25 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 text-xs py-4 text-cyan-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري تجهيز التشبيه البصري والتمرين التفاعلي...</span>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-[11px] font-bold">
                {clinicData.source === 'gemini' ? (
                  <span className="text-cyan-300">✨ شرح تشبيهي مخصص بـ Gemini</span>
                ) : (
                  <span className="text-amber-300 inline-flex items-center gap-1">
                    <WifiOff className="w-3 h-3" /> وضع المرجع المحلي
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm leading-relaxed bg-white/5 rounded-2xl p-3 border border-white/10">
                {clinicData.visualLesson}
              </p>

              <div className="space-y-2">
                <div className="text-xs font-black text-amber-300">
                  🎯 تحدي الإتقان السريع (+15 XP): {clinicData.drillPrompt}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(clinicData.options || []).map((opt, idx) => {
                    const isCorrect = idx === clinicData.correctIndex;
                    const isPicked = selectedOpt === idx;
                    return (
                      <button
                        key={idx}
                        disabled={selectedOpt !== null}
                        onClick={() => handleAnswerDrill(idx)}
                        className={`text-right text-xs p-3 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                          selectedOpt === null
                            ? 'bg-white/5 border-white/15 hover:border-cyan-400'
                            : isCorrect
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                            : isPicked
                            ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                            : 'bg-white/5 border-white/10 opacity-50'
                        }`}
                      >
                        <span>{opt}</span>
                        {selectedOpt !== null && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                        )}
                        {selectedOpt !== null && isPicked && !isCorrect && (
                          <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {selectedOpt !== null && (
                  <div className="text-xs rounded-xl bg-cyan-500/15 border border-cyan-400/35 p-2.5 text-cyan-100">
                    {clinicData.drillFeedback}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
