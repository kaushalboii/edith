package com.kaushal.personal.edith.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import com.kaushal.personal.edith.services.OwnerAuthManager
import com.kaushal.personal.edith.services.PersonalSettings

@Composable
fun OwnerLockScreen(
    activity: FragmentActivity,
    settings: PersonalSettings,
    auth: OwnerAuthManager
) {
    var pinInput by remember { mutableStateOf("") }
    var confirmPin by remember { mutableStateOf("") }
    val status by auth.statusMessage.collectAsState()
    val hasPin = settings.hasPinConfigured

    LaunchedEffect(hasPin) {
        if (hasPin && auth.canUseBiometrics(activity)) {
            auth.promptBiometrics(activity)
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(Color.Black, Color(0xFF0A1628))
                )
            )
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Box(
                modifier = Modifier
                    .size(88.dp)
                    .background(Color(0x2200E5FF), CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Default.Lock,
                    contentDescription = null,
                    tint = Color(0xFF00E5FF),
                    modifier = Modifier.size(38.dp)
                )
            }

            Text(
                text = "EDITH · PERSONAL EDITION",
                color = Color(0xFF00E5FF),
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 2.sp
            )

            Text(
                text = if (hasPin) "Owner Verification" else "Activate for ${settings.ownerName}",
                color = Color.White,
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold
            )

            Text(
                text = if (hasPin)
                    "Locked for personal use only. Verify fingerprint/face or enter your PIN."
                else
                    "Set your private PIN or passphrase so only you can activate EDITH.",
                color = Color.White.copy(alpha = 0.72f),
                textAlign = TextAlign.Center,
                fontSize = 14.sp
            )

            OutlinedTextField(
                value = pinInput,
                onValueChange = { pinInput = it },
                label = { Text(if (hasPin) "Personal PIN / Passphrase" else "Create PIN (4+ chars)") },
                visualTransformation = PasswordVisualTransformation(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            if (!hasPin) {
                OutlinedTextField(
                    value = confirmPin,
                    onValueChange = { confirmPin = it },
                    label = { Text("Confirm Personal PIN") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Button(
                onClick = {
                    if (hasPin) {
                        if (auth.unlockWithPin(pinInput)) pinInput = ""
                    } else if (pinInput == confirmPin && auth.configurePersonalPin(pinInput)) {
                        pinInput = ""
                        confirmPin = ""
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF00E5FF)),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().height(50.dp)
            ) {
                Text(
                    text = if (hasPin) "Unlock EDITH" else "Save & Activate EDITH",
                    color = Color.Black,
                    fontWeight = FontWeight.Bold
                )
            }

            if (hasPin && auth.canUseBiometrics(activity)) {
                OutlinedButton(
                    onClick = { auth.promptBiometrics(activity) },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp)
                ) {
                    Icon(Icons.Default.Fingerprint, contentDescription = null, tint = Color(0xFF00E5FF))
                    Spacer(Modifier.width(8.dp))
                    Text("Unlock with Fingerprint / Face", color = Color.White)
                }
            }

            if (status.isNotEmpty()) {
                Text(status, color = Color(0xFFFFB74D), fontSize = 13.sp, textAlign = TextAlign.Center)
            }
        }
    }
}
