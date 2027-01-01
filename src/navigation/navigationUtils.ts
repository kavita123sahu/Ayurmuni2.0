import { CommonActions } from '@react-navigation/native';
import { navigate as navigateRoot, navigationRef } from './navigationRef';
import type { RootStackParamList } from '../../type';

export const getRootNavigation = (navigation: any) => {
  let current = navigation;

  for (let depth = 0; depth < 10 && current; depth += 1) {
    const parent = current.getParent?.();
    if (!parent) {
      return current;
    }
    current = parent;
  }

  return navigation;
};

type HomeStackRoute = {
  name: string;
  params?: Record<string, unknown>;
  state?: {
    routes: Array<{ name: string; params?: Record<string, unknown> }>;
    index: number;
  };
};

const buildHomeStackRoute = (
  screen: string,
  params?: Record<string, unknown>,
): HomeStackRoute => {
  if (screen === 'TabStack') {
    const tabScreen = (params?.screen as string) || 'Home';
    return {
      name: 'TabStack',
      state: {
        routes: [{ name: tabScreen }],
        index: 0,
      },
    };
  }

  return { name: screen, params };
};

/** Clears Welcome/Auth history so hardware back cannot return to login. */
export const resetRootToHomeStack = (
  navigation: any,
  screen: string = 'TabStack',
  params?: Record<string, unknown>,
) => {
  const root = getRootNavigation(navigation);

  root?.dispatch?.(
    CommonActions.reset({
      index: 0,
      routes: [
        {
          name: 'HomeStack',
          state: {
            routes: [buildHomeStackRoute(screen, params)],
            index: 0,
          },
        },
      ],
    }),
  );
};

/** Expired session lands on the login screen and clears the previous app history. */
export const resetRootToLogin = () => {
  if (!navigationRef.isReady()) return;
  navigationRef.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [{ name: 'AuthStack', params: { screen: 'Login' } }],
    }),
  );
};

/** Sign-out land — Welcome → Login so guest can enter a different number. */
export const resetRootToWelcome = (navigation?: any) => {
  const root = navigation ? getRootNavigation(navigation) : null;

  root?.dispatch?.(
    CommonActions.reset({
      index: 0,
      routes: [{ name: 'Welcome' }],
    }),
  );
};

/** Walk up navigators to find the root stack that owns product/category screens. */
export const getStackNavigation = (navigation: any) => {
  let current = navigation;

  for (let depth = 0; depth < 6 && current; depth += 1) {
    const routeNames: string[] = current?.getState?.()?.routeNames ?? [];
    if (
      routeNames.includes('CategoryProducts') ||
      routeNames.includes('SearchScreen') ||
      routeNames.includes('ProductDetails') ||
      routeNames.includes('Checkout') ||
      routeNames.includes('MyCart') ||
      routeNames.includes('PatientVideoCallScreen') ||
      routeNames.includes('Appointments')
    ) {
      return current;
    }
    current = current?.getParent?.();
  }

  return navigation?.getParent?.() || navigation;
};

/**
 * Profile lives on the tab navigator. Its parent is the home stack
 * (orders, appointments, settings). The parent above that is the root
 * stack (Welcome / Auth) — navigating there closes the current screen.
 */
export const getHomeStackNavigation = (navigation: any) => {
  let current = navigation;

  for (let depth = 0; depth < 6 && current; depth += 1) {
    const routeNames: string[] = current?.getState?.()?.routeNames ?? [];
    if (
      routeNames.includes('OrderHistory') &&
      routeNames.includes('Appointments') &&
      routeNames.includes('Settings')
    ) {
      return current;
    }
    current = current?.getParent?.();
  }

  return navigation?.getParent?.() || navigation;
};

export const openHomeStackScreen = (navigation: any, screen: string) => {
  const stack = getHomeStackNavigation(navigation);
  if (typeof stack?.navigate === 'function') {
    stack.navigate(screen);
    return;
  }
  navigation?.navigate?.(screen);
};

