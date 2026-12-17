import { useEffect, useState } from "react";
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import dayjs from 'dayjs';

export const useDebounce = <T,>(
  value: T,
  delay = 500,
): T => {
  const [debouncedValue, setDebouncedValue] =
    useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
};

/**
 * True online unless both link and reachability are clearly offline.
 * Null/unknown reachability is treated as online so Wi‑Fi ↔ cellular
 * flaps and cold start never blank the whole navigator.
 */
const isEffectivelyOnline = (state: NetInfoState): boolean => {
  if (state.isConnected === false && state.isInternetReachable === false) {
    return false;
  }
  return true;
};

export const useNetworkStatus = () => {
  // Assume online until NetInfo resolves — never blank the app on cold start
  const [isConnected, setIsConnected] = useState<boolean | null>(true);

  useEffect(() => {
    let mounted = true;
    let offlineTimer: ReturnType<typeof setTimeout> | null = null;

    const applyState = (state: NetInfoState) => {
      if (!mounted) return;
      const online = isEffectivelyOnline(state);

      if (online) {
        if (offlineTimer) {
          clearTimeout(offlineTimer);
          offlineTimer = null;
        }
        setIsConnected(true);
        return;
      }

      // Debounce offline so brief network switches don't unmount the app
      if (!offlineTimer) {
        offlineTimer = setTimeout(() => {
          offlineTimer = null;
          if (mounted) setIsConnected(false);
        }, 2500);
      }
    };

    NetInfo.fetch()
      .then(applyState)
      .catch(() => {
        if (mounted) setIsConnected(true);
      });

    const unsubscribe = NetInfo.addEventListener(applyState);

    return () => {
      mounted = false;
      if (offlineTimer) clearTimeout(offlineTimer);
      unsubscribe();
    };
  }, []);

  return isConnected;
};

/** Force a fresh NetInfo check (used by NetworkError retry). */
export const refreshNetworkStatus = async (): Promise<boolean> => {
  try {
    const state = await NetInfo.fetch();
    return isEffectivelyOnline(state);
  } catch {
    return true;
  }
};

export const getAvailabilityRange =
(value:string)=>{

   const today =
   dayjs().startOf('day');

   switch(value){

      case 'today':
         return {
            from:today.format('YYYY-MM-DD'),
            to:today.format('YYYY-MM-DD'),
         };

      case 'tomorrow':
         return {
            from:today
            .add(1,'day')
            .format('YYYY-MM-DD'),

            to:today
            .add(1,'day')
            .format('YYYY-MM-DD'),
         };

      default:
         return {
            from:'',
            to:'',
         };
   }
};
