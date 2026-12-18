
import React, { useState } from "react";
import { View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { enableScreens } from "react-native-screens";
import {
  NavigationContainer,
  useNavigation,
} from "@react-navigation/native";
import Login from "../screens/auth/Login";
import OtpVerify from "../screens/auth/OtpVerify";
import AccessModeScreen from "../screens/auth/AccessModeScreen";
import CompleteDetailsScreen from "../screens/auth/CompleteDetailsScreen";
import Splash from "../screens/auth/Splash";
import HomePage from "../screens/home/HomePage";
import ProfilePage from "../screens/profile/ProfilePage";
import { useNetworkStatus } from "../hooks/useDebaunce";
import CustomeTab from "../components/CustomeTab";
import AppointmentScreen from "../screens/profile/Appointment";
import AppointmentDetailsScreen from "../screens/profile/AppointmentDetails";
import { RootBottomParamList, RootStackParamList } from "../../type";
import PatientDetails from "../screens/patient/PatientDetails";
import TermsCondition from "../screens/TermsCondition";
import PolicyDetailScreen from "../screens/legal/PolicyDetailScreen";
import PolicyAcceptScreen from "../screens/legal/PolicyAcceptScreen";
import LegalPoliciesHubScreen from "../screens/legal/LegalPoliciesHubScreen";
import PrivacyCenterScreen from "../screens/legal/PrivacyCenterScreen";
import FeedbackInformationScreen from "../screens/legal/FeedbackInformationScreen";
import Onboarding from "../screens/auth/Onboarding";
import PatientFAQ from "../screens/PatientFAQ";
import OrderDetailsScreen from "../screens/orders/OrderDetailsScreen";
import OrderHistory from "../screens/orders/OrderHistory";
import ReturnRequestScreen from "../screens/orders/ReturnRequestScreen";
import ReturnDetailsScreen from "../screens/orders/ReturnDetailsScreen";
import ProductsScreen from "../screens/products/ProductsScreen";
import ProductSearchScreen from "../screens/products/ProductSearchScreen";
import CategoryProductsScreen from "../screens/products/CategoryProductsScreen";
import ProductSectionScreen from "../screens/products/ProductSectionScreen";
import TopCategories from "../screens/products/TopCategories";
import ProductDetails from "../screens/products/ProductDetails";
import ReviewPage from "../screens/products/ReviewPage";
import ShareExperienceScreen from "../screens/reviews/ShareExperienceScreen";
import MyCart from "../screens/cart/MyCart";
import Checkout from "../screens/products/Checkout";
import MedicalRecords from "../screens/profile/MedicalRecords";
import OrderConfirmation from "../screens/products/OrderConfirmation";
import MedicineScreen from "../screens/medicines/MedicineScreen";
import FAQScreen from "../screens/profile/FAQScreen";
import HelpCenterScreen from "../screens/profile/HelpCenter";
import SettingsScreen from "../screens/profile/Settings";
import PaymentsScreen from "../screens/profile/PaymentScreen";
import TransactionDetailsScreen from "../screens/profile/TransactionDetailsScreen";
import NotificationsScreen from "../screens/NotificationsScreen";
import ManageAdrees from "../screens/ManageAdrees";
import Prescription from "../screens/medicines/Prescription";
import VerifyPresciption from "../screens/medicines/VerifyPresciption";
import MedicineCheckOut from "../screens/medicines/CheckOut";
import OrderStatus from "../screens/medicines/OrderStatus";
import Wishlist from "../screens/profile/Wishlist";
import RewardsScreen from "../screens/profile/RewardsScreen";
import MedicalHistory from "../screens/MedicalHistory";
import AssessmentType from "../screens/AssesmentType";
import MentorProfile from "../screens/mentor/MentorProfile";
import YogaScreen from "../screens/mentor/YogaScreen";
import YogaSession from "../screens/mentor/YogaSession";
import DietScreen from "../screens/mentor/DietScreen";
import DietPlanDetailScreen from "../screens/mentor/DietPlanDetailScreen";
import MealDetails from "../screens/mentor/MealDetails";
import WeeklyMeal from "../screens/mentor/WeeklyMeal";
import ConsultMentor from "../screens/mentor/ConsultMentor";
import MentorCheckout from "../screens/mentor/MentorCheckout";
import MentorOrder from "../screens/mentor/MentorOrder";
import WelcomeScreen from "../screens/auth/WelcomeScree";
import RefundScreen from "../screens/mentor/RefundScreen";
import ExchangeScreen from "../screens/mentor/ExchangeScreen";
import MedicalReceipt from "../screens/consult/MedicalReceipt";
import ConsultHistory from "../screens/consult/ConsultHistory";
import AllDoctors from "../screens/consult/AllDoctors";
import DoctorSlot from "../screens/consult/DoctorSlot";
import DoctorProfile from "../screens/consult/DoctorProfile";
import BookingConfrimScreen from "../screens/consult/BookingConfirmScreen";
import AddCalendar from "../screens/consult/AddCalendar";
import CategoryDoctor from "../screens/consult/CategoryDoctor";
import OrangeLabScreen from "../screens/home/OrangeLabScreen";
import PackagesScreen from "../screens/home/PackagesScreen";
import MyPlansScreen from "../screens/profile/MyPlansScreen";
import MyDietsScreen from "../screens/profile/MyDietsScreen";
import DoctorSlipScreen from "../screens/consult/DoctorSlip";
import MultipleDoctorSlip from "../screens/consult/MultipleDoctorSlip";
import DoctorConsultationHistoryScreen from "../screens/consult/DoctorConsultationHistoryScreen";
import NetworkError from "../screens/NetworkError";
import AddEditAddress from "../components/AddEditAddress";
import LocationPickerScreen from "../screens/LocationPickerScreen";
import PrakritiProfile from "../screens/auth/PrakritiProfile";
import PrescriptionDetail from "../screens/profile/PrescriptionDetail";
import EditProfile from "../screens/profile/EditProfile";
import RazorpayScreen from "../screens/payment/RazorpayScreen";
import AddEditPatientDetail from "../screens/patient/AddEditPatientDetail";
import AllFavDoctors from "../screens/consult/AllFAvDoctor";
import ConsultHome from "../screens/consult/ConsultHome";
import ReviewGalleryScreen from "../components/ReviewGalleryScreen";
import { navigationRef } from "./navigationRef";
import { flushPendingNotificationNavigation } from "../screens/notifications/notificationRouter";
import PatientVideoCall from "../screens/consult/PatientVideoCall";
<<<<<<< Updated upstream
import { ScrollHideProvider } from "../context/ScrollHideContext";
import { useHomeExitBackHandler } from "../hooks/useHomeExitBackHandler";
=======
import ChatScreen from "../screens/profile/ChatScreen";
import { ChatContainer } from "../chatSystem/components/chat/chatContainer";
>>>>>>> Stashed changes

enableScreens();

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<RootBottomParamList>();
import { defaultStackOptions, getStackScreenOptions } from "./screenOptions";
import ChatScreen from "../screens/profile/ChatScreen";

const TabStack = () => {
  return (
    <ScrollHideProvider>
      <Tab.Navigator
        initialRouteName="Home"
        tabBar={(props) => <CustomeTab {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { flex: 1 },
        }}
      >
        <Tab.Screen name="Home" component={HomePage} />
        <Tab.Screen name="Products" component={ProductsScreen} />
        <Tab.Screen
          name="MyCart"
          component={MyCart}
          options={{ tabBarLabel: 'Cart' }}
        />
        <Tab.Screen name="Medicines" component={MedicineScreen} />
        <Tab.Screen name="Consult" component={ConsultHome} />
        <Tab.Screen name="Profile" component={ProfilePage} />
      </Tab.Navigator>
    </ScrollHideProvider>
  );
};

const HomeStackNavigator = () => (
  <Stack.Navigator
    initialRouteName="TabStack"
    screenOptions={({ route }) => getStackScreenOptions(route.name)}
  >
    <Stack.Screen name="TabStack" component={TabStack} />
    <Stack.Screen name="OrderHistory" component={OrderHistory} />
    <Stack.Screen name="OrderDetailsScreen" component={OrderDetailsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="ReturnRequestScreen" component={ReturnRequestScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="ReturnDetailsScreen" component={ReturnDetailsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="Appointments" component={AppointmentScreen} />
    <Stack.Screen name="PatientDetails" component={PatientDetails} />
    <Stack.Screen name="PatientFAQ" component={PatientFAQ} />
    <Stack.Screen name="Onboarding" component={Onboarding} />
    <Stack.Screen
      name="AccessMode"
      component={AccessModeScreen}
      options={{ headerShown: false, animation: 'slide_from_right' }}
    />
    <Stack.Screen
      name="CompleteDetails"
      component={CompleteDetailsScreen}
      options={{ headerShown: false, animation: 'slide_from_bottom' }}
    />
    <Stack.Screen name="TermsCondition" component={TermsCondition} />
    <Stack.Screen
      name="PolicyAccept"
      component={PolicyAcceptScreen}
      options={{ gestureEnabled: false, headerBackVisible: false }}
    />

    <Stack.Screen name="PolicyDetail" component={PolicyDetailScreen} />
    <Stack.Screen name="LegalPoliciesHub" component={LegalPoliciesHubScreen} />
    <Stack.Screen name="PrivacyCenter" component={PrivacyCenterScreen} />
    <Stack.Screen name="FeedbackInformation" component={FeedbackInformationScreen} />
    <Stack.Screen name="TopCategories" component={TopCategories} />
    <Stack.Screen name="AddEditPatientDetail" component={AddEditPatientDetail} />
    <Stack.Screen name="AppointmentDetails" component={AppointmentDetailsScreen} />
    <Stack.Screen name="ProductDetails" component={ProductDetails} />
    <Stack.Screen name="ReviewPage" component={ReviewPage} />
    <Stack.Screen name="ShareExperienceScreen" component={ShareExperienceScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="MyCart" component={MyCart} />
    <Stack.Screen name="Checkout" component={Checkout} />
    <Stack.Screen name="MedicalRecords" component={MedicalRecords} />
    <Stack.Screen name="OrderConfirmation" component={OrderConfirmation} />
    <Stack.Screen name="MedicineScreen" component={MedicineScreen} />
    <Stack.Screen name="ProductsScreen" component={ProductsScreen} />
    <Stack.Screen name="FAQScreen" component={FAQScreen} />
    <Stack.Screen name="HelpCenterScreen" component={HelpCenterScreen} />
    <Stack.Screen name="Settings" component={SettingsScreen} />
    <Stack.Screen name="PaymentsScreen" component={PaymentsScreen} />
    <Stack.Screen name="TransactionDetailsScreen" component={TransactionDetailsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="Prescription" component={Prescription} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="SearchScreen" component={ProductSearchScreen} />
    <Stack.Screen name="CategoryProducts" component={CategoryProductsScreen} />
    <Stack.Screen
      name="ProductSection"
      component={ProductSectionScreen}
      options={{ headerShown: false, animation: 'slide_from_right' }}
    />
    <Stack.Screen name="ManageAdrees" component={ManageAdrees} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="VerifyPresciption" component={VerifyPresciption} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="MedicineCheckOut" component={MedicineCheckOut} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="OrderStatus" component={OrderStatus} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="Wishlist" component={Wishlist} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="Rewards" component={RewardsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="MedicalHistory" component={MedicalHistory} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="AssessmentType" component={AssessmentType} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="Mentor" component={MentorProfile} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="YogaScreen" component={YogaScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="DietScreen" component={DietScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="DietPlanDetail" component={DietPlanDetailScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="MealDetails" component={MealDetails} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="WeeklyMeal" component={WeeklyMeal} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="YogaSession" component={YogaSession} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="MentorCheckout" component={MentorCheckout} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="ConsultMentor" component={ConsultMentor} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="MentorOrder" component={MentorOrder} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="WelcomeScreen" component={WelcomeScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="History" component={OrderHistory} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="PrakritiProfile" component={PrakritiProfile} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="RefundScreen" component={RefundScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="ExchangeScreen" component={ExchangeScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="MedicalReceipt" component={MedicalReceipt} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="ConsultHistory" component={ConsultHistory} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="AllDoctors" component={AllDoctors} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="DoctorSlot" component={DoctorSlot} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="DoctorProfile" component={DoctorProfile} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="BookingConfrimScreen" component={BookingConfrimScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="AddCalendar" component={AddCalendar} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="CategoryDoctor" component={CategoryDoctor} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="OrangeLabScreen" component={OrangeLabScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="PackagesScreen" component={PackagesScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="MyPlansScreen" component={MyPlansScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="MyDietsScreen" component={MyDietsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="DoctorSlipScreen" component={DoctorSlipScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="AddEditAddress" component={AddEditAddress} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="LocationPickerScreen" component={LocationPickerScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="MultipleDoctorSlip" component={MultipleDoctorSlip} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="DoctorConsultationHistory" component={DoctorConsultationHistoryScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="PrescriptionDetail" component={PrescriptionDetail} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="EditProfile" component={EditProfile} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="RazorpayScreen" component={RazorpayScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="FavDoctors" component={AllFavDoctors} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="ConsultScreen" component={ConsultHome} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="ReviewGalleryScreen" component={ReviewGalleryScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="PatientVideoCallScreen" component={PatientVideoCall} options={{ headerShown: false, animation: 'slide_from_right' }} />
    <Stack.Screen name="ChatScreen" component={ChatScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
  </Stack.Navigator>
);

const HomeStack = () => {
<<<<<<< Updated upstream
  const navigation = useNavigation();
  useHomeExitBackHandler(navigation);
=======
  return (
    <Stack.Navigator initialRouteName="TabStack" screenOptions={hideHeader}>
      <Stack.Screen name="TabStack" component={TabStack} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="OrderHistory" component={OrderHistory} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="Appointments" component={AppointmentScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="PatientDetails" component={PatientDetails} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="PatientFAQ" component={PatientFAQ} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="Onboarding" component={Onboarding} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="TermsCondition" component={TermsCondition} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="TopCategories" component={TopCategories} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="AddEditPatientDetail" component={AddEditPatientDetail} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="AppointmentDetails" component={AppointmentDetailsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="ProductDetails" component={ProductDetails} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="ReviewPage" component={ReviewPage} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="MyCart" component={MyCart} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="Checkout" component={Checkout} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="MedicalRecords" component={MedicalRecords} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="OrderConfirmation" component={OrderConfirmation} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="MedicineScreen" component={MedicineScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="ProductsScreen" component={ProductsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="FAQScreen" component={FAQScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="HelpCenterScreen" component={HelpCenterScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="Settings" component={SettingsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="PaymentsScreen" component={PaymentsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="SOSPayment" component={SOSPayment} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="EmergencySOS" component={EmergencySOS} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="SOSCancel" component={SOSCancelScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="SOSConfirmed" component={SOSConfirmed} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="SOSRequest" component={SOSRequest} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="Prescription" component={Prescription} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="SearchScreen" component={Prescription} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="ManageAdrees" component={ManageAdrees} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="VerifyPresciption" component={VerifyPresciption} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="MedicineCheckOut" component={MedicineCheckOut} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="OrderStatus" component={OrderStatus} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="Wishlist" component={Wishlist} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="MedicalHistory" component={MedicalHistory} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="AssessmentType" component={AssessmentType} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="Mentor" component={MentorProfile} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="YogaScreen" component={YogaScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="DietScreen" component={DietScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="MealDetails" component={MealDetails} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="WeeklyMeal" component={WeeklyMeal} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="YogaSession" component={YogaSession} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="MentorCheckout" component={MentorCheckout} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="ConsultMentor" component={ConsultMentor} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="MentorOrder" component={MentorOrder} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="WelcomeScreen" component={WelcomeScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="History" component={OrderHistory} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="PrakritiProfile" component={PrakritiProfile} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="RefundScreen" component={RefundScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="ExchangeScreen" component={ExchangeScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="MedicalReceipt" component={MedicalReceipt} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="ConsultHistory" component={ConsultHistory} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="AllDoctors" component={AllDoctors} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="DoctorSlot" component={DoctorSlot} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="DoctorProfile" component={DoctorProfile} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="BookingConfrimScreen" component={BookingConfrimScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="AddCalendar" component={AddCalendar} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="CategoryDoctor" component={CategoryDoctor} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="DoctorSlipScreen" component={DoctorSlipScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="AddEditAddress" component={AddEditAddress} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="LocationPickerScreen" component={LocationPickerScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="MultipleDoctorSlip" component={MultipleDoctorSlip} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="PrescriptionDetail" component={PrescriptionDetail} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="EditProfile" component={EditProfile} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="RazorpayScreen" component={RazorpayScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="FavDoctors" component={AllFavDoctors} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="consultHome" component={consultHome} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="ReviewGalleryScreen" component={ReviewGalleryScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="PatientVideoCallScreen" component={PatientVideoCall} options={{ headerShown: false, animation: 'slide_from_right' }} />
      <Stack.Screen name="ChatScreen" component={ChatScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
       <Stack.Screen 
          name="ChatContainer" 
          options={{ headerShown: false, animation: 'slide_from_right' }}
        >
          {(props) => (
            <ChatContainer
              appointmentId="a059b339-296b-42c0-8e4c-7cba0b62e4c5"
              role="patient"
              doctorName="Dr. Mohit Beniwal"
              patientName="Sonam Wangchu"
              onBack={() => props.navigation.goBack()}
            />
          )}
        </Stack.Screen>
        {/* <Stack.Screen name="ChatContainer" component={ChatContainer} options={{ headerShown: false, animation: 'slide_from_right' }} /> */}
    </Stack.Navigator>
  );
};
>>>>>>> Stashed changes

  return <HomeStackNavigator />;
};

// 🔥 AUTH STACK
const AuthStack = () => {
  return (
    <Stack.Navigator initialRouteName="Login" screenOptions={defaultStackOptions}>
      <Stack.Screen name="Login" component={Login} options={{
        headerShown: false,
        animation: 'slide_from_right',
      }} />
      <Stack.Screen name="OtpVerify" component={OtpVerify} options={{
        headerShown: false,
        animation: 'slide_from_right',
      }} />
      <Stack.Screen name="PolicyDetail" component={PolicyDetailScreen} />
      <Stack.Screen name="LegalPoliciesHub" component={LegalPoliciesHubScreen} />
    </Stack.Navigator>
  );
};

// 🔥 SPLASH STACK
const SplashStack = () => {
  return (
    <Stack.Navigator screenOptions={defaultStackOptions}>
      <Stack.Screen name="Splash" component={Splash} options={{
        headerShown: false,
        animation: 'slide_from_right',
      }} />
    </Stack.Navigator>
  );
};

const MainNavigator = () => {
  return (
    <Stack.Navigator initialRouteName="SplashStack" screenOptions={defaultStackOptions}>
      <Stack.Screen name="SplashStack" component={SplashStack} />
      <Stack.Screen name="Welcome" component={WelcomeScreen} />
      <Stack.Screen name="AuthStack" component={AuthStack} />
      <Stack.Screen
        name="HomeStack"
        component={HomeStack}
        options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}
      />
    </Stack.Navigator>
  );
};

// 🔥 ROOT NAVIGATOR
const Navigator = () => {
  const isConnected = useNetworkStatus();
  const [forceOnline, setForceOnline] = useState(false);
  const showOffline = isConnected === false && !forceOnline;

  // When NetInfo recovers, clear the manual override
  React.useEffect(() => {
    if (isConnected !== false) {
      setForceOnline(false);
    }
  }, [isConnected]);

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={() => {
        flushPendingNotificationNavigation();
      }}
    >
      {/* Keep MainNavigator mounted so Wi‑Fi/cellular flaps never wipe app state */}
      <MainNavigator />
      {showOffline ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999 }}>
          <NetworkError onRetry={() => setForceOnline(true)} />
        </View>
      ) : null}
    </NavigationContainer>
  );
};
export default Navigator;