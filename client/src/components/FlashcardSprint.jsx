import React, { useState, useEffect } from 'react';
import {
  RotateCw,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Volume2,
  Timer,
  Sparkles,
  Home
} from 'lucide-react';
import { playTone, speakArabic } from '../utils/soundAndSpeech';

export default function FlashcardSprint({ cards, soundEnabled, onGoHome }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mastered, setMastered] = useState([]);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [timerActive, setTimerActive] = useState(false);

  useEffect(() => {
    if (!timerActive || secondsLeft <= 0) return;
    const t = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [timerActive, secondsLeft]);

  if (!cards || cards.length === 0) {
    return (
      <div className="glass-panel rounded-3xl p-8 text-center space-y-4">
        <p className="text-base font-bold">جاري تجهيز بطاقات المراجعة...</p>
        <button onClick={onGoHome} className="btn-radiant px-6 py-3 rounded-2xl text-sm cursor-pointer">
          العودة للرئيسية
        </button>
      </div>
    );
  }

  const card = cards[index % cards.length];
  const isMastered = mastered.includes(card.id);

  const handleFlip = () => {
    playTone('click', soundEnabled);
    setFlipped((f) => !f);
  };

  const handleMaster = () => {
    playTone('correct', soundEnabled);
    if (!isMastered) setMastered((prev) => [...prev, card.id]);
    setFlipped(false);
    setIndex((i) => (i + 1) % cards.length);
  };

  return (
    <div className="max-w-xl mx-auto space-y-4 pb-10">
      {/* Header */}
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            بطاقات التنقل السريعة (تعمل دون إنترنت)
          </div>
          <div className="text-xs opacity-75 mt-0.5">
            بطاقة {(index % cards.length) + 1} من {cards.length} • أُتقنت: {mastered.length}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (!timerActive) {
                setSecondsLeft(60);
                setTimerActive(true);
              } else {
                setTimerActive(false);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              timerActive
                ? 'bg-rose-500/20 border-rose-400 text-rose-200 animate-pulse'
                : 'bg-white/10 border-white/15'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            <span>{timerActive ? `${secondsLeft} ث` : 'تحدي 60 ثانية'}</span>
          </button>

          <button
            onClick={onGoHome}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/15 cursor-pointer"
            title="رجوع"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3D Flip Card */}
      <div className="perspective-1000">
        <div
          onClick={handleFlip}
          className={`relative w-full min-h-[300px] preserve-3d cursor-pointer ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Front */}
          <div className="backface-hidden glass-panel rounded-3xl p-6 sm:p-8 flex flex-col justify-between min-h-[300px] border-2 border-cyan-400/35">
            <div className="flex items-center justify-between text-xs">
              <span className="px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 font-bold">
                {card.concept}
              </span>
              <span className="opacity-70 inline-flex items-center gap-1">
                <RotateCw className="w-3.5 h-3.5" />
                اضغط لقلب البطاقة
              </span>
            </div>

            <div className="my-auto py-4">
              <h3 className="text-lg sm:text-xl font-black leading-relaxed text-center">
                {card.prompt}
              </h3>
            </div>

            <div className="text-center text-xs opacity-70">
              المستوى: {card.difficultyLabel || card.difficulty} • {card.bloom || 'فهم'}
            </div>
          </div>

          {/* Back */}
          <div className="backface-hidden rotate-y-180 absolute inset-0 glass-panel rounded-3xl p-6 sm:p-8 flex flex-col justify-between min-h-[300px] border-2 border-fuchsia-400/45 bg-slate-950/90">
            <div className="flex items-center justify-between text-xs">
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
                الإجابة والشرح المرجعي
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  speakArabic(`${card.answerText}. ${card.referenceExplanation}`);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
                <span>استمع</span>
              </button>
            </div>

            <div className="space-y-3 my-auto py-2">
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/35 p-3 text-sm font-black text-emerald-200 text-center">
                ✓ {card.answerText}
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-center opacity-90">
                {card.referenceExplanation}
              </p>
            </div>

            <div className="text-center text-[11px] opacity-65">اضغط مجدداً للعودة للسؤال</div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => {
            setFlipped(false);
            setIndex((i) => (i - 1 + cards.length) % cards.length);
          }}
          className="px-4 py-3 rounded-2xl glass-panel text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>السابقة</span>
        </button>

        <button
          onClick={handleMaster}
          className="btn-radiant flex-1 py-3 px-4 rounded-2xl text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>أُتقنت — البطاقة التالية</span>
        </button>

        <button
          onClick={() => {
            setFlipped(false);
            setIndex((i) => (i + 1) % cards.length);
          }}
          className="px-4 py-3 rounded-2xl glass-panel text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <span>تخطي</span>
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
