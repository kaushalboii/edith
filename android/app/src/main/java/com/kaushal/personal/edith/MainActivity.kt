package com.kaushal.personal.edith

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.kaushal.personal.edith.core.CapabilityKey
import com.kaushal.personal.edith.services.EdithCoordinator
import com.kaushal.personal.edith.ui.*

class MainActivity : FragmentActivity() {
    private lateinit var coordinator: EdithCoordinator

    private val micPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        coordinator = EdithCoordinator(applicationContext)

        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = Color(0xFF00E5FF),
                    background = Color.Black,
                    surface = Color(0xFF101824)
                )
            ) {
                val unlocked by coordinator.auth.isUnlocked.collectAsState()
                val caps by coordinator.capabilities.collectAsState()
                val locked = caps[CapabilityKey.OWNER_LOCK] && !unlocked

                if (locked) {
                    OwnerLockScreen(
                        activity = this,
                        settings = coordinator.settings,
                        auth = coordinator.auth
                    )
                } else {
                    MainTabs(
                        coordinator = coordinator,
                        onRequestMicPermission = { ensureMicPermission() }
                    )
                }
            }
        }
    }

    private fun ensureMicPermission() {
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
        if (!granted) {
            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        coordinator.link.stop()
        coordinator.voice.shutdown()
    }
}

@Composable
private fun MainTabs(
    coordinator: EdithCoordinator,
    onRequestMicPermission: () -> Unit
) {
    var tab by remember { mutableIntStateOf(0) }

    Scaffold(
        containerColor = Color.Black,
        bottomBar = {
            NavigationBar(containerColor = Color(0xFF0A0F18)) {
                NavigationBarItem(
                    selected = tab == 0,
                    onClick = { tab = 0 },
                    icon = { Icon(Icons.Default.GraphicEq, contentDescription = null) },
                    label = { Text("EDITH") }
                )
                NavigationBarItem(
                    selected = tab == 1,
                    onClick = { tab = 1 },
                    icon = { Icon(Icons.Default.Tune, contentDescription = null) },
                    label = { Text("Toggles") }
                )
                NavigationBarItem(
                    selected = tab == 2,
                    onClick = { tab = 2 },
                    icon = { Icon(Icons.Default.Link, contentDescription = null) },
                    label = { Text("Link") }
                )
                NavigationBarItem(
                    selected = tab == 3,
                    onClick = { tab = 3 },
                    icon = { Icon(Icons.Default.Settings, contentDescription = null) },
                    label = { Text("Settings") }
                )
            }
        }
    ) { padding ->
        Box(modifier = Modifier.padding(padding)) {
            when (tab) {
                0 -> DashboardScreen(coordinator, onRequestMicPermission)
                1 -> TogglesScreen(coordinator)
                2 -> LinkScreen(coordinator)
                else -> SettingsScreen(coordinator)
            }
        }
    }
}
