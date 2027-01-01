import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

export const defaultStackOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'slide_from_right',
  animationDuration: 280,
  gestureEnabled: true,
  // Full-screen back swipe steals card taps on iOS. Edge swipe still goes back.
  fullScreenGestureEnabled: false,
  contentStyle: {
    flex: 1,
  },
};

export const tabRootOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'fade',
  animationDuration: 200,
  // iOS 26 turns a full-screen back swipe on when this is left unset, and that
  // swipe cancels card taps. Edge swipe stays available on pushed screens.
  fullScreenGestureEnabled: false,
};

export const listStackOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'slide_from_right',
  animationDuration: 280,
  gestureEnabled: true,
  fullScreenGestureEnabled: false,
};

export const modalStackOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'fade_from_bottom',
  animationDuration: 300,
  gestureEnabled: true,
  fullScreenGestureEnabled: false,
};

export const productStackOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'slide_from_bottom',
  animationDuration: 320,
  gestureEnabled: true,
  fullScreenGestureEnabled: false,
};

export const detailStackOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'slide_from_bottom',
  animationDuration: 300,
  gestureEnabled: true,
  fullScreenGestureEnabled: false,
};

/** Screens that open as lists — keep horizontal slide */
export const LIST_STACK_SCREENS = new Set([
  'OrderHistory',
  'History',
  'AllDoctors',
  'generalconsultationScreen',
  'FavDoctors',
  'ConsultHistory',
  'CategoryDoctor',
  'OrangeLabScreen',
  'PackagesScreen',
  'MyPlansScreen',
  'MyDietsScreen',
  'ReferralsScreen',
  'Notifications',
  'PatientFAQ',
  'MedicalHistory',
  'AssessmentType',
  'LocationPickerScreen',
  'AddEditAddress',
  'PrakritiProfile',
  'Onboarding',
  'FAQScreen',
  'HelpCenterScreen',
  'TermsCondition',
  'PolicyDetail',
  'LegalPoliciesHub',
  'PrivacyCenter',
  'FeedbackInformation',
  'Rewards',
  'Profile',
  'Consult',
  'DietScreen',
  'DietPlanDetail',
  'BookingConfrimScreen',
  'MedicineScreen',
  'ProductsScreen',
  'FavDoctors',
  'SearchScreen',
  'ProductDetails',
  'ReviewPage',
]);

export const MODAL_STACK_SCREENS = new Set(['MyCart', 'Checkout']);

export const getStackScreenOptions = (
  screenName: string,
): NativeStackNavigationOptions => {
  if (screenName === 'TabStack') return tabRootOptions;
  if (MODAL_STACK_SCREENS.has(screenName)) return modalStackOptions;
  if (LIST_STACK_SCREENS.has(screenName)) return listStackOptions;
  return detailStackOptions;
};
