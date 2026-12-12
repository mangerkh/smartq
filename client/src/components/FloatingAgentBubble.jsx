import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  X,
  Send,
  Sparkles,
  Maximize2,
  Volume2,
  Loader2,
  Compass
} from 'lucide-react';
import { api } from '../utils/api';
import { playTone, speakArabic } from '../utils/soundAndSpeech';
import { MOBILITY_MODES } from '../utils/contextDetector';

export default function FloatingAgentBubble({
  messages,
  onAddMessage,
  activeQuestion,
  weakConcepts,
  diagnosedLevel,
  context,
  simulateOffline,
  soundEnabled,
  isCrystalTheme,
  onOpenFullAgentPage
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  const modeInfo =
    MOBILITY_MODES.find((m) => m.id === context.mobility) || MOBILITY_MODES[1];

  const quickChips = activeQuestion
    ? [
        'أعطني تلميحاً ذكياً دون كشف الإجابة',
        'اشرح لي مصطلحات هذا السؤال',
        'كيف أستبعد الخيارات الخاطئة؟'
      ]
    : [
        'ما الفرق بين RAM و ROM باختصار؟',
        'كيف أحوّل العدد العشري 25 إلى ثنائي؟',
        'لخّص مهام نظام التشغيل في 3 نقاط'
      ];

  const sendMessage = async (textOverride) => {
    const clean = (textOverride || input).trim();
    if (!clean || loading) return;

    playTone('click', soundEnabled);
    setInput('');
    onAddMessage({ role: 'user', text: clean });
    setLoading(true);

    try {
      const res = await api.askAgent({
        message: clean,
        mode: 'tutor',
        context,
        activeQuestion,
        weakConcepts,
        diagnosedLevel,
        history: messages,
        simulateOffline
      });
      onAddMessage({
        role: 'assistant',
        source: res.source,
        model: res.model,
        text: res.reply
      });
    } catch {
      onAddMessage({
        role: 'assistant',
        source: 'error',
        text: 'تعذر الوصول للوكيل الآن؛ تأكد من تشغيل الخادم أو فعّل الوضع المرجعي.'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="no-print fixed bottom-4 left-4 z-50 flex flex-col items-start gap-3">
      {/* Solid High-Contrast Chat Drawer on the Left */}
      {open && (
        <div className="agent-drawer-surface rounded-3xl w-[350px] sm:w-[400px] max-w-[92vw] h-[510px] max-h-[76vh] flex flex-col overflow-hidden">
          {/* Header */}
          <div
            className={`p-3.5 border-b flex items-center justify-between gap-2 ${
              isCrystalTheme
                ? 'bg-indigo-50 border-indigo-200 text-slate-900'
                : 'bg-[#0e1638] border-cyan-400/25 text-white'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-fuchsia-500 flex items-center justify-center text-slate-950 shadow-md">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <div className="font-black text-sm flex items-center gap-1.5">
                  <span>SmartAgent الذكي</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                </div>
                <div className="text-[11px] opacity-85 flex items-center gap-1">
                  <Compass className="w-3 h-3 text-cyan-400" />
                  <span>{modeInfo.emoji} {modeInfo.label}</span>
                  {activeQuestion && (
                    <span className="font-bold text-amber-400">• يرى السؤال الحالي</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  setOpen(false);
                  onOpenFullAgentPage();
                }}
                className="p-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-300 transition-colors cursor-pointer"
                title="فتح صفحة الوكيل الذكي الكاملة"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 transition-colors cursor-pointer"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages with high-contrast solid bubbles */}
          <div className="flex-1 overflow-y-auto dark-scroll p-3.5 space-y-3 text-[13px]">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-start' : 'items-end'
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-line font-medium ${
                    m.role === 'user'
                      ? isCrystalTheme
                        ? 'bg-indigo-600 text-white'
                        : 'bg-[#0e3456] text-cyan-50 border border-cyan-400/50'
                      : isCrystalTheme
                      ? 'bg-slate-100 text-slate-900 border border-slate-300'
                      : 'bg-[#121a3d] text-slate-100 border border-indigo-400/30 shadow-md'
                  }`}
                >
                  {m.text}
                  {m.role === 'assistant' && idx > 0 && (
                    <div className="flex items-center justify-between gap-2 mt-2 pt-1.5 border-t border-white/15 text-[11px] opacity-85">
                      <span>
                        {m.source === 'gemini' ? '✨ Gemini الذكي' : '📡 المرجع المحلي'}
                      </span>
                      <button
                        onClick={() => speakArabic(m.text)}
                        className="inline-flex items-center gap-1 text-cyan-300 hover:underline cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        استمع
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-cyan-300 py-1">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>يفكر الوكيل حسب سياقك...</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick Context Chips */}
          <div
            className={`px-3 py-2 border-t flex gap-1.5 overflow-x-auto dark-scroll ${
              isCrystalTheme ? 'bg-slate-50 border-slate-200' : 'bg-[#0b112c] border-white/10'
            }`}
          >
            {quickChips.map((chip) => (
              <button
                key={chip}
                onClick={() => sendMessage(chip)}
                disabled={loading}
                className={`shrink-0 text-[11px] font-bold px-3 py-1.5 rounded-full border cursor-pointer ${
                  isCrystalTheme
                    ? 'bg-indigo-100 border-indigo-300 text-indigo-900 hover:bg-indigo-200'
                    : 'bg-[#16224e] border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30'
                }`}
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <div
            className={`p-3 border-t flex gap-2 ${
              isCrystalTheme ? 'bg-white border-slate-200' : 'bg-[#060a1c] border-white/15'
            }`}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
              placeholder="اكتب سؤالك للوكيل الذكي..."
              className={`flex-1 rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none ${
                isCrystalTheme
                  ? 'bg-slate-100 border-slate-300 text-slate-900 focus:border-indigo-500'
                  : 'bg-[#111838] border-cyan-400/30 text-white placeholder-slate-400 focus:border-cyan-300'
              }`}
            />
            <button
              onClick={() => sendMessage()}
              disabled={loading || !input.trim()}
              className="btn-radiant px-4 py-2.5 rounded-xl flex items-center justify-center disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Glowing Left Floating Bubble Button */}
      <button
        onClick={() => {
          playTone('click', soundEnabled);
          setOpen((v) => !v);
        }}
        aria-label="فتح فقاعة الوكيل الذكي"
        className="group relative flex items-center gap-2.5 pl-4 pr-3 py-3 rounded-full btn-radiant shadow-2xl shadow-cyan-500/40 cursor-pointer"
      >
        <span className="absolute -inset-1 rounded-full bg-gradient-to-r from-cyan-400 to-fuchsia-500 opacity-40 blur-md group-hover:opacity-75 transition-opacity pointer-events-none" />
        <div className="relative flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-slate-950/90 flex items-center justify-center text-cyan-300">
            {open ? <X className="w-4 h-4" /> : <Bot className="w-5 h-5" />}
          </div>
          <div className="text-right leading-tight">
            <div className="text-xs font-black flex items-center gap-1">
              <span>الوكيل الذكي</span>
              <Sparkles className="w-3 h-3" />
            </div>
            <div className="text-[10px] font-bold opacity-85">
              {activeQuestion ? 'مساعدة في السؤال' : 'اسألني الآن'}
            </div>
          </div>
        </div>
      </button>
    </div>
  );
}
