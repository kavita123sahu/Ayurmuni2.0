
import React, {
  useEffect,
} from 'react';

import {
  Platform,
  Text,
  TextInput,
  View,
  StyleSheet,
} from 'react-native';

// iPhone Dynamic Type was stretching labels past the screen edge.
// Android is unchanged. A small multiplier still allows slight enlargement.
if (Platform.OS === 'ios') {
  const textDefaults = { maxFontSizeMultiplier: 1.15 };
  (Text as any).defaultProps = {
    ...(Text as any).defaultProps,
    ...textDefaults,
  };
  (TextInput as any).defaultProps = {
    ...(TextInput as any).defaultProps,
    ...textDefaults,
  };
}

import {
  GestureHandlerRootView,
} from 'react-native-gesture-handler';

import {
  SafeAreaProvider,
} from 'react-native-safe-area-context';

import {
  Provider,
} from 'react-redux';

import Navigator from './src/navigation/Navigator';

import Toast from 'react-native-toast-message';

import {
  store,
} from './src/store/store';

import AppDataInitializer from './src/components/AppDataInitializer';

import {
  Fonts,
} from './src/common/Fonts';

import {
  LocationProvider,
} from './src/context/LocationContext';

import {
  VideoCallProvider,
} from './src/context/VideoCallContext';

import FloatingVideoOverlay from './src/components/FloatingVideoOverlay';

import WishlistToastBar from './src/components/WishlistToastBar';
import CustomNotification from './src/components/CustomNotification';
import { registerInAppNotificationRef } from './src/services/inAppNotificationService';
import { handleNotificationNavigation } from './src/screens/notifications/notificationRouter';
import { navigationRef } from './src/navigation/navigationRef';
import { startDeepLinkListener } from './src/navigation/deepLinkHandler';

import CartAddedToastBar from './src/components/CartAddedToastBar';

import InAppNotificationWatcher from './src/components/InAppNotificationWatcher';

import PrescriptionRequiredModalHost from './src/components/PrescriptionRequiredModalHost';
import AppUpdateHost from './src/components/AppUpdateHost';

import * as Sentry from '@sentry/react-native';
import {
  initializeOneSignal,
} from './src/services/pushNotificationService';
import { initMetaAppEvents } from './src/services/metaAppEvents';

import {
  setupOneSignalInAppListeners,
} from './src/services/inAppNotificationService';

// =====================================================
// TOAST CONFIG
// =====================================================

const AppToast = ({
  text2,
  text2Style,
  borderColor,
}: {
  text2?: string;
  text2Style?: any;
  borderColor: string;
}) => (
  <View style={[toastStyles.card, { borderLeftColor: borderColor }]}>
    <Text style={[toastStyles.message, text2Style]}>
      {text2}
    </Text>
  </View>
);

const toastConfig = {
  success: (props: any) => (
    <AppToast
      text2={props.text2}
      text2Style={props.text2Style}
      borderColor="#0D614E"
    />
  ),
  error: (props: any) => (
    <AppToast
      text2={props.text2}
      text2Style={props.text2Style}
      borderColor="#F43F5E"
    />
  ),
};

const toastStyles = StyleSheet.create({
  card: {
    width: '90%',
    minHeight: 52,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderLeftWidth: 5,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginTop: 10,
    alignSelf: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    fontFamily: Fonts.PoppinsMedium,
  },
});


// console.log = () => { };
// console.warn = () => { };
// console.error = () => { };


// Sentry.init({
//   dsn: 'https://207c5547f95ff58010564e7a7677c49a@o4512060861972480.ingest.us.sentry.io/4512060889104384',
// }); 

Sentry.init({
  dsn: 'https://9001d42ecc147294f70d0b65cfefbde5@o4512179016237056.ingest.us.sentry.io/4512179028295680',
});

const App = () => {


  useEffect(() => {
    // Init SDK only — do NOT ask notification permission on cold start.
    // Permission is requested after OTP verify (OtpVerify screen).
    initializeOneSignal().then(() => {
      setupOneSignalInAppListeners();
    });
    initMetaAppEvents();
    startDeepLinkListener();
  }, []);


  // ===================================================
  // UI
  // ===================================================

  return (

    <GestureHandlerRootView
      style={{
        flex: 1,
      }}
    >

      <SafeAreaProvider>

        <Provider
          store={store}
        >


          <VideoCallProvider>

            <LocationProvider>

              <View
                style={{
                  flex: 1,
                }}
              >

                <AppDataInitializer />

                <Navigator />

                <FloatingVideoOverlay />

                <WishlistToastBar />

                <CartAddedToastBar />

                <CustomNotification
                  ref={registerInAppNotificationRef}
                  onPress={data =>
                    handleNotificationNavigation(navigationRef, data)
                  }
                />

                <InAppNotificationWatcher />

                <PrescriptionRequiredModalHost />

                <AppUpdateHost />

                <Toast
                  config={toastConfig}
                />

              </View>

            </LocationProvider>

          </VideoCallProvider>

        </Provider>

      </SafeAreaProvider>

    </GestureHandlerRootView>

  );
};


export default Sentry.wrap(App);
