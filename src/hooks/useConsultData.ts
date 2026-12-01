import {
    useEffect,
    useState,
    useCallback,
    useRef,
    useMemo,
} from 'react';

import * as _CONSULT_SERVICES
    from '../services/ConsultServce';
import { isAuthenticated } from '../services/guestAuth';
import {
    isActiveAppointmentStatus,
    isAppointmentInPast,
    normalizeAppointmentListItem,
    sortAppointmentsByDateTime,
} from '../utils/appointmentUtils';
import {
    getHealthCategories,
    mapProductCategory,
    normalizeApiList,
} from '../services/ProductServices';

export type SlotItem = {
    id: string;
    date: string;
    start_time: string;
    end_time: string;
    consultation_type: string;
    amount: number;
    status: string;
    displayTime?: string;
};
const doctorRecent = [{ id: '1', image: '', name: 'Dr. Arjun R Nair', speciality: 'Cardiologist', date: '12 May', }, { id: '2', image: '', name: 'Dr. Priya Sharma', speciality: 'Dermatologist', date: '18 May', }, { id: '3', image: '', name: 'Dr. Rahul Mehta', speciality: 'Neurologist', date: '22 May', },];

type UseConsultDataOptions = {
  /** Health concerns / categories. Default true. */
  fetchCategories?: boolean;
  /** Top / all doctors list. Default true. (one API — shared for top + fav) */
  fetchDoctors?: boolean;
};

/** In-flight dedupe so remounts / parallel screens don't spam the same endpoints. */
const inflightConsult = new Map<string, Promise<any>>();

const dedupeConsultFetch = <T,>(key: string, fn: () => Promise<T>): Promise<T> => {
  const existing = inflightConsult.get(key);
  if (existing) return existing as Promise<T>;
  const promise = fn().finally(() => {
    inflightConsult.delete(key);
  });
  inflightConsult.set(key, promise);
  return promise;
};

export const useConsultData = (options: UseConsultDataOptions = {}) => {
  const fetchCategories = options.fetchCategories !== false;
  const fetchDoctors = options.fetchDoctors !== false;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);
  const [recentDoctors, setRecentDoctors] = useState<any[]>([]);
  const [topDoctors, setTopDoctors] = useState<any[]>([]);
  const [favDoctor, setFavDoctors] = useState<any[]>([]);
  const requestIdRef = useRef(0);

  const fetchAllData = useCallback(
    async (opts?: { isRefresh?: boolean }) => {
      const reqId = ++requestIdRef.current;
      try {
        if (!opts?.isRefresh) {
          setLoading(true);
        }

        const tasks: Promise<any>[] = [];
        const taskKeys: Array<'categories' | 'doctors'> = [];

        if (fetchCategories) {
          taskKeys.push('categories');
          tasks.push(
            dedupeConsultFetch('health-categories', () => getHealthCategories()),
          );
        }
        if (fetchDoctors) {
          taskKeys.push('doctors');
          // getTopDoctor + AllDoctorData hit the same endpoint — call once.
          tasks.push(
            dedupeConsultFetch('customers-doctors', () =>
              _CONSULT_SERVICES.getTopDoctor(),
            ),
          );
        }

        const results = await Promise.all(tasks);
        if (reqId !== requestIdRef.current) return;

        setRecentDoctors(doctorRecent);

        taskKeys.forEach((key, index) => {
          const res = results[index];
          if (key === 'categories') {
            const healthCats = normalizeApiList(res)
              .map(mapProductCategory)
              .filter(item => item.id);
            setCategories(healthCats.length ? healthCats : res?.data || []);
          }
          if (key === 'doctors') {
            const list = res?.data?.results || [];
            setTopDoctors(list);
            setFavDoctors(list);
          }
        });
      } catch (error) {
        if (reqId !== requestIdRef.current) return;
        console.log('CONSULT API ERROR ===>', error);
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [fetchCategories, fetchDoctors],
  );

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void import('../utils/forceRefresh').then(({ bumpGlobalRefresh }) => {
      bumpGlobalRefresh();
    });
    fetchAllData({ isRefresh: true });
  }, [fetchAllData]);

  return {
    loading,
    refreshing,
    categories,
    topDoctors,
    favDoctor,
    recentDoctors,
    onRefresh,
  };
};

