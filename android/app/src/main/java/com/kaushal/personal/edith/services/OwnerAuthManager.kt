package com.kaushal.personal.edith.services

import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.kaushal.personal.edith.core.OwnerSecurity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

class OwnerAuthManager(private val settings: PersonalSettings) {
    private val _isUnlocked = MutableStateFlow(false)
    val isUnlocked: StateFlow<Boolean> = _isUnlocked.asStateFlow()

    private val _statusMessage = MutableStateFlow("")
    val statusMessage: StateFlow<String> = _statusMessage.asStateFlow()

    fun configurePersonalPin(pin: String): Boolean {
        val trimmed = pin.trim()
        if (trimmed.length < 4) {
            _statusMessage.value = "Use at least 4 characters for your personal PIN/passphrase."
            return false
        }
        val salt = OwnerSecurity.generateSalt()
        settings.pinSalt = salt
        settings.pinHash = OwnerSecurity.hashSecret(trimmed, salt)
        _isUnlocked.value = true
        _statusMessage.value = "Personal activation PIN saved."
        return true
    }

    fun unlockWithPin(candidate: String): Boolean {
        if (!settings.hasPinConfigured) {
            return configurePersonalPin(candidate)
        }
        val ok = OwnerSecurity.verifySecret(candidate, settings.pinSalt, settings.pinHash)
        if (ok) {
            _isUnlocked.value = true
            _statusMessage.value = "Welcome back, ${settings.ownerName}."
        } else {
            _statusMessage.value = "Incorrect personal PIN or passphrase."
        }
        return ok
    }

    fun canUseBiometrics(activity: FragmentActivity): Boolean {
        val manager = BiometricManager.from(activity)
        return manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.BIOMETRIC_WEAK) ==
            BiometricManager.BIOMETRIC_SUCCESS
    }

    fun promptBiometrics(activity: FragmentActivity) {
        if (!settings.hasPinConfigured) {
            _statusMessage.value = "Create your personal PIN first so EDITH belongs only to you."
            return
        }
        val executor = ContextCompat.getMainExecutor(activity)
        val prompt = BiometricPrompt(
            activity,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    _isUnlocked.value = true
                    _statusMessage.value = "Biometric verification passed."
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    _statusMessage.value = errString.toString()
                }

                override fun onAuthenticationFailed() {
                    _statusMessage.value = "Biometric mismatch. Try again or enter your PIN."
                }
            }
        )
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("EDITH · Personal Activation")
            .setSubtitle("Verify ${settings.ownerName} to activate EDITH")
            .setNegativeButtonText("Use PIN")
            .build()
        prompt.authenticate(info)
    }

    fun lockNow() {
        _isUnlocked.value = false
        _statusMessage.value = "EDITH locked for personal protection."
    }
}
