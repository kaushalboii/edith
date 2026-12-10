package com.kaushal.personal.edith.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kaushal.personal.edith.core.CapabilityKey
import com.kaushal.personal.edith.core.CapabilityPhase
import com.kaushal.personal.edith.services.EdithCoordinator

@Composable
fun TogglesScreen(coordinator: EdithCoordinator) {
    val caps by coordinator.capabilities.collectAsState()

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Text("EDITH Capability Toggles", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(
                "Control exactly what EDITH is allowed to access on your phone.",
                color = Color.White.copy(alpha = 0.68f),
                fontSize = 13.sp
            )
            Spacer(Modifier.height(6.dp))
            Text("ACTIVE NOW · MUSIC & PERSONAL LOCK", color = Color(0xFF00E5FF), fontSize = 11.sp, fontWeight = FontWeight.Bold)
        }

        items(CapabilityKey.entries.filter { it.phase == CapabilityPhase.ACTIVE_NOW }) { key ->
            ToggleRow(
                title = key.title,
                subtitle = key.subtitle,
                checked = caps[key],
                onChanged = { coordinator.setCapability(key, it) }
            )
        }

        item {
            Spacer(Modifier.height(8.dp))
            Text("MODULAR NEXT PHASES", color = Color(0xFF00E5FF), fontSize = 11.sp, fontWeight = FontWeight.Bold)
        }

        items(CapabilityKey.entries.filter { it.phase == CapabilityPhase.MODULAR_NEXT }) { key ->
            ToggleRow(
                title = key.title,
                subtitle = key.subtitle,
                checked = caps[key],
                onChanged = { coordinator.setCapability(key, it) }
            )
        }
    }
}

@Composable
private fun ToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onChanged: (Boolean) -> Unit
) {
    Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF101824))) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                Text(title, color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                Text(subtitle, color = Color.White.copy(alpha = 0.65f), fontSize = 12.sp)
            }
            Switch(
                checked = checked,
                onCheckedChange = onChanged,
                colors = SwitchDefaults.colors(checkedThumbColor = Color.Black, checkedTrackColor = Color(0xFF00E5FF))
            )
        }
    }
}
