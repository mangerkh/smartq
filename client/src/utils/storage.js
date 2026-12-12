const STORAGE_KEY = 'smartquiz_ai_cs_v3';

export const DEFAULT_STATE = {
  studentName: '',
  studentNumber: '',
  studentRegistered: false,
  xp: 0,
  streak: 0,
  bestStreak: 0,
  sessionsCompleted: 0,
  topicMastery: {},
  conceptStatus: {}, // { [concept]: 'mastered' | 'needs-support' }
  achievements: [],
  weakCards: [],
  activeSession: null,
  aiAuditLog: [],
  agentMessages: [
    {
      role: 'assistant',
      source: 'system',
      text: 'أهلاً بك! أنا SmartAgent، وكيلك الذكي لمقرر «مقدمة في الحاسوب». أقرأ سياق تعلّمك الحالي وأساعدك في فهم أي سؤال أو تحويل عددي خطوة بخطوة!'
    }
  ],
  preferences: {
    theme: 'dark',
    soundEnabled: true,
    simulateOffline: false,
    mobilePreview: false,
    mobilityContext: 'campus'
  }
};

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_STATE,
      ...parsed,
      preferences: {
        ...DEFAULT_STATE.preferences,
        ...(parsed.preferences || {})
      }
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveState(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

export function getCyberRank(xp = 0) {
  if (xp >= 450) return { title: 'خبير حوسبة ذكي', badge: '👑', color: 'from-amber-400 to-rose-500' };
  if (xp >= 250) return { title: 'مهندس أنظمة', badge: '⚡', color: 'from-cyan-400 to-purple-500' };
  if (xp >= 100) return { title: 'مبرمج صاعد', badge: '💻', color: 'from-emerald-400 to-cyan-500' };
  return { title: 'مستكشف حاسوب', badge: '🚀', color: 'from-indigo-400 to-fuchsia-500' };
}
