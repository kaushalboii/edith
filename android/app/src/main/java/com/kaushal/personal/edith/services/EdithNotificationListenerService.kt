package com.kaushal.personal.edith.services

import android.content.ComponentName
import android.content.Context
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.service.notification.NotificationListenerService

class EdithNotificationListenerService : NotificationListenerService() {
    companion object {
        fun activeControllers(context: Context): List<MediaController> {
            return try {
                val manager = context.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
                manager.getActiveSessions(ComponentName(context, EdithNotificationListenerService::class.java))
            } catch (_: SecurityException) {
                emptyList()
            }
        }

        fun primaryController(context: Context): MediaController? {
            val controllers = activeControllers(context)
            return controllers.firstOrNull {
                it.playbackState?.state == PlaybackState.STATE_PLAYING
            } ?: controllers.firstOrNull()
        }

        fun describe(controller: MediaController?): Triple<Boolean, String, String> {
            if (controller == null) return Triple(false, "Nothing playing", "System Media")
            val playing = controller.playbackState?.state == PlaybackState.STATE_PLAYING
            val meta = controller.metadata
            val title = meta?.getString(MediaMetadata.METADATA_KEY_TITLE)
                ?: if (playing) "Audio playing" else "Paused"
            val artist = meta?.getString(MediaMetadata.METADATA_KEY_ARTIST)
                ?: controller.packageName
            return Triple(playing, title, artist)
        }
    }
}
