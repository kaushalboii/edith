package com.kaushal.personal.edith.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kaushal.personal.edith.core.CapabilityKey
import com.kaushal.personal.edith.services.EdithCoordinator

@Composable
fun DashboardScreen(
    coordinator: EdithCoordinator,
    onRequestMicPermission: () -> Unit
) {
    val isActive by coordinator.isActive.collectAsState()
    val isSleeping by coordinator.isSleeping.collectAsState()
    val partial by coordinator.voice.partialText.collectAsState()
    val lastReply by coordinator.lastReply.collectAsState()
    val snapshot by coordinator.music.snapshot.collectAsState()
    val caps by coordinator.capabilities.collectAsState()
    val peers by coordinator.link.peers.collectAsState()
    val activity by coordinator.activity.collectAsState()

    var quickCommand by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(StarkColors.Obsidian)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        "STARK INDUSTRIES · E.D.I.T.H.",
                        color = StarkColors.Cyan,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                    Text(
                        "BOSS: ${coordinator.settings.ownerName.uppercase()}",
                        color = Color.White,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
                IconButton(onClick = {
                    coordinator.stopEdith()
                    coordinator.auth.lockNow()
                }) {
                    Icon(Icons.Default.Lock, contentDescription = "Omega Lock", tint = StarkColors.Cyan)
                }
            }
        }

        item {
            StarkTelemetryStrip(
                musicOnline = caps[CapabilityKey.MUSIC_CONTROL],
                peersCount = peers.size,
                shieldActive = caps[CapabilityKey.OWNER_LOCK]
            )
        }

        item {
            StarkHudCard(borderColor = if (isActive) StarkColors.Cyan else StarkColors.Cyan.copy(alpha = 0.25f)) {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    ArcReactorOrb(
                        active = isActive && !isSleeping,
                        onClick = {
                            onRequestMicPermission()
                            coordinator.toggleListening()
                        }
                    )

                    Text(
                        text = when {
                            isActive && isSleeping -> "SLEEP PROTOCOL · SAY 'EDITH WAKE UP'"
                            isActive -> "ONLINE · TACTICAL HUD ACTIVE"
                            else -> "STANDBY · TAP REACTOR TO ACTIVATE"
                        },
                        color = StarkColors.Cyan,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )

                    if (partial.isNotEmpty()) {
                        Text("HEARD: \"$partial\"", color = Color.White, fontSize = 13.sp)
                    }

                    Text(
                        lastReply,
                        color = Color.White,
                        textAlign = TextAlign.Center,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Medium
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(
                            onClick = {
                                onRequestMicPermission()
                                coordinator.toggleListening()
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (isActive) StarkColors.Panel else StarkColors.Cyan
                            ),
                            shape = RoundedCornerShape(999.dp)
                        ) {
                            Text(
                                if (isActive) "DISENGAGE" else "ACTIVATE E.D.I.T.H.",
                                color = if (isActive) Color.White else Color.Black,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 12.sp
                            )
                        }
                        OutlinedButton(
                            onClick = { coordinator.submitManualCommand("status report") },
                            shape = RoundedCornerShape(999.dp)
                        ) {
                            Text("DIAGNOSTICS", color = StarkColors.Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        item {
            StarkHudCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "ACOUSTICS · MUSIC CONTROL",
                        color = StarkColors.Cyan,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        fontFamily = FontFamily.Monospace,
                        modifier = Modifier.weight(1f)
                    )
                    Text(
                        if (caps[CapabilityKey.MUSIC_CONTROL]) "ARMED" else "OFFLINE",
                        color = if (caps[CapabilityKey.MUSIC_CONTROL]) StarkColors.Emerald else StarkColors.Crimson,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        fontFamily = FontFamily.Monospace
                    )
                }
                Text(snapshot.title, color = Color.White, fontWeight = FontWeight.SemiBold)
                Text("${snapshot.artist} · Gain ${snapshot.volumePercent}%", color = Color.White.copy(alpha = 0.65f), fontSize = 12.sp)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    MusicBtn(Icons.Default.SkipPrevious, Modifier.weight(1f)) {
                        coordinator.submitManualCommand("previous song")
                    }
                    MusicBtn(if (snapshot.isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow, Modifier.weight(1f)) {
                        coordinator.submitManualCommand(if (snapshot.isPlaying) "pause the song" else "play music")
                    }
                    MusicBtn(Icons.Default.SkipNext, Modifier.weight(1f)) {
                        coordinator.submitManualCommand("next song")
                    }
                    MusicBtn(Icons.AutoMirrored.Filled.VolumeUp, Modifier.weight(1f)) {
                        coordinator.submitManualCommand("what is playing")
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = quickCommand,
                    onValueChange = { quickCommand = it },
                    placeholder = { Text("Command E.D.I.T.H. (e.g. kill the music)") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = {
                        val cmd = quickCommand
                        quickCommand = ""
                        coordinator.submitManualCommand(cmd)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = StarkColors.Cyan),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("EXEC", color = Color.Black, fontWeight = FontWeight.ExtraBold)
                }
            }
        }

        item {
            Text(
                "MISSION TELEMETRY LOG",
                color = StarkColors.Cyan,
                fontWeight = FontWeight.Bold,
                fontSize = 12.sp,
                fontFamily = FontFamily.Monospace
            )
        }

        items(activity.take(12), key = { it.id }) { item ->
            Row(verticalAlignment = Alignment.Top, modifier = Modifier.padding(vertical = 2.dp)) {
                val dotColor = when (item.kind) {
                    "heard" -> StarkColors.ArcBlue
                    "acted" -> StarkColors.Emerald
                    "spoken" -> StarkColors.Cyan
                    "security" -> StarkColors.Amber
                    "link" -> Color(0xFFAB47BC)
                    else -> StarkColors.Crimson
                }
                Box(
                    modifier = Modifier
                        .padding(top = 6.dp, end = 8.dp)
                        .size(7.dp)
                        .background(dotColor, CircleShape)
                )
                Text(item.text, color = Color.White.copy(alpha = 0.88f), fontSize = 13.sp)
            }
        }
    }
}

@Composable
private fun MusicBtn(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    FilledTonalButton(
        onClick = onClick,
        modifier = modifier,
        shape = RoundedCornerShape(10.dp)
    ) {
        Icon(icon, contentDescription = null, tint = StarkColors.Cyan)
    }
}
