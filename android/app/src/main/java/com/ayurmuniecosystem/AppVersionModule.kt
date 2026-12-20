package com.ayurmuniecosystem

import android.content.pm.PackageManager
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableNativeMap

class AppVersionModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "AppVersion"

  @ReactMethod
  fun getInstalledVersion(promise: Promise) {
    try {
      val packageInfo =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          reactContext.packageManager.getPackageInfo(
            reactContext.packageName,
            PackageManager.PackageInfoFlags.of(0),
          )
        } else {
          @Suppress("DEPRECATION")
          reactContext.packageManager.getPackageInfo(reactContext.packageName, 0)
        }

      val versionName = packageInfo.versionName ?: ""
      val versionCode =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          packageInfo.longVersionCode.toString()
        } else {
          @Suppress("DEPRECATION")
          packageInfo.versionCode.toString()
        }

      val result = WritableNativeMap()
      result.putString("version", versionName)
      result.putString("build", versionCode)
      promise.resolve(result)
    } catch (error: Exception) {
      promise.reject("APP_VERSION_ERROR", error)
    }
  }
}
