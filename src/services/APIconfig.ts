import { Utils } from "../common/Utils";
import { BaseUrl, showSuccessToast } from "../config/Key";
import { navigationRef } from '../navigation/navigationRef';
import * as _AUTH_SERVICES from "./AuthService";

let isRefreshing = false;

let refreshPromise: Promise<string | null> | null =
    null;

let sessionExpireInFlight = false;

const getRootRouteName = () => {
    if (!navigationRef.isReady()) return '';
    const state = navigationRef.getRootState();
    const route = state?.routes?.[state.index ?? 0];
    return String(route?.name || '');
};

const expireSessionAndGoToLogin = async () => {
    if (sessionExpireInFlight) return;
    sessionExpireInFlight = true;
    try {
        const root = getRootRouteName();
        if (root && root !== 'SplashStack' && root !== 'Welcome' && root !== 'AuthStack') {
            const { resetRootToLogin } = await import('../navigation/navigationUtils');
            resetRootToLogin();
            // showSuccessToast('Session expired. Please login again.', 'error');
        }
    } catch (error) {
        console.log('SESSION EXPIRE ERROR =>', error);
    } finally {
        sessionExpireInFlight = false;
    }
};

/*
|--------------------------------------------------------------------------
| CLEAR SESSION
|--------------------------------------------------------------------------
*/

/*
|--------------------------------------------------------------------------
| REFRESH ACCESS TOKEN
|--------------------------------------------------------------------------
*/

const refreshAccessToken = async (): Promise<string | null> => {
    try {
        const refreshToken =
            await Utils.getData('_REFRESH_TOKEN');

        if (!refreshToken) {
            return null;
        }

        const payload = {
            refresh: refreshToken,
        };

        const response = await fetch(
            `${BaseUrl.base_url}user/token/refresh/`,
            {
                method: 'POST',
                headers: {
                    'Content-Type':
                        'application/json',
                    Accept:
                        'application/json',
                },
                body: JSON.stringify(
                    payload,
                ),
            },
        );

        let data = null;

        try {
            data =
                await response.json();
        } catch (error) {
            console.log(
                'REFRESH JSON ERROR =>',
                error,
            );
        }

        // Backend sometimes returns 401 "User not found" on refresh —
        // do not treat that as a successful rotation; keep existing access token.
        if (!response.ok || !data?.success) {
            return null;
        }

        /*
        --------------------------------------------------
        CHECK RESPONSE KEYS
        --------------------------------------------------
        */

        const accessToken = data?.data?.access;
        const newRefreshToken = data?.data?.refresh;

        if (!accessToken) {
            return null;
        }

        await Utils.storeData('_TOKEN', accessToken);

        if (newRefreshToken) {
            await Utils.storeData(
                '_REFRESH_TOKEN',
                newRefreshToken,
            );
        }

        return accessToken;
    } catch (error) {
        console.log(
            'REFRESH TOKEN ERROR =>',
            error,
        );

        return null;
    }
};

/*
|--------------------------------------------------------------------------
| SINGLE REFRESH QUEUE
|--------------------------------------------------------------------------
*/

const getFreshToken = async () => {
    if (refreshPromise) {
        return refreshPromise;
    }

    isRefreshing = true;
    refreshPromise = refreshAccessToken().finally(() => {
        isRefreshing = false;
        refreshPromise = null;
    });

    return refreshPromise;
};

const isAccessTokenExpired = (token: string) => {
    try {
        const payloadPart = String(token || '').split('.')[1];
        if (!payloadPart) return false;
        const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
        const padded =
            normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
        const decoded =
            typeof globalThis.atob === 'function'
                ? globalThis.atob(padded)
                : '';
        if (!decoded) return false;
        const payload = JSON.parse(decoded);
        if (!payload?.exp) return false;
        return Number(payload.exp) * 1000 <= Date.now() + 15000;
    } catch {
        return false;
    }
};

export const refreshSessionToken = () => getFreshToken();

export const getValidAccessToken = async (): Promise<string | null> => {
    const token = await Utils.getData('_TOKEN');
    if (token && !isAccessTokenExpired(String(token))) {
        return String(token);
    }
    const refreshed = await getFreshToken();
    if (refreshed) return refreshed;
    return token ? String(token) : null;
};

const expireIfRefreshFailed = async () => {
    await expireSessionAndGoToLogin();
    return {
        success: false,
        logout: true,
        message: 'Session expired',
    };
};

