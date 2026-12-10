package com.kaushal.personal.edith.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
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
    val activity by coordinator.activity.collectAsState()

    var quickCommand by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF101824))) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            "PERSONAL EDITION · ${coordinator.settings.ownerName.uppercase()}",
                            color = Color(0xFF00E5FF),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = when {
                                isActive && isSleeping -> "Sleeping (say 'EDITH wake up')"
                                isActive -> "Listening · Music-First Active"
                                else -> "Standby · Tap Orb to Activate"
                            },
                            color = Color.White.copy(alpha = 0.85f),
                            fontSize = 14.sp
                        )
                    }
                    IconButton(onClick = {
                        coordinator.stopEdith()
                        coordinator.auth.lockNow()
                    }) {
                        Icon(Icons.Default.Lock, contentDescription = "Lock", tint = Color(0xFF00E5FF))
                    }
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF0D1420))) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(116.dp)
                            .background(
                                if (isActive) Color(0x3300E5FF) else Color(0x18FFFFFF),
                                CircleShape
                            )
                            .border(
                                width = 2.dp,
                                color = if (isActive) Color(0xFF00E5FF) else Color.White.copy(alpha = 0.25f),
                                shape = CircleShape
                            )
                            .clickable {
                                onRequestMicPermission()
                                coordinator.toggleListening()
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = if (isActive) Icons.Default.GraphicEq else Icons.Default.Mic,
                            contentDescription = "Toggle EDITH",
                            tint = if (isActive) Color(0xFF00E5FF) else Color.White,
                            modifier = Modifier.size(46.dp)
                        )
                    }

                    if (partial.isNotEmpty()) {
                        Text("Heard: \"$partial\"", color = Color(0xFF00E5FF), fontSize = 13.sp)
                    }
                    Text(
                        lastReply,
                        color = Color.White,
                        textAlign = TextAlign.Center,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF101824))) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Music Control", color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        Text(
                            if (caps[CapabilityKey.MUSIC_CONTROL]) "ENABLED" else "TOGGLED OFF",
                            color = if (caps[CapabilityKey.MUSIC_CONTROL]) Color(0xFF4CAF50) else Color(0xFFEF5350),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    Text(snapshot.title, color = Color.White, fontWeight = FontWeight.SemiBold)
                    Text("${snapshot.artist} · Vol ${snapshot.volumePercent}%", color = Color.White.copy(alpha = 0.65f), fontSize = 12.sp)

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
                        MusicBtn(Icons.Default.VolumeUp, Modifier.weight(1f)) {
                            coordinator.submitManualCommand("what is playing")
                        }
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
                    placeholder = { Text("Type command (e.g. pause the song)") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = {
                        val cmd = quickCommand
                        quickCommand = ""
                        coordinator.submitManualCommand(cmd)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF00E5FF)),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("Run", color = Color.Black, fontWeight = FontWeight.Bold)
                }
            }
        }

        item {
            Text("Action & Voice Log", color = Color.White, fontWeight = FontWeight.Bold)
        }

        items(activity.take(12), key = { it.id }) { item ->
            Row(verticalAlignment = Alignment.Top, modifier = Modifier.padding(vertical = 2.dp)) {
                val dotColor = when (item.kind) {
                    "heard" -> Color(0xFF42A5F5)
                    "acted" -> Color(0xFF66BB6A)
                    "spoken" -> Color(0xFF00E5FF)
                    "security" -> Color(0xFFFFA726)
                    "link" -> Color(0xFFAB47BC)
                    else -> Color(0xFFEF5350)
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
        Icon(icon, contentDescription = null, tint = Color(0xFF00E5FF))
    }
}
