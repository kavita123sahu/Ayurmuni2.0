export const PRAKRITI_QUEST_DRAFT_KEY = 'PRAKRITI_QUEST_DRAFT';
export const PRAKRITI_NOTE_SEEN_KEY = 'PRAKRITI_NOTE_SEEN';

const GATE_KEYS = new Set(['knowPrakriti', 'prakritiType']);

export type QuestProgress = {
  current: number;
  total: number;
  answered: number;
  remaining: number;
  percent: number;
  label: string;
  /** Shrinks as the person moves through the questions. 16 questions start at about 4 min. */
  timeLeft: string;
};

const SECONDS_PER_QUESTION = 15;

export const formatQuestTimeLeft = (current: number, total: number) => {
  const safeTotal = Math.max(total, 1);
  const safeCurrent = Math.min(Math.max(current, 1), safeTotal);
  const questionsLeft = Math.max(safeTotal - safeCurrent + 1, 0);
  const seconds = questionsLeft * SECONDS_PER_QUESTION;
  if (seconds < 60) return 'Less than a minute left';
  const minutes = Math.ceil(seconds / 60);
  return `About ${minutes} min left`;
};

/** Question counter for the Prakriti quest. The opening gate is not question 1 of 1. */
export const prakritiQuestProgress = ({
  questionCount,
  stepKey,
  questionKeys,
  answeredKeys,
}: {
  questionCount: number;
  stepKey?: string;
  questionKeys: string[];
  answeredKeys: string[];
}): QuestProgress => {
  const total = Math.max(questionCount || questionKeys.length || 1, 1);
  const answered = Math.min(answeredKeys.length, total);
  const onQuestion = !!stepKey && !GATE_KEYS.has(stepKey);
  const index = onQuestion ? questionKeys.indexOf(stepKey) : -1;
  const current = index >= 0 ? index + 1 : 1;
  const remaining = Math.max(total - answered, 0);
  const percent = Math.round((answered / total) * 100);

  return {
    current,
    total,
    answered,
    remaining,
    percent,
    label: `Question ${current} of ${total}`,
    timeLeft: formatQuestTimeLeft(current, total),
  };
};
