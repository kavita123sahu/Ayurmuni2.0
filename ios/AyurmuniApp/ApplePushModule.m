#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <UserNotifications/UserNotifications.h>
#import <UIKit/UIKit.h>
#import <AVFoundation/AVFoundation.h>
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

static BOOL AyurmuniNameLooksLikeCheckout(NSString *name) {
  if (name.length == 0) {
    return NO;
  }
  NSArray<NSString *> *needles = @[
    @"Cashfree", @"Checkout", @"CFDrop", @"CFPayment", @"CFPG",
    @"PaymentSuccess", @"Razorpay", @"PGSDK"
  ];
  for (NSString *needle in needles) {
    if ([name rangeOfString:needle options:NSCaseInsensitiveSearch].location != NSNotFound) {
      return YES;
    }
  }
  return NO;
}

static void AyurmuniDismissPresentedTree(UIViewController *vc) {
  if (vc == nil) {
    return;
  }
  if (vc.presentedViewController != nil) {
    [vc dismissViewControllerAnimated:NO completion:nil];
  }
  for (UIViewController *child in vc.childViewControllers) {
    AyurmuniDismissPresentedTree(child);
  }
  if ([vc isKindOfClass:[UINavigationController class]]) {
    for (UIViewController *child in ((UINavigationController *)vc).viewControllers) {
      AyurmuniDismissPresentedTree(child);
    }
  }
  if ([vc isKindOfClass:[UITabBarController class]]) {
    for (UIViewController *child in ((UITabBarController *)vc).viewControllers) {
      AyurmuniDismissPresentedTree(child);
    }
  }
}

static BOOL AyurmuniDismissCheckoutWindows(void) {
  BOOL closed = NO;
  UIWindow *appWindow = nil;
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]]) {
      continue;
    }
    for (UIWindow *window in ((UIWindowScene *)scene).windows) {
      UIViewController *root = window.rootViewController;
      NSString *rootName = NSStringFromClass(root.class);
      BOOL checkoutWindow = AyurmuniNameLooksLikeCheckout(rootName);
      if (checkoutWindow) {
        window.hidden = YES;
        closed = YES;
      } else if (window.isKeyWindow || appWindow == nil) {
        appWindow = window;
      }

      UIViewController *top = root;
      while (top.presentedViewController != nil) {
        top = top.presentedViewController;
      }
      if (top != nil && top != root) {
        NSString *topName = NSStringFromClass(top.class);
        if (AyurmuniNameLooksLikeCheckout(topName) || top.presentingViewController != nil) {
          [top.presentingViewController dismissViewControllerAnimated:NO completion:nil];
          closed = YES;
        }
      }
      AyurmuniDismissPresentedTree(root);
    }
  }
  if (appWindow != nil && !appWindow.isKeyWindow) {
    [appWindow makeKeyAndVisible];
  }
  return closed;
}

RCT_EXPORT_METHOD(dismissPresented:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    AyurmuniDismissCheckoutWindows();
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.35 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
      AyurmuniDismissCheckoutWindows();
    });
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.9 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
      AyurmuniDismissCheckoutWindows();
    });
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.6 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
      BOOL closed = AyurmuniDismissCheckoutWindows();
      resolve(@(closed));
    });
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

@interface CallPermissions : NSObject <RCTBridgeModule>
@end

@implementation CallPermissions

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

static BOOL AyurmuniCameraGranted(void)
{
  return [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo] == AVAuthorizationStatusAuthorized;
}

static BOOL AyurmuniMicGranted(void)
{
  return [[AVAudioSession sharedInstance] recordPermission] == AVAudioSessionRecordPermissionGranted;
}

static void AyurmuniActivateCallAudioSession(void)
{
  NSError *sessionError = nil;
  AVAudioSession *session = [AVAudioSession sharedInstance];
  [session setCategory:AVAudioSessionCategoryPlayAndRecord
           withOptions:AVAudioSessionCategoryOptionDefaultToSpeaker |
                       AVAudioSessionCategoryOptionAllowBluetooth
                 error:&sessionError];
  [session setMode:AVAudioSessionModeVoiceChat error:&sessionError];
  [session setActive:YES error:&sessionError];
}

RCT_EXPORT_METHOD(check:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve(@{
    @"camera": @(AyurmuniCameraGranted()),
    @"microphone": @(AyurmuniMicGranted()),
  });
}

RCT_EXPORT_METHOD(request:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  // Ask camera first, then mic — sequential so both system prompts appear clearly
  void (^finish)(BOOL, BOOL) = ^(BOOL cameraGranted, BOOL micGranted) {
    dispatch_async(dispatch_get_main_queue(), ^{
      if (cameraGranted && micGranted) {
        AyurmuniActivateCallAudioSession();
      }
      resolve(@{
        @"camera": @(cameraGranted),
        @"microphone": @(micGranted),
        @"granted": @(cameraGranted && micGranted),
      });
    });
  };

  void (^requestMic)(BOOL) = ^(BOOL cameraGranted) {
    AVAudioSessionRecordPermission micStatus = [[AVAudioSession sharedInstance] recordPermission];
    if (micStatus == AVAudioSessionRecordPermissionGranted) {
      finish(cameraGranted, YES);
      return;
    }
    if (micStatus == AVAudioSessionRecordPermissionUndetermined) {
      [[AVAudioSession sharedInstance] requestRecordPermission:^(BOOL granted) {
        finish(cameraGranted, granted);
      }];
      return;
    }
    finish(cameraGranted, NO);
  };

  AVAuthorizationStatus camStatus = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo];
  if (camStatus == AVAuthorizationStatusAuthorized) {
    requestMic(YES);
    return;
  }
  if (camStatus == AVAuthorizationStatusNotDetermined) {
    [AVCaptureDevice requestAccessForMediaType:AVMediaTypeVideo completionHandler:^(BOOL granted) {
      requestMic(granted);
    }];
    return;
  }
  // Already denied — still try mic so both statuses are accurate
  requestMic(NO);
}

@end
