#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <UserNotifications/UserNotifications.h>
#import <UIKit/UIKit.h>

@import FirebaseMessaging;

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
