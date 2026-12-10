package com.kaushal.personal.edith.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kaushal.personal.edith.services.EdithCoordinator
import kotlinx.coroutines.launch

@Composable
fun LinkScreen(coordinator: EdithCoordinator) {
    val scope = rememberCoroutineScope()
    val peers by coordinator.link.peers.collectAsState()
    val lastNote by coordinator.link.lastNote.collectAsState()

    var pairingSecret by remember { mutableStateOf(coordinator.settings.pairingSecret) }
    var deviceName by remember { mutableStateOf(coordinator.settings.deviceName) }
    var peerHost by remember { mutableStateOf(coordinator.settings.manualPeerHost) }
    var relayUrl by remember { mutableStateOf(coordinator.settings.relayUrl) }
    var allowRemoteWhileLocked by remember { mutableStateOf(coordinator.settings.allowRemoteWhileLocked) }
    var testResult by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("EDITH Link (Android <-> iPhone)", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
        Text("Connect both phones using your shared Personal Pairing Code.", color = Color.White.copy(alpha = 0.68f), fontSize = 13.sp)

        OutlinedTextField(
            value = pairingSecret,
            onValueChange = {
                pairingSecret = it
                coordinator.settings.pairingSecret = it
            },
            label = { Text("Personal Pairing Secret") },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
            value = deviceName,
            onValueChange = {
                deviceName = it
                coordinator.settings.deviceName = it
            },
            label = { Text("This Device Name") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
            value = peerHost,
            onValueChange = {
                peerHost = it
                coordinator.settings.manualPeerHost = it
            },
            label = { Text("iPhone IP Address (e.g. 192.168.1.35)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
            value = relayUrl,
            onValueChange = {
                relayUrl = it
                coordinator.settings.relayUrl = it
            },
            label = { Text("Optional Relay URL (off-Wi-Fi)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Allow remote commands while locked", color = Color.White, fontSize = 14.sp)
            Switch(
                checked = allowRemoteWhileLocked,
                onCheckedChange = {
                    allowRemoteWhileLocked = it
                    coordinator.settings.allowRemoteWhileLocked = it
                }
            )
        }

        Button(
            onClick = { scope.launch { testResult = coordinator.link.pingManualPeer() } },
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF00E5FF)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Test Connection to iPhone", color = Color.Black, fontWeight = FontWeight.Bold)
        }

        if (testResult.isNotEmpty()) {
            Text(testResult, color = Color(0xFF00E5FF), fontSize = 13.sp)
        }

        Text("Nearby Discovered Peers (${peers.size})", color = Color(0xFF00E5FF), fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Text(lastNote, color = Color.White.copy(alpha = 0.7f), fontSize = 12.sp)

        peers.forEach { peer ->
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF101824))) {
                Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                    Text(peer.name, color = Color.White, fontWeight = FontWeight.SemiBold)
                    Text("${peer.platform.uppercase()} · ${peer.host}:${peer.port}", color = Color.White.copy(alpha = 0.65f), fontSize = 12.sp)
                }
            }
        }

        Spacer(Modifier.height(6.dp))
        Text("Remote Music Test (Android -> iPhone)", color = Color.White, fontWeight = FontWeight.Bold)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
                onClick = { coordinator.submitManualCommand("pause the song on my iphone") },
                modifier = Modifier.weight(1f)
            ) { Text("Pause iPhone") }
            OutlinedButton(
                onClick = { coordinator.submitManualCommand("next song on my iphone") },
                modifier = Modifier.weight(1f)
            ) { Text("Skip iPhone") }
        }
    }
}
