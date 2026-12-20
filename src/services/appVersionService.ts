import { Linking, NativeModules, Platform } from 'react-native';
import { Utils } from '../common/Utils';
import { BaseUrl } from '../config/Key';

const MAYBE_LATER_KEY = 'APP_UPDATE_MAYBE_LATER_AT';
const PENDING_UPDATE_KEY = 'APP_UPDATE_PENDING';
const LATER_DISMISSED_KEY = 'APP_UPDATE_LATER_DISMISSED';
const REQUEST_TIMEOUT_MS = 12000;

export type PendingAppUpdate = {
  store_url?: string;
  latest_version?: string;
};

type UpdateListener = () => void;

const updateListeners = new Set<UpdateListener>();
let pendingUpdate: PendingAppUpdate | null = null;
let laterDismissed = false;

const emitUpdateChange = () => {
  updateListeners.forEach(listener => listener());
};

export const subscribeAppUpdate = (listener: UpdateListener) => {
  updateListeners.add(listener);
  return () => {
    updateListeners.delete(listener);
  };
};

export type AppVersionCheckResult = {
  success?: boolean;
  update_available?: boolean;
  force_update?: boolean;
  platform?: string;
  current_version?: string;
  current_build?: number;
  latest_version?: string;
  latest_build?: number;
  minimum_version?: string;
  minimum_build?: number;
  store_url?: string;
  update_title?: string;
  update_message?: string;
  release_notes?: string;
  reminder_interval_hours?: number;
};

type InstalledAppVersion = {
  platform: 'android' | 'ios';
  current_version: string;
  current_build: string;
};

const AppVersionNative = NativeModules.AppVersion as
  | {
      getInstalledVersion?: () => Promise<{ version?: string; build?: string }>;
    }
  | undefined;

export const getInstalledAppVersion =
  async (): Promise<InstalledAppVersion | null> => {
    try {
      const native = await AppVersionNative?.getInstalledVersion?.();
      const current_version = String(native?.version || '').trim();
      const current_build = String(native?.build || '').trim();
      if (!current_version || !current_build) {
        return null;
      }

      return {
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        current_version,
        current_build,
      };
    } catch {
      return null;
    }
  };

const isValidCheckResponse = (
  data: any,
): data is AppVersionCheckResult => {
  return (
    !!data &&
    typeof data === 'object' &&
    data.success === true &&
    typeof data.update_available === 'boolean'
  );
};

export const checkAppVersion =
  async (): Promise<AppVersionCheckResult | null> => {
    const installed = await getInstalledAppVersion();
    if (!installed) {
      return null;
    }

    const query = new URLSearchParams({
      platform: installed.platform,
      current_version: installed.current_version,
      current_build: installed.current_build,
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(
        `${BaseUrl.base_url}app-versions/check/?${query.toString()}`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'ngrok-skip-browser-warning': 'true',
          },
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        return null;
      }

      const data = await response.json();
      if (!isValidCheckResponse(data)) {
        return null;
      }

      if (data.update_available) {
        await rememberAvailableUpdate(data);
      } else {
        await clearPendingUpdate();
      }

      return data;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

export const rememberAvailableUpdate = async (
  result: AppVersionCheckResult,
) => {
  pendingUpdate = {
    store_url: result.store_url,
    latest_version: result.latest_version,
  };
  try {
    await Utils.storeData(PENDING_UPDATE_KEY, pendingUpdate);
  } catch {
    // Keep the in-memory value even if storage fails.
  }
  emitUpdateChange();
};

export const markUpdateLater = async () => {
  laterDismissed = true;
  try {
    await Utils.storeData(LATER_DISMISSED_KEY, true);
    await Utils.storeData(MAYBE_LATER_KEY, Date.now());
  } catch {
    // Ignore storage failures so the user can continue.
  }
  emitUpdateChange();
};

export const clearPendingUpdate = async () => {
  pendingUpdate = null;
  laterDismissed = false;
  try {
    await Utils.removeData(PENDING_UPDATE_KEY);
    await Utils.removeData(LATER_DISMISSED_KEY);
    await Utils.removeData(MAYBE_LATER_KEY);
  } catch {
    // Ignore storage failures.
  }
  emitUpdateChange();
};

export const getProfileUpdateState = async (): Promise<{
  showUpdateButton: boolean;
  pending: PendingAppUpdate | null;
}> => {
  try {
    if (!pendingUpdate) {
      pendingUpdate = await Utils.getData(PENDING_UPDATE_KEY);
    }
    if (!laterDismissed) {
      laterDismissed = (await Utils.getData(LATER_DISMISSED_KEY)) === true;
    }
  } catch {
    // Fall back to whatever is already in memory.
  }

  return {
    showUpdateButton: laterDismissed && !!pendingUpdate,
    pending: pendingUpdate,
  };
};

export const shouldShowOptionalUpdate = async (
  reminderIntervalHours?: number,
): Promise<boolean> => {
  try {
    const lastDismissedAt = await Utils.getData(MAYBE_LATER_KEY);
    if (!lastDismissedAt) {
      return true;
    }

    const hours = Number(reminderIntervalHours);
    const intervalHours = Number.isFinite(hours) && hours >= 0 ? hours : 24;
    const elapsedMs = Date.now() - Number(lastDismissedAt);
    return elapsedMs >= intervalHours * 60 * 60 * 1000;
  } catch {
    return true;
  }
};

export const saveMaybeLaterTimestamp = async () => {
  await markUpdateLater();
};

export const openStoreUrl = async (storeUrl?: string) => {
  const url = String(storeUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) {
    return false;
  }

  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
};
