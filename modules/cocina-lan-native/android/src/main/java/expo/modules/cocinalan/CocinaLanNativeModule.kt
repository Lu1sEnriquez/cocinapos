package expo.modules.cocinalan

import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.content.Context
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.File
import java.io.OutputStream
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

private const val WS_MAGIC_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")

private fun nowIsoUtc(): String {
  val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
  fmt.timeZone = TimeZone.getTimeZone("UTC")
  return fmt.format(Date())
}

class CocinaLanNativeModule : Module() {
  private var embeddedServer: EmbeddedLanHostServer? = null
  private val bluetoothPrintLock = Any()

  private val reactContext: Context?
    get() = appContext.reactContext

  override fun definition() = ModuleDefinition {
    Name("CocinaLanNative")

    AsyncFunction("startHostServer") { port: Int ->
      val safePort = if (port in 1024..65535) port else 8787
      val existing = embeddedServer
      if (existing != null && existing.isRunning() && existing.port == safePort) {
        return@AsyncFunction existing.getStatusMap()
      }
      existing?.stop()
      val stateFile = reactContext?.let { File(it.filesDir, "cocina-lan-host-state.json") }
      val server = EmbeddedLanHostServer(
        port = safePort,
        stateFile = stateFile,
        onPrintTcp = { host, targetPort, base64, timeout ->
          sendTcpRawInternal(host, targetPort, base64, timeout)
        },
        onDiscoverTcp = { targetPort, timeout ->
          discoverTcpPrintersInternal(targetPort, timeout)
        },
        onPrintBluetooth = { address, base64 ->
          sendBluetoothRawInternal(address, base64)
        }
      )
      try {
        server.start()
        embeddedServer = server
        val status = server.getStatusMap().toMutableMap()
        status["ok"] = true
        status
      } catch (err: Exception) {
        mapOf(
          "ok" to false,
          "running" to false,
          "port" to safePort,
          "ipAddress" to getPrimaryLanIp(),
          "urls" to getLanWsUrls(safePort),
          "clientsCount" to 0,
          "error" to (err.message ?: "No se pudo iniciar el servidor local.")
        )
      }
    }

    AsyncFunction("stopHostServer") {
      embeddedServer?.stop()
      embeddedServer = null
      mapOf("ok" to true, "running" to false)
    }

    AsyncFunction("getHostStatus") {
      val server = embeddedServer
      if (server != null && server.isRunning()) {
        server.getStatusMap()
      } else {
        mapOf(
          "running" to false,
          "port" to 8787,
          "ipAddress" to getPrimaryLanIp(),
          "urls" to getLanWsUrls(8787),
          "clientsCount" to 0
        )
      }
    }

    AsyncFunction("sendTcpRaw") { host: String, port: Int, payloadBase64: String, timeoutMs: Int ->
      sendTcpRawInternal(host, port, payloadBase64, timeoutMs)
    }

    AsyncFunction("discoverTcpPrinters") { port: Int, timeoutMs: Int ->
      discoverTcpPrintersInternal(port, timeoutMs)
    }

    AsyncFunction("listPairedBluetoothPrinters") {
      listPairedBluetoothInternal()
    }

    AsyncFunction("sendBluetoothRaw") { address: String, payloadBase64: String ->
      sendBluetoothRawInternal(address, payloadBase64)
    }

    OnDestroy {
      embeddedServer?.stop()
      embeddedServer = null
    }
  }

  private fun sendTcpRawInternal(
    host: String,
    port: Int,
    payloadBase64: String,
    timeoutMs: Int
  ): Map<String, Any?> {
    val cleanHost = host.trim()
    val safePort = if (port in 1..65535) port else 9100
    val safeTimeout = timeoutMs.coerceIn(500, 10000)
    if (cleanHost.isEmpty()) {
      return mapOf("ok" to false, "error" to "Ingresa una dirección IP válida.")
    }
    return try {
      val bytes = Base64.decode(payloadBase64, Base64.DEFAULT)
      Socket().use { socket ->
        socket.connect(InetSocketAddress(cleanHost, safePort), safeTimeout)
        socket.soTimeout = safeTimeout
        val out = socket.getOutputStream()
        out.write(bytes)
        out.flush()
      }
      mapOf("ok" to true, "bytesSent" to Base64.decode(payloadBase64, Base64.DEFAULT).size)
    } catch (err: Exception) {
      mapOf(
        "ok" to false,
        "error" to (err.message ?: "No se pudo conectar a la impresora $cleanHost:$safePort")
      )
    }
  }

