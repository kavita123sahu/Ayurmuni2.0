import { useCallback, useMemo, useState } from 'react';
import { getDoctorReferrals } from '../services/DoctorReferralService';
import {
  extractReferralList,
  referralMatchesDietPlan,
  type DoctorReferral,
} from '../utils/doctorReferralUtils';

export const useDietReferralForPlan = (
  planIds: Array<string | number | null | undefined>,
) => {
  const [referrals, setReferrals] = useState<DoctorReferral[]>([]);

  const fetchDietReferrals = useCallback(async () => {
    try {
      const response = await getDoctorReferrals({
        referral_type: 'diet',
        page: 1,
        page_size: 50,
      });
      setReferrals(extractReferralList(response));
    } catch {
      setReferrals([]);
    }
  }, []);

  const planKey = planIds.map(id => String(id || '').trim()).filter(Boolean).join('|');

  const referral = useMemo(
    () =>
      referrals.find(item =>
        referralMatchesDietPlan(item, planKey.split('|')),
      ) || null,
    [planKey, referrals],
  );

  return { referral, fetchDietReferrals };
};
