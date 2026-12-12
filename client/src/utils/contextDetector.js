export const MOBILITY_MODES = [
  {
    id: 'commuting',
    label: 'أثناء التنقل',
    emoji: '🚌',
    badge: 'جلسة خاطفة',
    effect: 'شروحات موجزة بسطرين + تهيئة للقراءة الصوتية + تخفيف الحمل المعرفي عند الخطأ',
    gradient: 'from-cyan-400 to-teal-400'
  },
  {
    id: 'campus',
    label: 'الحرم الجامعي',
    emoji: '🏛️',
    badge: 'مراجعة متوازنة',
    effect: 'تدرج متوازن بين المحاضرات + أمثلة جامعية تطبيقية + تكيّف قياسي',
    gradient: 'from-blue-400 to-indigo-500'
  },
  {
    id: 'deep-study',
    label: 'تركيز عميق',
    emoji: '🌙',
    badge: 'دراسة معمّقة',
    effect: 'تحليلات تفصيلية + مقارنات معمارية ومنطقية + تعميق التفسير العلمي',
    gradient: 'from-violet-400 to-fuchsia-500'
  },
  {
    id: 'exam-crunch',
    label: 'وضع الامتحان',
    emoji: '⚡',
    badge: 'أقصى جاهزية',
    effect: 'ترقية أسرع عند الإجابات السريعة + كشف فخاخ الأسئلة + تركيز على نقاط الضعف',
    gradient: 'from-amber-400 to-rose-500'
  }
];

export function getTimePeriodLabel() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'الفترة الصباحية';
  if (hour >= 12 && hour < 17) return 'فترة الظهيرة الجامعية';
  if (hour >= 17 && hour < 22) return 'الفترة المسائية';
  return 'المراجعة الليلية المتأخرة';
}

export function detectDeviceType(mobilePreview = false) {
  if (mobilePreview) return 'mobile';
  if (typeof window === 'undefined') return 'desktop';
  return window.innerWidth < 768 ? 'mobile' : 'desktop';
}
