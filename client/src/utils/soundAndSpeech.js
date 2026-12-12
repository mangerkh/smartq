// Procedural Web Audio API effects + Arabic Web Speech API readout for mobile commuters

let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTone(type = 'click', enabled = true) {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const playNote = (freq, start, dur, gainVal = 0.08, wave = 'sine') => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(gainVal, now + start);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur);
  };

  if (type === 'correct') {
    playNote(523.25, 0, 0.14, 0.08, 'triangle');
    playNote(659.25, 0.08, 0.16, 0.09, 'triangle');
    playNote(783.99, 0.16, 0.24, 0.09, 'triangle');
  } else if (type === 'wrong') {
    playNote(260, 0, 0.15, 0.07, 'sawtooth');
    playNote(210, 0.1, 0.22, 0.06, 'sine');
  } else if (type === 'levelup') {
    playNote(523.25, 0, 0.12, 0.08, 'triangle');
    playNote(659.25, 0.08, 0.12, 0.08, 'triangle');
    playNote(783.99, 0.16, 0.12, 0.08, 'triangle');
    playNote(1046.5, 0.24, 0.35, 0.1, 'sine');
  } else {
    playNote(640, 0, 0.05, 0.03, 'sine');
  }
}

export function speakArabic(text, onStateChange) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  window.speechSynthesis.cancel();
  if (!text) return false;

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ar-SA';
  utterance.rate = 0.98;
  utterance.pitch = 1.02;

  const voices = window.speechSynthesis.getVoices();
  const arVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ar'));
  if (arVoice) utterance.voice = arVoice;

  utterance.onstart = () => onStateChange?.(true);
  utterance.onend = () => onStateChange?.(false);
  utterance.onerror = () => onStateChange?.(false);

  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
