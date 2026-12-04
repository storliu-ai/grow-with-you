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
import android.util.Log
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
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLServerSocket
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509KeyManager
import javax.net.ssl.X509TrustManager
import javax.security.auth.x500.X500Principal

internal class FamilyPeerModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {
  private val control = ScheduledThreadPoolExecutor(1).apply { removeOnCancelPolicy = true }
  private val accept = Executors.newSingleThreadExecutor()
  private val connections = ThreadPoolExecutor(4, 4, 0L, TimeUnit.MILLISECONDS, ArrayBlockingQueue(8))
  private val client = Executors.newSingleThreadExecutor()
  private val notifications = Executors.newFixedThreadPool(2)
  private val pending = ConcurrentHashMap<String, CompletableFuture<String>>()
  private val random = SecureRandom()
  private val nsd = context.getSystemService(Context.NSD_SERVICE) as NsdManager
  private val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
  private val invitationService = Intent(context, FamilyInvitationService::class.java)
  private val invitationShare = FamilyInvitationShare(context)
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
        if (lan == null) {
          stopHost()
        } else if (host != null || sharingTimeout != null) {
          runCatching { ensureHost(lan) }.onFailure {
            Log.d(TAG, "Could not rebind the family listener (${it.javaClass.simpleName})")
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
      }.onFailure { Log.w(TAG, "Legacy family certificate failed its TLS check (${it.javaClass.simpleName})") }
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

  @ReactMethod fun invitationWifi(promise: Promise) =
    promise.resolve(runCatching { wifi() }.isSuccess)

  @ReactMethod fun invitationQr(code: String, promise: Promise) {
    try {
      require(code.startsWith("GW1:") && code.length <= 128)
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
        }
        promise.resolve(JSONObject().put("address", address.hostAddress)
          .put("port", running.socket.localPort).put("pin", running.pin).toString())
      } catch (_: WifiUnavailable) {
        promise.reject("FAMILY_NETWORK", "请先连接家庭 Wi-Fi")
      } catch (_: EmulatorRelayUnavailable) {
        promise.reject("FAMILY_EMULATOR_RELAY", "模拟器的局域网转发未连接，请启动转发后重试。")
      } catch (failure: Exception) {
        Log.w(TAG, "Could not start the family listener (${failure.javaClass.simpleName})")
        promise.reject("FAMILY_NETWORK", "暂时无法开启家庭邀请，请返回伴宝成长后重试")
      }
    }
  }

  private fun ensureHost(lan: Lan): Host {
    host?.let { if (it.lan == lan && !it.socket.isClosed) return it }
    stopHost()
    val (ssl, pin) = credentials()
    val socket = ssl.serverSocketFactory.createServerSocket() as SSLServerSocket
    try {
      socket.reuseAddress = true
      socket.enabledProtocols = secureProtocols(socket.supportedProtocols)
      socket.bind(InetSocketAddress(lan.address, PORT))
    } catch (failure: Exception) {
      socket.close()
      throw failure
    }
    val listening = Host(socket, lan, pin, advertise(lan, pin, socket.localPort))
    host = listening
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
      override fun onServiceRegistered(info: NsdServiceInfo) = Unit
      override fun onRegistrationFailed(info: NsdServiceInfo, error: Int) = Unit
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
    }
    return listener
  }

  private fun serve(host: Host) {
    while (!host.socket.isClosed) {
      val socket = runCatching { host.socket.accept() as SSLSocket }.getOrNull() ?: return
      if (!host.lan.contains(socket.inetAddress)) {
        socket.close()
        continue
      }
      runCatching { connections.execute { handle(socket) } }.onFailure { socket.close() }
    }
  }

  private fun handle(socket: SSLSocket) = runCatching {
    socket.use {
      it.soTimeout = TIMEOUT
      it.startHandshake()
      val body = readFrame(it)
      val id = UUID.randomUUID().toString()
      val reply = CompletableFuture<String>()
      pending[id] = reply
      try {
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit("growFamilyRequest", Arguments.createMap().apply {
            putString("id", id)
            putString("body", body)
            putString("peerAddress", it.inetAddress.hostAddress)
          })
        writeFrame(it, reply.get(TIMEOUT.toLong(), TimeUnit.MILLISECONDS))
      } finally {
        pending.remove(id)
      }
    }
  }.onFailure { Log.d(TAG, "Incoming family connection ended (${it.javaClass.simpleName})") }

  @ReactMethod fun reply(id: String, body: String) {
    pending.remove(id)?.complete(body)
  }

  private fun stopHost() {
    host?.let {
      runCatching { nsd.unregisterService(it.registration) }
      runCatching { it.socket.close() }
    }
    host = null
  }

  private fun endSharing() {
    if (sharingTimeout == null) return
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

  @ReactMethod fun request(rawEndpoint: String, request: String, discoverPeer: Boolean, promise: Promise) {
    val executor = if (discoverPeer) client else notifications
    executor.execute {
      try {
        val endpoint = JSONObject(rawEndpoint)
        val pin = endpoint.getString("pin")
        require(pin.matches(Regex("[A-Za-z0-9_-]{43}")))
        val lan = wifi()
        val address = endpoint.getString("address")
        require(address.matches(Regex("[0-9.]{7,15}")))
        val cached = InetSocketAddress(InetAddress.getByName(address), endpoint.getInt("port"))
        val ssl = pinnedClient(pin)
        val (peer, reply) = if (discoverPeer && !emulator() && !lan.contains(cached.address)) {
          Log.d(TAG, "Looking for the paired family device on the current Wi-Fi")
          runCatching { exchangeDiscovered(ssl, lan, pin, request, excluded = cached) }
            .getOrElse { cached to exchange(ssl, lan, cached, request) }
        } else {
          runCatching { cached to exchange(ssl, lan, cached, request) }.getOrElse { failure ->
            val failureTypes = generateSequence(failure) { it.cause }.take(5)
              .joinToString(" → ") { it.javaClass.simpleName }
            Log.d(TAG, "Cached family endpoint ${cached.address.hostAddress}:${cached.port} failed ($failureTypes)")
            if (!discoverPeer) throw failure
            exchangeDiscovered(ssl, lan, pin, request)
          }
        }
        promise.resolve(JSONObject(reply).put("peerAddress", peer.address.hostAddress)
          .put("peerPort", peer.port).toString())
      } catch (_: WifiUnavailable) {
        promise.reject("FAMILY_NETWORK", "请先连接家庭 Wi-Fi，再查看邀请或同步")
      } catch (failure: Exception) {
        Log.w(TAG, "Family connection failed (${failure.javaClass.simpleName})")
        promise.reject("FAMILY_NETWORK", "连不上管理员的设备。请确认两台设备连接同一 Wi-Fi，并请管理员打开伴宝成长后重试。")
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
          throw DeviceIdentityMismatch()
        }
      }
    }
    return SSLContext.getInstance("TLS").apply { init(null, arrayOf(trust), random) }
  }

  private class DeviceIdentityMismatch : CertificateException("家庭设备身份不匹配")

  private fun exchange(ssl: SSLContext, lan: Lan, peer: InetSocketAddress, request: String): String {
    val address = peer.address as? Inet4Address ?: error("Invalid family peer address")
    require(address.isSiteLocalAddress)
    return Socket().use { socket ->
      lan.network.bindSocket(socket)
      socket.bind(InetSocketAddress(lan.address, 0))
      socket.connect(peer, 1800)
      (ssl.socketFactory.createSocket(socket, address.hostAddress, peer.port, true) as SSLSocket).use {
        it.enabledProtocols = secureProtocols(it.supportedProtocols)
        it.soTimeout = TIMEOUT + 1500
        it.startHandshake()
        writeFrame(it, request)
        readFrame(it)
      }
    }
  }

  @Suppress("DEPRECATION")
  private fun exchangeDiscovered(
    ssl: SSLContext,
    lan: Lan,
    pin: String,
    request: String,
    excluded: InetSocketAddress? = null,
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
        .forEach { candidates.offer(InetSocketAddress(it, port)) }
    }

    fun resolveOnce(info: NsdServiceInfo) {
      runCatching {
        nsd.resolveService(info, object : NsdManager.ResolveListener {
          override fun onResolveFailed(found: NsdServiceInfo, error: Int) = Unit
          override fun onServiceResolved(found: NsdServiceInfo) = resolved(found)
        })
      }
    }

    val listener = object : NsdManager.DiscoveryListener {
      override fun onDiscoveryStarted(type: String) = Unit
      override fun onDiscoveryStopped(type: String) = Unit
      override fun onStartDiscoveryFailed(type: String, error: Int) {
        Log.d(TAG, "Family Wi-Fi discovery could not start ($error)")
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

    val deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(DISCOVERY_WINDOW)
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
          val reply = exchange(ssl, lan, endpoint, request)
          Log.d(TAG, "Reconnected to the paired family device at ${endpoint.address.hostAddress}:${endpoint.port}")
          return endpoint to reply
        } catch (cause: Exception) {
          failure = cause
        }
      }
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
    notifications.shutdown()
    connections.shutdownNow()
    super.invalidate()
  }

  private companion object {
    const val TAG = "GrowFamilyPeer"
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
  }
}
