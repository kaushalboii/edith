package com.kaushal.personal.edith.ui

import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kaushal.personal.edith.core.VoiceStyle
import com.kaushal.personal.edith.services.AiProviderChoice
import com.kaushal.personal.edith.services.EdithCoordinator

@Composable
fun SettingsScreen(coordinator: EdithCoordinator) {
    val context = LocalContext.current
    var ownerName by remember { mutableStateOf(coordinator.settings.ownerName) }
    var wakePhrase by remember { mutableStateOf(coordinator.settings.personalWakePhrase) }
    var newPin by remember { mutableStateOf("") }
    var pinFeedback by remember { mutableStateOf("") }
    var selectedAi by remember { mutableStateOf(coordinator.settings.aiProvider) }
    var selectedVoiceStyle by remember { mutableStateOf(coordinator.settings.voiceStyle) }
    var geminiKey by remember { mutableStateOf(coordinator.settings.geminiKey) }
    var claudeKey by remember { mutableStateOf(coordinator.settings.anthropicKey) }
    var openAIKey by remember { mutableStateOf(coordinator.settings.openAIKey) }
    var speechRate by remember { mutableFloatStateOf(coordinator.settings.speechRate) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Personal Settings", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)

        OutlinedTextField(
            value = ownerName,
            onValueChange = {
                ownerName = it
                coordinator.settings.ownerName = it
            },
            label = { Text("Owner Name") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
            value = wakePhrase,
            onValueChange = {
                wakePhrase = it
                coordinator.settings.personalWakePhrase = it
            },
            label = { Text("Personal Wake Phrase (e.g. edith)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
            value = newPin,
            onValueChange = { newPin = it },
            label = { Text("Update Personal PIN (4+ chars)") },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        Button(
            onClick = {
                if (coordinator.auth.configurePersonalPin(newPin)) {
                    newPin = ""
                    pinFeedback = "Updated PIN in encrypted storage."
                } else {
                    pinFeedback = coordinator.auth.statusMessage.value
                }
            },
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF00E5FF)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Save New PIN", color = Color.Black, fontWeight = FontWeight.Bold)
        }

        if (pinFeedback.isNotEmpty()) {
            Text(pinFeedback, color = Color(0xFF00E5FF), fontSize = 12.sp)
        }

        OutlinedButton(
            onClick = {
                context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Grant Media Session Access (Now Playing Metadata)")
        }

        Text("Hybrid AI Fallback Provider", color = Color(0xFF00E5FF), fontWeight = FontWeight.Bold, fontSize = 12.sp)
        AiProviderChoice.entries.forEach { choice ->
            Row(modifier = Modifier.fillMaxWidth()) {
                RadioButton(
                    selected = selectedAi == choice,
                    onClick = {
                        selectedAi = choice
                        coordinator.settings.aiProvider = choice
                    }
                )
                Text(choice.label, color = Color.White, modifier = Modifier.padding(top = 12.dp))
            }
        }

        OutlinedTextField(
            value = geminiKey,
            onValueChange = { geminiKey = it; coordinator.settings.geminiKey = it },
            label = { Text("Gemini API Key (Encrypted)") },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
            value = claudeKey,
            onValueChange = { claudeKey = it; coordinator.settings.anthropicKey = it },
            label = { Text("Claude API Key (Encrypted)") },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
            value = openAIKey,
            onValueChange = { openAIKey = it; coordinator.settings.openAIKey = it },
            label = { Text("OpenAI API Key (Encrypted)") },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        Text("Voice Personality", color = Color(0xFF00E5FF), fontWeight = FontWeight.Bold, fontSize = 12.sp)
        VoiceStyle.entries.forEach { style ->
            Row(modifier = Modifier.fillMaxWidth()) {
                RadioButton(
                    selected = selectedVoiceStyle == style,
                    onClick = {
                        selectedVoiceStyle = style
                        coordinator.settings.voiceStyle = style
                    }
                )
                Text(style.label, color = Color.White, modifier = Modifier.padding(top = 12.dp))
            }
        }

        Text("Speech Rate: ${"%.2f".format(speechRate)}x", color = Color.White, fontSize = 13.sp)
        Slider(
            value = speechRate,
            onValueChange = {
                speechRate = it
                coordinator.settings.speechRate = it
            },
            valueRange = 0.7f..1.4f
        )
    }
}
