#import <UIKit/UIKit.h>
#import <UserNotifications/UserNotifications.h>

void AyurmuniDeliverAPNsToken(NSData * _Nonnull deviceToken);
void AyurmuniDeliverAPNsFailure(NSError * _Nonnull error);
void AyurmuniDeliverRemoteNotification(NSDictionary * _Nonnull userInfo, void (^ _Nonnull completion)(UIBackgroundFetchResult));
void AyurmuniDeliverWillPresent(NSDictionary * _Nonnull userInfo);
void AyurmuniDeliverNotificationResponse(UNNotificationResponse * _Nonnull response);
