import AVFoundation
import EdithCore
import Foundation
import MediaPlayer
import UIKit

/// Controls music playback & volume on iOS and returns clear spoken confirmations.
@MainActor
final class MusicController: ObservableObject {
    @Published private(set) var snapshot: NowPlayingSnapshot = .empty

    private let player = MPMusicPlayerController.systemMusicPlayer

    init() {
        refreshSnapshot()
    }

    func refreshSnapshot() {
        let item = player.nowPlayingItem
        let isPlaying = player.playbackState == .playing
        let vol = Int((AVAudioSession.sharedInstance().outputVolume * 100).rounded())
        snapshot = NowPlayingSnapshot(
            isPlaying: isPlaying,
            title: item?.title ?? (isPlaying ? "Audio playing" : "Nothing playing"),
            artist: item?.artist ?? "System / Apple Music",
            appName: "Apple Music",
            volumePercent: vol
        )
    }

    func execute(_ intent: MusicIntent) -> String {
        switch intent {
        case .pause:
            player.pause()
            refreshSnapshot()
            return "Paused the song."
        case .play:
            player.play()
            refreshSnapshot()
            return "Resuming playback."
        case .next:
            player.skipToNextItem()
            refreshSnapshot()
            if snapshot.title != "Nothing playing" {
                return "Skipped to \(snapshot.title)."
            }
            return "Skipped to the next track."
        case .previous:
            player.skipToPreviousItem()
            refreshSnapshot()
            return "Playing the previous track."
        case .nowPlaying:
            refreshSnapshot()
            if snapshot.title == "Nothing playing" {
                return "No song metadata is active right now."
            }
            return "Currently playing \(snapshot.title) by \(snapshot.artist)."
        case .volumeUp:
            let next = min(100, currentVolumePercent() + 15)
            setSystemVolume(Float(next) / 100.0)
            refreshSnapshot()
            return "Volume raised to \(next) percent."
        case .volumeDown:
            let next = max(0, currentVolumePercent() - 15)
            setSystemVolume(Float(next) / 100.0)
            refreshSnapshot()
            return "Volume lowered to \(next) percent."
        case .volumeSet(let pct):
            let clamped = min(100, max(0, pct))
            setSystemVolume(Float(clamped) / 100.0)
            refreshSnapshot()
            return "Volume set to \(clamped) percent."
        case .mute:
            setSystemVolume(0)
            refreshSnapshot()
            return "Audio muted."
        }
    }

    private func currentVolumePercent() -> Int {
        Int((AVAudioSession.sharedInstance().outputVolume * 100).rounded())
    }

    private func setSystemVolume(_ value: Float) {
        let volumeView = MPVolumeView(frame: CGRect(x: -1000, y: -1000, width: 1, height: 1))
        if let slider = volumeView.subviews.first(where: { $0 is UISlider }) as? UISlider {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
                slider.value = value
            }
        }
        snapshot.volumePercent = Int((value * 100).rounded())
    }
}
