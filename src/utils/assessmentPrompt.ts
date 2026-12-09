const hasText = (value: unknown): boolean =>
  String(value ?? '').trim().length > 0;

/** Finished when progress is 100 or a result is already saved. */
export const isPrakritiAssessmentDone = (profile?: any): boolean => {
  if (!profile) return false;
  const progress = Number(profile.prakriti_progress);
  if (Number.isFinite(progress) && progress >= 100) return true;
  if (
    profile.prakriti_completed === true ||
    profile.is_prakriti_completed === true
  ) {
    return true;
  }
  return (
    hasText(profile.prakriti_type) ||
    hasText(profile.dominant_prakriti) ||
    hasText(profile.prakriti_result) ||
    hasText(profile.prakriti)
  );
};

export const isVikritiAssessmentDone = (profile?: any): boolean => {
  if (!profile) return false;
  const progress = Number(
    profile.vikriti_progress ?? profile.medical_history_progress,
  );
  if (Number.isFinite(progress) && progress >= 100) return true;
  if (
    profile.vikriti_completed === true ||
    profile.medical_history_completed === true ||
    profile.is_vikriti_completed === true
  ) {
    return true;
  }
  return hasText(profile.vikriti) || hasText(profile.vikriti_type);
};

/** Home should ask again only when prakriti is still unfinished. */
export const shouldPromptPrakritiAssessment = (profile?: any): boolean => {
  if (!profile || isPrakritiAssessmentDone(profile)) return false;
  const progress = Number(profile.prakriti_progress);
  return Number.isFinite(progress) && progress < 100;
};

/** Shop-by-medicine has entered the home list. */
export const hasReachedHomeSection = (
  scrollY: number,
  viewHeight: number,
  sectionTop: number,
) => viewHeight > 0 && scrollY + viewHeight >= sectionTop + 12;
