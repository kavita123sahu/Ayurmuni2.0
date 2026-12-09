import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fetchCustomerData } from '../store/slices/homeSlice';
import { getServiceCategoryId } from '../utils/serviceCategoryUtils';

let promptedThisSession = false;

const profileHasHealthConcerns = (customer: any) => {
  if (!customer) return false;
  const ids = Array.isArray(customer.health_disease_ids)
    ? customer.health_disease_ids
    : [];
  const objects = Array.isArray(customer.health_diseases)
    ? customer.health_diseases
    : [];
  return (
    customer.has_health_diseases === true ||
    ids.length > 0 ||
    objects.length > 0
  );
};

/** Call when the signed-in profile changes so the next person can be asked. */
export const resetHealthProfilePrompt = () => {
  promptedThisSession = false;
};

/**
 * Health-profile sheet for consult entry points.
 * Opens once per session, after the screen has settled, and only when
 * the customer has not saved health concerns yet.
 */
export function useHealthProfilePrompt(onSaved?: () => void) {
  const dispatch = useAppDispatch();
  const customerData = useAppSelector(state => state.home.customerData);
  const categories = useAppSelector(state => state.home.categories);
  const serviceCategoryId = useMemo(
    () => getServiceCategoryId(categories, 'medicine'),
    [categories],
  );
  const [visible, setVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!customerData || profileHasHealthConcerns(customerData)) {
        return undefined;
      }
      if (promptedThisSession) {
        return undefined;
      }
      const timer = setTimeout(() => {
        if (promptedThisSession) return;
        promptedThisSession = true;
        setVisible(true);
      }, 420);
      return () => clearTimeout(timer);
    }, [customerData]),
  );

  const onDone = useCallback(
    (saved: boolean) => {
      setVisible(false);
      if (!saved) return;
      dispatch(fetchCustomerData(true));
      onSaved?.();
    },
    [dispatch, onSaved],
  );

  return { visible, onDone, serviceCategoryId };
}
