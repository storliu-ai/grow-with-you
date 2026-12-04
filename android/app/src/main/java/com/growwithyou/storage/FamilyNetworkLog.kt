package com.growwithyou.storage

import android.content.Context
import android.os.Build
import android.system.ErrnoException
import android.system.OsConstants
import com.growwithyou.BuildConfig
import java.io.EOFException
import java.net.BindException
import java.net.ConnectException
import java.net.NoRouteToHostException
import java.net.SocketTimeoutException
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeoutException
import javax.net.ssl.SSLHandshakeException
import javax.net.ssl.SSLProtocolException

internal class FamilyNetworkLog(context: Context) {
  private val preferences = context.getSharedPreferences("family_network_log", Context.MODE_PRIVATE)
  private val clock = SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS XXX", Locale.ROOT)

  fun isEnabled(): Boolean = preferences.getBoolean("enabled", false)

  @Synchronized
  fun setEnabled(enabled: Boolean) {
    if (enabled == isEnabled()) return
    preferences.edit().putBoolean("enabled", enabled).apply()
    if (enabled) record("已开启家庭网络日志")
  }

  @Synchronized
  fun clear() {
    preferences.edit().remove("entries").apply()
  }

  @Synchronized
  fun record(event: String, failure: Throwable? = null) {
    if (!isEnabled()) return
    runCatching {
      val causes = failure?.let { generateSequence(it) { cause -> cause.cause }.take(8).toList() }.orEmpty()
      val details = causes.takeIf { it.isNotEmpty() }?.let {
        val types = it.joinToString(" → ") { cause ->
          val type = cause.javaClass.simpleName
          if (cause is ErrnoException) "$type(${OsConstants.errnoName(cause.errno) ?: cause.errno})" else type
        }
        "${reason(it)} · $types"
      }
      val entry = "${clock.format(Date())}  $event" + (details?.let { " · 原因 $it" } ?: "")
      val entries = preferences.getString("entries", "").orEmpty().lineSequence()
        .filter(String::isNotEmpty).toList()
      preferences.edit().putString("entries", (entries.takeLast(MAX_ENTRIES - 1) + entry).joinToString("\n")).apply()
    }
  }

  fun read(): String {
    val entries = preferences.getString("entries", "").orEmpty()
    return listOf(
      "伴宝成长 v${BuildConfig.VERSION_NAME} (Build ${BuildConfig.VERSION_CODE})",
      "${Build.MANUFACTURER} ${Build.MODEL} · Android ${Build.VERSION.RELEASE} / API ${Build.VERSION.SDK_INT}",
      "家庭局域网协议 · IPv4 / TCP / TLS · 保留最近 $MAX_ENTRIES 条事件",
      "",
      entries.ifBlank { "暂无家庭网络日志。请先复现一次连接失败。" },
    ).joinToString("\n")
  }

  private fun reason(causes: List<Throwable>): String {
    if (causes.any { it is FamilyDeviceIdentityMismatch }) return "对端证书指纹与邀请不符"
    val codes = causes.mapNotNull { cause ->
      if (cause is ErrnoException) OsConstants.errnoName(cause.errno)
      else cause.message?.let { ERROR_CODE.find(it)?.value }
    }
    for (code in codes) {
      val description = when (code) {
        "ECONNREFUSED" -> "对端拒绝 TCP 连接（端口未监听或被拦截）"
        "ETIMEDOUT" -> "等待连接或响应超时"
        "ENETUNREACH", "EHOSTUNREACH", "ENONET" -> "网络或对端不可达"
        "EACCES", "EPERM" -> "系统拒绝了网络操作"
        "EADDRNOTAVAIL", "EADDRINUSE" -> "本机地址不可用或端口已被占用"
        "ECONNRESET", "EPIPE" -> "对端重置或关闭连接"
        else -> continue
      }
      return "$description ($code)"
    }
    val tlsAlert = causes.firstNotNullOfOrNull { cause -> cause.message?.let { TLS_ALERT.find(it)?.value } }
    return when {
      tlsAlert != null -> "TLS 告警 $tlsAlert"
      causes.any { it is SocketTimeoutException || it is TimeoutException } -> "等待超时"
      causes.any { it is NoRouteToHostException } -> "到对端没有可用路由"
      causes.any { it is BindException } -> "本机地址或端口绑定失败"
      causes.any { it is ConnectException } -> "TCP 连接无法建立"
      causes.any { it is SSLHandshakeException || it is SSLProtocolException } -> "TLS 握手或协议失败"
      causes.any { it is EOFException } -> "对端在响应读完前关闭连接"
      causes.any { it is SecurityException } -> "系统权限或安全策略拒绝"
      else -> "由异常链定位"
    }
  }

  private companion object {
    const val MAX_ENTRIES = 256
    val ERROR_CODE = Regex("\\b(?:ECONNREFUSED|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|ENONET|EACCES|EPERM|EADDRNOTAVAIL|EADDRINUSE|ECONNRESET|EPIPE)\\b")
    val TLS_ALERT = Regex("(?i)(?:HANDSHAKE_FAILURE|PROTOCOL_VERSION|BAD_CERTIFICATE|CERTIFICATE_UNKNOWN|UNKNOWN_CA|CERTIFICATE_VERIFY_FAILED|NO_SHARED_CIPHER)")
  }
}