  private fun discoverTcpPrintersInternal(port: Int, timeoutMs: Int): Map<String, Any?> {
    val safePort = if (port in 1..65535) port else 9100
    val safeTimeout = timeoutMs.coerceIn(120, 1000)
    val prefixes = getPrivateLanPrefixes()
    if (prefixes.isEmpty()) {
      return mapOf(
        "ok" to true,
        "port" to safePort,
        "scannedSubnets" to emptyList<String>(),
        "printers" to emptyList<Map<String, Any>>()
      )
    }

    val hosts = mutableListOf<String>()
    for (prefix in prefixes) {
      for (octet in 1..254) {
        hosts.add("$prefix.$octet")
      }
    }

    val pool = Executors.newFixedThreadPool(40)
    return try {
      val tasks = hosts.map { ip ->
        Callable<Map<String, Any>?> {
          val started = System.currentTimeMillis()
          try {
            Socket().use { sock ->
              sock.connect(InetSocketAddress(ip, safePort), safeTimeout)
            }
            val latency = (System.currentTimeMillis() - started).coerceAtLeast(1)
            mapOf("address" to ip, "port" to safePort, "latencyMs" to latency.toInt())
          } catch (_: Exception) {
            null
          }
        }
      }
      val hits = pool.invokeAll(tasks)
        .mapNotNull { future ->
          try {
            future.get()
          } catch (_: Exception) {
            null
          }
        }
        .sortedBy { it["address"] as String }

      mapOf(
        "ok" to true,
        "port" to safePort,
        "scannedSubnets" to prefixes.map { "$it.0/24" },
        "printers" to hits
      )
    } catch (err: Exception) {
      mapOf(
        "ok" to false,
        "port" to safePort,
        "scannedSubnets" to prefixes.map { "$it.0/24" },
        "printers" to emptyList<Map<String, Any>>(),
        "error" to (err.message ?: "Error al escanear la red local.")
      )
    } finally {
      pool.shutdownNow()
    }
  }

  @SuppressLint("MissingPermission")
  private fun listPairedBluetoothInternal(): Map<String, Any?> {
    val ctx = reactContext ?: return mapOf(
      "ok" to false,
      "devices" to emptyList<Map<String, String>>(),
      "error" to "Contexto Android no disponible."
    )
    return try {
      val manager = ctx.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
      val adapter = manager?.adapter
      if (adapter == null) {
        return mapOf(
          "ok" to false,
          "devices" to emptyList<Map<String, String>>(),
          "error" to "Este dispositivo no tiene Bluetooth."
        )
      }
      if (!adapter.isEnabled) {
        return mapOf(
          "ok" to false,
          "devices" to emptyList<Map<String, String>>(),
          "error" to "Activa el Bluetooth en Android para buscar tiqueteras vinculadas."
        )
      }
      val bonded = adapter.bondedDevices.orEmpty().map { dev ->
        mapOf(
          "name" to (dev.name ?: "Impresora Bluetooth"),
          "address" to (dev.address ?: "")
        )
      }.filter { it["address"]?.isNotEmpty() == true }
      mapOf("ok" to true, "devices" to bonded)
    } catch (sec: SecurityException) {
      mapOf(
        "ok" to false,
        "devices" to emptyList<Map<String, String>>(),
        "error" to "Falta permiso de Bluetooth (Dispositivos cercanos) en Android."
      )
    } catch (err: Exception) {
      mapOf(
        "ok" to false,
        "devices" to emptyList<Map<String, String>>(),
        "error" to (err.message ?: "No se pudieron listar dispositivos Bluetooth.")
      )
    }
  }