/** Authenticated fetch that refreshes once on 401 and retries with the new token. */
export const authorizedFetch = async (
    url: string,
    options: RequestInit = {},
) => {
    const send = async (token: string | null) =>
        fetch(url, {
            ...options,
            headers: {
                ...(options.headers || {}),
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
        });

    let token = await getValidAccessToken();
    let response = await send(token);
    if (response.status !== 401) {
        return response;
    }

    const freshToken = await getFreshToken();
    if (!freshToken) {
        await expireSessionAndGoToLogin();
        return response;
    }

    response = await send(freshToken);
    if (response.status === 401) {
        await expireSessionAndGoToLogin();
    }
    return response;
};

/*
|--------------------------------------------------------------------------
| FETCH REQUEST
|--------------------------------------------------------------------------
*/

const REQUEST_TIMEOUT_MS = 20000;

const makeRequest = async (
    endpoint: string,
    options: RequestInit,
    token?: string,
) => {
    const isFormData =
        options?.body instanceof FormData;

    const headers = {
        Accept: 'application/json',

        ...(token && {
            Authorization: `Bearer ${token}`,
        }),

        ...(!isFormData && {
            'Content-Type':
                'application/json',
        }),

        ...(options.headers || {}),
    };

    const controller = new AbortController();
    const timer = setTimeout(
        () => controller.abort(),
        REQUEST_TIMEOUT_MS,
    );

    try {
        return await fetch(
            BaseUrl.base_url + endpoint,
            {
                ...options,
                headers,
                signal: options.signal ?? controller.signal,
            },
        );
    } finally {
        clearTimeout(timer);
    }
};

const performApiRequest = async (
    endpoint: string,
    options: RequestInit = {},
    requireAuth: boolean = true,
) => {
    try {
        let token = null;

        // ✅ Sirf auth wali APIs me token lo
        if (requireAuth) {
            token = await getValidAccessToken();
            if (!token) {
                if (getRootRouteName() === 'HomeStack') {
                    await expireSessionAndGoToLogin();
                }
                return {
                    success: false,
                    logout: true,
                    message: 'Session expired',
                };
            }
        }

        let response = await makeRequest(
            endpoint,
            options,
            token,
        );

        // Refresh only on 401 — 403 is often "not allowed for this resource", not expired token.
        if (requireAuth && response.status === 401) {
            const freshToken = await getFreshToken();

            if (!freshToken) {
                return expireIfRefreshFailed();
            }

            token = freshToken;

            response = await makeRequest(
                endpoint,
                options,
                freshToken,
            );

            if (response.status === 401) {
                return expireIfRefreshFailed();
            }
        }

        let data = null;

        try {
            data = await response.json();
        } catch {
            data = null;
        }

        if (!response.ok) {
            return {
                success: false,
                status: response.status,
                message:
                    data?.message ||
                    data?.detail ||
                    'Something went wrong',
                data,
            };
        }

        const payload =
            data && typeof data === 'object' && !Array.isArray(data)
                ? data
                : {};
        return {
            ...payload,
            // Do not let an absent body `success` wipe the HTTP OK signal;
            // only honor an explicit success:false from the API body.
            success: payload.success === false ? false : true,
            status: response.status,
            ...(data != null &&
                (Array.isArray(data) || typeof data !== 'object')
                ? { data }
                : {}),
        };
    }

    catch (error: any) {
        const aborted =
            error?.name === 'AbortError' ||
            String(error?.message || '').toLowerCase().includes('aborted');
        return {
            success: false,
            message: aborted
                ? 'The server took too long to respond. Please try again.'
                : error?.message || 'Network Error',
        };
    }
};

/**
 * Identical GETs started together share one network call.
 * The slot is dropped as soon as that call finishes — nothing is stored.
 */
const inflightGets = new Map<string, Promise<any>>();

export const apiClient = (
    endpoint: string,
    options: RequestInit = {},
    requireAuth: boolean = true,
) => {
    const method = String(options.method || 'GET').toUpperCase();
    const canJoin = method === 'GET' && options.body == null;
    const key = canJoin ? `${requireAuth ? '1' : '0'}:${endpoint}` : '';
    if (key) {
        const pending = inflightGets.get(key);
        if (pending) return pending;
    }

    const run = performApiRequest(endpoint, options, requireAuth);
    if (key) {
        inflightGets.set(key, run);
        void run.finally(() => {
            if (inflightGets.get(key) === run) {
                inflightGets.delete(key);
            }
        });
    }
    return run;
};