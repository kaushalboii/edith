package com.kaushal.personal.edith.services

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import com.kaushal.personal.edith.core.OwnerSecurity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.ServerSocket
import java.net.Socket
import java.net.URL

data class LinkedPeer(
    val id: String,
    val name: String,
    val platform: String,
    val host: String,
    val port: Int
)

data class LinkActionResult(
    val ok: Boolean,
    val message: String
)

class EdithLinkServer(
    private val context: Context,
    private val settings: PersonalSettings,
    private val scope: CoroutineScope,
    private val statusProvider: () -> JSONObject,
    private val onRemoteCommand: suspend (action: String, argument: String) -> LinkActionResult
) {
    private val nsdManager = context.getSystemService(Context.NSD_SERVICE) as NsdManager
    private var serverSocket: ServerSocket? = null
    private var registrationListener: NsdManager.RegistrationListener? = null
    private var discoveryListener: NsdManager.DiscoveryListener? = null

    private val _isRunning = MutableStateFlow(false)
    val isRunning: StateFlow<Boolean> = _isRunning.asStateFlow()

    private val _peers = MutableStateFlow<List<LinkedPeer>>(emptyList())
    val peers: StateFlow<List<LinkedPeer>> = _peers.asStateFlow()

    private val _lastNote = MutableStateFlow("Not linked")
    val lastNote: StateFlow<String> = _lastNote.asStateFlow()

    private val port = 4848

    fun start() {
        if (_isRunning.value) return
        _isRunning.value = true
        scope.launch(Dispatchers.IO) {
            runTcpServer()
        }
        registerNsd()
        discoverNsd()
        _lastNote.value = "Advertising on _edith-link._tcp:$port"
    }

    fun stop() {
        _isRunning.value = false
        try { serverSocket?.close() } catch (_: Exception) {}
        serverSocket = null
        registrationListener?.let { try { nsdManager.unregisterService(it) } catch (_: Exception) {} }
        discoveryListener?.let { try { nsdManager.stopServiceDiscovery(it) } catch (_: Exception) {} }
        _lastNote.value = "EDITH Link paused"
    }

    private fun runTcpServer() {
        try {
            val server = ServerSocket(port)
            serverSocket = server
            while (_isRunning.value) {
                val client = server.accept()
                scope.launch(Dispatchers.IO) { handleClient(client) }
            }
        } catch (e: Exception) {
            if (_isRunning.value) {
                _lastNote.value = "Server error: ${e.message}"
            }
        }
    }

    private fun handleClient(socket: Socket) {
        socket.use { s ->
            val reader = BufferedReader(InputStreamReader(s.getInputStream()))
            val requestLine = reader.readLine() ?: return
            var contentLength = 0
            while (true) {
                val line = reader.readLine() ?: break
                if (line.isEmpty()) break
                if (line.lowercase().startsWith("content-length:")) {
                    contentLength = line.substringAfter(":").trim().toIntOrNull() ?: 0
                }
            }
            val bodyChars = CharArray(contentLength)
            var read = 0
            while (read < contentLength) {
                val n = reader.read(bodyChars, read, contentLength - read)
                if (n <= 0) break
                read += n
            }
            val body = String(bodyChars, 0, read)

            val (statusCode, jsonResp) = when {
                requestLine.startsWith("GET /status") -> {
                    "200 OK" to statusProvider().toString()
                }
                requestLine.startsWith("POST /command") -> {
                    processCommand(body)
                }
                else -> "404 Not Found" to JSONObject().put("ok", false).toString()
            }

            val writer = OutputStreamWriter(s.getOutputStream(), Charsets.UTF_8)
            val bytes = jsonResp.toByteArray(Charsets.UTF_8)
            writer.write("HTTP/1.1 $statusCode\r\n")
            writer.write("Content-Type: application/json\r\n")
            writer.write("Content-Length: ${bytes.size}\r\n")
            writer.write("Connection: close\r\n\r\n")
            writer.write(jsonResp)
            writer.flush()
        }
    }

    private fun processCommand(body: String): Pair<String, String> {
        return try {
            val json = JSONObject(body)
            val ts = json.getLong("timestamp")
            val action = json.getString("action")
            val arg = json.optString("argument", "")
            val hash = json.getString("tokenHash")

            val ok = OwnerSecurity.verifyLinkPayload(
                pairingSecret = settings.pairingSecret,
                timestamp = ts,
                action = action,
                argument = arg,
                providedHash = hash
            )
            if (!ok) {
                return "403 Forbidden" to JSONObject()
                    .put("ok", false)
                    .put("message", "Invalid or expired pairing token.")
                    .toString()
            }
            var result = LinkActionResult(false, "Failed")
            kotlinx.coroutines.runBlocking {
                result = onRemoteCommand(action, arg)
            }
            val code = if (result.ok) "200 OK" else "403 Forbidden"
            code to JSONObject().put("ok", result.ok).put("message", result.message).toString()
        } catch (e: Exception) {
            "400 Bad Request" to JSONObject().put("ok", false).put("message", e.message ?: "Bad payload").toString()
        }
    }

    private fun registerNsd() {
        val info = NsdServiceInfo().apply {
            serviceName = settings.deviceName
            serviceType = "_edith-link._tcp."
            port = this@EdithLinkServer.port
        }
        val listener = object : NsdManager.RegistrationListener {
            override fun onServiceRegistered(serviceInfo: NsdServiceInfo) {}
            override fun onRegistrationFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {}
            override fun onServiceUnregistered(serviceInfo: NsdServiceInfo) {}
            override fun onUnregistrationFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {}
        }
        registrationListener = listener
        try { nsdManager.registerService(info, NsdManager.PROTOCOL_DNS_SD, listener) } catch (_: Exception) {}
    }

    private fun discoverNsd() {
        val listener = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(regType: String) {}
            override fun onDiscoveryStopped(serviceType: String) {}
            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onServiceLost(service: NsdServiceInfo) {}
            override fun onServiceFound(service: NsdServiceInfo) {
                if (service.serviceName == settings.deviceName) return
                nsdManager.resolveService(service, object : NsdManager.ResolveListener {
                    override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {}
                    override fun onServiceResolved(resolved: NsdServiceInfo) {
                        val host = resolved.host?.hostAddress ?: return
                        val peer = LinkedPeer(
                            id = "$host:${resolved.port}",
                            name = resolved.serviceName,
                            platform = if (resolved.serviceName.lowercase().contains("iphone")) "ios" else "peer",
                            host = host,
                            port = resolved.port
                        )
                        _peers.value = (_peers.value.filterNot { it.id == peer.id } + peer)
                        _lastNote.value = "Discovered ${peer.name} (${peer.host})"
                    }
                })
            }
        }
        discoveryListener = listener
        try { nsdManager.discoverServices("_edith-link._tcp.", NsdManager.PROTOCOL_DNS_SD, listener) } catch (_: Exception) {}
    }

    suspend fun sendCommand(action: String, argument: String = ""): LinkActionResult = withContext(Dispatchers.IO) {
        if (settings.pairingSecret.isEmpty()) {
            return@withContext LinkActionResult(false, "Set a personal pairing code in EDITH Link first.")
        }
        val baseUrl = resolveTargetBaseUrl()
            ?: return@withContext LinkActionResult(false, "No linked iPhone reachable. Enter its IP in EDITH Link.")

        val ts = System.currentTimeMillis() / 1000L
        val hash = OwnerSecurity.signLinkPayload(settings.pairingSecret, ts, action, argument)
        val payload = JSONObject()
            .put("deviceId", settings.deviceId)
            .put("deviceName", settings.deviceName)
            .put("platform", "android")
            .put("timestamp", ts)
            .put("tokenHash", hash)
            .put("action", action)
            .put("argument", argument)

        return@withContext try {
            val conn = (URL("$baseUrl/command").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 4000
                readTimeout = 4000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }
            conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.readText() ?: "{}"
            val resp = JSONObject(text)
            val msg = resp.optString("message", "Done.")
            _lastNote.value = msg
            LinkActionResult(resp.optBoolean("ok", false), msg)
        } catch (e: Exception) {
            LinkActionResult(false, "Could not reach iPhone: ${e.message}")
        }
    }

    suspend fun pingManualPeer(): String = withContext(Dispatchers.IO) {
        val baseUrl = resolveTargetBaseUrl() ?: return@withContext "Enter your iPhone's IP address first."
        return@withContext try {
            val conn = (URL("$baseUrl/status").openConnection() as HttpURLConnection).apply {
                connectTimeout = 4000
                readTimeout = 4000
            }
            val text = conn.inputStream.bufferedReader().readText()
            val json = JSONObject(text)
            val name = json.optString("deviceName", "iPhone")
            val track = json.optJSONObject("playback")?.optString("title", "") ?: ""
            val note = "Connected to $name ($track)"
            _lastNote.value = note
            note
        } catch (e: Exception) {
            "Connection failed: ${e.message}"
        }
    }

    private fun resolveTargetBaseUrl(): String? {
        val relay = settings.relayUrl.trim()
        if (relay.isNotEmpty()) return relay.trimEnd('/')
        val peer = _peers.value.firstOrNull()
        if (peer != null) return "http://${peer.host}:${peer.port}"
        val host = settings.manualPeerHost.trim()
        if (host.isNotEmpty()) return "http://$host:${settings.manualPeerPort}"
        return null
    }
}
