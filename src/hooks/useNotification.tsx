
//                             id: item.id,

//                             title: item.title,

//                             description: item.message,

//                             createdAt: item.created_at,

//                             time: getTimeAgo(item.created_at),

//                             is_read: item.is_read,

//                             type: item.notification_type,

//                             section: getSection(item.created_at),

//                             iconBg:
//                                 item.notification_type === "appointment"
//                                     ?
//                                     "#0D614E"
//                                     :
//                                     "#64748B",

//                             rawData: item

//             filter === "all"

//             ||

//             (filter === "read" && item.is_read)

//             ||

//             typeFilter === "all"

//             ||

//         try {

//             // await API

//             setNotifications(prev =>

//                 prev.map(item =>

//                     item.id === id

//                         ?

//                             is_read: true
//                         }

//                         :

//                         item

//                 )

//         }

//         catch (e) { }

//     }

//         setNotifications(prev =>

//             prev.map(item =>

//                 is_read: true
//             })

//             )

//     }

//     }

//         loading,

//         loadingMore,

//         unreadCount,

//         filter,

//         typeFilter,

//         setFilter,

//         setTypeFilter,

//         loadMore,

//         refreshNotifications,

//         markAsRead,

//         markAllRead,

import { useCallback, useEffect, useRef, useState } from "react";
import * as _CONSULT_SERVICE from "../services/ConsultServce";
import { Entypo, Fontisto } from "../common/Vector";
import { formatCancellationReasonLabel } from "../components/CancelAppointModal";

export interface NotificationItem {
    id: string;
    title: string;
    description: string;
    time: string;
    createdAt: string;
    icon: React.ReactNode;
    iconBg: string;
    type: string;
    section: string;
    isRead: boolean;
    isNew?: boolean;
    notificationType?: string;
    eventType?: string;
    appointmentStatus?: string;
    patientName?: string;
    doctorName?: string;
    reason?: string;
    appointmentId?: string;
    rawData: any;
}

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isLikelyId = (value?: string | null): boolean => {
    if (!value || typeof value !== "string") return false;
    const trimmed = value.trim();
    return UUID_REGEX.test(trimmed) || /^\d+$/.test(trimmed);
};

const formatLabel = (value?: string): string | undefined => {
    if (!value || isLikelyId(value)) return undefined;
    return value
        .split(/[._-]/)
        .filter(Boolean)
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
};

const resolveNotificationContent = (item: any) => {
    const data = item?.data ?? {};
    let title = String(item.title ?? "").trim();
    let description = String(item.message ?? item.body ?? "").trim();

    if (isLikelyId(title)) title = "";
    if (isLikelyId(description)) description = "";

    const notificationType = formatLabel(item.notification_type) ?? item.notification_type;

    if (!title) {
        if (data.doctor_name) {
            title = `Appointment with ${data.doctor_name}`;
        } else if (notificationType) {
            title = notificationType;
        } else {
            title = "Notification";
        }
    }

    if (!description || description === title) {
        const parts: string[] = [];
        if (data.patient_name) parts.push(`Patient: ${data.patient_name}`);
        if (data.doctor_name && !title.includes(data.doctor_name)) {
            parts.push(`Doctor: ${data.doctor_name}`);
        }
        // Prefer the patient's cancel reason — skip doctor/reschedule-only fields
        const userReason =
            data.cancellation_reason_detail ||
            data.patient_cancellation_reason ||
            data.user_reason ||
            data.cancellation_reason;
        if (userReason) {
            parts.push(formatCancellationReasonLabel(String(userReason)));
        }
        if (data.appointment_date || data.date) {
            parts.push(`Date: ${data.appointment_date ?? data.date}`);
        }
        if (parts.length > 0) {
            description = parts.join(" · ");
        } else if (!description) {
            description = title;
        }
    }

    const userReason =
        data.cancellation_reason_detail ||
        data.patient_cancellation_reason ||
        data.user_reason ||
        data.cancellation_reason;
    const reasonLabel = userReason
        ? formatCancellationReasonLabel(String(userReason))
        : undefined;

    return {
        title,
        description,
        notificationType,
        eventType: formatLabel(item.event_type),
        patientName: data.patient_name,
        doctorName: data.doctor_name,
        reason: reasonLabel,
        appointmentStatus: data.appointment_status,
        appointmentId: data.appointment_id ?? data.id,
    };
};

const getTimeAgo = (date: string) => {
    if (!date) return "";
    const now = new Date();
    const created = new Date(date);
    if (Number.isNaN(created.getTime())) return "";
    const diff = Math.floor((now.getTime() - created.getTime()) / 1000);

    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
};

const getSection = (date: string) => {
    const created = new Date(date);
    const today = new Date();

    if (created.toDateString() === today.toDateString()) return "today";

    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (created.toDateString() === yesterday.toDateString()) return "yesterday";

    return "older";
};