export const useDoctorSlots = (
    payload?: Record<string, any>,
) => {

    const [slots, setSlots] =
        useState<Record<string, any> | null>(null);

    const [loading, setLoading] =
        useState(false);

    const [error, setError] =
        useState<any>(null);

    const fetchSlots = async () => {

        try {

            setLoading(true);

            const response =
                await _CONSULT_SERVICES
                    .getDoctorSlots(payload || {});

            console.log(
                'API RESPONSE ====',
                response.data,
            );

            setSlots(response?.data);

        } catch (err) {

            console.log(
                'FETCH SLOT ERROR ====',
                err,
            );

            setError(err);

        } finally {

            setLoading(false);
        }
    };

    useEffect(() => {

        fetchSlots();

    }, []); // 👈 only once

    return {
        slots,
        loading,
        error,
        refetch: fetchSlots,
    };
};

export const groupSlotsByTime = (
    slots: SlotItem[] = [],
) => {

    const grouped: Record<
        string,
        SlotItem[]
    > = {

        Morning: [],
        Afternoon: [],
        Evening: [],
    };

    slots.forEach(
        (item: SlotItem) => {

            const hour = Number(
                item?.start_time
                    ?.split(':')[0],
            );

            const formattedTime =
                new Date(
                    `2026-01-01T${item?.start_time}`,
                ).toLocaleTimeString(
                    'en-US',
                    {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                    },
                );

            const slotData = {
                ...item,
                displayTime:
                    formattedTime,
            };

            if (hour < 12) {

                grouped.Morning.push(
                    slotData,
                );

            } else if (hour < 17) {

                grouped.Afternoon.push(
                    slotData,
                );

            } else {

                grouped.Evening.push(
                    slotData,
                );
            }
        },
    );

    return Object.entries(
        grouped,
    ).filter(
        ([_, value]) =>
            value.length > 0,
    );
};

export type DoctorListFilters = {
    specialization?: string;
    experience?: string;
    from_date?: string;
    to_date?: string;
    /** Available time window HH:mm — send only with end_time when end > start */
    start_time?: string;
    end_time?: string;
    search?: string;
    page?: number;
    page_size?: number;
    suggested?: boolean;
    /** Filter doctors by health category (concern) */
    health_category_id?: string;
    /** Filter doctors by disease subcategory */
    health_disease_id?: string;
};

export const useAllDoctors = (selectedFilters: DoctorListFilters = {}) => {
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [doctorData, setDoctorData] = useState<any[]>([]);
    const requestIdRef = useRef(0);
    const doctorDataRef = useRef(0);

    useEffect(() => {
        doctorDataRef.current = doctorData.length;
    }, [doctorData.length]);

    const getAllDoctors = useCallback(async (options?: { isRefresh?: boolean }) => {
        const reqId = ++requestIdRef.current;
        try {
            if (!options?.isRefresh) {
                // Soft filter: don't flash loading when list already has data
                setLoading(prev => (doctorDataRef.current > 0 ? false : true));
            }

            // Only send defined filters — never force empty specialization (avoids fetching all)
            const payload: DoctorListFilters = {
                page: selectedFilters.page ?? 1,
                page_size: selectedFilters.page_size ?? 20,
            };

            if (selectedFilters.health_disease_id) {
                payload.health_disease_id = selectedFilters.health_disease_id;
            } else if (selectedFilters.health_category_id) {
                payload.health_category_id = selectedFilters.health_category_id;
            } else if (selectedFilters.specialization) {
                payload.specialization = selectedFilters.specialization;
            }

            if (selectedFilters.experience) {
                payload.experience = selectedFilters.experience;
            }
            if (selectedFilters.from_date) {
                payload.from_date = selectedFilters.from_date;
            }
            if (selectedFilters.to_date) {
                payload.to_date = selectedFilters.to_date;
            }
            if (
                selectedFilters.start_time &&
                selectedFilters.end_time &&
                selectedFilters.end_time > selectedFilters.start_time
            ) {
                payload.start_time = selectedFilters.start_time;
                payload.end_time = selectedFilters.end_time;
            }
            if (selectedFilters.search?.trim()) {
                payload.search = selectedFilters.search.trim();
            }
            if (selectedFilters.suggested) {
                payload.suggested = selectedFilters.suggested;
            }

            const res = await _CONSULT_SERVICES.getFilterTopDoctor(payload);

            if (reqId !== requestIdRef.current) return;

            setDoctorData(res?.data?.results || []);
        } catch (e) {
            if (reqId !== requestIdRef.current) return;
            console.log('ALL_DOCTOR_ERROR', e);
            setDoctorData([]);
        } finally {
            if (reqId === requestIdRef.current) {
                if (!options?.isRefresh) {
                    setLoading(false);
                }
            }
        }
    }, [
        selectedFilters.specialization,
        selectedFilters.health_category_id,
        selectedFilters.health_disease_id,
        selectedFilters.experience,
        selectedFilters.from_date,
        selectedFilters.to_date,
        selectedFilters.start_time,
        selectedFilters.end_time,
        selectedFilters.search,
        selectedFilters.page,
        selectedFilters.page_size,
        selectedFilters.suggested,
    ]);

    useEffect(() => {
        getAllDoctors();
    }, [getAllDoctors]);

    const refresh = useCallback(async () => {
        setRefreshing(true);
        await getAllDoctors({ isRefresh: true });
        setRefreshing(false);
    }, [getAllDoctors]);

    return { loading, refreshing, doctorData, refetch: getAllDoctors, refresh };
};

