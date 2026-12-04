package com.growwithyou.storage

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Build
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.zxing.BarcodeFormat
import com.growwithyou.MainActivity
import com.journeyapps.barcodescanner.BarcodeEncoder
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.Principal
import java.security.SecureRandom
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import java.security.spec.ECGenParameterSpec
import java.util.UUID
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLServerSocket
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509KeyManager
import javax.net.ssl.X509TrustManager
import javax.security.auth.x500.X500Principal

internal class FamilyDeviceIdentityMismatch : CertificateException("家庭设备身份不匹配")

internal class FamilyPeerModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {
  private val control = ScheduledThreadPoolExecutor(1).apply { removeOnCancelPolicy = true }
  private val accept = Executors.newSingleThreadExecutor()
  private val connections = ThreadPoolExecutor(4, 4, 0L, TimeUnit.MILLISECONDS, ArrayBlockingQueue(8))
  private val client = Executors.newSingleThreadExecutor()
  private val previews = Executors.newFixedThreadPool(2)
  private val notifications = Executors.newFixedThreadPool(2)
  private val pending = ConcurrentHashMap<String, CompletableFuture<String>>()
  private val random = SecureRandom()
  private val nsd = context.getSystemService(Context.NSD_SERVICE) as NsdManager
  private val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
  private val invitationService = Intent(context, FamilyInvitationService::class.java)
  private val invitationShare = FamilyInvitationShare(context)
  private val networkLog = FamilyNetworkLog(context)
  private val requestNumbers = AtomicInteger()
  private var host: Host? = null
  private var hostCredentials: Pair<SSLContext, String>? = null
  private var paused = false
  private var sharingTimeout: ScheduledFuture<*>? = null
  private var observedLan = runCatching { wifi() }.getOrNull()
  private val wifiCallback = object : ConnectivityManager.NetworkCallback() {
    override fun onLinkPropertiesChanged(network: Network, properties: LinkProperties) = wifiChanged()
    override fun onLost(network: Network) = wifiChanged()
  }

  init {
    val wifiRequest = NetworkRequest.Builder()
      .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
      .addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
      .build()
    connectivity.registerNetworkCallback(wifiRequest, wifiCallback)
  }

  private data class Lan(val network: Network, val address: Inet4Address, val prefix: Int) {
    fun contains(other: InetAddress): Boolean {
      if (other !is Inet4Address || !other.isSiteLocalAddress) return false
      val mask = -1 shl (32 - prefix)
      fun number(ip: Inet4Address) = ip.address.fold(0) { n, b -> (n shl 8) or (b.toInt() and 255) }
      return (number(address) and mask) == (number(other) and mask)
    }
  }

  private data class Host(
    val socket: SSLServerSocket,
    val lan: Lan,
    val pin: String,
    val registration: NsdManager.RegistrationListener,
  )

  private class WifiUnavailable : IllegalStateException()
  private class EmulatorRelayUnavailable : IllegalStateException()

  override fun getName() = "GrowFamilyPeer"

  private fun wifi(): Lan {
    val networks = connectivity
    val active = networks.activeNetwork
    return networks.allNetworks.sortedByDescending { it == active }.asSequence().filter { network ->
      val capabilities = networks.getNetworkCapabilities(network)
      capabilities?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true &&
        capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
    }.flatMap { network ->
      networks.getLinkProperties(network)?.linkAddresses.orEmpty().mapNotNull { link ->
        val address = link.address as? Inet4Address
        if (address?.isSiteLocalAddress == true && link.prefixLength in 1..32) {
          Lan(network, address, link.prefixLength)
        } else null
      }
    }.firstOrNull() ?: throw WifiUnavailable()
  }

  private fun wifiChanged() {
    runCatching {
      control.execute {
        val lan = runCatching { wifi() }.getOrNull()
        if (lan == observedLan) return@execute
        observedLan = lan
        networkLog.record(if (lan == null) "本机 Wi-Fi 不可用" else "本机 Wi-Fi ${lan.address.hostAddress}/${lan.prefix}")
        if (lan == null) {
          stopHost()
        } else if (host != null || sharingTimeout != null) {
          runCatching { ensureHost(lan) }.onFailure {
            networkLog.record("管理员重新监听失败", it)
          }
        }
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit("growFamilyWifiStatusChanged", lan != null)
        if (lan != null) {
          context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("growFamilyWifiAvailable", null)
        }
      }
    }
  }