  @SuppressLint("MissingPermission")
  private fun sendBluetoothRawInternal(address: String, payloadBase64: String): Map<String, Any?> {
    synchronized(bluetoothPrintLock) {
      val ctx = reactContext ?: return mapOf("ok" to false, "error" to "Contexto Android no disponible.")
      val cleanAddr = address.trim().uppercase(Locale.US)
      if (cleanAddr.isEmpty()) {
        return mapOf("ok" to false, "error" to "Dirección MAC Bluetooth inválida.")
      }
      var wroteSuccessfully = false
      return try {
        val manager = ctx.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val adapter = manager?.adapter
          ?: return mapOf("ok" to false, "error" to "Bluetooth no disponible en este equipo.")
        if (!adapter.isEnabled) {
          return mapOf("ok" to false, "error" to "Activa el Bluetooth antes de imprimir.")
        }
        val device = adapter.getRemoteDevice(cleanAddr)
        val bytes = Base64.decode(payloadBase64, Base64.DEFAULT)
        device.createRfcommSocketToServiceRecord(SPP_UUID).use { btSocket ->
          adapter.cancelDiscovery()
          btSocket.connect()
          val out = btSocket.outputStream
          out.write(bytes)
          out.flush()
          wroteSuccessfully = true
        }
        mapOf("ok" to true, "bytesSent" to bytes.size)
      } catch (sec: SecurityException) {
        mapOf(
          "ok" to false,
          "error" to "Permite el acceso a Bluetooth (Dispositivos cercanos) en Ajustes de Android."
        )
      } catch (err: Exception) {
        mapOf(
          "ok" to false,
          "error" to (err.message ?: "No se pudo imprimir por Bluetooth en $cleanAddr.")
        )
      } finally {
        if (wroteSuccessfully) {
          try {
            Thread.sleep(220)
          } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
          }
        }
      }
    }
  }
}

private fun getPrivateLanAddresses(): List<String> {
  val addresses = mutableListOf<String>()
  try {
    val interfaces = NetworkInterface.getNetworkInterfaces()
    while (interfaces != null && interfaces.hasMoreElements()) {
      val nif = interfaces.nextElement()
      if (!nif.isUp || nif.isLoopback) continue
      val addrs = nif.inetAddresses
      while (addrs.hasMoreElements()) {
        val addr = addrs.nextElement()
        if (addr is Inet4Address && !addr.isLoopbackAddress) {
          val host = addr.hostAddress ?: continue
          if (host.startsWith("192.168.") || host.startsWith("10.") || host.startsWith("172.")) {
            addresses.add(host)
          }
        }
      }
    }
  } catch (_: Exception) {
    // Ignore interface query failures
  }
  return addresses.distinct()
}

private fun getPrimaryLanIp(): String {
  return getPrivateLanAddresses().firstOrNull() ?: "127.0.0.1"
}

private fun getLanWsUrls(port: Int): List<String> {
  val urls = mutableListOf("ws://127.0.0.1:$port")
  for (ip in getPrivateLanAddresses()) {
    urls.add("ws://$ip:$port")
  }
  return urls.distinct()
}

private fun getPrivateLanPrefixes(): List<String> {
  return getPrivateLanAddresses()
    .mapNotNull { ip ->
      val parts = ip.split(".")
      if (parts.size == 4) "${parts[0]}.${parts[1]}.${parts[2]}" else null
    }
    .distinct()
    .take(3)
}