// helper — decides icon + background color based on appointment status
const getAppointmentIconConfig = (status?: string) => {
    switch ((status || '').toLowerCase()) {
        case 'confirmed':
        case 'accepted':
            return {
                icon: <Entypo name="check" size={14} color="#fff" />,
                bg: '#0D614E', // green
            };
        case 'pending':
            return {
                icon: <Entypo name="clock" size={14} color="#fff" />,
                bg: '#F59E0B', // amber
            };
        case 'cancelled':
        case 'rejected':
            return {
                icon: <Entypo name="cross" size={14} color="#fff" />,
                bg: '#EF4444', // red
            };
        case 'completed':
            return {
                icon: <Entypo name="check" size={14} color="#fff" />,
                bg: '#2563EB', // blue
            };
        case 'rescheduled':
            return {
                icon: <Entypo name="cycle" size={14} color="#fff" />,
                bg: '#8B5CF6', // purple
            };
        default:
            return {
                icon: <Entypo name="calendar" size={14} color="#fff" />,
                bg: '#0D614E',
            };
    }
};

export const useNotifications = () => {
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);

    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(true);

    const [filter, setFilter] = useState<"all" | "read" | "unread">("all");
    const [typeFilter, setTypeFilter] = useState<string>("all");
    const listGeneration = useRef(0);

    // GET notifications/?view=list&page=
    // Unread: &is_read=false   Read: &is_read=true   All: omit is_read
    // One type: &notification_type=appointment (and the other documented types)
    const PAGE_SIZE = 15;

    const buildParams = useCallback(
        (pageNo: number) => {
            const params: Record<string, any> = {
                view: "list",
                page: pageNo,
                page_size: PAGE_SIZE,
            };

            if (filter === "read") params.is_read = true;
            if (filter === "unread") params.is_read = false;

            // Follow-ups are filtered on device. The API type key does not match
            // every spelling, and sending it either returns every row or none.
            if (typeFilter !== "all" && typeFilter !== "follow_up") {
                params.notification_type = typeFilter;
            }

            return params;
        },
        [filter, typeFilter]
    );

    const mapNotification = (item: any): NotificationItem => {
        const content = resolveNotificationContent(item);
        const isRead =
            item.is_read === true ||
            item.is_read === 1 ||
            item.is_read === 'true' ||
            item.is_read === '1';

       return {
    id: String(item.id),
    title: content.title,
    description: content.description,
    createdAt: item.created_at,
    time: getTimeAgo(item.created_at),
    isRead,
    isNew: !isRead,
    type: item.notification_type,
    notificationType: content.notificationType,
    eventType: content.eventType,
    patientName: content.patientName,
    doctorName: content.doctorName,
    reason: content.reason,
    appointmentStatus: content.appointmentStatus,
    appointmentId: content.appointmentId,
    section: getSection(item.created_at),
    icon:
        item.notification_type === "appointment"
            ? getAppointmentIconConfig(content.appointmentStatus).icon
            : <Fontisto name="bell" size={14} color="#fff" />,
    iconBg:
        item.notification_type === "appointment"
            ? getAppointmentIconConfig(content.appointmentStatus).bg
            : "#64748B",
    rawData: item,
};
    };

    const fetchUnreadCount = useCallback(async () => {
        const count = await fetchUnreadNotificationCount();
        setUnreadCount(count);
        publishUnreadCount(count);
    }, []);

    const fetchNotifications = useCallback(
        async (
            pageNo = 1,
            options: { isLoadMore?: boolean; isRefresh?: boolean } = {},
        ) => {
            const { isLoadMore = false, isRefresh = false } = options;
            const generation = isLoadMore
                ? listGeneration.current
                : ++listGeneration.current;

            try {
                if (isLoadMore) {
                    setLoadingMore(true);
                } else {
                    setLoadingMore(false);
                    if (!isRefresh) {
                        setLoading(true);
                        setNotifications([]);
                    }
                }

                const res = await _CONSULT_SERVICE.getNotification(buildParams(pageNo));
                if (generation !== listGeneration.current) return;

                if (res?.success) {
                    const results = Array.isArray(res?.data)
                        ? res.data
                        : res?.data?.results ?? res?.results ?? [];
                    const data: NotificationItem[] = results
                        .map(mapNotification)
                        .filter(
                            (item: NotificationItem) =>
                                item.id && item.title && item.description && !isLikelyId(item.title),
                        );

                    setNotifications(prev => (isLoadMore ? [...prev, ...data] : data));
                    setPage(pageNo);
                    const next = res?.data?.next !== undefined ? res.data.next : res?.next;
                    if (next === null || next === '') {
                        setHasMore(false);
                    } else if (next) {
                        setHasMore(true);
                    } else {
                        setHasMore(results.length >= PAGE_SIZE);
                    }
                }
            } catch (error) {
                console.log("Notification Error:", error);
            } finally {
                if (generation !== listGeneration.current) return;
                if (isLoadMore) {
                    setLoadingMore(false);
                } else if (!isRefresh) {
                    setLoading(false);
                }
            }
        },
        [buildParams],
    );

    // Server already applies filter/typeFilter via buildParams, so `notifications`
    // is returned as-is. Kept as `filteredNotifications` name for drop-in compatibility.
    const filteredNotifications = notifications;

    const markAsRead = useCallback(
        async (id: string) => {
            let snapshot: NotificationItem[] = [];
            let wasUnread = false;

            setNotifications(prev => {
                snapshot = prev;
                const target = prev.find(item => item.id === id);
                wasUnread = !!target && !target.isRead;

                if (filter === "unread") {
                    return prev.filter(item => item.id !== id);
                }

                return prev.map(item =>
                    item.id === id
                        ? {
                            ...item,
                            isRead: true,
                            isNew: false,
                            rawData: { ...item.rawData, is_read: true },
                        }
                        : item,
                );
            });

            if (wasUnread) {
                setUnreadCount(prev => {
                    const next = Math.max(0, prev - 1);
                    publishUnreadCount(next);
                    return next;
                });
            }

            try {
                const res = await _CONSULT_SERVICE.manageNotification({
                    action: "read",
                    notification_id: id,
                });
                if (!res?.success) {
                    throw new Error(res?.message || "Mark as read failed");
                }
            } catch (e) {
                console.log("Mark as read failed:", e);
                setNotifications(snapshot);
                if (wasUnread) {
                    setUnreadCount(prev => prev + 1);
                }
            }
        },
        [filter],
    );

    const markAllRead = async () => {
        if (unreadCount === 0) return;

        const previous = notifications;
        setNotifications(prev =>
            filter === "unread"
                ? []
                : prev.map(item => ({
                    ...item,
                    isRead: true,
                    isNew: false,
                    rawData: { ...item.rawData, is_read: true },
                }))
        );
        setUnreadCount(0);
        publishUnreadCount(0);

        try {
            const res = await _CONSULT_SERVICE.manageNotification({
                action: "read",
                all: true,
            });
            if (!res?.success) {
                throw new Error(res?.message || "Mark all as read failed");
            }
            if (filter === "unread") {
                setNotifications([]);
            }
        } catch (e) {
            console.log("Mark all as read failed:", e);
            setNotifications(previous);
            await fetchUnreadCount();
        }
    };

    const clearNotifications = async () => {
        try {
            const res = await _CONSULT_SERVICE.manageNotification({
                action: "clear",
                all: true,
            });
            if (!res?.success) {
                throw new Error(res?.message || "Clear notifications failed");
            }
            setNotifications([]);
            setUnreadCount(0);
            publishUnreadCount(0);
        } catch (e) {
            console.log("Clear notifications failed:", e);
        }
    };

    const loadMore = useCallback(() => {
        if (loading || loadingMore || refreshing || !hasMore) return;
        fetchNotifications(page + 1, { isLoadMore: true });
    }, [page, hasMore, loading, loadingMore, refreshing, fetchNotifications]);

    const refreshNotifications = useCallback(async () => {
        setPage(1);
        setHasMore(true);
        setRefreshing(true);
        try {
            await fetchNotifications(1, { isRefresh: true });
        } finally {
            setRefreshing(false);
        }
    }, [fetchNotifications]);

    useEffect(() => {
        fetchNotifications(1);
    }, [filter, typeFilter]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        fetchUnreadCount();
    }, [fetchUnreadCount]);

    return {
        notifications: filteredNotifications,
        loading,
        loadingMore,
        refreshing,
        hasMore,
        unreadCount,
        filter,
        typeFilter,
        setFilter,
        setTypeFilter,
        loadMore,
        refreshNotifications,
        markAsRead,
        markAllRead,
        clearNotifications,
    };
};