  private fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
  private fun fingerprint(cert: X509Certificate) = encode(MessageDigest.getInstance("SHA-256").digest(cert.encoded))
  private fun serviceName(pin: String) = "GrowFamily-${pin.take(18)}"
  private fun secureProtocols(protocols: Array<String>) =
    protocols.filter { it == "TLSv1.3" || it == "TLSv1.2" }.toTypedArray()

  private fun credentials(): Pair<SSLContext, String> {
    hostCredentials?.let { return it }
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    // Keep the pinned identity of existing hosts whose RSA keys work with TLS.
    if (!store.containsAlias(EC_ALIAS) && store.containsAlias(RSA_ALIAS)) {
      val legacy = runCatching { serverCredentials(store, RSA_ALIAS).also(::verifyCredentials) }
      legacy.onSuccess {
        hostCredentials = it
        return it
      }.onFailure { networkLog.record("旧版管理员证书自检失败", it) }
    }
    if (!store.containsAlias(EC_ALIAS)) {
      KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore").apply {
        initialize(
          KeyGenParameterSpec.Builder(EC_ALIAS, KeyProperties.PURPOSE_SIGN)
            .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
            .setDigests(KeyProperties.DIGEST_NONE, KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA384, KeyProperties.DIGEST_SHA512)
            .setCertificateSubject(X500Principal("CN=Grow Family"))
            .build(),
        )
      }.generateKeyPair()
      store.load(null)
    }
    return serverCredentials(store, EC_ALIAS).also {
      verifyCredentials(it)
      hostCredentials = it
    }
  }

  private fun serverCredentials(store: KeyStore, alias: String): Pair<SSLContext, String> {
    val entry = store.getEntry(alias, null) as KeyStore.PrivateKeyEntry
    val chain = entry.certificateChain.map { it as X509Certificate }.toTypedArray()
    val key = entry.privateKey
    val manager = object : X509KeyManager {
      override fun getServerAliases(keyType: String, issuers: Array<Principal>?) =
        if (keyType == key.algorithm) arrayOf(alias) else null
      override fun chooseServerAlias(keyType: String, issuers: Array<Principal>?, socket: Socket?) =
        getServerAliases(keyType, issuers)?.firstOrNull()
      override fun getPrivateKey(requestedAlias: String?) = key.takeIf { requestedAlias == alias }
      override fun getCertificateChain(requestedAlias: String?) = chain.takeIf { requestedAlias == alias }
      override fun getClientAliases(keyType: String, issuers: Array<Principal>?) = null
      override fun chooseClientAlias(keyTypes: Array<String>, issuers: Array<Principal>?, socket: Socket?) = null
    }
    return SSLContext.getInstance("TLS").apply { init(arrayOf(manager), null, random) } to fingerprint(chain.first())
  }

  private fun verifyCredentials(credentials: Pair<SSLContext, String>) {
    val (server, pin) = credentials
    val loopback = InetAddress.getByName("127.0.0.1")
    val probeTimeout = 3000
    (server.serverSocketFactory.createServerSocket(0, 1, loopback) as SSLServerSocket).use { listener ->
      listener.enabledProtocols = secureProtocols(listener.supportedProtocols)
      listener.soTimeout = probeTimeout
      val peer = accept.submit {
        (listener.accept() as SSLSocket).use { socket ->
          socket.soTimeout = probeTimeout
          socket.startHandshake()
        }
      }
      try {
        (pinnedClient(pin).socketFactory.createSocket() as SSLSocket).use { socket ->
          socket.enabledProtocols = secureProtocols(socket.supportedProtocols)
          socket.soTimeout = probeTimeout
          socket.connect(InetSocketAddress(loopback, listener.localPort), probeTimeout)
          socket.startHandshake()
        }
        peer.get(probeTimeout.toLong(), TimeUnit.MILLISECONDS)
      } finally {
        peer.cancel(true)
      }
    }
  }

  @ReactMethod fun newSecret(promise: Promise) = promise.resolve(encode(ByteArray(32).also(random::nextBytes)))

  @ReactMethod fun start(promise: Promise) = startHost(promise)

  @ReactMethod fun startSharing(expiry: Double, promise: Promise) =
    startHost(promise, expiry.toLong())

  @ReactMethod fun shareInvitation(message: String, promise: Promise) =
    invitationShare.share(message, promise)

  @ReactMethod fun shareInvitationTo(message: String, targetId: String, promise: Promise) =
    invitationShare.share(message, promise, targetId)

  @ReactMethod fun familyShareTargets(promise: Promise) = invitationShare.targets(promise)

  @ReactMethod fun openInvitationWeChat(promise: Promise) = invitationShare.openWeChat(promise)

  @ReactMethod fun copyInvitation(message: String, promise: Promise) =
    invitationShare.copy(message, promise)

  @ReactMethod fun readNetworkDiagnostics(promise: Promise) =
    promise.resolve(networkLog.read())

  @ReactMethod fun clearNetworkDiagnostics(promise: Promise) {
    networkLog.clear()
    promise.resolve(null)
  }

  @ReactMethod fun networkDiagnosticsEnabled(promise: Promise) =
    promise.resolve(networkLog.isEnabled())

  @ReactMethod fun setNetworkDiagnosticsEnabled(enabled: Boolean, promise: Promise) {
    networkLog.setEnabled(enabled)
    promise.resolve(null)
  }

  @ReactMethod fun copyNetworkDiagnostics(message: String, promise: Promise) =
    invitationShare.copy(message, promise, "家庭网络日志")

  @ReactMethod fun invitationWifi(promise: Promise) =
    promise.resolve(runCatching { wifi() }.isSuccess)

  @ReactMethod fun invitationQr(code: String, promise: Promise) {
    try {
      require(
        (code.startsWith("GW1:") || code.startsWith("growwithyou://family/join?code=GW1:")) &&
          code.length <= 160,
      )
      val bitmap = BarcodeEncoder().encodeBitmap(code, BarcodeFormat.QR_CODE, 512, 512)
      val bytes = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, bytes)
      promise.resolve("data:image/png;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP))
    } catch (_: Exception) {
      promise.reject("FAMILY_QR", "二维码暂时无法生成，请复制邀请码")
    }
  }

  @ReactMethod fun scanInvitation(promise: Promise) {
    val activity = context.currentActivity as? MainActivity
    if (activity == null) {
      promise.reject("FAMILY_SCAN", "请打开伴宝成长后再扫码")
      return
    }
    activity.runOnUiThread {
      try {
        activity.scanFamilyInvitation { code -> promise.resolve(code) }
      } catch (_: Exception) {
        promise.reject("FAMILY_SCAN", "相机暂时无法打开，仍可粘贴邀请码")
      }
    }
  }

  private fun startHost(promise: Promise, expiry: Long? = null) {
    control.execute {
      try {
        paused = false
        val lan = wifi()
        val running = ensureHost(lan)
        val address = if (expiry == null) lan.address else invitationAddress(running)
        if (expiry != null) {
          val remaining = (expiry - System.currentTimeMillis()).coerceAtMost(MAX_INVITE_DURATION)
          if (remaining <= 0) {
            promise.reject("FAMILY_INVITE_EXPIRED", "邀请码已过期，请重新生成")
            return@execute
          }
          ContextCompat.startForegroundService(context, invitationService)
          sharingTimeout?.cancel(false)
          sharingTimeout = control.schedule({ endSharing() }, remaining, TimeUnit.MILLISECONDS)
          networkLog.record("管理员发布邀请 ${address.hostAddress}:${running.socket.localPort}")
        }
        promise.resolve(JSONObject().put("address", address.hostAddress)
          .put("port", running.socket.localPort).put("pin", running.pin).toString())
      } catch (_: WifiUnavailable) {
        networkLog.record("管理员启动失败：无可用 Wi-Fi IPv4")
        promise.reject("FAMILY_NETWORK", "请先连接家庭 Wi-Fi")
      } catch (_: EmulatorRelayUnavailable) {
        networkLog.record("管理员启动失败：模拟器转发不可用")
        promise.reject("FAMILY_EMULATOR_RELAY", "模拟器的局域网转发未连接，请启动转发后重试。")
      } catch (failure: Exception) {
        networkLog.record("管理员启动失败", failure)
        promise.reject("FAMILY_NETWORK", "暂时无法开启家庭邀请，请返回伴宝成长后重试")
      }
    }
  }

  private fun ensureHost(lan: Lan): Host {
    host?.let { if (it.lan == lan && !it.socket.isClosed) return it }
    stopHost()
    val (ssl, pin) = try {
      credentials()
    } catch (failure: Exception) {
      networkLog.record("管理员 TLS 凭据初始化失败 ${lan.address.hostAddress}:$PORT", failure)
      throw failure
    }
    val socket = ssl.serverSocketFactory.createServerSocket() as SSLServerSocket
    try {
      socket.reuseAddress = true
      socket.enabledProtocols = secureProtocols(socket.supportedProtocols)
      socket.bind(InetSocketAddress(lan.address, PORT))
    } catch (failure: Exception) {
      socket.close()
      networkLog.record("管理员 TCP 监听绑定失败 ${lan.address.hostAddress}:$PORT", failure)
      throw failure
    }
    val listening = Host(socket, lan, pin, advertise(lan, pin, socket.localPort))
    host = listening
    networkLog.record(
      "管理员 TCP 监听 ${lan.address.hostAddress}:${socket.localPort} · Wi-Fi /${lan.prefix}" +
        " · TLS 候选 ${socket.enabledProtocols.joinToString("/")}",
    )
    accept.execute { serve(listening) }
    return listening
  }

  private fun emulator() = Build.HARDWARE == "ranchu" || Build.HARDWARE == "goldfish"

  private fun invitationAddress(host: Host): Inet4Address {
    if (!emulator()) return host.lan.address
    val configured = Settings.Global.getString(context.contentResolver, EMULATOR_RELAY_SETTING)
      ?: return host.lan.address
    if (!configured.matches(Regex("(?:[0-9]{1,3}\\.){3}[0-9]{1,3}"))) throw EmulatorRelayUnavailable()
    return runCatching {
      val address = InetAddress.getByName(configured) as Inet4Address
      require(address.isSiteLocalAddress && address != host.lan.address)
      val endpoint = InetSocketAddress(address, host.socket.localPort)
      Socket().use { socket ->
        host.lan.network.bindSocket(socket)
        socket.connect(endpoint, 1000)
        (pinnedClient(host.pin).socketFactory.createSocket(socket, configured, endpoint.port, true) as SSLSocket).use {
          it.enabledProtocols = secureProtocols(it.supportedProtocols)
          it.soTimeout = 1500
          it.startHandshake()
        }
      }
      address
    }.getOrElse { throw EmulatorRelayUnavailable() }
  }

  private fun advertise(lan: Lan, pin: String, port: Int): NsdManager.RegistrationListener {
    val listener = object : NsdManager.RegistrationListener {
      override fun onServiceRegistered(info: NsdServiceInfo) {
        networkLog.record("管理员 mDNS/NSD 注册成功 ${lan.address.hostAddress}:$port · $SERVICE")
      }
      override fun onRegistrationFailed(info: NsdServiceInfo, error: Int) {
        networkLog.record("管理员局域网发现注册失败 · 错误码 $error")
      }
      override fun onServiceUnregistered(info: NsdServiceInfo) = Unit
      override fun onUnregistrationFailed(info: NsdServiceInfo, error: Int) = Unit
    }
    runCatching {
      nsd.registerService(NsdServiceInfo().apply {
        serviceName = serviceName(pin)
        serviceType = SERVICE
        setPort(port)
        if (Build.VERSION.SDK_INT >= 33) network = lan.network
      }, NsdManager.PROTOCOL_DNS_SD, listener)
    }.onFailure { networkLog.record("管理员 mDNS/NSD 注册异常 ${lan.address.hostAddress}:$port", it) }
    return listener
  }

  private fun serve(host: Host) {
    while (!host.socket.isClosed) {
      val socket = runCatching { host.socket.accept() as SSLSocket }.getOrElse { failure ->
        if (!host.socket.isClosed)
          networkLog.record("管理员 TCP 接收失败 ${host.lan.address.hostAddress}:${host.socket.localPort}", failure)
        return
      }
      if (!host.lan.contains(socket.inetAddress)) {
        networkLog.record("管理员拒绝网段外 TCP 连接 ${incomingEndpoints(socket)} · 本机 /${host.lan.prefix}")
        socket.close()
        continue
      }
      runCatching { connections.execute { handle(socket) } }.onFailure {
        networkLog.record("管理员连接队列已满", it)
        socket.close()
      }
    }
  }

  private fun handle(socket: SSLSocket) {
    val address = socket.inetAddress.hostAddress
    val endpoints = incomingEndpoints(socket)
    val started = System.nanoTime()
    networkLog.record("管理员已接受 TCP $endpoints · TLS 候选 ${socket.enabledProtocols.joinToString("/")}")
    var stage = "TLS 握手"
    var action = "未收到"
    var protocol = "未协商"
    try {
      socket.use {
        it.soTimeout = TIMEOUT
        it.startHandshake()
        protocol = it.session.protocol
        networkLog.record("管理员 TLS 握手成功 $endpoints · $protocol · ${it.session.cipherSuite} · ${elapsedMs(started)}ms")
        stage = "读取请求"
        val body = readFrame(it)
        action = requestAction(body)
        networkLog.record("管理员收到 $action $endpoints · $protocol")
        val id = UUID.randomUUID().toString()
        val reply = CompletableFuture<String>()
        pending[id] = reply
        try {
          stage = "等待 App 响应"
          context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("growFamilyRequest", Arguments.createMap().apply {
              putString("id", id)
              putString("body", body)
              putString("peerAddress", address)
            })
          val response = reply.get(TIMEOUT.toLong(), TimeUnit.MILLISECONDS)
          stage = "发送响应"
          writeFrame(it, response)
          val status = RESPONSE_STATUS.find(response)?.groupValues?.get(1) ?: "未知"
          networkLog.record("管理员响应 $action/$status $endpoints · $protocol · 总耗时 ${elapsedMs(started)}ms")
        } finally {
          pending.remove(id)
        }
      }
    } catch (failure: Exception) {
      networkLog.record("管理员 $stage 失败 $endpoints · 请求 $action · TLS $protocol · ${elapsedMs(started)}ms", failure)
    }
  }

  private fun incomingEndpoints(socket: Socket): String =
    "${socket.inetAddress.hostAddress}:${socket.port} → ${socket.localAddress.hostAddress}:${socket.localPort}"

  private fun elapsedMs(started: Long): Long =
    TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started)

  private fun requestAction(body: String): String =
    REQUEST_ACTION.find(body)?.groupValues?.get(1) ?: "未知"

  @ReactMethod fun reply(id: String, body: String) {
    pending.remove(id)?.complete(body)
  }

  private fun stopHost() {
    host?.let {
      networkLog.record("管理员停止监听 ${it.lan.address.hostAddress}:${it.socket.localPort}")
      runCatching { nsd.unregisterService(it.registration) }
      runCatching { it.socket.close() }
    }
    host = null
  }

  private fun endSharing() {
    if (sharingTimeout == null) return
    networkLog.record("管理员停止分享邀请")
    sharingTimeout?.cancel(false)
    sharingTimeout = null
    context.stopService(invitationService)
    if (paused) stopHost()
  }

  @ReactMethod fun pause() {
    control.execute {
      paused = true
      if (sharingTimeout == null) stopHost()
    }
  }

  @ReactMethod fun stopSharing() {
    control.execute { endSharing() }
  }

  private fun stopHosting() {
    endSharing()
    stopHost()
  }

  @ReactMethod fun stop() {
    control.execute { stopHosting() }
  }

  @ReactMethod fun preview(rawEndpoint: String, request: String, promise: Promise) {
    sendRequest(rawEndpoint, request, true, true, promise)
  }

  @ReactMethod fun request(rawEndpoint: String, request: String, discoverPeer: Boolean, promise: Promise) {
    sendRequest(rawEndpoint, request, discoverPeer, false, promise)
  }

  private fun sendRequest(
    rawEndpoint: String,
    request: String,
    discoverPeer: Boolean,
    preview: Boolean,
    promise: Promise,
  ) {
    val executor = when {
      preview -> previews
      discoverPeer -> client
      else -> notifications
    }
    executor.execute {
      val trace = "请求 #${requestNumbers.incrementAndGet()} ${requestAction(request)}"
      val started = System.nanoTime()
      var destination = "未解析"
      try {
        val endpoint = JSONObject(rawEndpoint)
        val pin = endpoint.getString("pin")
        require(pin.matches(Regex("[A-Za-z0-9_-]{43}")))
        val address = endpoint.getString("address")
        require(address.matches(Regex("[0-9.]{7,15}")))
        val cached = InetSocketAddress(InetAddress.getByName(address), endpoint.getInt("port"))
        require(cached.address.isSiteLocalAddress)
        destination = "$address:${cached.port}"
        val lan = wifi()
        val sameSubnet = lan.contains(cached.address)
        if (networkLog.isEnabled()) {
          val wifiInterface = runCatching { connectivity.getLinkProperties(lan.network)?.interfaceName }.getOrNull() ?: "未知"
          networkLog.record(
            "$trace 开始 · Wi-Fi $wifiInterface ${lan.address.hostAddress}/${lan.prefix}" +
              " → $destination · 同网段=$sameSubnet · TCP/TLS",
          )
        }
        val ssl = pinnedClient(pin)
        val previewDeadline = if (preview)
          System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(4000L)
        else null
        fun direct() = cached to exchange(
          ssl, lan, cached, request, "$trace 直连",
          previewDeadline?.let { minOf(it, System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(1500L)) },
        )
        val (peer, reply) = if (discoverPeer && !emulator() && !sameSubnet) {
          runCatching {
            exchangeDiscovered(ssl, lan, pin, request, trace, excluded = cached, previewDeadline = previewDeadline)
          }.getOrElse { direct() }
        } else {
          runCatching { direct() }.getOrElse { failure ->
            if (!discoverPeer) throw failure
            try {
              exchangeDiscovered(ssl, lan, pin, request, trace, previewDeadline = previewDeadline)
            } catch (discoveryFailure: Exception) {
              if (failure is ConnectionFailure && discoveryFailure !is ConnectionFailure) throw failure
              throw discoveryFailure
            }
          }
        }
        val response = JSONObject(reply)
        val status = response.optString("status").takeIf { it in REPLY_STATUSES } ?: "unknown"
        networkLog.record("$trace 响应 $status · 对端 ${peer.address.hostAddress}:${peer.port} · 总耗时 ${elapsedMs(started)}ms")
        promise.resolve(response.put("peerAddress", peer.address.hostAddress)
          .put("peerPort", peer.port).toString())
      } catch (_: WifiUnavailable) {
        networkLog.record("$trace 失败：无可用 Wi-Fi IPv4 · 对端 $destination · TCP/TLS 未开始 · ${elapsedMs(started)}ms")
        promise.reject("FAMILY_NETWORK", "请先连接家庭 Wi-Fi，再查看邀请或同步")
      } catch (failure: Exception) {
        networkLog.record("$trace 失败 · 原目标 $destination · 总耗时 ${elapsedMs(started)}ms", failure)
        val identityMismatch = generateSequence<Throwable>(failure) { it.cause }.any { it is FamilyDeviceIdentityMismatch }
        val message = if (identityMismatch) {
          "管理员的设备身份与邀请不符，请让对方重新生成邀请。"
        } else {
          (failure as? ConnectionFailure)?.stage?.message
            ?: "连不上管理员的设备。请确认两台设备连接同一 Wi-Fi，并请管理员打开伴宝成长后重试。"
        }
        promise.reject("FAMILY_NETWORK", message)
      }
    }
  }

  private fun pinnedClient(pin: String): SSLContext {
    val trust = object : X509TrustManager {
      override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
      override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) {
        throw CertificateException()
      }
      override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
        val cert = chain.firstOrNull() ?: throw CertificateException()
        if (!MessageDigest.isEqual(fingerprint(cert).toByteArray(), pin.toByteArray())) {
          throw FamilyDeviceIdentityMismatch()
        }
      }
    }
    return SSLContext.getInstance("TLS").apply { init(null, arrayOf(trust), random) }
  }

  private enum class ConnectionStage(val label: String, val message: String) {
    WIFI_BIND("绑定 Wi-Fi", "当前系统环境无法绑定 Wi-Fi 连接，请确认伴宝成长有 WLAN 或局域网访问权限。"),
    LOCAL_BIND("绑定本机地址", "当前 Wi-Fi 地址无法用于家庭连接，请重连 Wi-Fi 后重试。"),
    TCP("TCP 连接", "无法连接管理员的局域网端口。请确认两台设备连同一 Wi-Fi，并请管理员保持邀请页打开。"),
    TLS("TLS 握手", "已连到管理员设备，但加密连接未完成。请双方更新 App 后重试。"),
    SEND("发送请求", "与管理员的连接在发送请求时中断，请重试。"),
    REPLY("读取响应", "已连接管理员，但没有收到完整响应。请让对方保持伴宝成长打开后重试。"),
  }

  private class ConnectionFailure(val stage: ConnectionStage, cause: Exception) : Exception(cause)

  private fun exchange(
    ssl: SSLContext,
    lan: Lan,
    peer: InetSocketAddress,
    request: String,
    trace: String,
    deadline: Long? = null,
  ): String {
    fun remainingTimeout(default: Int): Int {
      if (deadline == null) return default
      val remaining = deadline - System.nanoTime()
      if (remaining <= 0) throw java.net.SocketTimeoutException()
      return TimeUnit.NANOSECONDS.toMillis(remaining).coerceIn(1L, default.toLong()).toInt()
    }
    val address = peer.address as? Inet4Address ?: error("Invalid family peer address")
    require(address.isSiteLocalAddress)
    val started = System.nanoTime()
    var stage = ConnectionStage.WIFI_BIND
    var localPort = 0
    var tcpConnected = false
    var tlsProtocol = "未协商"
    fun endpoints(): String {
      val port = if (localPort > 0) localPort.toString() else "未分配"
      return "${lan.address.hostAddress}:$port → ${address.hostAddress}:${peer.port}"
    }
    try {
      return Socket().use { socket ->
        lan.network.bindSocket(socket)
        stage = ConnectionStage.LOCAL_BIND
        socket.bind(InetSocketAddress(lan.address, 0))
        localPort = socket.localPort
        stage = ConnectionStage.TCP
        val tcpTimeout = remainingTimeout(if (deadline != null) 900 else 1800)
        networkLog.record("$trace TCP 连接 ${endpoints()} · 超时上限 ${tcpTimeout}ms")
        socket.connect(peer, tcpTimeout)
        tcpConnected = true
        stage = ConnectionStage.TLS
        (ssl.socketFactory.createSocket(socket, address.hostAddress, peer.port, true) as SSLSocket).use {
          it.enabledProtocols = secureProtocols(it.supportedProtocols)
          it.soTimeout = remainingTimeout(TIMEOUT + 1500)
          networkLog.record("$trace TCP 已连接 ${endpoints()} · TLS 候选 ${it.enabledProtocols.joinToString("/")} · 握手超时上限 ${it.soTimeout}ms")
          it.startHandshake()
          tlsProtocol = it.session.protocol
          networkLog.record("$trace TLS 握手成功 ${endpoints()} · $tlsProtocol · ${it.session.cipherSuite} · ${elapsedMs(started)}ms")
          stage = ConnectionStage.SEND
          writeFrame(it, request)
          stage = ConnectionStage.REPLY
          it.soTimeout = remainingTimeout(TIMEOUT + 1500)
          readFrame(it)
        }
      }
    } catch (failure: Exception) {
      networkLog.record(
        "$trace ${stage.label}失败 ${endpoints()} · TCP 已连接=$tcpConnected" +
          " · TLS $tlsProtocol · ${elapsedMs(started)}ms",
        failure,
      )
      throw ConnectionFailure(stage, failure)
    }
  }

  @Suppress("DEPRECATION")
  private fun exchangeDiscovered(
    ssl: SSLContext,
    lan: Lan,
    pin: String,
    request: String,
    trace: String,
    excluded: InetSocketAddress? = null,
    previewDeadline: Long? = null,
  ): Pair<InetSocketAddress, String> {
    val candidates = LinkedBlockingQueue<InetSocketAddress>(12)
    val subscriptions = mutableMapOf<String, () -> Unit>()
    val discoveries = mutableSetOf<String>()
    var active = true
    val servicePrefix = serviceName(pin)

    fun resolved(info: NsdServiceInfo) {
      val port = info.port
      if (port !in 1..65535) return
      val addresses = if (Build.VERSION.SDK_INT >= 34) info.hostAddresses else listOfNotNull(info.host)
      addresses.filterIsInstance<Inet4Address>()
        .filter { it.isSiteLocalAddress && it != lan.address }
        .sortedByDescending(lan::contains)
        .forEach {
          if (candidates.offer(InetSocketAddress(it, port)))
            networkLog.record("$trace mDNS/NSD 解析到 ${it.hostAddress}:$port")
        }
    }

    fun resolveOnce(info: NsdServiceInfo) {
      runCatching {
        nsd.resolveService(info, object : NsdManager.ResolveListener {
          override fun onResolveFailed(found: NsdServiceInfo, error: Int) {
            networkLog.record("$trace mDNS/NSD 解析失败 · 错误码 $error")
          }
          override fun onServiceResolved(found: NsdServiceInfo) = resolved(found)
        })
      }
    }

    val listener = object : NsdManager.DiscoveryListener {
      override fun onDiscoveryStarted(type: String) = Unit
      override fun onDiscoveryStopped(type: String) = Unit
      override fun onStartDiscoveryFailed(type: String, error: Int) {
        networkLog.record("$trace mDNS/NSD 无法启动 · 错误码 $error")
      }
      override fun onStopDiscoveryFailed(type: String, error: Int) = Unit

      override fun onServiceLost(info: NsdServiceInfo) {
        synchronized(subscriptions) {
          discoveries.remove(info.serviceName)
          subscriptions.remove(info.serviceName)?.invoke()
        }
      }

      override fun onServiceFound(info: NsdServiceInfo) {
        if (!info.serviceName.startsWith(servicePrefix, ignoreCase = true)) return
        synchronized(subscriptions) {
          if (!active || discoveries.size >= 12 || !discoveries.add(info.serviceName)) return
          if (Build.VERSION.SDK_INT >= 34) {
            val watcher = object : NsdManager.ServiceInfoCallback {
              override fun onServiceUpdated(update: NsdServiceInfo) = resolved(update)
              override fun onServiceLost() = Unit
              override fun onServiceInfoCallbackUnregistered() = Unit
              override fun onServiceInfoCallbackRegistrationFailed(error: Int) {
                synchronized(subscriptions) {
                  if (active && info.serviceName in subscriptions) resolveOnce(info)
                }
              }
            }
            subscriptions[info.serviceName] = {
              runCatching { nsd.unregisterServiceInfoCallback(watcher) }
            }
            runCatching {
              nsd.registerServiceInfoCallback(info, context.mainExecutor, watcher)
            }.onFailure {
              subscriptions.remove(info.serviceName)
              resolveOnce(info)
            }
          } else {
            resolveOnce(info)
          }
        }
      }
    }

    val window = if (previewDeadline != null) 2500L else DISCOVERY_WINDOW
    val endOfDiscovery = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(window)
    val deadline = minOf(endOfDiscovery, previewDeadline ?: Long.MAX_VALUE)
    val discoveryBudget = TimeUnit.NANOSECONDS.toMillis((deadline - System.nanoTime()).coerceAtLeast(0))
    networkLog.record("$trace 开始 mDNS/NSD 局域网发现 · $SERVICE · 剩余 ${discoveryBudget}ms")
    if (Build.VERSION.SDK_INT >= 33) {
      nsd.discoverServices(SERVICE, NsdManager.PROTOCOL_DNS_SD, lan.network, context.mainExecutor, listener)
    } else {
      nsd.discoverServices(SERVICE, NsdManager.PROTOCOL_DNS_SD, listener)
    }
    val attempted = mutableSetOf<InetSocketAddress>()
    var failure: Exception = java.util.concurrent.TimeoutException()
    try {
      while (attempted.size < DISCOVERY_CANDIDATES) {
        val remaining = deadline - System.nanoTime()
        if (remaining <= 0) break
        val endpoint = candidates.poll(remaining, TimeUnit.NANOSECONDS) ?: break
        if (endpoint == excluded || !attempted.add(endpoint)) continue
        try {
          val reply = exchange(ssl, lan, endpoint, request, "$trace mDNS/NSD", previewDeadline?.let { deadline })
          return endpoint to reply
        } catch (cause: Exception) {
          failure = cause
        }
      }
      networkLog.record("$trace mDNS/NSD 未连通 · 已尝试 ${attempted.size} 个地址", failure)
      throw failure
    } finally {
      synchronized(subscriptions) {
        active = false
        subscriptions.values.forEach { it() }
        subscriptions.clear()
      }
      runCatching { nsd.stopServiceDiscovery(listener) }
    }
  }

  private fun readFrame(socket: SSLSocket): String {
    val input = DataInputStream(socket.inputStream)
    val length = input.readInt()
    require(length in 1..MAX_FRAME)
    return ByteArray(length).also(input::readFully).toString(Charsets.UTF_8)
  }

  private fun writeFrame(socket: SSLSocket, raw: String) {
    val bytes = raw.toByteArray(Charsets.UTF_8)
    require(bytes.size in 1..MAX_FRAME)
    DataOutputStream(socket.outputStream).apply {
      writeInt(bytes.size)
      write(bytes)
      flush()
    }
  }

  override fun invalidate() {
    connectivity.unregisterNetworkCallback(wifiCallback)
    control.execute { stopHosting() }
    control.shutdown()
    accept.shutdown()
    client.shutdown()
    previews.shutdown()
    notifications.shutdown()
    connections.shutdownNow()
    super.invalidate()
  }

  private companion object {
    const val SERVICE = "_gwyfamily._tcp."
    const val RSA_ALIAS = "grow-family-tls-v1"
    const val EC_ALIAS = "grow-family-tls-ec-v1"
    const val EMULATOR_RELAY_SETTING = "gwy_family_emulator_relay"
    const val PORT = 39742
    const val TIMEOUT = 10_000
    const val DISCOVERY_WINDOW = 5000L
    const val DISCOVERY_CANDIDATES = 4
    const val MAX_INVITE_DURATION = 10 * 60_000L
    const val MAX_FRAME = 24 * 1024 * 1024
    val REPLY_STATUSES = setOf("preview", "accepted", "joined", "pending", "ready", "removed", "invalid")
    val REQUEST_ACTION = Regex("""^\s*\{\s*"action"\s*:\s*"(preview|join|sync|import|refresh|leave|revoke)"\s*[,}]""")
    val RESPONSE_STATUS = Regex("""^\s*\{\s*"status"\s*:\s*"(preview|accepted|joined|pending|ready|removed|invalid)"\s*[,}]""")
  }
}