/** Fetch size for home upcoming list — show all upcoming (sorted client-side). */
const HOME_UPCOMING_PAGE_SIZE = 50;

/** Lightweight fetch for home — all upcoming, sorted by date/time. */
export const useUpcomingAppointmentsPreview = (
    pageSize = HOME_UPCOMING_PAGE_SIZE,
) => {
    const [loading, setLoading] = useState(true);
    const [appointments, setAppointments] = useState<any[]>([]);

    const fetchPreview = useCallback(async (options?: { silent?: boolean }) => {
        try {
            if (!(await isAuthenticated())) {
                setAppointments([]);
                return;
            }

            if (!options?.silent) {
                setLoading(true);
            }

            // One history request. Status is filtered here so Home does not
            // hit consultation-history once per status.
            const response = await _CONSULT_SERVICES
                .getConsultHistory({ page: 1, page_size: pageSize })
                .catch((e: any) => {
                    console.log('UPCOMING_PREVIEW_FETCH_ERROR', e);
                    return null;
                });

            const seen = new Set<string>();
            const active = (response?.data?.results || [])
                .map((item: any) => normalizeAppointmentListItem(item))
                .filter((item: any) => {
                    const key = String(item?.appointment_id || item?.consultation_id || '');
                    if (key && seen.has(key)) return false;
                    if (key) seen.add(key);
                    if (String(item?.status || '').toLowerCase() === 'completed') {
                        return !isAppointmentInPast(item);
                    }
                    return (
                        isActiveAppointmentStatus(item?.status) ||
                        String(item?.call_status || '').toLowerCase() === 'in_progress'
                    );
                });
            console.log(
                'UPCOMING_PREVIEW =>',
                active.map((item: any) => ({
                    id: item?.appointment_id,
                    date: item?.date,
                    time: item?.time,
                    end: item?.endTime,
                    status: item?.status,
                    call: item?.call_status,
                })),
            );

            setAppointments(sortAppointmentsByDateTime(active));
        } catch (e) {
            console.log('UPCOMING_PREVIEW_ERROR', e);
            setAppointments([]);
        } finally {
            setLoading(false);
        }
    }, [pageSize]);

    useEffect(() => {
        fetchPreview();
    }, [fetchPreview]);

    const refreshPreview = useCallback(
        () => fetchPreview({ silent: true }),
        [fetchPreview],
    );

    // Poll so doctor-started calls (call_status in_progress) update the Home banner
    useEffect(() => {
        if (!(appointments || []).length) return;
        const timer = setInterval(() => {
            void fetchPreview({ silent: true });
        }, 20_000);
        return () => clearInterval(timer);
    }, [appointments.length, fetchPreview]);

    return {
        loading,
        appointments,
        refreshPreview,
    };
};

export type ConsultationHistoryFilters = {
    timeframe?: 'upcoming' | 'today' | 'past' | 'all' | '';
    period?: 'last_30_days' | 'last_6_months' | 'all' | '';
    from_date?: string;
    to_date?: string;
    status?: string;
    rangePending?: boolean;
};