private class EmbeddedLanHostServer(
  val port: Int,
  private val stateFile: File?,
  private val onPrintTcp: (String, Int, String, Int) -> Map<String, Any?>,
  private val onDiscoverTcp: (Int, Int) -> Map<String, Any?>,
  private val onPrintBluetooth: (String, String) -> Map<String, Any?>
) {
  private val running = AtomicBoolean(false)
  private var serverSocket: ServerSocket? = null
  private val executor = Executors.newCachedThreadPool()
  private val wsClients = CopyOnWriteArraySet<WsClient>()
  private val stateLock = Any()
  private val ordersById = LinkedHashMap<String, JSONObject>()
  private var catalogOverlay: JSONObject? = null

  private class WsClient(val socket: Socket) {
    private val writeLock = Any()
    fun sendText(text: String) {
      if (socket.isClosed) return
      synchronized(writeLock) {
        try {
          val out = socket.getOutputStream()
          writeWsFrame(out, 0x1, text.toByteArray(StandardCharsets.UTF_8))
        } catch (_: Exception) {
          try {
            socket.close()
          } catch (_: Exception) {}
        }
      }
    }

    fun sendPong(payload: ByteArray) {
      if (socket.isClosed) return
      synchronized(writeLock) {
        try {
          writeWsFrame(socket.getOutputStream(), 0xA, payload)
        } catch (_: Exception) {}
      }
    }
  }

  init {
    loadStateFromDisk()
  }

  fun isRunning(): Boolean = running.get()

  fun getStatusMap(): Map<String, Any?> = mapOf(
    "running" to running.get(),
    "port" to port,
    "ipAddress" to getPrimaryLanIp(),
    "urls" to getLanWsUrls(port),
    "clientsCount" to wsClients.size
  )

  fun start() {
    if (!running.compareAndSet(false, true)) return
    val srv = ServerSocket()
    srv.reuseAddress = true
    srv.bind(InetSocketAddress("0.0.0.0", port))
    serverSocket = srv

    executor.execute {
      while (running.get()) {
        try {
          val clientSock = srv.accept()
          executor.execute { handleConnection(clientSock) }
        } catch (_: Exception) {
          if (!running.get()) break
        }
      }
    }
  }

  fun stop() {
    running.set(false)
    try {
      serverSocket?.close()
    } catch (_: Exception) {}
    serverSocket = null
    for (client in wsClients) {
      try {
        client.socket.close()
      } catch (_: Exception) {}
    }
    wsClients.clear()
    executor.shutdownNow()
  }

  private fun loadStateFromDisk() {
    val file = stateFile ?: return
    if (!file.exists()) return
    try {
      val parsed = JSONObject(file.readText(StandardCharsets.UTF_8))
      val arr = parsed.optJSONArray("orders")
      if (arr != null) {
        for (i in 0 until arr.length()) {
          val obj = arr.optJSONObject(i) ?: continue
          val id = obj.optString("id")
          if (id.isNotEmpty()) {
            ordersById[id] = obj
          }
        }
      }
      catalogOverlay = parsed.optJSONObject("catalogOverlay")
    } catch (_: Exception) {
      // Ignore unreadable state file
    }
  }

  private fun persistStateToDisk() {
    val file = stateFile ?: return
    try {
      val root = JSONObject()
      val arr = JSONArray()
      for (ord in ordersById.values) {
        arr.put(ord)
      }
      root.put("orders", arr)
      if (catalogOverlay != null) {
        root.put("catalogOverlay", catalogOverlay)
      } else {
        root.put("catalogOverlay", JSONObject.NULL)
      }
      file.writeText(root.toString(), StandardCharsets.UTF_8)
    } catch (_: Exception) {
      // Best-effort persistence
    }
  }

  private fun mergeOrder(local: JSONObject?, incoming: JSONObject): JSONObject {
    if (local == null) return incoming
    val localUpd = local.optString("updatedAt")
    val incUpd = incoming.optString("updatedAt")
    val primary = if (incUpd >= localUpd) incoming else local
    val secondary = if (primary === incoming) local else incoming

    if (primary.optString("status") == "OPEN" && secondary.optString("status") == "PAID") {
      val merged = JSONObject(primary.toString())
      merged.put("status", "PAID")
      merged.put("paidCents", maxOf(primary.optInt("paidCents"), secondary.optInt("paidCents")))
      merged.put("tipCents", maxOf(primary.optInt("tipCents"), secondary.optInt("tipCents")))
      if (!secondary.isNull("closedAt")) {
        merged.put("closedAt", secondary.optString("closedAt"))
      }
      return merged
    }
    return primary
  }

  private fun applyEnvelope(envelope: JSONObject): Boolean {
    synchronized(stateLock) {
      var changed = false
      val singleOrder = envelope.optJSONObject("order")
      if (singleOrder != null) {
        val id = singleOrder.optString("id")
        if (id.isNotEmpty()) {
          ordersById[id] = mergeOrder(ordersById[id], singleOrder)
          changed = true
        }
      }

      val arr = envelope.optJSONArray("orders")
      if (arr != null) {
        for (i in 0 until arr.length()) {
          val inc = arr.optJSONObject(i) ?: continue
          val id = inc.optString("id")
          if (id.isNotEmpty()) {
            ordersById[id] = mergeOrder(ordersById[id], inc)
            changed = true
          }
        }
      }

      val incOverlay = envelope.optJSONObject("catalogOverlay")
      if (incOverlay != null) {
        val curUpd = catalogOverlay?.optString("updatedAt") ?: ""
        val incUpd = incOverlay.optString("updatedAt")
        if (catalogOverlay == null || incUpd > curUpd) {
          catalogOverlay = incOverlay
          changed = true
        }
      }

      if (changed) {
        persistStateToDisk()
      }
      return changed
    }
  }

  private fun buildSnapshotJson(): String {
    synchronized(stateLock) {
      val env = JSONObject()
      env.put("protocol", "COCINA_LAN_V1")
      env.put("type", "SNAPSHOT")
      env.put("senderId", "mobile-host")
      env.put("deviceName", "Anfitrión Móvil")
      env.put("sentAt", nowIsoUtc())

      val sorted = ordersById.values.sortedByDescending { it.optString("createdAt") }
      val arr = JSONArray()
      for (o in sorted) arr.put(o)
      env.put("orders", arr)
      env.put("catalogOverlay", catalogOverlay ?: JSONObject.NULL)
      return env.toString()
    }
  }

  private fun broadcastText(jsonText: String, exclude: WsClient? = null) {
    for (client in wsClients) {
      if (client !== exclude) {
        client.sendText(jsonText)
      }
    }
  }

  private fun handleConnection(socket: Socket) {
    try {
      socket.tcpNoDelay = true
      val bis = BufferedInputStream(socket.getInputStream())
      val headerText = readHttpHeaders(bis) ?: run {
        socket.close()
        return
      }
      val lines = headerText.split("\r\n")
      if (lines.isEmpty()) {
        socket.close()
        return
      }
      val requestParts = lines[0].split(" ")
      if (requestParts.size < 2) {
        socket.close()
        return
      }
      val method = requestParts[0].uppercase(Locale.US)
      val fullPath = requestParts[1]
      val headers = mutableMapOf<String, String>()
      for (i in 1 until lines.size) {
        val colon = lines[i].indexOf(':')
        if (colon > 0) {
          val k = lines[i].substring(0, colon).trim().lowercase(Locale.US)
          val v = lines[i].substring(colon + 1).trim()
          headers[k] = v
        }
      }

      if (headers["upgrade"]?.lowercase(Locale.US) == "websocket") {
        val wsKey = headers["sec-websocket-key"]
        if (wsKey.isNullOrEmpty()) {
          socket.close()
          return
        }
        handleWebSocket(socket, bis, wsKey)
        return
      }

      val contentLength = headers["content-length"]?.toIntOrNull() ?: 0
      val bodyBytes = if (contentLength > 0 && contentLength <= 10 * 1024 * 1024) {
        val buf = ByteArray(contentLength)
        DataInputStream(bis).readFully(buf)
        buf
      } else {
        ByteArray(0)
      }
      val bodyStr = String(bodyBytes, StandardCharsets.UTF_8)

      handleHttpRequest(socket, method, fullPath, bodyStr)
      socket.close()
    } catch (_: Exception) {
      try {
        socket.close()
      } catch (_: Exception) {}
    }
  }

  private fun handleHttpRequest(socket: Socket, method: String, fullPath: String, body: String) {
    val pathOnly = fullPath.substringBefore("?")
    val queryStr = fullPath.substringAfter("?", "")
    val out = socket.getOutputStream()

    if (method == "OPTIONS") {
      writeHttpResponse(out, 204, "")
      return
    }

    if (method == "GET" && pathOnly == "/health") {
      val json = JSONObject()
      json.put("ok", true)
      json.put("clients", wsClients.size)
      synchronized(stateLock) { json.put("ordersCount", ordersById.size) }
      json.put("lanUrls", JSONArray(getLanWsUrls(port)))
      writeHttpResponse(out, 200, json.toString())
      return
    }

    if (method == "GET" && pathOnly == "/sync/snapshot") {
      writeHttpResponse(out, 200, buildSnapshotJson())
      return
    }

    if (method == "POST" && pathOnly == "/sync/push") {
      try {
        val envelope = JSONObject(if (body.isBlank()) "{}" else body)
        if (envelope.optString("protocol") == "COCINA_LAN_V1") {
          applyEnvelope(envelope)
          broadcastText(envelope.toString(), null)
        }
        writeHttpResponse(out, 200, buildSnapshotJson())
      } catch (_: Exception) {
        writeHttpResponse(out, 400, """{"ok":false,"error":"Invalid JSON payload"}""")
      }
      return
    }

    if (method == "GET" && pathOnly == "/print/discover") {
      val portParam = queryStr.split("&")
        .mapNotNull { kv ->
          val parts = kv.split("=")
          if (parts.size == 2 && parts[0] == "port") parts[1].toIntOrNull() else null
        }
        .firstOrNull() ?: 9100
      val result = onDiscoverTcp(portParam, 260)
      writeHttpResponse(out, 200, mapToJsonObject(result).toString())
      return
    }

    if (method == "POST" && pathOnly == "/print/tcp") {
      try {
        val payload = JSONObject(if (body.isBlank()) "{}" else body)
        val host = payload.optString("host")
        val targetPort = payload.optInt("port", 9100)
        val payloadBase64 = payload.optString("payloadBase64")
        val timeoutMs = payload.optInt("timeoutMs", 4000)
        val result = onPrintTcp(host, targetPort, payloadBase64, timeoutMs)
        val statusCode = if (result["ok"] == true) 200 else 502
        writeHttpResponse(out, statusCode, mapToJsonObject(result).toString())
      } catch (err: Exception) {
        val errObj = JSONObject().put("ok", false).put("error", err.message ?: "Print error")
        writeHttpResponse(out, 400, errObj.toString())
      }
      return
    }

    if (method == "POST" && pathOnly == "/print/bluetooth") {
      try {
        val payload = JSONObject(if (body.isBlank()) "{}" else body)
        val address = payload.optString("address")
        val payloadBase64 = payload.optString("payloadBase64")
        val result = onPrintBluetooth(address, payloadBase64)
        val statusCode = if (result["ok"] == true) 200 else 502
        writeHttpResponse(out, statusCode, mapToJsonObject(result).toString())
      } catch (err: Exception) {
        val errObj = JSONObject().put("ok", false).put("error", err.message ?: "Bluetooth error")
        writeHttpResponse(out, 400, errObj.toString())
      }
      return
    }

    writeHttpResponse(out, 404, """{"ok":false,"error":"Not Found"}""")
  }

  private fun handleWebSocket(socket: Socket, bis: BufferedInputStream, wsKey: String) {
    val acceptHash = MessageDigest.getInstance("SHA-1")
      .digest((wsKey + WS_MAGIC_GUID).toByteArray(StandardCharsets.UTF_8))
    val acceptKey = Base64.encodeToString(acceptHash, Base64.NO_WRAP)

    val handshake =
      "HTTP/1.1 101 Switching Protocols\r\n" +
        "Upgrade: websocket\r\n" +
        "Connection: Upgrade\r\n" +
        "Sec-WebSocket-Accept: $acceptKey\r\n\r\n"
    socket.getOutputStream().write(handshake.toByteArray(StandardCharsets.UTF_8))
    socket.getOutputStream().flush()

    val client = WsClient(socket)
    wsClients.add(client)
    client.sendText(buildSnapshotJson())

    val dis = DataInputStream(bis)
    try {
      while (running.get() && !socket.isClosed) {
        val b0 = dis.read()
        if (b0 == -1) break
        val b1 = dis.read()
        if (b1 == -1) break

        val opcode = b0 and 0x0F
        val masked = (b1 and 0x80) != 0
        var length = (b1 and 0x7F).toLong()
        if (length == 126L) {
          length = dis.readUnsignedShort().toLong()
        } else if (length == 127L) {
          length = dis.readLong()
        }
        if (length < 0 || length > 16 * 1024 * 1024) break

        val maskKey = if (masked) {
          ByteArray(4).also { dis.readFully(it) }
        } else {
          null
        }
        val payload = ByteArray(length.toInt())
        if (length > 0) {
          dis.readFully(payload)
          if (maskKey != null) {
            for (i in payload.indices) {
              payload[i] = (payload[i].toInt() xor maskKey[i % 4].toInt()).toByte()
            }
          }
        }

        when (opcode) {
          0x8 -> break // Close
          0x9 -> client.sendPong(payload) // Ping -> Pong
          0x1 -> {
            val text = String(payload, StandardCharsets.UTF_8)
            try {
              val envelope = JSONObject(text)
              if (envelope.optString("protocol") == "COCINA_LAN_V1") {
                val type = envelope.optString("type")
                if (type == "PING") {
                  val pong = JSONObject()
                  pong.put("protocol", "COCINA_LAN_V1")
                  pong.put("type", "PONG")
                  pong.put("senderId", "mobile-host")
                  pong.put("deviceName", "Anfitrión Móvil")
                  pong.put("sentAt", nowIsoUtc())
                  client.sendText(pong.toString())
                } else if (type == "REQUEST_SNAPSHOT") {
                  client.sendText(buildSnapshotJson())
                } else {
                  applyEnvelope(envelope)
                  broadcastText(text, client)
                }
              }
            } catch (_: Exception) {
              // Ignore malformed JSON frames
            }
          }
        }
      }
    } finally {
      wsClients.remove(client)
      try {
        socket.close()
      } catch (_: Exception) {}
    }
  }
}

