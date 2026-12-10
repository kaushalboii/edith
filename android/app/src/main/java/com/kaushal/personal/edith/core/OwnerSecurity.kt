package com.kaushal.personal.edith.core

import java.security.MessageDigest
import java.security.SecureRandom
import kotlin.math.abs

object OwnerSecurity {
    private val random = SecureRandom()

    fun generateSalt(): String {
        val bytes = ByteArray(16)
        random.nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it) }
    }

    fun sha256Hex(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    fun hashSecret(secret: String, salt: String): String =
        sha256Hex("$salt:${secret.trim()}")

    fun verifySecret(candidate: String, salt: String, expectedHash: String): Boolean {
        if (expectedHash.isEmpty()) return false
        return hashSecret(candidate, salt) == expectedHash
    }

    fun signLinkPayload(
        pairingSecret: String,
        timestamp: Long,
        action: String,
        argument: String = ""
    ): String = sha256Hex("$pairingSecret:$timestamp:$action:$argument")

    fun verifyLinkPayload(
        pairingSecret: String,
        timestamp: Long,
        action: String,
        argument: String = "",
        providedHash: String,
        now: Long = System.currentTimeMillis() / 1000L,
        maxSkewSeconds: Long = 30L
    ): Boolean {
        if (pairingSecret.isEmpty()) return false
        if (abs(now - timestamp) > maxSkewSeconds) return false
        val expected = signLinkPayload(pairingSecret, timestamp, action, argument)
        return expected == providedHash
    }
}
