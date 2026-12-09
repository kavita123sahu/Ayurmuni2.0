#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <UserNotifications/UserNotifications.h>
#import <UIKit/UIKit.h>
#import <OneSignalFramework/OneSignalFramework.h>

@import FirebaseMessaging;

void AyurmuniDeliverAPNsToken(NSData *deviceToken) {
  if (deviceToken.length == 0) {
    return;
  }
  [OneSignal.Notifications didRegisterForRemoteNotificationsWithDeviceToken:deviceToken];
}

void AyurmuniDeliverAPNsFailure(NSError *error) {
  if (error == nil) {
    return;
  }
  [OneSignal.Notifications didFailToRegisterForRemoteNotificationsWithError:error];
}

void AyurmuniDeliverRemoteNotification(NSDictionary *userInfo, void (^completion)(UIBackgroundFetchResult)) {
  NSDictionary *payload = userInfo ?: @{};
  [[FIRMessaging messaging] appDidReceiveMessage:payload];
  [OneSignal.Notifications didReceiveRemoteNotification:payload
                               completionHandler:completion ?: ^(UIBackgroundFetchResult result) {
                                 (void)result;
                               }];
}

void AyurmuniDeliverWillPresent(NSDictionary *userInfo) {
  NSDictionary *payload = userInfo ?: @{};
  [[FIRMessaging messaging] appDidReceiveMessage:payload];
  [OneSignal.Notifications willPresentNotificationWithPayload:payload
                                                   completion:^(OSNotification *notification) {
                                                     (void)notification;
                                                   }];
}

void AyurmuniDeliverNotificationResponse(UNNotificationResponse *response) {
  if (response == nil) {
    return;
  }
  [OneSignal.Notifications didReceiveNotificationResponse:response];
}

static NSString *const AyurmuniFCMTokenNotification = @"AyurmuniFCMToken";

@interface ApplePushToken : RCTEventEmitter <RCTBridgeModule>
@end

@implementation ApplePushToken {
  BOOL _hasListeners;
}

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

- (NSArray<NSString *> *)supportedEvents
{
  return @[@"ApplePushTokenRefresh"];
}

- (void)startObserving
{
  _hasListeners = YES;
  [[NSNotificationCenter defaultCenter] addObserver:self
                                           selector:@selector(onTokenNotification:)
                                               name:AyurmuniFCMTokenNotification
                                             object:nil];
}

- (void)stopObserving
{
  _hasListeners = NO;
  [[NSNotificationCenter defaultCenter] removeObserver:self
                                                  name:AyurmuniFCMTokenNotification
                                                object:nil];
}

- (void)onTokenNotification:(NSNotification *)note
{
  if (!_hasListeners) {
    return;
  }
  NSString *token = note.userInfo[@"token"];
  if (token.length == 0) {
    return;
  }
  [self sendEventWithName:@"ApplePushTokenRefresh" body:@{@"token": token}];
}

RCT_EXPORT_METHOD(registerIfAllowed:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    UNUserNotificationCenter *center = [UNUserNotificationCenter currentNotificationCenter];
    [center getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings) {
      BOOL allowed = settings.authorizationStatus == UNAuthorizationStatusAuthorized
        || settings.authorizationStatus == UNAuthorizationStatusProvisional
        || settings.authorizationStatus == UNAuthorizationStatusEphemeral;
      if (allowed) {
        dispatch_async(dispatch_get_main_queue(), ^{
          [[UIApplication sharedApplication] registerForRemoteNotifications];
        });
      }
      resolve(@(allowed));
    }];
  });
}

RCT_EXPORT_METHOD(requestPermission:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    UNUserNotificationCenter *center = [UNUserNotificationCenter currentNotificationCenter];
    [center requestAuthorizationWithOptions:(UNAuthorizationOptionAlert | UNAuthorizationOptionSound | UNAuthorizationOptionBadge)
                          completionHandler:^(BOOL granted, NSError *error) {
      if (error != nil) {
        reject(@"apns_permission", error.localizedDescription, error);
        return;
      }
      if (granted) {
        dispatch_async(dispatch_get_main_queue(), ^{
          [[UIApplication sharedApplication] registerForRemoteNotifications];
        });
      }
      resolve(@(granted));
    }];
  });
}

RCT_EXPORT_METHOD(dismissPresented:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    UIWindow *window = nil;
    for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
      if (scene.activationState != UISceneActivationStateForegroundActive) {
        continue;
      }
      if (![scene isKindOfClass:[UIWindowScene class]]) {
        continue;
      }
      for (UIWindow *candidate in ((UIWindowScene *)scene).windows) {
        if (candidate.isKeyWindow) {
          window = candidate;
          break;
        }
      }
    }
    UIViewController *root = window.rootViewController;
    if (root.presentedViewController == nil) {
      resolve(@(NO));
      return;
    }
    [root dismissViewControllerAnimated:YES completion:^{
      resolve(@(YES));
    }];
  });
}

RCT_EXPORT_METHOD(getToken:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  [[FIRMessaging messaging] tokenWithCompletion:^(NSString *token, NSError *error) {
    if (token.length > 0) {
      resolve(token);
      return;
    }
    reject(
      @"fcm_token",
      error.localizedDescription ?: @"FCM token is not ready yet",
      error
    );
  }];
}

@end
