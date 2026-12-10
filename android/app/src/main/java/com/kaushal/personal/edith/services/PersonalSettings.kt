package com.kaushal.personal.edith.services

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.kaushal.personal.edith.core.CapabilityKey
import com.kaushal.personal.edith.core.CapabilitySet
import com.kaushal.personal.edith.core.VoiceStyle
import java.util.UUID

enum class AiProviderChoice(val id: String, val label: String) {
    LOCAL_ONLY("local", "Local Router Only (Offline)"),
    GEMINI("gemini", "Gemini + Local Router"),
    CLAUDE("claude", "Claude + Local Router"),
    OPENAI("openai", "OpenAI + Local Router");

    companion object {
        fun fromId(id: String?): AiProviderChoice =
            entries.firstOrNull { it.id == id } ?: LOCAL_ONLY
    }
}

class PersonalSettings(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("edith_personal_prefs", Context.MODE_PRIVATE)

    private val securePrefs: SharedPreferences = run {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "edith_secure_secrets",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    val deviceId: String = prefs.getString("deviceId", null) ?: run {
        val id = "android-${UUID.randomUUID().toString().take(8).lowercase()}"
        prefs.edit().putString("deviceId", id).apply()
        id
    }

    var ownerName: String
        get() = prefs.getString("ownerName", "Kaushal") ?: "Kaushal"
        set(v) = prefs.edit().putString("ownerName", v).apply()

    var deviceName: String
        get() = prefs.getString("deviceName", "Kaushal's Android") ?: "Kaushal's Android"
        set(v) = prefs.edit().putString("deviceName", v).apply()

    var personalWakePhrase: String
        get() = prefs.getString("personalWakePhrase", "edith") ?: "edith"
        set(v) = prefs.edit().putString("personalWakePhrase", v).apply()

    var aiProvider: AiProviderChoice
        get() = AiProviderChoice.fromId(prefs.getString("aiProvider", "local"))
        set(v) = prefs.edit().putString("aiProvider", v.id).apply()

    var voiceStyle: VoiceStyle
        get() = VoiceStyle.fromId(prefs.getString("voiceStyle", "stark"))
        set(v) = prefs.edit().putString("voiceStyle", v.id).apply()

    var speechRate: Float
        get() = prefs.getFloat("speechRate", 1.05f)
        set(v) = prefs.edit().putFloat("speechRate", v).apply()

    var allowRemoteWhileLocked: Boolean
        get() = prefs.getBoolean("allowRemoteWhileLocked", false)
        set(v) = prefs.edit().putBoolean("allowRemoteWhileLocked", v).apply()

    var manualPeerHost: String
        get() = prefs.getString("manualPeerHost", "") ?: ""
        set(v) = prefs.edit().putString("manualPeerHost", v).apply()

    var manualPeerPort: Int
        get() = prefs.getInt("manualPeerPort", 4848)
        set(v) = prefs.edit().putInt("manualPeerPort", v).apply()

    var relayUrl: String
        get() = prefs.getString("relayUrl", "") ?: ""
        set(v) = prefs.edit().putString("relayUrl", v).apply()

    var pinSalt: String
        get() = securePrefs.getString("pinSalt", "") ?: ""
        set(v) = securePrefs.edit().putString("pinSalt", v).apply()

    var pinHash: String
        get() = securePrefs.getString("pinHash", "") ?: ""
        set(v) = securePrefs.edit().putString("pinHash", v).apply()

    val hasPinConfigured: Boolean get() = pinHash.isNotEmpty()

    var pairingSecret: String
        get() = securePrefs.getString("pairingSecret", "") ?: ""
        set(v) = securePrefs.edit().putString("pairingSecret", v).apply()

    var geminiKey: String
        get() = securePrefs.getString("geminiKey", "") ?: ""
        set(v) = securePrefs.edit().putString("geminiKey", v).apply()

    var anthropicKey: String
        get() = securePrefs.getString("anthropicKey", "") ?: ""
        set(v) = securePrefs.edit().putString("anthropicKey", v).apply()

    var openAIKey: String
        get() = securePrefs.getString("openAIKey", "") ?: ""
        set(v) = securePrefs.edit().putString("openAIKey", v).apply()

    fun loadCapabilities(): CapabilitySet {
        val map = CapabilityKey.entries.associateWith { key ->
            if (prefs.contains("cap_${key.key}")) {
                prefs.getBoolean("cap_${key.key}", key.defaultEnabled)
            } else {
                key.defaultEnabled
            }
        }
        return CapabilitySet(map)
    }

    fun saveCapability(key: CapabilityKey, enabled: Boolean) {
        prefs.edit().putBoolean("cap_${key.key}", enabled).apply()
    }
}
