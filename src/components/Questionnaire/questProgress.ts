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
  };
};
