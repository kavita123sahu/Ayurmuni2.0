import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { safeGoBack } from '../../navigation/navigationUtils';
import { showSuccessToast } from '../../config/Key';
import { QUESTIONNAIRE_SETUP, QuestionnaireMode } from './configs';
import {
  buildPrakritiAnswers,
  buildPrakritiSteps,
  buildPrakritiTypeStep,
  KNOW_PRAKRITI_STEP,
  loadQuestionnaire,
} from './loadQuestionnaire';
import {
  submitKnowPrakriti,
  submitPrakritiType,
  submitQuestionnaire,
} from './questionnaireApi';
import { QuestionStep } from './types';
import {
  findBasicQuestions,
  formatMedicalAnswers,
  getStepKey,
  isAnswerEmpty,
  isBasicInfoStep,
  isChoiceSelected,
  normalizeApiQuestion,
  toggleAnswer,
} from './utils';
import { PRAKRITI_QUEST_DRAFT_KEY } from './questProgress';
import { Utils } from '../../common/Utils';
import { promoteToFullUser, resolveAccessLikeProfile } from '../../services/guestAuth';
import { XP_PER_LEVEL, STREAK_BONUS } from './PrakritiQuestTheme';
import { bumpGlobalRefresh } from '../../utils/forceRefresh';
import { store } from '../../store/store';
import { fetchCustomerData } from '../../store/slices/homeSlice';

