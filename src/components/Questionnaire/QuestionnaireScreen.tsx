import React, { useCallback, useEffect, useState } from 'react';
import { Alert, View, ActivityIndicator } from 'react-native';
import PrakritiQuestLayout from './PrakritiQuestLayout';
import PrakritiNoteModal from './PrakritiNoteModal';
import PrakritiResumeScreen from './PrakritiResumeScreen';
import { isAnswerEmpty } from './utils';
import { QUESTIONNAIRE_SETUP, QuestionnaireMode } from './configs';
import { useQuestionnaireFlow } from './useQuestionnaireFlow';
import { safeGoBack } from '../../navigation/navigationUtils';
import { requireAuth } from '../../services/guestAuth';
import { Colors } from '../../common/Colors';
import { Utils } from '../../common/Utils';
import { PRAKRITI_NOTE_SEEN_KEY } from './questProgress';

type Props = {
  navigation: any;
  mode: QuestionnaireMode;
  /** When false (legacy), still allow exit with confirm. */
  allowBack?: boolean;
  /** Skip note if already shown on AssessmentType. */
  noteSeen?: boolean;
  /**
   * Onboarding path (AssessmentType / CompleteDetails) may skip the guest gate.
   * Home / header entry must pass requireAuth first.
   */
  allowIncompleteProfile?: boolean;
};

const QuestionnaireScreen = ({
  navigation,
  mode,
  noteSeen = false,
  allowIncompleteProfile = false,
}: Props) => {
  const flow = useQuestionnaireFlow(navigation, mode, { allowBack: true });
  const { config } = QUESTIONNAIRE_SETUP[mode];
  const [accessChecked, setAccessChecked] = useState(
    mode !== 'prakriti' || allowIncompleteProfile,
  );
  const [questReady, setQuestReady] = useState(
    mode !== 'prakriti' || noteSeen,
  );
  const [noteChecked, setNoteChecked] = useState(
    mode !== 'prakriti' || noteSeen,
  );
  const [resumeDismissed, setResumeDismissed] = useState(false);

  useEffect(() => {
    if (mode !== 'prakriti' || allowIncompleteProfile) {
      setAccessChecked(true);
      return;
    }

    let cancelled = false;
    (async () => {
      const ok = await requireAuth(
        'Complete your profile to start prakriti assessment',
      );
      if (cancelled) return;
      if (!ok) {
        safeGoBack(navigation);
        return;
      }
      setAccessChecked(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [mode, allowIncompleteProfile, navigation]);

  useEffect(() => {
    if (mode !== 'prakriti' || noteSeen || questReady) return;
    if (!accessChecked || flow.loading) return;

    let cancelled = false;
    (async () => {
      const seen = await Utils.getData(PRAKRITI_NOTE_SEEN_KEY);
      if (cancelled) return;
      if (seen || flow.hasSavedProgress) {
        setQuestReady(true);
      }
      setNoteChecked(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    accessChecked,
    flow.hasSavedProgress,
    flow.loading,
    mode,
    noteSeen,
    questReady,
  ]);

  const confirmExit = useCallback(() => {
    Alert.alert(
      mode === 'medical' ? 'Exit Health Quest?' : 'Exit Prakriti Quest?',
      mode === 'prakriti'
        ? 'Your answers stay saved. You can continue from this question next time.'
        : 'Your progress on this attempt will be lost.',
      [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Exit',
          style: 'destructive',
          onPress: () => safeGoBack(navigation),
        },
      ],
    );
  }, [mode, navigation]);

  const onExit = useCallback(() => {
    confirmExit();
  }, [confirmExit]);

  if (!accessChecked) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FFFFFF',
        }}
      >
        <ActivityIndicator size="large" color={Colors.primaryColor} />
      </View>
    );
  }

  if (mode === 'prakriti' && !questReady && !noteChecked) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FFFFFF',
        }}
      >
        <ActivityIndicator size="large" color={Colors.primaryColor} />
      </View>
    );
  }

  const answeredCount = flow.steps.filter(
    step =>
      step.key !== 'knowPrakriti' &&
      step.key !== 'prakritiType' &&
      !isAnswerEmpty(flow.answers, step),
  ).length;
  const questionTotal = flow.questionCount || flow.steps.length || answeredCount;
  const hasPartialProgress =
    answeredCount > 0 && answeredCount < questionTotal;

  if (
    mode === 'prakriti' &&
    questReady &&
    flow.hasSavedProgress &&
    hasPartialProgress &&
    !resumeDismissed &&
    !flow.loading
  ) {
    return (
      <PrakritiResumeScreen
        answered={answeredCount}
        total={questionTotal}
        onBack={() => safeGoBack(navigation)}
        onContinue={() => setResumeDismissed(true)}
        onStartOver={() => {
          void flow.restartQuest();
          setResumeDismissed(true);
        }}
      />
    );
  }

  if (mode === 'prakriti' && !questReady) {
    return (
      <View style={{ flex: 1, backgroundColor: 'rgba(10, 51, 40, 0.92)' }}>
        <PrakritiNoteModal
          visible
          onClose={() => {
            safeGoBack(navigation);
          }}
          onBegin={() => {
            void Utils.storeData(PRAKRITI_NOTE_SEEN_KEY, true);
            setQuestReady(true);
          }}
        />
      </View>
    );
  }

  return (
    <PrakritiQuestLayout
      {...flow}
      mode={mode}
      config={config}
      onExit={onExit}
      allowExit
    />
  );
};

export default QuestionnaireScreen;
