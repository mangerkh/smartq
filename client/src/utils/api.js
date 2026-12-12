export async function requestJson(url, { body, token, signal } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    signal,
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => {
    throw new Error('تعذّر قراءة استجابة الخادم. أعد المحاولة.');
  });
  if (!res.ok) {
    const error = new Error(data.error || 'حدث خطأ في الاتصال بالخادم');
    error.status = res.status;
    throw error;
  }
  return data;
}

let studentToken;

export function setStudentToken(token) {
  studentToken = token;
}

function postJson(url, body) {
  return requestJson(url, { body, token: studentToken });
}

export const api = {
  getHealth: () => fetch('/api/health').then((r) => r.json()),
  getTopics: () => fetch('/api/topics').then((r) => r.json()),
  getBank: () => fetch('/api/bank').then((r) => r.json()),
  loginStudent: (name, number) => postJson('/api/students/login', { name, number }),
  syncStudent: (payload) => postJson('/api/students/sync', payload),
  getLeaderboard: () => requestJson('/api/students/leaderboard', { token: studentToken }),
  startDiagnostic: (topicId) => postJson('/api/quiz/diagnostic', { topicId }),
  getHint: (questionId, simulateOffline, context) =>
    postJson('/api/quiz/hint', { questionId, simulateOffline, context }),
  gradeDiagnostic: (topicId, answers, context, assessmentId) =>
    postJson('/api/quiz/grade-diagnostic', { topicId, answers, context, assessmentId }),
  answerFollowup: (payload) => postJson('/api/quiz/answer-followup', payload),
  explainAnswer: (questionId, selectedIndex, simulateOffline, context) =>
    postJson('/api/ai/explain', { questionId, selectedIndex, simulateOffline, context }),
  generateFollowupQuestion: (payload) => postJson('/api/ai/generate-followup', payload),
  tutorChat: (payload) => postJson('/api/ai/tutor-chat', payload),
  askAgent: (payload) => postJson('/api/ai/agent', payload),
  getConceptClinic: (payload) => postJson('/api/ai/concept-clinic', payload),
  getSessionReport: (payload) => postJson('/api/ai/session-report', payload)
};
