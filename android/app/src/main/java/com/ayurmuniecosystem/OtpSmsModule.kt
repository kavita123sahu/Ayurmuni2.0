package com.ayurmuniecosystem

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.android.gms.auth.api.phone.SmsRetriever
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Status

class OtpSmsModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext),
  ActivityEventListener,
  LifecycleEventListener {

  private var receiverRegistered = false
  private var pendingConsentIntent: Intent? = null
  private var lastCode: String? = null
  private var consentLauncher: ActivityResultLauncher<Intent>? = null
  private var launcherActivity: ComponentActivity? = null
  private val mainHandler = Handler(Looper.getMainLooper())

  private val smsReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      if (SmsRetriever.SMS_RETRIEVED_ACTION != intent.action) {
        return
      }
      val extras = intent.extras ?: return
      val status = extras.get(SmsRetriever.EXTRA_STATUS) as? Status ?: return
      when (status.statusCode) {
        CommonStatusCodes.SUCCESS -> {
          val consentIntent =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
              extras.getParcelable(SmsRetriever.EXTRA_CONSENT_INTENT, Intent::class.java)
            } else {
              @Suppress("DEPRECATION")
              extras.getParcelable(SmsRetriever.EXTRA_CONSENT_INTENT)
            } ?: return
          launchConsent(consentIntent)
        }
        CommonStatusCodes.TIMEOUT -> startConsentListener()
      }
    }
  }

  init {
    reactContext.addActivityEventListener(this)
    reactContext.addLifecycleEventListener(this)
  }

  override fun getName(): String = "OtpSms"

  @ReactMethod
  fun startListening(promise: Promise) {
    try {
      registerReceiver()
      startConsentListener(promise)
    } catch (error: Exception) {
      promise.reject("OTP_SMS_START", error)
    }
  }

  @ReactMethod
  fun stopListening() {
    pendingConsentIntent = null
    unregisterReceiver()
  }

  @ReactMethod
  fun getLastCode(promise: Promise) {
    val code = lastCode ?: ""
    lastCode = null
    promise.resolve(code)
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // Required for NativeEventEmitter.
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required for NativeEventEmitter.
  }

  override fun onActivityResult(
    activity: Activity,
    requestCode: Int,
    resultCode: Int,
    data: Intent?,
  ) {
    if (requestCode != SMS_CONSENT_REQUEST) {
      return
    }
    handleConsentResult(resultCode, data)
  }

  override fun onNewIntent(intent: Intent) {
    // Unused.
  }

  override fun onHostResume() {
    pendingConsentIntent?.let { launchConsent(it) }
  }

  override fun onHostPause() {
    // Unused.
  }

  override fun onHostDestroy() {
    pendingConsentIntent = null
    unregisterLauncher()
  }

  override fun invalidate() {
    pendingConsentIntent = null
    lastCode = null
    unregisterLauncher()
    unregisterReceiver()
    super.invalidate()
  }

  private fun startConsentListener(promise: Promise? = null) {
    SmsRetriever.getClient(reactContext)
      .startSmsUserConsent(null)
      .addOnSuccessListener {
        promise?.resolve(true)
        pendingConsentIntent?.let { launchConsent(it) }
      }
      .addOnFailureListener { error ->
        promise?.reject("OTP_SMS_START", error)
      }
  }

  private fun launchConsent(consentIntent: Intent) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      pendingConsentIntent = consentIntent
      return
    }
    pendingConsentIntent = null
    mainHandler.post {
      try {
        val componentActivity = activity as? ComponentActivity
        if (componentActivity != null) {
          ensureLauncher(componentActivity)
          consentLauncher?.launch(consentIntent)
          return@post
        }
        @Suppress("DEPRECATION")
        activity.startActivityForResult(consentIntent, SMS_CONSENT_REQUEST)
      } catch (_: Exception) {
        pendingConsentIntent = consentIntent
      }
    }
  }

  private fun ensureLauncher(activity: ComponentActivity) {
    if (consentLauncher != null && launcherActivity === activity) {
      return
    }
    unregisterLauncher()
    launcherActivity = activity
    consentLauncher =
      activity.activityResultRegistry.register(
        LAUNCHER_KEY,
        ActivityResultContracts.StartActivityForResult(),
      ) { result ->
        handleConsentResult(result.resultCode, result.data)
      }
  }

  private fun unregisterLauncher() {
    try {
      consentLauncher?.unregister()
    } catch (_: Exception) {
      // Launcher already gone.
    }
    consentLauncher = null
    launcherActivity = null
  }

  private fun handleConsentResult(resultCode: Int, data: Intent?) {
    if (resultCode != Activity.RESULT_OK) {
      startConsentListener()
      return
    }
    val message = data?.getStringExtra(SmsRetriever.EXTRA_SMS_MESSAGE).orEmpty()
    val code = OTP_REGEX.find(message)?.value ?: return
    lastCode = code
    emitCode(code)
  }

  private fun emitCode(code: String) {
    val payload = Arguments.createMap()
    payload.putString("code", code)
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(EVENT_OTP, payload)
  }

  private fun registerReceiver() {
    if (receiverRegistered) {
      return
    }
    val filter = IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION)
    ContextCompat.registerReceiver(
      reactContext,
      smsReceiver,
      filter,
      SmsRetriever.SEND_PERMISSION,
      null,
      ContextCompat.RECEIVER_EXPORTED,
    )
    receiverRegistered = true
  }

  private fun unregisterReceiver() {
    if (!receiverRegistered) {
      return
    }
    try {
      reactContext.unregisterReceiver(smsReceiver)
    } catch (_: Exception) {
      // Receiver already gone.
    }
    receiverRegistered = false
  }

  companion object {
    private const val SMS_CONSENT_REQUEST = 48151
    private const val EVENT_OTP = "otpSmsReceived"
    private const val LAUNCHER_KEY = "ayurmuni-otp-sms-consent"
    private val OTP_REGEX = Regex("(?<!\\d)\\d{4}(?!\\d)")
  }
}