export const navigateToStackScreen = (
  navigation: any,
  screen: keyof RootStackParamList,
  params?: RootStackParamList[keyof RootStackParamList],
) => {
  const stackNav = getStackNavigation(navigation);

  if (stackNav?.navigate) {
    (stackNav as { navigate: (name: string, p?: unknown) => void }).navigate(
      screen,
      params,
    );
    return;
  }

  navigateRoot(screen, params);
};
export const safeGoBack = (navigation: any) => {
  if (navigation?.canGoBack?.()) {
    navigation.goBack();
    return;
  }

  const parent = navigation?.getParent?.();
  if (parent?.canGoBack?.()) {
    parent.goBack();
    return;
  }

  // Prefer AccessMode (guest ask page) over forcing Home remount
  const routeNames: string[] =
    navigation?.getState?.()?.routeNames ??
    parent?.getState?.()?.routeNames ??
    [];
  if (routeNames.includes('AccessMode')) {
    navigation?.navigate?.('AccessMode');
    return;
  }

  navigation?.navigate?.('TabStack', { screen: 'Home' });
};

/** Bottom-tab root screens: back goes to Home tab instead of popping stack. */
export const goBackToHomeTab = (navigation: any) => {
  if (navigation?.canGoBack?.()) {
    navigation.goBack();
    return;
  }

  const state = navigation?.getState?.();
  const routeNames: string[] = state?.routeNames ?? [];
  if (routeNames.includes('Home')) {
    navigation.navigate('Home');
    return;
  }

  const parent = navigation?.getParent?.();
  if (parent?.canGoBack?.()) {
    parent.goBack();
    return;
  }
  if (parent?.navigate) {
    parent.navigate('TabStack', { screen: 'Home' });
    return;
  }

  safeGoBack(navigation);
};

/** Pop stack routes after a named screen so back lands on that screen. */
export const popToScreen = (
  navigation: any,
  screenName: string,
  mergeParams?: Record<string, any>,
) => {
  const stackNav = getStackNavigation(navigation) ?? navigation;
  const state = stackNav?.getState?.();
  const routes: Array<{ name: string; params?: any; key?: string }> =
    state?.routes ?? [];
  const index = routes.findIndex(route => route.name === screenName);

  if (index < 0) {
    stackNav?.navigate?.(screenName, mergeParams);
    return;
  }

  const nextRoutes = routes.slice(0, index + 1).map((route, i) => {
    if (i !== index || !mergeParams) return route;
    return {
      ...route,
      params: {
        ...(route.params || {}),
        ...mergeParams,
      },
    };
  });

  stackNav.dispatch(
    CommonActions.reset({
      ...state,
      index,
      routes: nextRoutes,
    }),
  );
};

/** After saving address from Home location modal — land on Home tab, not map picker. */
export const popToHomeAfterAddressSave = (navigation: any) => {
  const stackNav = getStackNavigation(navigation) ?? navigation;

  stackNav.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [
        {
          name: 'TabStack',
          state: {
            routes: [{ name: 'Home' }],
            index: 0,
          },
        },
      ],
    }),
  );
};

/**
 * Leave video call and land on Appointments without leaving
 * PatientVideoCallScreen in the stack (avoids back → video call again).
 */
export const popVideoCallAndGoToAppointments = (navigation: any) => {
  const stackNav = getStackNavigation(navigation) ?? navigation;

  stackNav.dispatch((state: any) => {
    const routes = state.routes.filter(
      (route: { name: string }) => route.name !== 'PatientVideoCallScreen',
    );

    let index = routes.length - 1;
    const appointmentsIndex = routes.findIndex(
      (route: { name: string }) => route.name === 'Appointments',
    );

    if (appointmentsIndex >= 0) {
      index = appointmentsIndex;
    } else {
      routes.push({
        name: 'Appointments',
        key: `Appointments-${Date.now()}`,
      });
      index = routes.length - 1;
    }

    return CommonActions.reset({
      ...state,
      routes,
      index,
    });
  });
};
