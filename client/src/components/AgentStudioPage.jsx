import React, { useState } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  Volume2,
  Loader2,
  Cpu,
  Binary,
  BrainCircuit,
  ArrowRight,
  ArrowLeft,
  Zap
} from 'lucide-react';
import { api } from '../utils/api';
import { playTone, speakArabic } from '../utils/soundAndSpeech';
import ContextRadarBar from './ContextRadarBar';

const AGENT_MODES = [
  {
    id: 'tutor',
    title: 'المعلّم التفاعلي',
    desc: 'يشرح المفاهيم ويوجهك للحل',
    icon: Bot
  },
  {
    id: 'analyzer',
    title: 'محلل الأخطاء',
    desc: 'يحلل نقاط ضعفك بدقة',
    icon: BrainCircuit
  },
  {
    id: 'lab',
    title: 'مرشد المختبر',
    desc: 'يشرح الثنائي والبوابات',
    icon: Cpu
  }
];

export default function AgentStudioPage({
  messages,
  onAddMessage,
  context,
  telemetry,
  isMobileLayout,
  onChangeMobility,
  weakConcepts,
  diagnosedLevel,
  simulateOffline,
  soundEnabled,
  onGoBack,
  onStartTopic
}) {
  const [agentMode, setAgentMode] = useState('tutor');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Interactive 8-bit Binary & Logic Playground state
  const [bits, setBits] = useState([0, 0, 0, 1, 1, 0, 0, 1]); // 25
  const [gateA, setGateA] = useState(1);
  const [gateB, setGateB] = useState(0);
  const [selectedGate, setSelectedGate] = useState('XOR');

  const decimalVal = bits.reduce((acc, b, idx) => acc + b * Math.pow(2, 7 - idx), 0);
  const binaryStr = bits.join('');
  const hexStr = decimalVal.toString(16).toUpperCase().padStart(2, '0');

  const gateOutput = (() => {
    if (selectedGate === 'AND') return gateA & gateB;
    if (selectedGate === 'OR') return gateA | gateB;
    if (selectedGate === 'XOR') return gateA ^ gateB;
    if (selectedGate === 'NAND') return (gateA & gateB) ^ 1;
    return 0;
  })();

  const toggleBit = (idx) => {
    playTone('click', soundEnabled);
    setBits((prev) => prev.map((v, i) => (i === idx ? (v === 1 ? 0 : 1) : v)));
  };

  const handleDecimalInput = (val) => {
    const num = Math.max(0, Math.min(255, Number(val) || 0));
    const bin = num.toString(2).padStart(8, '0').split('').map(Number);
    setBits(bin);
  };

  const handleSend = async (textOverride, modeOverride) => {
    const clean = (textOverride || input).trim();
    if (!clean || loading) return;
    playTone('click', soundEnabled);
    setInput('');
    onAddMessage({ role: 'user', text: clean });
    setLoading(true);

    try {
      const res = await api.askAgent({
        message: clean,
        mode: modeOverride || agentMode,
        context,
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
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 pb-16">
      <ContextRadarBar
        activeMobility={context.mobility}
        onChangeMobility={onChangeMobility}
        telemetry={telemetry}
        compact
      />

      {/* Page Header */}
      <div className="glass-panel rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 via-blue-500 to-fuchsia-500 flex items-center justify-center text-slate-950 shadow-lg shrink-0">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-2xl font-black text-radiant">
              استوديو الوكيل الذكي ومختبر الحاسوب
            </h1>
            <p className="text-xs opacity-80">
              وكيل ذكي واعٍ بالسياق لمقرر مقدمة في الحاسوب + مختبر التحويل الثنائي والبوابات
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onStartTopic('binary-data-logic')}
            className="btn-radiant px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>اختبر نفسك</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onGoBack}
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5 text-cyan-300" />
            <span>رجوع</span>
          </button>
        </div>
      </div>

      {/* Responsive Split Grid: Forces 1 column in Mobile Preview! */}
      <div className={`grid gap-4 ${isMobileLayout ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}>
        {/* Agent Chat Workspace */}
        <div
          className={`${
            isMobileLayout ? '' : 'lg:col-span-7'
          } agent-drawer-surface rounded-3xl p-4 flex flex-col ${
            isMobileLayout ? 'h-[470px]' : 'h-[570px]'
          }`}
        >
          {/* Mode Switcher */}
          <div className="grid grid-cols-3 gap-1.5 pb-3 border-b border-white/15">
            {AGENT_MODES.map((m) => {
              const Icon = m.icon;
              const active = agentMode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setAgentMode(m.id)}
                  className={`rounded-2xl p-2 text-right border transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-cyan-500/25 to-fuchsia-500/25 border-cyan-300 shadow-md'
                      : 'bg-white/5 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-1 font-black text-[11px] sm:text-xs">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-cyan-300' : 'opacity-70'}`} />
                    <span className="truncate">{m.title}</span>
                  </div>
                  {!isMobileLayout && (
                    <p className="text-[10px] opacity-75 mt-0.5 hidden sm:block">{m.desc}</p>
                  )}
                </button>
              );
            })}
          </div>

          {/* High-Contrast Chat Feed */}
          <div className="flex-1 overflow-y-auto dark-scroll py-3 space-y-3 text-xs sm:text-sm">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === 'user' ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-[#0e3456] text-cyan-50 border border-cyan-400/45'
                      : 'bg-[#121a3d] text-slate-100 border border-indigo-400/30'
                  }`}
                >
                  {m.text}
                  {m.role === 'assistant' && idx > 0 && (
                    <div className="flex items-center justify-between gap-2 mt-2 pt-1.5 border-t border-white/15 text-[10px] opacity-85">
                      <span>
                        {m.source === 'gemini' ? `✨ Gemini (${m.model})` : '📡 المرجع المحلي'}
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
              <div className="flex items-center gap-2 text-xs text-cyan-300">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>الوكيل يصيغ الرد المناسب لسياقك...</span>
              </div>
            )}
          </div>

          {/* Starter Prompts */}
          <div className="flex gap-1.5 py-2 border-t border-white/10 overflow-x-auto dark-scroll">
            {[
              'اشرح لي دورة جلب وتنفيذ التعليمة',
              'حلل نقاط ضعفي واقترح تمريناً',
              'قارن بين Switch و Router',
              'أعطني تحدياً في البوابات المنطقية'
            ].map((p) => (
              <button
                key={p}
                onClick={() => handleSend(p)}
                disabled={loading}
                className="shrink-0 text-[11px] font-bold px-3 py-1 rounded-full bg-[#16224e] hover:bg-cyan-500/30 border border-cyan-400/35 text-cyan-100 cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <div className="flex gap-2 pt-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="اسأل الوكيل الذكي في مقدمة في الحاسوب..."
              className="flex-1 min-w-0 rounded-2xl bg-[#111838] border border-cyan-400/30 text-white placeholder-slate-400 focus:border-cyan-300 focus:outline-none px-3.5 py-2.5 text-xs sm:text-sm"
            />
            <button
              onClick={() => handleSend()}
              disabled={loading || !input.trim()}
              className="btn-radiant px-4 py-2.5 rounded-2xl flex items-center gap-1 text-xs shrink-0 cursor-pointer disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
              {!isMobileLayout && <span>إرسال</span>}
            </button>
          </div>
        </div>

        {/* Interactive Binary & Logic Playground */}
        <div className={`${isMobileLayout ? '' : 'lg:col-span-5'} space-y-4`}>
          <div className="glass-panel rounded-3xl p-4 sm:p-5 space-y-4 border border-fuchsia-400/35">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Binary className="w-5 h-5 text-fuchsia-300 shrink-0" />
                <div>
                  <h3 className="text-sm font-black">مختبر التحويل العددي (8-Bit)</h3>
                  <p className="text-[11px] opacity-75">اضغط البتات أو أدخل رقماً (0–255)</p>
                </div>
              </div>
              <input
                type="number"
                min="0"
                max="255"
                value={decimalVal}
                onChange={(e) => handleDecimalInput(e.target.value)}
                className="w-16 text-center font-mono-tech font-bold rounded-xl bg-white/10 border border-cyan-400/40 py-1.5 text-sm shrink-0"
              />
            </div>

            {/* 8 Interactive LED Bits (4x2 on narrow mobile, 8x1 on desktop -> Zero squeezing!) */}
            <div
              dir="ltr"
              className={`grid gap-1.5 ${isMobileLayout ? 'grid-cols-4' : 'grid-cols-4 sm:grid-cols-8'}`}
            >
              {bits.map((b, idx) => (
                <button
                  key={idx}
                  onClick={() => toggleBit(idx)}
                  className={`rounded-xl py-2 flex flex-col items-center justify-center border transition-all cursor-pointer ${
                    b === 1
                      ? 'bg-gradient-to-b from-cyan-400 to-blue-500 text-slate-950 border-white shadow-md font-black'
                      : 'bg-white/5 border-white/15 opacity-80 hover:opacity-100'
                  }`}
                >
                  <span className="font-mono-tech text-sm leading-none">{b}</span>
                  <span className="text-[9px] opacity-80 mt-1">{Math.pow(2, 7 - idx)}</span>
                </button>
              ))}
            </div>

            {/* Output Summary Boxes (Zero overlap!) */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/5 border border-white/10 p-2 overflow-hidden">
                <div className="opacity-70 text-[10px]">العشري</div>
                <div className="font-mono-tech font-black text-cyan-300 text-sm sm:text-base mt-0.5">
                  {decimalVal}
                </div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-2 overflow-hidden">
                <div className="opacity-70 text-[10px]">الثنائي</div>
                <div dir="ltr" className="font-mono-tech font-black text-fuchsia-300 text-[11px] sm:text-xs mt-1 tracking-tight">
                  {binaryStr}
                </div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-2 overflow-hidden">
                <div className="opacity-70 text-[10px]">الست عشري</div>
                <div className="font-mono-tech font-black text-amber-300 text-sm sm:text-base mt-0.5">
                  0x{hexStr}
                </div>
              </div>
            </div>

            <button
              onClick={() =>
                handleSend(
                  `اشرح لي خطوة بخطوة كيف تحول العدد العشري ${decimalVal} إلى الثنائي ${binaryStr} والست عشري ${hexStr}؟`,
                  'lab'
                )
              }
              disabled={loading}
              className="w-full py-2.5 px-3 rounded-xl bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/45 text-xs font-extrabold text-fuchsia-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>اطلب من الوكيل شرح هذا التحويل</span>
            </button>
          </div>

          {/* Interactive Logic Gate Simulator */}
          <div className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3 border border-amber-400/35">
            <h3 className="text-sm font-black flex items-center gap-2">
              <Cpu className="w-4 h-4 text-amber-300" />
              محاكي البوابات المنطقية الفوري
            </h3>

            <div className="flex flex-wrap gap-1.5">
              {['AND', 'OR', 'XOR', 'NAND'].map((g) => (
                <button
                  key={g}
                  onClick={() => setSelectedGate(g)}
                  className={`px-3 py-1.5 rounded-xl font-mono-tech text-xs font-bold border cursor-pointer ${
                    selectedGate === g
                      ? 'bg-amber-400 text-slate-950 border-white'
                      : 'bg-white/5 border-white/15'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <div dir="ltr" className="flex items-center justify-between gap-2 rounded-2xl bg-slate-950/60 border border-white/10 p-3">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setGateA((v) => (v ? 0 : 1))}
                  className={`w-11 h-11 rounded-xl font-mono-tech font-black text-xs border cursor-pointer ${
                    gateA ? 'bg-cyan-400 text-slate-950 border-white' : 'bg-white/10 border-white/20'
                  }`}
                >
                  A={gateA}
                </button>
                <button
                  onClick={() => setGateB((v) => (v ? 0 : 1))}
                  className={`w-11 h-11 rounded-xl font-mono-tech font-black text-xs border cursor-pointer ${
                    gateB ? 'bg-cyan-400 text-slate-950 border-white' : 'bg-white/10 border-white/20'
                  }`}
                >
                  B={gateB}
                </button>
              </div>

              <div className="font-mono-tech text-[11px] font-bold px-2.5 py-1 rounded-lg bg-violet-500/25 border border-violet-400/40 text-violet-200">
                {selectedGate}
              </div>

              <div
                className={`px-2.5 h-11 rounded-xl font-mono-tech font-black text-xs flex items-center justify-center border ${
                  gateOutput
                    ? 'bg-emerald-400 text-slate-950 border-white shadow-md'
                    : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                }`}
              >
                OUT={gateOutput}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