export const useAppointmentHistory = (filters?: ConsultationHistoryFilters) => {
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const [AppointData, setAppointData] = useState<any[]>([]);

    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(true);

    const pageRef = useRef(1);
    const hasMoreRef = useRef(true);
    const loadingMoreRef = useRef(false);
    const appointDataRef = useRef<any[]>([]);

    const filterKey = useMemo(
        () =>
            JSON.stringify({
                timeframe: filters?.timeframe ?? '',
                period: filters?.period ?? '',
                from_date: filters?.from_date ?? '',
                to_date: filters?.to_date ?? '',
                status: filters?.status ?? '',
                rangePending: !!filters?.rangePending,
            }),
        [
            filters?.timeframe,
            filters?.period,
            filters?.from_date,
            filters?.to_date,
            filters?.status,
            filters?.rangePending,
        ],
    );

    const getAllAppointment = useCallback(
        async (pageNo = 1, isLoadMore = false) => {
            try {
                if (!(await isAuthenticated())) {
                    setAppointData([]);
                    appointDataRef.current = [];
                    setHasMore(false);
                    hasMoreRef.current = false;
                    setLoading(false);
                    setLoadingMore(false);
                    loadingMoreRef.current = false;
                    return;
                }

                if (isLoadMore) {
                    if (loadingMoreRef.current || !hasMoreRef.current) {
                        return appointDataRef.current;
                    }
                    loadingMoreRef.current = true;
                    setLoadingMore(true);
                } else {
                    setLoading(true);
                }

                const parsed = JSON.parse(filterKey) as ConsultationHistoryFilters;

                if (parsed.rangePending) {
                    setAppointData([]);
                    appointDataRef.current = [];
                    pageRef.current = 1;
                    hasMoreRef.current = false;
                    setHasMore(false);
                    setPage(1);
                    return [];
                }

                const res = await _CONSULT_SERVICES.getConsultHistory({
                    page: pageNo,
                    page_size: 20,
                    ...(parsed.timeframe ? { timeframe: parsed.timeframe } : {}),
                    ...(parsed.period ? { period: parsed.period } : {}),
                    ...(parsed.from_date ? { from_date: parsed.from_date } : {}),
                    ...(parsed.to_date ? { to_date: parsed.to_date } : {}),
                    ...(parsed.status ? { status: parsed.status } : {}),
                });
                console.log('APPOINTMENT_HISTORY_DATA', res?.data);

                const results = res?.data?.results || [];
                const nextExists = !!res?.data?.next;
                const canLoadMore = nextExists && results.length > 0;

                setAppointData(prev => {
                    const merged = isLoadMore ? [...prev, ...results] : results;
                    appointDataRef.current = merged;
                    return merged;
                });

                pageRef.current = pageNo;
                hasMoreRef.current = canLoadMore;
                setHasMore(canLoadMore);
                setPage(pageNo);

                return appointDataRef.current;
            } catch (e) {
                console.log('ALL_DOCTOR_APPOINT_ERROR', e);
                return appointDataRef.current;
            } finally {
                setLoading(false);
                setLoadingMore(false);
                loadingMoreRef.current = false;
            }
        },
        [filterKey],
    );

    const loadMore = useCallback(() => {
        if (loadingMoreRef.current || !hasMoreRef.current) {
            return;
        }
        getAllAppointment(pageRef.current + 1, true);
    }, [getAllAppointment]);

    const refreshUpcoming = useCallback(async () => {
        try {
            setRefreshing(true);
            const { bumpGlobalRefresh } = await import('../utils/forceRefresh');
            bumpGlobalRefresh();
            pageRef.current = 1;
            hasMoreRef.current = true;
            setPage(1);
            setHasMore(true);
            await getAllAppointment(1, false);
        } catch (e) {
            console.log('REFRESH_APPOINTMENT_ERROR', e);
        } finally {
            setRefreshing(false);
        }
    }, [getAllAppointment]);

    useEffect(() => {
        pageRef.current = 1;
        hasMoreRef.current = true;
        setPage(1);
        setHasMore(true);
        getAllAppointment(1);
    }, [getAllAppointment]);

    return {
        loading,
        loadingMore,
        refreshing,
        AppointData,
        refreshUpcoming,
        loadMore,
        hasMore,
    };
};
