package com.kaushal.personal.edith

import com.kaushal.personal.edith.core.CapabilityKey
import com.kaushal.personal.edith.core.CapabilitySet
import com.kaushal.personal.edith.core.CommandRouter
import com.kaushal.personal.edith.core.DeviceTarget
import com.kaushal.personal.edith.core.MusicIntent
import com.kaushal.personal.edith.core.OwnerSecurity
import com.kaushal.personal.edith.core.RoutedCommand
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EdithCoreTest {
    @Test
    fun musicPauseRoutesLocally() {
        val res = CommandRouter.route("EDITH, pause the song", CapabilitySet())
        assertEquals(RoutedCommand.Music(MusicIntent.Pause, DeviceTarget.LOCAL), res)
    }

    @Test
    fun crossDeviceTargetsIphone() {
        val res = CommandRouter.route("Hey EDITH skip song on my iPhone", CapabilitySet())
        assertEquals(RoutedCommand.Music(MusicIntent.Next, DeviceTarget.IPHONE), res)
    }

    @Test
    fun toggleBlocksMusicControl() {
        val caps = CapabilitySet().withToggle(CapabilityKey.MUSIC_CONTROL, false)
        val res = CommandRouter.route("EDITH pause the song", caps)
        assertTrue(res is RoutedCommand.Blocked)
    }

    @Test
    fun customWakePhraseWorks() {
        val caps = CapabilitySet()
        assertNull(CommandRouter.route("pause the song", caps, personalWakePhrase = "kaushal edith"))
        val res = CommandRouter.route("Kaushal Edith pause the song", caps, personalWakePhrase = "kaushal edith")
        assertEquals(RoutedCommand.Music(MusicIntent.Pause, DeviceTarget.LOCAL), res)
    }

    @Test
    fun pinAndLinkSigningMatchProtocol() {
        val salt = OwnerSecurity.generateSalt()
        val hash = OwnerSecurity.hashSecret("1947", salt)
        assertTrue(OwnerSecurity.verifySecret("1947", salt, hash))
        assertFalse(OwnerSecurity.verifySecret("9999", salt, hash))

        val ts = 1_800_000_000L
        val sig = OwnerSecurity.signLinkPayload("secret-key", ts, "music.pause")
        assertTrue(OwnerSecurity.verifyLinkPayload("secret-key", ts, "music.pause", providedHash = sig, now = ts + 5))
        assertFalse(OwnerSecurity.verifyLinkPayload("secret-key", ts, "music.pause", providedHash = sig, now = ts + 45))
    }

    @Test
    fun starkDiagnosticsAndTacticalVoice() {
        val caps = CapabilitySet()
        assertEquals(RoutedCommand.Diagnostics, CommandRouter.route("EDITH status report", caps))
        assertEquals(RoutedCommand.Music(MusicIntent.Pause, DeviceTarget.LOCAL), CommandRouter.route("EDITH kill the music", caps))
        assertEquals(RoutedCommand.LockEdith, CommandRouter.route("EDITH omega lock", caps))
    }

    @Test
    fun siriStyleWakeAcknowledgeAndFollowUp() {
        val caps = CapabilitySet()
        assertEquals(RoutedCommand.WakeAcknowledge, CommandRouter.route("Hey EDITH", caps))
        assertEquals(
            RoutedCommand.Music(MusicIntent.Pause, DeviceTarget.LOCAL),
            CommandRouter.route("pause the song", caps, inFollowUpWindow = true)
        )
    }
}