let unreadCountListeners = new Set<(count: number) => void>();

export const publishUnreadCount = (count: number) => {
    unreadCountListeners.forEach(listener => listener(count));
};

export const subscribeUnreadCount = (listener: (count: number) => void) => {
    unreadCountListeners.add(listener);
    return () => {
        unreadCountListeners.delete(listener);
    };
};

const readCountValue = (value: unknown): number | null => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
        return Number(value);
    }
    return null;
};

/** GET notifications/?view=unread_count */
export const fetchUnreadNotificationCount = async (): Promise<number> => {
    try {
        const res = await _CONSULT_SERVICE.getNotification({
            view: 'unread_count',
        });

        if (res?.success) {
            const data = res?.data;
            const candidates = [
                data?.unread_count,
                res?.unread_count,
                data?.count,
                res?.count,
                data?.total,
                res?.total,
                typeof data === 'number' ? data : null,
            ];

            for (const candidate of candidates) {
                const parsed = readCountValue(candidate);
                if (parsed !== null) return parsed;
            }
        }
    } catch (error) {
        console.log('Unread count error:', error);
    }
    return 0;
};

export const useUnreadNotificationCount = () => {
    const [unreadCount, setUnreadCount] = useState(0);

    const refreshUnreadCount = useCallback(async () => {
        const count = await fetchUnreadNotificationCount();
        setUnreadCount(count);
        publishUnreadCount(count);
    }, []);

    useEffect(() => {
        refreshUnreadCount();
    }, [refreshUnreadCount]);

    useEffect(() => {
        return subscribeUnreadCount(setUnreadCount);
    }, []);

    return { unreadCount, refreshUnreadCount };
};