export const useQuestionnaireFlow = (
  navigation: any,
  mode: QuestionnaireMode,
  options?: { allowBack?: boolean },
) => {
  const isPrakriti = mode === 'prakriti';
  const allowBack = options?.allowBack !== false;
  const setup = QUESTIONNAIRE_SETUP[mode];

  const [rawQuestions, setRawQuestions] = useState<any[]>([]);
  const [steps, setSteps] = useState<QuestionStep[]>([]);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [streak, setStreak] = useState(0);
  const [questionCount, setQuestionCount] = useState(0);
  const [hasSavedProgress, setHasSavedProgress] = useState(false);
  const [basicInfoPrompted, setBasicInfoPrompted] = useState(false);

  const cachedPrakritiQuestions = useRef<any[]>([]);
  const isSelectingKnowPrakriti = useRef(false);
  const pendingAdvanceRef = useRef(false);
  const prevStepRef = useRef(0);
  const finishedRef = useRef(false);
  const freshStartRef = useRef(false);

  const basics = useMemo(
    () => findBasicQuestions(rawQuestions),
    [rawQuestions],
  );

  const currentStep = steps[step];
  const progress = steps.length ? ((step + 1) / steps.length) * 100 : 0;
  const isLastStep = step === steps.length - 1;
  const basicInfoStep = !isPrakriti && isBasicInfoStep(currentStep, basics);

  const isDisabled = useMemo(
    () =>
      isAnswerEmpty(answers, currentStep, isPrakriti ? undefined : basics),
    [answers, basics, currentStep, isPrakriti],
  );

  const applyLoadResult = useCallback((result: Awaited<ReturnType<typeof loadQuestionnaire>>) => {
    cachedPrakritiQuestions.current = result.cachedPrakritiQuestions;
    setRawQuestions(result.rawQuestions);
    setAnswers(result.answers);
    setSteps(result.steps);
    setLoadError(result.error);
  }, []);

  const fetchData = useCallback(
    async (resetStep = false) => {
      setLoading(true);
      setLoadError('');

      const result = await loadQuestionnaire(mode);
      const questions = result.cachedPrakritiQuestions || [];
      setQuestionCount(questions.length);
      if (isPrakriti) {
        cachedPrakritiQuestions.current = questions;
      }

      if (isPrakriti && questions.length) {
        const draft = await Utils.getData(PRAKRITI_QUEST_DRAFT_KEY);
        const draftAnswers =
          draft && typeof draft.answers === 'object' && draft.answers
            ? draft.answers
            : {};
        const merged = {
          ...buildPrakritiAnswers(questions),
          ...draftAnswers,
        };
        const questionSteps = questions.map(normalizeApiQuestion);
        const savedCount = questionSteps.filter(
          item => !isAnswerEmpty(merged, item),
        ).length;

        const unfinished =
          savedCount > 0 && savedCount < questionSteps.length;
        if (unfinished) {
          const resumeAt = questionSteps.findIndex(item =>
            isAnswerEmpty(merged, item),
          );
          setRawQuestions(questions);
          setAnswers(merged);
          setSteps(questionSteps);
          setLoadError(result.error);
          setStep(resumeAt === -1 ? 0 : resumeAt);
          setHasSavedProgress(true);
          setLoading(false);
          return;
        }
      }

      applyLoadResult(result);
      setHasSavedProgress(false);

      if (resetStep) {
        setStep(0);
      }

      setLoading(false);
    },
    [applyLoadResult, mode],
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleKnowPrakriti = useCallback(
    async (value: string) => {
      if (isSelectingKnowPrakriti.current) {
        return;
      }

      isSelectingKnowPrakriti.current = true;
      setAnswers(prev => ({ ...prev, knowPrakriti: value }));
      setSubmitting(true);

      try {
        if (value === 'Yes') {
          const response: any = await submitKnowPrakriti(true);
          const options = response?.data?.prakriti_result_options ?? [];

          if (options.length) {
            setSteps([KNOW_PRAKRITI_STEP, buildPrakritiTypeStep(options)]);
            setStep(1);
            return;
          }
          // No type options — continue into full questionnaire instead of staying stuck
          showSuccessToast(
            'Continuing with Prakriti questions',
            'success',
          );
        }

        const questions = cachedPrakritiQuestions.current;
        if (!questions.length) {
          showSuccessToast('No Prakriti questions found', 'error');
          return;
        }

        const seeded = freshStartRef.current
          ? {}
          : buildPrakritiAnswers(questions);
        freshStartRef.current = false;
        setAnswers(prev => ({
          ...prev,
          ...seeded,
        }));
        setSteps(buildPrakritiSteps(questions));
        setStep(1);
      } catch {
        showSuccessToast('Something went wrong', 'error');
      } finally {
        setSubmitting(false);
        isSelectingKnowPrakriti.current = false;
      }
    },
    [],
  );

  const handleSelect = useCallback(
    (choice: any) => {
      if (submitting) {
        return;
      }

      if (isPrakriti && currentStep?.key === 'knowPrakriti') {
        handleKnowPrakriti(String(choice?.value ?? choice?.index));
        return;
      }

      const key = getStepKey(currentStep);
      const isMulti = currentStep?.answer_type === 'multi_choice';
      setAnswers(prev => toggleAnswer(prev, key, choice?.index, isMulti));

      // Gamified: auto-advance after a single choice (prakriti + medical)
      if (
        !isMulti &&
        currentStep?.key !== 'knowPrakriti' &&
        currentStep?.answer_type !== 'text'
      ) {
        pendingAdvanceRef.current = true;
      }
    },
    [currentStep, handleKnowPrakriti, isPrakriti, submitting],
  );

  const submitAnswers = useCallback(async () => {
    if (isPrakriti && answers.knowPrakriti === 'Yes') {
      if (!answers.prakritiType) {
        showSuccessToast('Please select your prakriti', 'error');
        return false;
      }

      const response: any = await submitPrakritiType(answers.prakritiType);
      return !!response?.success;
    }

    const experienceType = isPrakriti ? 'prakriti' : 'medical_history';
    const payload = isPrakriti
      ? answers
      : formatMedicalAnswers(answers, basics.height?.id);

    const response: any = await submitQuestionnaire(experienceType, payload);
    return !!response?.success;
  }, [answers, basics.height?.id, isPrakriti]);

  const handleNext = useCallback(async () => {
    if (isDisabled || submitting) {
      if (!pendingAdvanceRef.current) {
        if (basicInfoStep) {
          setBasicInfoPrompted(true);
          showSuccessToast(
            'Please enter both height and weight before continuing',
            'error',
          );
        } else {
          showSuccessToast(
            isPrakriti ? 'Please select an option' : 'Please complete this step',
            'error',
          );
        }
      }
      return;
    }

    if (isPrakriti && currentStep?.key === 'knowPrakriti') {
      return;
    }

    if (!isLastStep) {
      setStep(prev => prev + 1);
      return;
    }

    setSubmitting(true);
    try {
      const success = await submitAnswers();
      if (!success) {
        showSuccessToast('Submission failed', 'error');
        return;
      }

      // Customer profile + prakriti complete → upgrade guest → full user
      if (isPrakriti) {
        finishedRef.current = true;
        await Utils.removeData(PRAKRITI_QUEST_DRAFT_KEY);
        await promoteToFullUser();
        await resolveAccessLikeProfile();
      }

      // Force home / prakriti / profile screens to drop stale progress + analysis
      bumpGlobalRefresh();
      try {
        await store.dispatch(fetchCustomerData(true));
        // Refresh local user cache so Profile header updates immediately
        await resolveAccessLikeProfile();
      } catch {
        // non-blocking
      }

      // finishParams already carries fromAssessment (prakriti) or fromMedical (vikriti)
      navigation.replace(setup.finishRoute, {
        ...(setup.finishParams || {}),
        refreshedAt: Date.now(),
      });
    } catch {
      showSuccessToast('Something went wrong', 'error');
    } finally {
      setSubmitting(false);
    }
  }, [
    basicInfoStep,
    currentStep?.key,
    isDisabled,
    isLastStep,
    isPrakriti,
    navigation,
    setup.finishParams,
    setup.finishRoute,
    submitAnswers,
    submitting,
  ]);

  // After single-choice select, advance once answers flush (avoids stale isDisabled)
  useEffect(() => {
    if (!pendingAdvanceRef.current) return;
    if (isDisabled || submitting) return;
    // Don't auto-advance basic info / text steps
    if (basicInfoStep || currentStep?.answer_type === 'text') {
      pendingAdvanceRef.current = false;
      return;
    }
    const t = setTimeout(() => {
      handleNext();
      pendingAdvanceRef.current = false;
    }, 280);
    return () => clearTimeout(t);
  }, [
    answers,
    basicInfoStep,
    currentStep?.answer_type,
    handleNext,
    isDisabled,
    submitting,
  ]);

  useEffect(() => {
    if (finishedRef.current || !isPrakriti || loading || !steps.length) return;
    const questionSteps = steps.filter(
      item => item.key !== 'knowPrakriti' && item.key !== 'prakritiType',
    );
    if (!questionSteps.length) return;
    const savedCount = questionSteps.filter(
      item => !isAnswerEmpty(answers, item),
    ).length;
    if (!savedCount) return;
    void Utils.storeData(PRAKRITI_QUEST_DRAFT_KEY, { answers });
  }, [answers, isPrakriti, loading, steps]);

  // Streak HUD: climbing levels builds a combo; going back resets
  useEffect(() => {
    if (step > prevStepRef.current) {
      setStreak(s => s + 1);
    } else if (step < prevStepRef.current) {
      setStreak(0);
    }
    prevStepRef.current = step;
  }, [step]);

  const xp = useMemo(() => {
    const answered = Math.max(0, step);
    return answered * XP_PER_LEVEL + Math.max(0, streak - 1) * STREAK_BONUS;
  }, [step, streak]);

  const handleBack = useCallback(() => {
    pendingAdvanceRef.current = false;
    if (step === 0) {
      safeGoBack(navigation);
      return;
    }
    setStep(prev => prev - 1);
  }, [navigation, step]);

  const handleSkip = useCallback(() => {
    if (basicInfoStep) {
      setBasicInfoPrompted(true);
      showSuccessToast(
        'Please enter both height and weight before continuing',
        'error',
      );
      return;
    }
    if (step >= steps.length - 1) {
      return;
    }
    setStep(prev => prev + 1);
  }, [basicInfoStep, step, steps.length]);

  const retryLoad = useCallback(() => {
    setAnswers({});
    fetchData(true);
  }, [fetchData]);

  const restartQuest = useCallback(async () => {
    finishedRef.current = true;
    freshStartRef.current = true;
    await Utils.removeData(PRAKRITI_QUEST_DRAFT_KEY);
    setHasSavedProgress(false);
    setAnswers({});
    setSteps([KNOW_PRAKRITI_STEP]);
    setStep(0);
    setStreak(0);
    finishedRef.current = false;
  }, []);

  const handleBasicInfoChange = useCallback((key: string, value: any) => {
    setAnswers(prev => ({ ...prev, [key]: value }));
  }, []);

  const handleTextChange = useCallback(
    (text: string) => {
      const key = getStepKey(currentStep);
      setAnswers(prev => ({ ...prev, [key]: text }));
    },
    [currentStep],
  );

  const isSelected = useCallback(
    (item: any) => isChoiceSelected(answers, currentStep, item?.index),
    [answers, currentStep],
  );

  // Vikriti: height and weight cannot be skipped. Other questions still can.
  const showSkip = !basicInfoStep && step < steps.length - 1;

  return {
    loading,
    submitting,
    loadError,
    step,
    steps,
    currentStep,
    progress,
    answers,
    rawQuestions: isPrakriti ? undefined : rawQuestions,
    basicInfoStep,
    basicInfoPrompted,
    isDisabled,
    showSkip,
    isLastStep,
    streak,
    xp,
    questionCount,
    hasSavedProgress,
    mode,
    handleSelect,
    handleNext,
    handleBack,
    handleSkip,
    retryLoad,
    restartQuest,
    handleBasicInfoChange: isPrakriti ? undefined : handleBasicInfoChange,
    handleTextChange: isPrakriti ? undefined : handleTextChange,
    isSelected,
  };
};