private fun readHttpHeaders(bis: BufferedInputStream): String? {
  val baos = ByteArrayOutputStream()
  var matched = 0
  while (baos.size() < 65536) {
    val b = bis.read()
    if (b == -1) return null
    baos.write(b)
    matched = when {
      matched == 0 && b == '\r'.code -> 1
      matched == 1 && b == '\n'.code -> 2
      matched == 2 && b == '\r'.code -> 3
      matched == 3 && b == '\n'.code -> 4
      b == '\r'.code -> 1
      else -> 0
    }
    if (matched == 4) {
      return String(baos.toByteArray(), StandardCharsets.UTF_8).trimEnd('\r', '\n')
    }
  }
  return null
}

private fun writeHttpResponse(out: OutputStream, status: Int, body: String) {
  val statusText = when (status) {
    200 -> "OK"
    204 -> "No Content"
    400 -> "Bad Request"
    404 -> "Not Found"
    502 -> "Bad Gateway"
    else -> "Error"
  }
  val bodyBytes = body.toByteArray(StandardCharsets.UTF_8)
  val header =
    "HTTP/1.1 $status $statusText\r\n" +
      "Content-Type: application/json; charset=utf-8\r\n" +
      "Content-Length: ${bodyBytes.size}\r\n" +
      "Access-Control-Allow-Origin: *\r\n" +
      "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n" +
      "Access-Control-Allow-Headers: Content-Type\r\n" +
      "Connection: close\r\n\r\n"
  out.write(header.toByteArray(StandardCharsets.UTF_8))
  if (bodyBytes.isNotEmpty()) {
    out.write(bodyBytes)
  }
  out.flush()
}

