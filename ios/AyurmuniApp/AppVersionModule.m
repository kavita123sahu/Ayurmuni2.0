#import <React/RCTBridgeModule.h>

@interface AppVersion : NSObject <RCTBridgeModule>
@end

@implementation AppVersion

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

RCT_EXPORT_METHOD(getInstalledVersion:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  NSString *version =
    [[NSBundle mainBundle] objectForInfoDictionaryKey:@"CFBundleShortVersionString"] ?: @"";
  NSString *build =
    [[NSBundle mainBundle] objectForInfoDictionaryKey:@"CFBundleVersion"] ?: @"";

  if (version.length == 0 || build.length == 0) {
    reject(@"APP_VERSION_ERROR", @"Unable to read installed app version", nil);
    return;
  }

  resolve(@{
    @"version": version,
    @"build": build,
  });
}

@end
