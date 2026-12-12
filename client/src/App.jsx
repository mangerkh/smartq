import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { api, requestJson, setStudentToken } from './utils/api';
import { DEFAULT_STATE, loadState, saveState } from './utils/storage';
import { detectDeviceType, getTimePeriodLabel } from './utils/contextDetector';
import { playTone, stopSpeaking } from './utils/soundAndSpeech';
import TopBar from './components/TopBar';
import HeroLanding from './components/HeroLanding';
import DiagnosticQuiz from './components/DiagnosticQuiz';
import DiagnosticSummary from './components/DiagnosticSummary';
import AdaptiveFollowup from './components/AdaptiveFollowup';
import FinalReport from './components/FinalReport';
import FlashcardSprint from './components/FlashcardSprint';
import AcademicInspectorModal from './components/AcademicInspectorModal';
import FloatingAgentBubble from './components/FloatingAgentBubble';
import AgentStudioPage from './components/AgentStudioPage';

import LoginPortal from './components/LoginPortal';
import { StudentSupport } from './components/AccessPortal';
import { studentNameKey } from '../../shared/studentIdentity.mjs';
import './platform.css';

const StaffPortal = lazy(() => import('./components/StaffPortal'));
const MAX_FOLLOWUPS = 4;

export default function App() {
  const [access, setAccess] = useState(null);
  const [appState, setAppState] = useState(() => loadState());
  const [topics, setTopics] = useState([]);
  const [bankData, setBankData] = useState(null);
  const [studyCards, setStudyCards] = useState([]);
  const [view, setView] = useState('landing');
  const [viewHistory, setViewHistory] = useState([]);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [loadingBanner, setLoadingBanner] = useState('');
  const [quizError, setQuizError] = useState('');
  const [submittingDiag, setSubmittingDiag] = useState(false);

  // Live Context-Aware Mobile Telemetry
  const [batteryLevel, setBatteryLevel] = useState(null);
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [deviceType, setDeviceType] = useState(() => detectDeviceType(false));

  // Active Quiz Session state
  const [session, setSession] = useState({
    topicId: null,
    topicTitle: '',
    diagnosticQuestions: [],
    diagnosticAnswers: {},
    diagnosticResult: null,
    currentFollowup: null,
    followupStep: 1,
    followupResults: [],
    usedIds: [],
    trajectory: [],
    lastRule: '',
    lastContextTrigger: ''
  });

  // Navigation stack helper (Item 6: Back goes to previous page!)
  const navigateTo = (nextView) => {
    if (nextView === view) return;
    stopSpeaking();
    setViewHistory((prev) => [...prev, view]);
    setView(nextView);
    if (typeof window !== 'undefined' && window.history?.pushState) {
      window.history.pushState({ view: nextView }, '');
    }
  };

  const goBack = () => {
    stopSpeaking();
    setViewHistory((prev) => {
      if (prev.length === 0) {
        setView('landing');
        return prev;
      }
      const previous = prev[prev.length - 1];
      setView(previous);
      return prev.slice(0, -1);
    });
  };

  // Handle browser/phone hardware back button cleanly
  useEffect(() => {
    const onPopState = () => {
      setViewHistory((prev) => {
        if (prev.length === 0) {
          setView('landing');
          return prev;
        }
        const previous = prev[prev.length - 1];
        setView(previous);
        return prev.slice(0, -1);
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync theme to <html> and persist state
  useEffect(() => {
    const root = document.documentElement;
    if (appState.preferences.theme === 'crystal') {
      root.classList.add('theme-crystal');
    } else {
      root.classList.remove('theme-crystal');
    }
    saveState(appState);
  }, [appState]);

  // Listen to real browser network, viewport, and battery context
  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    const onResize = () =>
      setDeviceType(detectDeviceType(appState.preferences.mobilePreview));

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('resize', onResize);

    if (navigator.getBattery) {
      navigator
        .getBattery()
        .then((bat) => {
          setBatteryLevel(Math.round(bat.level * 100));
          bat.addEventListener('levelchange', () => {
            setBatteryLevel(Math.round(bat.level * 100));
          });
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('resize', onResize);
    };
  }, [appState.preferences.mobilePreview]);

  // Initial API load
  useEffect(() => {
    api
      .getTopics()
      .then((d) => setTopics(d.topics || []))
      .catch(() => {});
    api
      .getBank()
      .then((d) => setBankData(d))
      .catch(() => {});
  }, []);

  // Persist active quiz session into localStorage
  useEffect(() => {
    if (view === 'diagnostic' || view === 'summary' || view === 'followup') {
      setAppState((prev) => ({
        ...prev,
        activeSession: { view, session }
      }));
    }
  }, [view, session]);

  const effectiveOffline =
    appState.preferences.simulateOffline || !browserOnline;

  const isMobileLayout =
    appState.preferences.mobilePreview || deviceType === 'mobile';

  const currentContext = useMemo(
    () => ({
      mobility: appState.preferences.mobilityContext || 'campus',
      deviceType: isMobileLayout ? 'mobile' : 'desktop',
      batteryLevel,
      offline: effectiveOffline
    }),
    [
      appState.preferences.mobilityContext,
      isMobileLayout,
      batteryLevel,
      effectiveOffline
    ]
  );

  const telemetry = useMemo(
    () => ({
      timeLabel: getTimePeriodLabel(),
      deviceType: isMobileLayout ? 'mobile' : 'desktop',
      batteryLevel,
      offline: effectiveOffline
    }),
    [isMobileLayout, batteryLevel, effectiveOffline]
  );

  const updatePref = (key, val) => {
    setAppState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, [key]: val }
    }));
  };

  // Sync student state with lightweight backend JSON database
  const syncDbProgress = (nextState) => {
    if (!access?.token) return;
    api
      .syncStudent({
        xp: nextState.xp,
        streak: nextState.streak,
        bestStreak: nextState.bestStreak,
        topicMastery: nextState.topicMastery,
        conceptStatus: nextState.conceptStatus,
        lastContext: nextState.preferences?.mobilityContext
      })
      .then((res) => {
        if (res?.student?.achievements) {
          setAppState((prev) => ({
            ...prev,
            achievements: res.student.achievements
          }));
        }
      })
      .catch(() => {});
  };

  const handleStartStudentProfile = async (name, number) => {
    let result;
    try {
      result = await api.loginStudent(name, number);
    } catch (error) {
      if (!(error instanceof TypeError) || appState.studentNumber !== number ||
          studentNameKey(appState.studentName) !== studentNameKey(name)) throw error;
      setAccess({ role: 'student', name: appState.studentName });
      return;
    }
    const { token, student } = result;
    setStudentToken(token);
    setAppState((previous) => {
      const sameStudent = previous.studentNumber
        ? previous.studentNumber === student.number
        : studentNameKey(previous.studentName) === studentNameKey(student.name);
      const prior = sameStudent ? previous : { ...DEFAULT_STATE, preferences: previous.preferences };
      return {
        ...prior,
        studentName: student.name,
        studentNumber: student.number,
        studentRegistered: true,
        xp: Math.max(prior.xp, student.xp || 0),
        bestStreak: Math.max(prior.bestStreak, student.bestStreak || 0),
        sessionsCompleted: Math.max(prior.sessionsCompleted, student.sessionsCompleted || 0),
        topicMastery: { ...(student.topicMastery || {}), ...(prior.topicMastery || {}) },
        conceptStatus: { ...(student.conceptStatus || {}), ...(prior.conceptStatus || {}) },
        achievements: student.achievements || prior.achievements || []
      };
    });
    playTone('levelup', appState.preferences.soundEnabled);
    setAccess({ role: 'student', name: student.name, token });
    requestJson('/api/study/cards', { token }).then(({ cards }) => setStudyCards(cards)).catch(() => {});
  };

  const getTopicTitle = (topicId) => {
    if (topicId === 'all') return 'تحدي شامل — جميع وحدات مقدمة في الحاسوب';
    return topics.find((t) => t.id === topicId)?.shortTitle || 'مقدمة في الحاسوب';
  };

  const startTopic = async (topicId) => {
    setQuizError('');
    playTone('click', appState.preferences.soundEnabled);
    setLoadingBanner('جاري تجهيز الأسئلة التشخيصية الخمسة وفق سياقك...');
    try {
      const data = await api.startDiagnostic(topicId);
      setSession({
        topicId,
        assessmentId: data.assessmentId,
        topicTitle: getTopicTitle(topicId),
        diagnosticQuestions: data.questions || [],
        diagnosticAnswers: {},
        diagnosticResult: null,
        currentFollowup: null,
        followupStep: 1,
        followupResults: [],
        usedIds: (data.questions || []).map((q) => q.id),
        trajectory: [],
        lastRule: '',
        lastContextTrigger: ''
      });
      navigateTo('diagnostic');
    } catch (error) {
      setQuizError(error.message);
    } finally {
      setLoadingBanner('');
    }
  };

  const resumeSavedSession = () => {
    if (!appState.activeSession) return;
    playTone('click', appState.preferences.soundEnabled);
    setSession(appState.activeSession.session);
    navigateTo(appState.activeSession.view);
  };

  const handleSelectDiagAnswer = (qId, optionIdx) => {
    setSession((prev) => ({
      ...prev,
      diagnosticAnswers: { ...prev.diagnosticAnswers, [qId]: optionIdx }
    }));
  };

  const handleSubmitDiagnostic = async () => {
    setQuizError('');
    setSubmittingDiag(true);
    try {
      const answers = session.diagnosticQuestions.map((q) => ({
        questionId: q.id,
        selectedIndex: session.diagnosticAnswers[q.id]
      }));

      const res = await api.gradeDiagnostic(session.topicId, answers, currentContext, session.assessmentId);
      playTone('levelup', appState.preferences.soundEnabled);

      const earnedXp = res.score * 15;
      setAppState((prev) => {
        const nextConcepts = { ...(prev.conceptStatus || {}) };
        (res.results || []).forEach((r) => {
          nextConcepts[r.concept] = r.isCorrect ? 'mastered' : 'needs-support';
        });

        const nextState = {
          ...prev,
          xp: prev.xp + earnedXp,
          conceptStatus: nextConcepts,
          weakCards: res.weakConcepts?.length
            ? [
                ...res.weakConcepts.map((wc) => {
                  const fullRes = res.results.find((r) => r.questionId === wc.questionId);
                  return {
                    id: wc.questionId,
                    concept: wc.concept,
                    difficultyLabel: fullRes?.difficultyLabel || 'مراجعة',
                    bloom: fullRes?.bloom || 'فهم',
                    prompt: fullRes?.prompt || wc.concept,
                    answerText: fullRes?.options?.[fullRes?.correctIndex] || '',
                    referenceExplanation: wc.referenceExplanation
                  };
                }),
                ...prev.weakCards.filter(
                  (old) => !res.weakConcepts.some((wc) => wc.questionId === old.id)
                )
              ].slice(0, 18)
            : prev.weakCards
        };
        syncDbProgress(nextState);
        return nextState;
      });

      setSession((prev) => ({
        ...prev,
        diagnosticResult: res,
        currentFollowup: res.firstFollowup,
        followupStep: 1,
        followupResults: [],
        trajectory: [
          {
            step: 'تشخيص',
            difficulty: res.targetDifficulty,
            label: res.targetDifficultyLabel
          }
        ],
        lastRule: res.ruleApplied,
        lastContextTrigger: 'معايرة السياق الأولي'
      }));

      navigateTo('summary');
    } catch (error) {
      setQuizError(error.message);
    } finally {
      setSubmittingDiag(false);
    }
  };

  const handleFollowupGraded = (graded) => {
    setAppState((prev) => {
      const nextStreak = graded.isCorrect ? prev.streak + 1 : 0;
      const nextConcepts = {
        ...(prev.conceptStatus || {}),
        [graded.concept]: graded.isCorrect ? 'mastered' : 'needs-support'
      };
      const nextState = {
        ...prev,
        xp: prev.xp + (graded.isCorrect ? 25 : 8),
        streak: nextStreak,
        bestStreak: Math.max(prev.bestStreak, nextStreak),
        conceptStatus: nextConcepts,
        weakCards: !graded.isCorrect
          ? [
              {
                id: graded.questionId,
                concept: graded.concept,
                difficultyLabel: graded.difficultyLabel,
                bloom: graded.bloom,
                prompt: session.currentFollowup?.prompt || graded.concept,
                answerText: graded.correctOptionText,
                referenceExplanation: graded.referenceExplanation
              },
              ...prev.weakCards.filter((c) => c.id !== graded.questionId)
            ].slice(0, 18)
          : prev.weakCards
      };
      syncDbProgress(nextState);
      return nextState;
    });

    setSession((prev) => ({
      ...prev,
      followupResults: [...prev.followupResults, graded],
      usedIds: Array.from(new Set([...prev.usedIds, graded.questionId])),
      trajectory: [
        ...prev.trajectory,
        {
          step: `م${prev.followupStep}`,
          difficulty: graded.difficulty,
          label: graded.difficultyLabel,
          isCorrect: graded.isCorrect
        }
      ],
      lastRule: graded.adaptationReason,
      lastContextTrigger: graded.contextTrigger || ''
    }));
  };

  const handleAdvanceFollowup = (gradeData) => {
    if (!gradeData || gradeData.completed || !gradeData.nextQuestion) {
      const diagScore = session.diagnosticResult?.score || 0;
      const diagTotal = session.diagnosticResult?.total || 0;
      const fuCorrect = session.followupResults.filter((r) => r.isCorrect).length;
      const fuTotal = session.followupResults.length;
      const totalQ = diagTotal + fuTotal;
      const pct = totalQ > 0 ? Math.round(((diagScore + fuCorrect) / totalQ) * 100) : 0;

      setAppState((prev) => {
        const prevTopic = prev.topicMastery?.[session.topicId];
        const nextState = {
          ...prev,
          sessionsCompleted: prev.sessionsCompleted + 1,
          activeSession: null,
          topicMastery: {
            ...prev.topicMastery,
            [session.topicId]: {
              lastLevel: session.diagnosticResult?.diagnosedLevel || 'متوسط',
              bestPct: Math.max(prevTopic?.bestPct || 0, pct)
            }
          }
        };
        syncDbProgress(nextState);
        return nextState;
      });

      playTone('levelup', appState.preferences.soundEnabled);
      navigateTo('report');
      return;
    }

    setSession((prev) => ({
      ...prev,
      currentFollowup: gradeData.nextQuestion,
      followupStep: prev.followupStep + 1
    }));
  };

  const handleConceptMastered = (concept) => {
    setAppState((prev) => {
      const nextState = {
        ...prev,
        xp: prev.xp + 15,
        conceptStatus: {
          ...(prev.conceptStatus || {}),
          [concept]: 'mastered'
        }
      };
      syncDbProgress(nextState);
      return nextState;
    });
  };

  const addAgentMessage = (msg) => {
    setAppState((prev) => ({
      ...prev,
      agentMessages: [...(prev.agentMessages || []), msg].slice(-40)
    }));
  };

  const flashcardDeck = appState.weakCards?.length ? appState.weakCards : studyCards;

  const activeQuestionForAgent =
    view === 'followup'
      ? session.currentFollowup
      : view === 'diagnostic'
      ? session.diagnosticQuestions[0]
      : null;

  const leavePortal = () => {
    stopSpeaking();
    if (access?.token) requestJson('/api/staff/logout', { body: {}, token: access.token }).catch(() => {});
    setStudentToken(undefined);
    setStudyCards([]);
    setQuizError('');
    setViewHistory([]);
    setView('landing');
    setAccess(null);
  };

  if (!access) {
    return <LoginPortal onStudent={handleStartStudentProfile} onStaff={setAccess} />;
  }
  if (access.role !== 'student') {
    return <Suspense fallback={<main role="status" className="p-6">جارٍ تحميل لوحة التحكم…</main>}>
      <StaffPortal staff={access} topics={topics} onExit={leavePortal} onQuestionSaved={() => {
      api.getTopics().then((data) => setTopics(data.topics || [])).catch(() => {});
      api.getBank().then(setBankData).catch(() => {});
      }} />
    </Suspense>;
  }

  return (
    <div className="min-h-screen relative">
      {/* Radiant Animated Aura Background */}
      <div className="cyber-aura-bg">
        <div className="aura-orb aura-orb-1" />
        <div className="aura-orb aura-orb-2" />
        <div className="aura-orb aura-orb-3" />
      </div>
      <div className="cyber-grid" />

      {/* App Shell */}
      <div
        className={
          appState.preferences.mobilePreview
            ? 'mobile-shell-frame dark-scroll'
            : 'max-w-6xl mx-auto'
        }
      >
        <TopBar
          appState={appState}
          currentView={view}
          canGoBack={viewHistory.length > 0 || view !== 'landing'}
          isMobileLayout={isMobileLayout}
          onToggleTheme={() =>
            updatePref('theme', appState.preferences.theme === 'dark' ? 'crystal' : 'dark')
          }
          onToggleOffline={() =>
            updatePref('simulateOffline', !appState.preferences.simulateOffline)
          }
          onToggleSound={() =>
            updatePref('soundEnabled', !appState.preferences.soundEnabled)
          }
          onToggleMobilePreview={() =>
            updatePref('mobilePreview', !appState.preferences.mobilePreview)
          }
          onOpenInspector={() => setInspectorOpen(true)}
          onOpenAgentPage={() => navigateTo('agent')}
          onGoBack={goBack}
          onGoHome={() => {
            stopSpeaking();
            setViewHistory([]);
            setView('landing');
          }}
        />

        <main className="px-3 sm:px-5 pt-3 pb-24">
          {quizError && <div className="glass-panel rounded-xl p-3 mb-4" role="alert">{quizError}</div>}
          {loadingBanner && (
            <div className="glass-panel rounded-2xl p-4 mb-4 text-center text-sm font-bold text-cyan-300 animate-pulse">
              {loadingBanner}
            </div>
          )}

          {view === 'landing' && (
            <div className="portal space-y-4">
              <button className="portal-secondary rounded-xl px-4 py-2" onClick={leavePortal}>العودة لشاشة الدخول</button>
              <StudentSupport name={access.name} token={access.token} />
              <HeroLanding
              topics={topics}
              appState={appState}
              telemetry={telemetry}
              isMobileLayout={isMobileLayout}
              onChangeMobility={(mode) => {
                playTone('click', appState.preferences.soundEnabled);
                updatePref('mobilityContext', mode);
              }}
              onStartTopic={startTopic}
              onResumeSession={resumeSavedSession}
              onStartFlashcards={() => navigateTo('flashcards')}
              onOpenAgentPage={() => navigateTo('agent')}
              onOpenInspector={() => setInspectorOpen(true)}
              onConceptMastered={handleConceptMastered}
              />
            </div>
          )}

          {view === 'diagnostic' && (
            <DiagnosticQuiz
              topicTitle={session.topicTitle}
              questions={session.diagnosticQuestions}
              answers={session.diagnosticAnswers}
              context={currentContext}
              isMobileLayout={isMobileLayout}
              onSelectAnswer={handleSelectDiagAnswer}
              onSubmitDiagnostic={handleSubmitDiagnostic}
              submitting={submittingDiag}
              simulateOffline={effectiveOffline}
              soundEnabled={appState.preferences.soundEnabled}
            />
          )}

          {view === 'summary' && (
            <DiagnosticSummary
              topicTitle={session.topicTitle}
              result={session.diagnosticResult}
              onStartFollowup={() => session.currentFollowup ? navigateTo('followup') : handleAdvanceFollowup(null)}
            />
          )}

          {view === 'followup' && (
            <AdaptiveFollowup
              assessmentId={session.assessmentId}
              topicId={session.topicId}
              topicTitle={session.topicTitle}
              diagnosticResult={session.diagnosticResult}
              currentQuestion={session.currentFollowup}
              stepNumber={session.followupStep}
              maxFollowups={MAX_FOLLOWUPS}
              trajectory={session.trajectory}
              lastRule={session.lastRule}
              lastContextTrigger={session.lastContextTrigger}
              usedIds={session.usedIds}
              context={currentContext}
              telemetry={telemetry}
              isMobileLayout={isMobileLayout}
              onChangeMobility={(mode) => {
                playTone('click', appState.preferences.soundEnabled);
                updatePref('mobilityContext', mode);
              }}
              simulateOffline={effectiveOffline}
              soundEnabled={appState.preferences.soundEnabled}
              onQuestionGraded={handleFollowupGraded}
              onAdvanceNext={handleAdvanceFollowup}
              onAuditLog={(entry) =>
                setAppState((prev) => ({
                  ...prev,
                  aiAuditLog: [entry, ...(prev.aiAuditLog || [])].slice(0, 30)
                }))
              }
            />
          )}

          {view === 'report' && (
            <FinalReport
              studentName={appState.studentName}
              topicTitle={session.topicTitle}
              diagnosticResult={session.diagnosticResult}
              followupResults={session.followupResults}
              trajectory={session.trajectory}
              xp={appState.xp}
              context={currentContext}
              simulateOffline={effectiveOffline}
              onOpenFlashcards={() => navigateTo('flashcards')}
              onOpenAgentPage={() => navigateTo('agent')}
              onRestartTopic={() => startTopic(session.topicId)}
              onGoHome={() => {
                setViewHistory([]);
                setView('landing');
              }}
            />
          )}

          {view === 'flashcards' && (
            <FlashcardSprint
              cards={flashcardDeck}
              soundEnabled={appState.preferences.soundEnabled}
              onGoHome={goBack}
            />
          )}

          {view === 'agent' && (
            <AgentStudioPage
              messages={appState.agentMessages}
              onAddMessage={addAgentMessage}
              context={currentContext}
              telemetry={telemetry}
              isMobileLayout={isMobileLayout}
              onChangeMobility={(mode) => {
                playTone('click', appState.preferences.soundEnabled);
                updatePref('mobilityContext', mode);
              }}
              weakConcepts={appState.weakCards}
              diagnosedLevel={session.diagnosticResult?.diagnosedLevel}
              simulateOffline={effectiveOffline}
              soundEnabled={appState.preferences.soundEnabled}
              onGoBack={goBack}
              onStartTopic={startTopic}
            />
          )}
        </main>
      </div>

      {/* Persistent Left Floating AI Agent Bubble */}
      {view !== 'agent' && (
        <FloatingAgentBubble
          messages={appState.agentMessages}
          onAddMessage={addAgentMessage}
          activeQuestion={activeQuestionForAgent}
          weakConcepts={appState.weakCards}
          diagnosedLevel={session.diagnosticResult?.diagnosedLevel}
          context={currentContext}
          simulateOffline={effectiveOffline}
          soundEnabled={appState.preferences.soundEnabled}
          isCrystalTheme={appState.preferences.theme === 'crystal'}
          onOpenFullAgentPage={() => navigateTo('agent')}
        />
      )}

      <AcademicInspectorModal
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        bankData={bankData}
        auditLog={appState.aiAuditLog}
      />
    </div>
  );
}
