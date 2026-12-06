package com.growwithyou

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.growwithyou.storage.SupplementRingingService
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions

class MainActivity : ReactActivity() {
  override fun onResume() {
    super.onResume()
    SupplementRingingService.onMainActivityResumed(this)
  }

  override fun onPause() {
    SupplementRingingService.onMainActivityPaused(this)
    super.onPause()
  }

  private var onFamilyScan: ((String?) -> Unit)? = null
  private val familyScanner = registerForActivityResult(ScanContract()) { result ->
    val callback = onFamilyScan
    onFamilyScan = null
    callback?.invoke(result.contents)
  }

  internal fun scanFamilyInvitation(onResult: (String?) -> Unit) {
    check(onFamilyScan == null)
    val options = ScanOptions().apply {
      setDesiredBarcodeFormats(ScanOptions.QR_CODE)
      setPrompt("将家人手机上的邀请二维码放入框内")
      setOrientationLocked(false)
      setBeepEnabled(false)
    }
    onFamilyScan = onResult
    try {
      familyScanner.launch(options)
    } catch (failure: Exception) {
      onFamilyScan = null
      throw failure
    }
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "GroWithYou"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