private fun writeWsFrame(out: OutputStream, opcode: Int, payload: ByteArray) {
  val len = payload.size
  val header = when {
    len < 126 -> byteArrayOf((0x80 or opcode).toByte(), len.toByte())
    len < 65536 -> byteArrayOf(
      (0x80 or opcode).toByte(),
      126.toByte(),
      ((len ushr 8) and 0xFF).toByte(),
      (len and 0xFF).toByte()
    )
    else -> byteArrayOf(
      (0x80 or opcode).toByte(),
      127.toByte(),
      0, 0, 0, 0,
      ((len ushr 24) and 0xFF).toByte(),
      ((len ushr 16) and 0xFF).toByte(),
      ((len ushr 8) and 0xFF).toByte(),
      (len and 0xFF).toByte()
    )
  }
  out.write(header)
  out.write(payload)
  out.flush()
}

@Suppress("UNCHECKED_CAST")
private fun mapToJsonObject(map: Map<String, Any?>): JSONObject {
  val obj = JSONObject()
  for ((k, v) in map) {
    when (v) {
      null -> obj.put(k, JSONObject.NULL)
      is Map<*, *> -> obj.put(k, mapToJsonObject(v as Map<String, Any?>))
      is List<*> -> {
        val arr = JSONArray()
        for (item in v) {
          if (item is Map<*, *>) {
            arr.put(mapToJsonObject(item as Map<String, Any?>))
          } else {
            arr.put(item)
          }
        }
        obj.put(k, arr)
      }
      else -> obj.put(k, v)
    }
  }
  return obj
}
