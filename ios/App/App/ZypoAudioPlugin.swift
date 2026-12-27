import Foundation
import AVFoundation
import ImageIO
import MediaPlayer
import MediaToolbox
import UIKit
import Capacitor

/// Частоты 5-полосного эквалайзера (совпадают с Web Audio в use-equalizer.ts).
private let eqFrequencies: [Double] = [60, 230, 910, 3600, 14000]

private enum EqFilterKind {
    case lowShelf
    case peaking
    case highShelf
}

/// Биквадратный IIR-фильтр (Direct Form II Transposed, формулы W3C Web Audio EQ Cookbook).
private struct BiquadState {
    var b0: Double = 1
    var b1: Double = 0
    var b2: Double = 0
    var a1: Double = 0
    var a2: Double = 0
    // Состояния задержки для 2 каналов (stereo).
    var z1L: Double = 0
    var z2L: Double = 0
    var z1R: Double = 0
    var z2R: Double = 0

    mutating func reset() {
        z1L = 0
        z2L = 0
        z1R = 0
        z2R = 0
    }

    mutating func configure(kind: EqFilterKind, frequency: Double, sampleRate: Double, gainDb: Double, q: Double = 1.0) {
        let clampedRate = max(8000, sampleRate)
        let w0 = 2.0 * Double.pi * min(frequency, clampedRate * 0.45) / clampedRate
        let cosW0 = cos(w0)
        let sinW0 = sin(w0)
        let a = pow(10.0, gainDb / 40.0)

        var cB0 = 1.0, cB1 = 0.0, cB2 = 0.0, cA0 = 1.0, cA1 = 0.0, cA2 = 0.0

        switch kind {
        case .peaking:
            let alpha = sinW0 / (2.0 * q)
            cB0 = 1.0 + alpha * a
            cB1 = -2.0 * cosW0
            cB2 = 1.0 - alpha * a
            cA0 = 1.0 + alpha / a
            cA1 = -2.0 * cosW0
            cA2 = 1.0 - alpha / a

        case .lowShelf:
            let alpha = sinW0 / 2.0 * sqrt((a + 1.0 / a) * (1.0 / 0.7071 - 1.0) + 2.0)
            let twoSqrtAAlpha = 2.0 * sqrt(a) * alpha
            cB0 = a * ((a + 1.0) - (a - 1.0) * cosW0 + twoSqrtAAlpha)
            cB1 = 2.0 * a * ((a - 1.0) - (a + 1.0) * cosW0)
            cB2 = a * ((a + 1.0) - (a - 1.0) * cosW0 - twoSqrtAAlpha)
            cA0 = (a + 1.0) + (a - 1.0) * cosW0 + twoSqrtAAlpha
            cA1 = -2.0 * ((a - 1.0) + (a + 1.0) * cosW0)
            cA2 = (a + 1.0) + (a - 1.0) * cosW0 - twoSqrtAAlpha

        case .highShelf:
            let alpha = sinW0 / 2.0 * sqrt((a + 1.0 / a) * (1.0 / 0.7071 - 1.0) + 2.0)
            let twoSqrtAAlpha = 2.0 * sqrt(a) * alpha
            cB0 = a * ((a + 1.0) + (a - 1.0) * cosW0 + twoSqrtAAlpha)
            cB1 = -2.0 * a * ((a - 1.0) + (a + 1.0) * cosW0)
            cB2 = a * ((a + 1.0) + (a - 1.0) * cosW0 - twoSqrtAAlpha)
            cA0 = (a + 1.0) - (a - 1.0) * cosW0 + twoSqrtAAlpha
            cA1 = 2.0 * ((a - 1.0) - (a + 1.0) * cosW0)
            cA2 = (a + 1.0) - (a - 1.0) * cosW0 - twoSqrtAAlpha
        }

        b0 = cB0 / cA0
        b1 = cB1 / cA0
        b2 = cB2 / cA0
        a1 = cA1 / cA0
        a2 = cA2 / cA0
    }

    mutating func processLeft(_ x: Double) -> Double {
        let y = b0 * x + z1L
        z1L = b1 * x - a1 * y + z2L
        z2L = b2 * x - a2 * y
        return y
    }

    mutating func processRight(_ x: Double) -> Double {
        let y = b0 * x + z1R
        z1R = b1 * x - a1 * y + z2R
        z2R = b2 * x - a2 * y
        return y
    }
}

/// Общее состояние эквалайзера: безопасно читается из аудиопотока CoreAudio и обновляется из главного потока.
private final class EqProcessor {
    private let lock = NSLock()
    private var gains: [Double] = [0, 0, 0, 0, 0]
    private var sampleRate: Double = 44100
    private var bands: [BiquadState] = Array(repeating: BiquadState(), count: 5)
    private var isFlat: Bool = true

    var isFlatNow: Bool {
        lock.lock()
        defer { lock.unlock() }
        return isFlat
    }

    func setGains(_ nextGains: [Double]) {
        lock.lock()
        defer { lock.unlock() }
        for i in 0..<5 {
            gains[i] = i < nextGains.count ? nextGains[i] : 0
        }
        isFlat = gains.allSatisfy { abs($0) < 0.05 }
        recomputeLocked()
    }

    func setSampleRate(_ rate: Double) {
        lock.lock()
        defer { lock.unlock() }
        guard rate > 0, abs(rate - sampleRate) > 1 else { return }
        sampleRate = rate
        for i in 0..<5 { bands[i].reset() }
        recomputeLocked()
    }

    private func recomputeLocked() {
        for i in 0..<5 {
            let kind: EqFilterKind = i == 0 ? .lowShelf : (i == 4 ? .highShelf : .peaking)
            bands[i].configure(kind: kind, frequency: eqFrequencies[i], sampleRate: sampleRate, gainDb: gains[i], q: 1.0)
        }
    }

    func process(bufferList: UnsafeMutablePointer<AudioBufferList>, frameCount: Int) {
        lock.lock()
        let flat = isFlat
        var localBands = bands
        lock.unlock()
        if flat || frameCount <= 0 { return }

        let buffers = UnsafeMutableAudioBufferListPointer(bufferList)
        if buffers.count == 1, buffers[0].mNumberChannels >= 2 {
            // Interleaved stereo Float32.
            guard let raw = buffers[0].mData else { return }
            let ptr = raw.assumingMemoryBound(to: Float.self)
            let channels = Int(buffers[0].mNumberChannels)
            for f in 0..<frameCount {
                var l = Double(ptr[f * channels])
                var r = Double(ptr[f * channels + 1])
                for b in 0..<5 {
                    l = localBands[b].processLeft(l)
                    r = localBands[b].processRight(r)
                }
                ptr[f * channels] = Float(max(-1.0, min(1.0, l)))
                ptr[f * channels + 1] = Float(max(-1.0, min(1.0, r)))
            }
        } else {
            // Non-interleaved (отдельный буфер на канал).
            for (chIdx, buf) in buffers.enumerated() {
                guard let raw = buf.mData else { continue }
                let ptr = raw.assumingMemoryBound(to: Float.self)
                let isRight = chIdx == 1
                for f in 0..<frameCount {
                    var s = Double(ptr[f])
                    for b in 0..<5 {
                        s = isRight ? localBands[b].processRight(s) : localBands[b].processLeft(s)
                    }
                    ptr[f] = Float(max(-1.0, min(1.0, s)))
                }
            }
        }

        lock.lock()
        for b in 0..<5 {
            bands[b].z1L = localBands[b].z1L
            bands[b].z2L = localBands[b].z2L
            bands[b].z1R = localBands[b].z1R
            bands[b].z2R = localBands[b].z2R
        }
        lock.unlock()
    }
}

private final class TapContext {
    let eq: EqProcessor
    init(eq: EqProcessor) {
        self.eq = eq
    }
}

private func tapInit(tap: MTAudioProcessingTap, clientInfo: UnsafeMutableRawPointer?, tapStorageOut: UnsafeMutablePointer<UnsafeMutableRawPointer?>) {
    tapStorageOut.pointee = clientInfo
}

private func tapFinalize(tap: MTAudioProcessingTap) {
    let storage = MTAudioProcessingTapGetStorage(tap)
    Unmanaged<TapContext>.fromOpaque(storage).release()
}

private func tapPrepare(
    tap: MTAudioProcessingTap,
    maxFrames: CMItemCount,
    processingFormat: UnsafePointer<AudioStreamBasicDescription>
) {
    let storage = MTAudioProcessingTapGetStorage(tap)
    let ctx = Unmanaged<TapContext>.fromOpaque(storage).takeUnretainedValue()
    ctx.eq.setSampleRate(processingFormat.pointee.mSampleRate)
}

private func tapUnprepare(tap: MTAudioProcessingTap) {}

private func tapProcess(
    tap: MTAudioProcessingTap,
    numberFrames: CMItemCount,
    flags: MTAudioProcessingTapFlags,
    bufferListInOut: UnsafeMutablePointer<AudioBufferList>,
    numberFramesOut: UnsafeMutablePointer<CMItemCount>,
    flagsOut: UnsafeMutablePointer<MTAudioProcessingTapFlags>
) {
    var sourceFrames: CMItemCount = 0
    let status = MTAudioProcessingTapGetSourceAudio(tap, numberFrames, bufferListInOut, flagsOut, nil, &sourceFrames)
    guard status == noErr else { return }
    numberFramesOut.pointee = sourceFrames

    let storage = MTAudioProcessingTapGetStorage(tap)
    let ctx = Unmanaged<TapContext>.fromOpaque(storage).takeUnretainedValue()
    ctx.eq.process(bufferList: bufferListInOut, frameCount: Int(sourceFrames))
}

@objc(ZypoAudioPlugin)
public class ZypoAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ZypoAudioPlugin"
    public let jsName = "ZypoAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setQueue", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "loadTrack", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seek", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setVolume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setRate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setEqBands", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCrossfade", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "writeTempAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSessionContext", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setNowPlaying", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPositionState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setExternalPlayerState", returnType: CAPPluginReturnPromise),
    ]

    private let eq = EqProcessor()
    private var player: AVPlayer?
    private var timeObserver: Any?
    private var statusObservation: NSKeyValueObservation?
    private var durationObservation: NSKeyValueObservation?
    private var timeControlObservation: NSKeyValueObservation?
    private var endObserver: NSObjectProtocol?
    private var failObserver: NSObjectProtocol?
    private var timeJumpObserver: NSObjectProtocol?
    private var interruptionObserver: NSObjectProtocol?
    private var interrupted = false
    private var interruptionCheckpoint: (item: AVPlayerItem, seek: Int, time: Double)?
    private var eventRevision = 0
    private var failed = false
    private var recoverableFailure = false
    private var recoveryPosition: Double?
    private var lastKnownPosition: Double = 0
    // loadID меняется при ручном выборе, step — при автономном переходе внутри очереди.
    private var loadID = 0
    private var step = 0
    private var queue: [JSObject] = []
    private var sessionContext: String = ""
    private var advancedTrack: JSObject?
    private var prepared: AVURLAsset?
    private var ended = false
    private var seeking = false
    private var seekID = 0
    private var currentSrc: String = ""
    private var desiredVolume: Float = 0.7
    private var desiredRate: Float = 1.0
    private var shouldPlayWhenReady: Bool = false
    private var tapAttached: Bool = false
    private var remoteCommandsInstalled: Bool = false
    private var lastSyncedNowPlayingDuration: Double = 0
    private var nowPlayingTitle: String = ""
    private var nowPlayingArtist: String = ""
    private var nowPlayingAlbum: String = ""
    private var nowPlayingArtworkUrl: String = ""
    private var nowPlayingArtwork: MPMediaItemArtwork?
    private var cachedFallbackArtwork: MPMediaItemArtwork?
    private var artworkTask: URLSessionDataTask?
    private var durationProbeTask: URLSessionDownloadTask?

    // Копия живёт только до смены трека. В очередь и постоянный офлайн-кэш не попадает.
    private var seekFile: URL?
    private var fadingOutSeekFile: URL?
    private var localSeek: (target: Double, call: CAPPluginCall?)?
    private var crossfadeDuration: Double = 0
    private var fadingOutPlayer: AVPlayer?
    private var crossfadeTimer: Timer?
    private var crossfadeActive: Bool = false
    private var crossfadeStartedFade: Bool = false
    private var crossfadeStartMediaTime: TimeInterval = 0
    private var crossfadeWaitStartMediaTime: TimeInterval = 0
    private var crossfadeRampDuration: Double = 0

    private func cancelCrossfade() {
        crossfadeTimer?.invalidate()
        crossfadeTimer = nil
        fadingOutPlayer?.pause()
        fadingOutPlayer?.replaceCurrentItem(with: nil)
        fadingOutPlayer = nil
        if let fadingOutSeekFile {
            try? FileManager.default.removeItem(at: fadingOutSeekFile)
            self.fadingOutSeekFile = nil
        }
        crossfadeActive = false
        crossfadeStartedFade = false
        player?.volume = desiredVolume
    }

    private func beginCrossfadeToNext(remaining: Double) {
        guard shouldPlayWhenReady,
              !ended, !seeking, !failed, !interrupted,
              !crossfadeActive,
              let next = queue.first,
              let url = next["url"] as? String,
              let outgoing = player else { return }

        // Отвязываем наблюдатели от уходящего AVPlayer, но не останавливаем его — он плавно затухает.
        if let timeObserver {
            outgoing.removeTimeObserver(timeObserver)
            self.timeObserver = nil
        }
        timeControlObservation?.invalidate()
        timeControlObservation = nil
        cleanupItemObservers()
        durationProbeTask?.cancel()
        durationProbeTask = nil
        localSeek?.call?.resolve(snapshot())
        localSeek = nil

        if let prevFadingSeek = fadingOutSeekFile {
            try? FileManager.default.removeItem(at: prevFadingSeek)
        }
        fadingOutSeekFile = seekFile
        seekFile = nil

        player = nil
        fadingOutPlayer = outgoing
        crossfadeActive = true
        crossfadeStartedFade = false
        crossfadeWaitStartMediaTime = CACurrentMediaTime()
        crossfadeRampDuration = max(0.4, min(crossfadeDuration, remaining))

        queue.removeFirst()
        step += 1
        updateMetadata(
            title: next["title"] as? String ?? "",
            artist: next["artist"] as? String ?? "",
            album: next["album"] as? String ?? "",
            artworkUrl: next["artwork"] as? String ?? ""
        )
        replaceTrack(url, advance: next)
        prepareNext()

        crossfadeTimer?.invalidate()
        let timer = Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { [weak self] _ in
            self?.tickCrossfade()
        }
        RunLoop.main.add(timer, forMode: .common)
        crossfadeTimer = timer
    }

    private func tickCrossfade() {
        guard crossfadeActive, let outgoing = fadingOutPlayer, let incoming = player else {
            cancelCrossfade()
            return
        }
        let now = CACurrentMediaTime()
        let outItem = outgoing.currentItem
        let outPos = outItem?.currentTime().seconds ?? 0
        let outDur = outItem?.duration.seconds ?? 0
        let outRemaining = (outDur.isFinite && outDur > 0 && outPos.isFinite) ? max(0, outDur - outPos) : 0
        let outStopped = outgoing.rate == 0 || (outDur.isFinite && outDur > 0 && outPos >= outDur - 0.05)

        if !crossfadeStartedFade {
            let incomingPlaying = incoming.timeControlStatus == .playing && incoming.rate > 0
            if incomingPlaying {
                crossfadeStartedFade = true
                crossfadeStartMediaTime = now
                if outRemaining > 0.25 {
                    crossfadeRampDuration = max(0.4, min(crossfadeDuration, outRemaining))
                }
            } else {
                incoming.volume = 0
                if outStopped || (now - crossfadeWaitStartMediaTime) > 6.0 {
                    cancelCrossfade()
                }
                return
            }
        }

        let elapsed = now - crossfadeStartMediaTime
        let t = min(1.0, max(0.0, elapsed / max(0.25, crossfadeRampDuration)))
        let angle = t * Double.pi * 0.5
        let outVol = desiredVolume * Float(cos(angle))
        let inVol = desiredVolume * Float(sin(angle))
        outgoing.volume = max(0, min(1, outVol))
        incoming.volume = max(0, min(1, inVol))

        if t >= 1.0 || outStopped {
            cancelCrossfade()
        }
    }

    private func clearSeekFile() {
        durationProbeTask?.cancel()
        durationProbeTask = nil
        localSeek?.call?.resolve(snapshot())
        localSeek = nil
        if let seekFile { try? FileManager.default.removeItem(at: seekFile) }
        seekFile = nil
    }

    private func exactFileDuration(url: URL) -> Double {
        guard url.isFileURL else { return 0 }
        do {
            let file = try AVAudioFile(forReading: url)
            let rate = file.processingFormat.sampleRate
            if rate > 0 && file.length > 0 {
                return Double(file.length) / rate
            }
        } catch {
            // fallback to AVURLAsset duration
        }
        return 0
    }

    private func isItemSeekable(_ item: AVPlayerItem) -> Bool {
        if (item.asset as? AVURLAsset)?.url.isFileURL == true { return true }
        let dur = item.duration.seconds
        guard dur.isFinite && dur > 0 else { return false }
        return item.seekableTimeRanges.contains { range in
            let sec = range.timeRangeValue.duration.seconds
            return sec.isFinite && sec > 0
        }
    }

    private func handoffToSeekFile(_ url: URL, position: Double) {
        let dur = resolvedDurationSeconds()
        let clamped = max(0, dur > 0 ? min(position, dur) : position)
        seekID += 1
        seeking = true
        recoveryPosition = clamped
        lastKnownPosition = clamped
        localSeek = (clamped, nil)
        installSeekFile(url)
    }

    private func probeRemoteDurationIfNeeded(url: URL, forAsset asset: AVAsset, force: Bool = false) {
        guard !url.isFileURL, durationProbeTask == nil, seekFile == nil,
              force || resolvedDurationSeconds() <= 0 || localSeek != nil else { return }
        let task = URLSession.shared.downloadTask(with: url) { [weak self] tempUrl, response, error in
            guard let self else { return }
            let copy = FileManager.default.temporaryDirectory.appendingPathComponent("zypo-probe-\(UUID().uuidString).mp3")
            var duration = 0.0
            if error == nil, let tempUrl, let http = response as? HTTPURLResponse,
               http.statusCode == 200, http.value(forHTTPHeaderField: "Content-Range") == nil {
                do {
                    let bytes = try tempUrl.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
                    if bytes > 0, http.expectedContentLength < 0 || Int64(bytes) == http.expectedContentLength {
                        try FileManager.default.moveItem(at: tempUrl, to: copy)
                        duration = self.exactFileDuration(url: copy)
                    }
                } catch {
                    NSLog("[ZypoAudio] Cannot retain seek file: %@", error.localizedDescription)
                }
            }
            let seconds = duration
            DispatchQueue.main.async {
                guard self.player?.currentItem?.asset === asset else {
                    try? FileManager.default.removeItem(at: copy)
                    return
                }
                self.durationProbeTask = nil
                guard !self.failed, !self.ended else {
                    try? FileManager.default.removeItem(at: copy)
                    return
                }
                guard seconds.isFinite, seconds > 0 else {
                    try? FileManager.default.removeItem(at: copy)
                    if let pending = self.localSeek {
                        self.localSeek = nil
                        if self.recoveryPosition != nil, let item = self.player?.currentItem {
                            self.failPlayback(item)
                            pending.call?.resolve(self.snapshot())
                            return
                        }
                        self.seeking = false
                        self.resumeAfterSeek()
                        self.emitEvent("canplay")
                        self.syncNowPlayingInfo()
                        pending.call?.resolve(self.snapshot())
                    }
                    return
                }
                self.seekFile = copy
                self.lastSyncedNowPlayingDuration = seconds
                self.emitEvent("loadedmetadata")
                self.syncNowPlayingInfo()
                if self.localSeek != nil {
                    self.installSeekFile(copy)
                } else if let target = self.recoveryPosition, !self.interrupted {
                    self.localSeek = (min(target, seconds), nil)
                    self.installSeekFile(copy)
                } else if let currentItem = self.player?.currentItem,
                          !self.isItemSeekable(currentItem),
                          !self.seeking, !self.interrupted {
                    let livePos = currentItem.currentTime().seconds
                    let position = (livePos.isFinite && livePos >= 0) ? livePos : self.lastKnownPosition
                    // Non-range HTTP streams can restart from byte 0 on mid-stream reconnects while
                    // AVPlayer keeps advancing its timeline. Hand off to the verified local copy.
                    if position < seconds - 0.5 {
                        self.handoffToSeekFile(copy, position: position)
                    }
                }
            }
        }
        durationProbeTask = task
        task.resume()
    }

    /// Поток без произвольного доступа не становится перематываемым после замера
    /// длительности. Меняем только AVPlayerItem, сохраняя очередь, ID и метаданные.
    private func installSeekFile(_ url: URL) {
        player?.pause()
        cleanupItemObservers()
        let item = AVPlayerItem(url: url)
        observeItem(item)
        player?.replaceCurrentItem(with: item)
    }

    private func loadFallbackArtwork() -> MPMediaItemArtwork? {
        if let existing = cachedFallbackArtwork { return existing }
        if let path = Bundle.main.path(forResource: "track", ofType: "png", inDirectory: "public/img/pulse"),
           let image = UIImage(contentsOfFile: path) {
            let art = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
            cachedFallbackArtwork = art
            return art
        }
        return nil
    }

    private func installRemoteCommandsIfNeeded() {
        guard !remoteCommandsInstalled else { return }
        remoteCommandsInstalled = true
        UIApplication.shared.beginReceivingRemoteControlEvents()
        let cc = MPRemoteCommandCenter.shared()

        cc.playCommand.isEnabled = true
        cc.playCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            self.notifyListeners("remoteAction", data: ["action": "play"])
            return .success
        }

        cc.pauseCommand.isEnabled = true
        cc.pauseCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            self.notifyListeners("remoteAction", data: ["action": "pause"])
            return .success
        }

        cc.togglePlayPauseCommand.isEnabled = true
        cc.togglePlayPauseCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            let action = self.shouldPlayWhenReady ? "pause" : "play"
            self.notifyListeners("remoteAction", data: ["action": action])
            return .success
        }

        cc.nextTrackCommand.isEnabled = true
        cc.nextTrackCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            self.notifyListeners("remoteAction", data: ["action": "nexttrack"])
            return .success
        }

        cc.previousTrackCommand.isEnabled = true
        cc.previousTrackCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            self.notifyListeners("remoteAction", data: ["action": "previoustrack"])
            return .success
        }

        cc.changePlaybackPositionCommand.isEnabled = true
        cc.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let self, let posEvent = event as? MPChangePlaybackPositionCommandEvent else {
                return .commandFailed
            }
            let targetTime = max(0, posEvent.positionTime)
            DispatchQueue.main.async { self.seekTo(targetTime) }
            return .success
        }

        cc.skipForwardCommand.isEnabled = false
        cc.skipBackwardCommand.isEnabled = false
    }

    private func resolvedDurationSeconds() -> Double {
        if seekFile != nil && lastSyncedNowPlayingDuration > 0 { return lastSyncedNowPlayingDuration }
        if let item = player?.currentItem {
            let itemDur = item.duration.seconds
            if itemDur.isFinite && itemDur > 0 { return itemDur }
        }
        return lastSyncedNowPlayingDuration > 0 ? lastSyncedNowPlayingDuration : 0
    }

    private var advancing: Bool {
        guard let player, !seeking, !ended, !failed, !interrupted, shouldPlayWhenReady else { return false }
        return player.timeControlStatus == .playing && player.rate > 0 && player.currentItem?.isPlaybackBufferEmpty == false
    }

    private func syncNowPlayingInfo() {
        var info: [String: Any] = [:]
        if !nowPlayingTitle.isEmpty { info[MPMediaItemPropertyTitle] = nowPlayingTitle }
        if !nowPlayingArtist.isEmpty { info[MPMediaItemPropertyArtist] = nowPlayingArtist }
        if !nowPlayingAlbum.isEmpty { info[MPMediaItemPropertyAlbumTitle] = nowPlayingAlbum }
        if let artwork = nowPlayingArtwork { info[MPMediaItemPropertyArtwork] = artwork }
        info[MPNowPlayingInfoPropertyIsLiveStream] = NSNumber(value: false)
        info[MPNowPlayingInfoPropertyDefaultPlaybackRate] = NSNumber(value: Double(desiredRate))

        let durationSec = resolvedDurationSeconds()
        if durationSec > 0 {
            info[MPMediaItemPropertyPlaybackDuration] = NSNumber(value: durationSec)
            lastSyncedNowPlayingDuration = durationSec
        }

        if let p = player {
            let currentSec = p.currentTime().seconds
            let elapsed = recoveryPosition ?? (failed ? lastKnownPosition : (currentSec.isFinite && currentSec >= 0 ? currentSec : lastKnownPosition))
            info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = NSNumber(value: elapsed)
            info[MPNowPlayingInfoPropertyPlaybackRate] = NSNumber(value: advancing ? Double(p.rate) : 0.0)
        }
        let center = MPNowPlayingInfoCenter.default()
        center.nowPlayingInfo = info
        center.playbackState = shouldPlayWhenReady && !interrupted ? .playing : .paused
    }

    private func installInterruptionObserver() {
        guard interruptionObserver == nil else { return }
        interruptionObserver = NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification, object: AVAudioSession.sharedInstance(), queue: .main
        ) { [weak self] notification in
            guard let self, let info = notification.userInfo,
                  let raw = info[AVAudioSessionInterruptionTypeKey] as? UInt,
                  let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
            if type == .began {
                guard !self.interrupted else { return }
                self.interrupted = true
                self.cancelCrossfade()
                if self.shouldPlayWhenReady, !self.ended, let item = self.player?.currentItem {
                    self.interruptionCheckpoint = (item, self.seekID, self.lastKnownPosition)
                }
                self.player?.pause()
                if self.shouldPlayWhenReady { self.emitEvent("pause") }
                self.syncNowPlayingInfo()
            } else {
                guard self.interrupted else { return }
                self.interrupted = false
                let options = AVAudioSession.InterruptionOptions(rawValue: info[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
                let checkpoint = self.interruptionCheckpoint
                self.interruptionCheckpoint = nil
                if options.contains(.shouldResume), let checkpoint, self.player?.currentItem === checkpoint.item,
                   self.shouldPlayWhenReady, !self.ended, !self.failed, self.activateAudioSession() {
                    let position = checkpoint.item.currentTime().seconds
                    if checkpoint.seek == self.seekID, !self.seeking, checkpoint.time > 0,
                       !position.isFinite || position + 0.75 < checkpoint.time {
                        self.seekTo(checkpoint.time, restoringPosition: true, preferLocalCopy: !self.isItemSeekable(checkpoint.item))
                    } else if !self.isItemSeekable(checkpoint.item), let file = self.seekFile {
                        self.handoffToSeekFile(file, position: position.isFinite && position >= 0 ? position : checkpoint.time)
                    } else {
                        self.startPlayback()
                    }
                } else if self.shouldPlayWhenReady {
                    self.shouldPlayWhenReady = false
                    self.emitEvent("pause")
                }
                self.syncNowPlayingInfo()
            }
        }
    }

    private func ensurePlayer() -> AVPlayer {
        installRemoteCommandsIfNeeded()
        installInterruptionObserver()
        if let existing = player { return existing }
        let avPlayer = AVPlayer()
        avPlayer.actionAtItemEnd = .pause
        avPlayer.automaticallyWaitsToMinimizeStalling = true
        avPlayer.volume = crossfadeActive ? 0 : desiredVolume

        let interval = CMTime(seconds: 0.25, preferredTimescale: 600)
        timeObserver = avPlayer.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] _ in
            guard let self else { return }
            guard !self.seeking, !self.ended, !self.failed, !self.interrupted,
                  let item = self.player?.currentItem else { return }
            let position = item.currentTime().seconds
            let dur = self.resolvedDurationSeconds()
            if self.recoverFromUnexpectedRewind(item, position: position) { return }
            if position.isFinite, position >= 0 { self.lastKnownPosition = position }
            // Плавный кроссфейд к следующему треку очереди до окончания текущего.
            if self.shouldPlayWhenReady,
               self.crossfadeDuration > 0,
               !self.crossfadeActive,
               !self.queue.isEmpty,
               dur >= self.crossfadeDuration * 2.5,
               (dur - position) > 0.25,
               (dur - position) <= self.crossfadeDuration {
                self.beginCrossfadeToNext(remaining: dur - position)
                return
            }
            // Некоторые потоки достигают конца раньше системного уведомления.
            if self.shouldPlayWhenReady, dur > 0, position >= dur {
                self.finish(item)
                return
            }
            self.emitEvent("timeupdate")
            ZypoExternalDisplayManager.shared.pushTick(
                time: position,
                isPlaying: self.player?.timeControlStatus == .playing,
                duration: dur,
                rate: Double(self.desiredRate)
            )
            if dur > 0 && abs(dur - self.lastSyncedNowPlayingDuration) > 0.5 {
                self.syncNowPlayingInfo()
            }
        }

        timeControlObservation = avPlayer.observe(\.timeControlStatus, options: [.old, .new]) { [weak self] p, _ in
            DispatchQueue.main.async { [weak self, weak p] in
                guard let self, let p, self.player === p else { return }
                switch p.timeControlStatus {
                case .playing:
                    guard !self.ended, !self.failed, !self.interrupted, !self.seeking,
                          let item = p.currentItem else { return }
                    if self.recoverFromUnexpectedRewind(item, position: item.currentTime().seconds) { return }
                    self.emitEvent("playing")
                    self.syncNowPlayingInfo()
                case .waitingToPlayAtSpecifiedRate:
                    if self.shouldPlayWhenReady {
                        self.emitEvent("waiting")
                        self.syncNowPlayingInfo()
                    }
                case .paused:
                    self.syncNowPlayingInfo()
                @unknown default:
                    break
                }
            }
        }

        player = avPlayer
        return avPlayer
    }

    private func cleanupItemObservers() {
        statusObservation?.invalidate()
        statusObservation = nil
        durationObservation?.invalidate()
        durationObservation = nil
        if let endObserver {
            NotificationCenter.default.removeObserver(endObserver)
            self.endObserver = nil
        }
        if let failObserver {
            NotificationCenter.default.removeObserver(failObserver)
            self.failObserver = nil
        }
        if let timeJumpObserver {
            NotificationCenter.default.removeObserver(timeJumpObserver)
            self.timeJumpObserver = nil
        }
        tapAttached = false
    }

    private func attachAudioMixIfPossible(to item: AVPlayerItem) {
        guard !tapAttached else { return }
        guard let audioTrack = item.tracks.compactMap({ $0.assetTrack }).first(where: { $0.mediaType == .audio }) else {
            return
        }

        let contextPtr = Unmanaged.passRetained(TapContext(eq: eq)).toOpaque()
        var callbacks = MTAudioProcessingTapCallbacks(
            version: kMTAudioProcessingTapCallbacksVersion_0,
            clientInfo: contextPtr,
            init: tapInit,
            finalize: tapFinalize,
            prepare: tapPrepare,
            unprepare: tapUnprepare,
            process: tapProcess
        )

        var tap: MTAudioProcessingTap?
        let status = MTAudioProcessingTapCreate(kCFAllocatorDefault, &callbacks, kMTAudioProcessingTapCreationFlag_PostEffects, &tap)
        guard status == noErr, let createdTap = tap else {
            Unmanaged<TapContext>.fromOpaque(contextPtr).release()
            return
        }

        let params = AVMutableAudioMixInputParameters(track: audioTrack)
        params.audioTapProcessor = createdTap
        let mix = AVMutableAudioMix()
        mix.inputParameters = [params]
        item.audioMix = mix
        tapAttached = true
    }

    private func snapshot(includeSession: Bool = false) -> [String: Any] {
        guard let p = player else {
            return [
                "loadID": loadID, "step": step, "seekID": seekID, "src": currentSrc, "revision": eventRevision,
                "currentTime": 0.0,
                "duration": 0.0,
                "paused": true,
                "ended": ended,
                "volume": Double(desiredVolume),
                "rate": Double(desiredRate),
            ]
        }
        let currentSec = p.currentTime().seconds
        let livePosition = currentSec.isFinite && currentSec >= 0 ? currentSec : lastKnownPosition
        let safeCurrent = recoveryPosition ?? (failed ? lastKnownPosition : livePosition)
        let safeDuration = resolvedDurationSeconds()
        let isPaused = p.rate == 0 && p.timeControlStatus != .waitingToPlayAtSpecifiedRate
        var state: [String: Any] = [
            "loadID": loadID, "step": step, "seekID": seekID, "src": currentSrc, "revision": eventRevision,
            "currentTime": safeCurrent,
            "duration": safeDuration,
            "paused": interrupted || (isPaused && !shouldPlayWhenReady),
            "advancing": advancing,
            "ended": ended,
            "failed": failed,
            "recoverable": recoverableFailure,
            "volume": Double(desiredVolume),
            "rate": Double(desiredRate),
        ]
        if let track = advancedTrack { state["track"] = track }
        if !nowPlayingTitle.isEmpty || !nowPlayingArtist.isEmpty || !nowPlayingAlbum.isEmpty || !nowPlayingArtworkUrl.isEmpty {
            state["metadata"] = [
                "title": nowPlayingTitle,
                "artist": nowPlayingArtist,
                "album": nowPlayingAlbum,
                "artwork": nowPlayingArtworkUrl,
            ]
        }
        if includeSession {
            if !queue.isEmpty { state["queue"] = queue }
            if !sessionContext.isEmpty { state["sessionContext"] = sessionContext }
        }
        return state
    }

    private func emitEvent(_ type: String) {
        eventRevision += 1
        var payload = snapshot()
        payload["type"] = type
        notifyListeners("audioEvent", data: payload)
    }

    @discardableResult
    private func activateAudioSession() -> Bool {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setActive(true)
            return true
        } catch {
            return false
        }
    }

    @objc func loadTrack(_ call: CAPPluginCall) {
        let rawUrl = call.getString("url") ?? ""
        let resumeAt = call.getDouble("resumeAt") ?? 0
        let durationHint = call.getDouble("durationHint") ?? 0
        let meta = call.getObject("meta")
        DispatchQueue.main.async {
            self.cancelCrossfade()
            self.loadID = call.getInt("loadID") ?? 0
            self.step = 0
            self.queue = []
            self.shouldPlayWhenReady = false
            if let meta {
                self.updateMetadata(
                    title: meta["title"] as? String ?? self.nowPlayingTitle,
                    artist: meta["artist"] as? String ?? self.nowPlayingArtist,
                    album: meta["album"] as? String ?? self.nowPlayingAlbum,
                    artworkUrl: meta["artwork"] as? String ?? self.nowPlayingArtworkUrl
                )
            }
            self.replaceTrack(rawUrl, advance: meta, resumeAt: resumeAt, durationHint: durationHint)
            call.resolve(self.snapshot())
        }
    }

    @objc func setQueue(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            defer { call.resolve() }
            guard call.getInt("loadID") == self.loadID, call.getInt("step") == self.step else { return }
            self.queue = call.getArray("tracks", JSObject.self) ?? []
            self.prepareNext()
        }
    }

    private func prepareNext() {
        guard let raw = queue.first?["url"] as? String, let url = URL(string: raw) else {
            prepared = nil
            return
        }
        guard prepared?.url != url else { return }
        let asset = AVURLAsset(url: url)
        prepared = asset
        asset.loadValuesAsynchronously(forKeys: ["playable", "duration"]) {}
    }

    private func finish(_ item: AVPlayerItem) {
        guard player?.currentItem === item, !ended, !seeking, !failed else { return }
        ended = true
        // Do not leave a playable tail while the native queue or JS resolves the next item.
        player?.pause()
        if shouldPlayWhenReady, let next = queue.first, let url = next["url"] as? String {
            queue.removeFirst()
            step += 1
            updateMetadata(title: next["title"] as? String ?? "", artist: next["artist"] as? String ?? "",
                           album: next["album"] as? String ?? "", artworkUrl: next["artwork"] as? String ?? "")
            replaceTrack(url, advance: next)
            prepareNext()
            return
        }
        shouldPlayWhenReady = false
        syncNowPlayingInfo()
        emitEvent("ended")
    }

    private func replaceTrack(_ rawUrl: String, advance: JSObject? = nil, resumeAt: Double = 0, durationHint: Double = 0) {
        // pause синхронно вызывает KVO старого item. Сбрасываем длительность после него.
        let avPlayer = ensurePlayer()
        avPlayer.pause()
        clearSeekFile()
        cleanupItemObservers()
        lastSyncedNowPlayingDuration = durationHint.isFinite ? max(0, durationHint) : 0
        advancedTrack = advance
        currentSrc = rawUrl
        ended = false
        failed = false
        recoverableFailure = false
        recoveryPosition = resumeAt.isFinite && resumeAt > 0 ? resumeAt : nil
        lastKnownPosition = recoveryPosition ?? 0
        seeking = recoveryPosition != nil
        seekID += 1
        guard !rawUrl.isEmpty, let url = URL(string: rawUrl) else {
            avPlayer.replaceCurrentItem(with: nil)
            emitEvent("error")
            return
        }
        if url.isFileURL {
            let fileDur = self.exactFileDuration(url: url)
            if fileDur.isFinite && fileDur > 0 {
                self.lastSyncedNowPlayingDuration = fileDur
            }
        }
        let asset = prepared.flatMap { $0.url == url ? $0 : nil } ?? AVURLAsset(url: url)
        prepared = nil
        asset.loadValuesAsynchronously(forKeys: ["duration"]) { [weak self] in
            DispatchQueue.main.async {
                guard let self, self.player?.currentItem?.asset === asset, !self.failed, !self.ended else { return }
                let dur = asset.duration.seconds
                if dur.isFinite && dur > 0 {
                    self.lastSyncedNowPlayingDuration = dur
                    self.emitEvent("loadedmetadata")
                    self.syncNowPlayingInfo()
                } else {
                    self.probeRemoteDurationIfNeeded(url: url, forAsset: asset, force: true)
                }
            }
        }
        let item = AVPlayerItem(asset: asset)

        observeItem(item)
        avPlayer.replaceCurrentItem(with: item)
        if step > 0 && advance != nil { emitEvent("advance") }
        emitEvent("loadstart")
        syncNowPlayingInfo()
    }

    /// Catch a rewind before publishing a new playing/progress state. Explicit
    /// seeks, track changes, and interruptions are handled by their own paths.
    private func recoverFromUnexpectedRewind(_ item: AVPlayerItem, position: Double) -> Bool {
        guard player?.currentItem === item, shouldPlayWhenReady,
              !seeking, !ended, !failed, !interrupted,
              position.isFinite, position + 1 < lastKnownPosition else { return false }
        let checkpoint = lastKnownPosition
        let duration = resolvedDurationSeconds()
        if duration > 0, checkpoint >= duration - 0.5 {
            finish(item)
        } else {
            player?.pause()
            NSLog("[ZypoAudio] Unexpected rewind at %.2f of %.2f (player: %.2f)", checkpoint, duration, position)
            // A successful seek confirms the AVPlayer position, not the upstream
            // bytes. Don't reuse the remote stream after an unexpected rewind.
            seekTo(checkpoint, restoringPosition: true, preferLocalCopy: true)
            // Freeze the WebView/lock-screen clocks while the native seek is pending.
            emitEvent("waiting")
            syncNowPlayingInfo()
        }
        return true
    }

    private func observeItem(_ item: AVPlayerItem) {
        self.statusObservation = item.observe(\.status, options: [.new]) { [weak self] observedItem, _ in
            DispatchQueue.main.async { [weak self, weak observedItem] in
                guard let self, let observedItem, self.player?.currentItem === observedItem else { return }
                switch observedItem.status {
                case .readyToPlay:
                    guard !self.failed, !self.ended else { return }
                    NSLog("[ZypoAudio] readyToPlay duration=%.2f shouldPlay=%d", observedItem.duration.seconds, self.shouldPlayWhenReady ? 1 : 0)
                    if !self.eq.isFlatNow {
                        self.attachAudioMixIfPossible(to: observedItem)
                    }
                    if let pending = self.localSeek, (observedItem.asset as? AVURLAsset)?.url.isFileURL == true {
                        self.localSeek = nil
                        if self.recoveryPosition == nil { self.emitEvent("canplay") }
                        self.performSeek(observedItem, target: pending.target, request: self.seekID, retry: false, call: pending.call)
                        return
                    }
                    if let target = self.recoveryPosition {
                        let duration = self.resolvedDurationSeconds()
                        let clamped = duration > 0 ? min(duration, target) : target
                        if !self.isItemSeekable(observedItem), let asset = observedItem.asset as? AVURLAsset,
                           let scheme = asset.url.scheme?.lowercased(), scheme == "http" || scheme == "https" {
                            self.localSeek = (clamped, nil)
                            self.player?.pause()
                            self.emitEvent("waiting")
                            if let file = self.seekFile {
                                self.installSeekFile(file)
                            } else {
                                self.probeRemoteDurationIfNeeded(url: asset.url, forAsset: asset, force: true)
                            }
                            return
                        }
                        self.performSeek(observedItem, target: clamped,
                                         request: self.seekID, retry: false, call: nil)
                        return
                    }
                    self.emitEvent("loadedmetadata")
                    self.emitEvent("canplay")
                    self.syncNowPlayingInfo()
                    if self.shouldPlayWhenReady {
                        self.startPlayback()
                        if self.player?.currentItem === observedItem, !self.ended, !self.interrupted, !self.seeking {
                            self.emitEvent("play")
                        }
                        self.syncNowPlayingInfo()
                    }
                case .failed:
                    NSLog("[ZypoAudio] AVPlayerItem failed: %@", observedItem.error?.localizedDescription ?? "unknown")
                    self.failPlayback(observedItem)
                default:
                    break
                }
            }
        }

        self.durationObservation = item.observe(\.duration, options: [.new]) { [weak self] observedItem, _ in
            DispatchQueue.main.async { [weak self, weak observedItem] in
                guard let self, let observedItem, self.player?.currentItem === observedItem else { return }
                let dur = observedItem.duration.seconds
                if dur.isFinite && dur > 0 {
                    self.emitEvent("loadedmetadata")
                    self.syncNowPlayingInfo()
                }
            }
        }

        self.timeJumpObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemTimeJumped, object: item, queue: .main
        ) { [weak self, weak item] _ in
            guard let self, let item else { return }
            _ = self.recoverFromUnexpectedRewind(item, position: item.currentTime().seconds)
        }

        self.endObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime,
            object: item,
            queue: .main
        ) { [weak self, weak item] _ in
            if let item { self?.finish(item) }
        }

        self.failObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemFailedToPlayToEndTime,
            object: item,
            queue: .main
        ) { [weak self, weak item] _ in
            guard let self, let item, self.player?.currentItem === item else { return }
            let end = self.resolvedDurationSeconds()
            // Обрыв последнего пакета не должен перезагружать всю песню с нуля.
            if end > 0, item.currentTime().seconds >= end - 0.5 {
                self.finish(item)
                return
            }
            self.failPlayback(item)
        }
    }

    private func failPlayback(_ item: AVPlayerItem) {
        guard player?.currentItem === item, !ended, !failed else { return }
        let position = item.currentTime().seconds
        let duration = resolvedDurationSeconds()
        // AVFoundation can produce a late failure as the final packet is being read.
        if !seeking, duration > 0, max(position.isFinite ? position : 0, lastKnownPosition) >= duration - 0.5 {
            finish(item)
            return
        }
        failed = true
        recoverableFailure = shouldPlayWhenReady && !interrupted
        if position.isFinite && position >= 0 { lastKnownPosition = max(lastKnownPosition, position) }
        shouldPlayWhenReady = false
        player?.pause()
        seeking = false
        localSeek?.call?.resolve(snapshot())
        localSeek = nil
        emitEvent("error")
        syncNowPlayingInfo()
    }

    @objc func play(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard call.getInt("loadID") == self.loadID, call.getInt("step") == self.step,
                  !self.failed, !self.ended || call.getBool("restartEnded") == true else {
                call.resolve(self.snapshot())
                return
            }
            let avPlayer = self.ensurePlayer()
            // iOS does not guarantee an interruption-ended notification. Only an explicit
            // Play may try to reclaim the session; a queue/retry must not resume over a call.
            if self.interrupted && call.getBool("userInitiated") != true {
                call.resolve(self.snapshot())
                return
            }
            guard self.activateAudioSession() else {
                self.shouldPlayWhenReady = false
                avPlayer.pause()
                self.syncNowPlayingInfo()
                call.resolve(self.snapshot())
                return
            }
            let checkpoint = self.interruptionCheckpoint
            self.interrupted = false
            self.interruptionCheckpoint = nil
            self.shouldPlayWhenReady = true
            if self.ended {
                self.seekTo(0)
            } else if let checkpoint, avPlayer.currentItem === checkpoint.item,
                      checkpoint.seek == self.seekID, !self.seeking, checkpoint.time > 0 {
                let position = checkpoint.item.currentTime().seconds
                if !position.isFinite || position + 0.75 < checkpoint.time {
                    self.seekTo(checkpoint.time, restoringPosition: true, preferLocalCopy: !self.isItemSeekable(checkpoint.item))
                } else if !self.isItemSeekable(checkpoint.item), let file = self.seekFile {
                    self.handoffToSeekFile(file, position: position.isFinite && position >= 0 ? position : checkpoint.time)
                }
            }
            if !self.seeking, let item = avPlayer.currentItem, item.status == .readyToPlay {
                if !self.eq.isFlatNow { self.attachAudioMixIfPossible(to: item) }
                self.startPlayback()
                guard self.player?.currentItem === item, !self.ended, !self.seeking else {
                    call.resolve(self.snapshot())
                    return
                }
            } else {
                // readyToPlay запускает трек один раз, когда AVPlayerItem готов.
                call.resolve(self.snapshot())
                return
            }
            self.emitEvent("play")
            self.syncNowPlayingInfo()
            call.resolve(self.snapshot())
        }
    }

    @objc func pause(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.cancelCrossfade()
            self.shouldPlayWhenReady = false
            self.recoverableFailure = false
            self.player?.pause()
            self.emitEvent("pause")
            self.syncNowPlayingInfo()
            call.resolve(self.snapshot())
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.cancelCrossfade()
            self.shouldPlayWhenReady = false
            self.player?.pause()
            self.clearSeekFile()
            self.cleanupItemObservers()
            self.lastSyncedNowPlayingDuration = 0
            self.queue = []
            self.sessionContext = ""
            self.prepared = nil
            self.loadID = call.getInt("loadID") ?? 0
            self.step = 0
            self.advancedTrack = nil
            self.seekID += 1
            self.seeking = false
            self.ended = false
            self.failed = false
            self.recoverableFailure = false
            self.recoveryPosition = nil
            self.lastKnownPosition = 0
            self.currentSrc = ""
            self.nowPlayingTitle = ""
            self.nowPlayingArtist = ""
            self.nowPlayingAlbum = ""
            self.nowPlayingArtworkUrl = ""
            self.artworkTask?.cancel()
            self.artworkTask = nil
            self.nowPlayingArtwork = nil
            self.player?.replaceCurrentItem(with: nil)
            let center = MPNowPlayingInfoCenter.default()
            center.nowPlayingInfo = nil
            center.playbackState = .stopped
            call.resolve(self.snapshot())
        }
    }

    @objc func seek(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard call.getInt("loadID") == self.loadID, call.getInt("step") == self.step else {
                call.resolve(self.snapshot())
                return
            }
            self.seekTo(max(0, call.getDouble("time") ?? 0), call: call)
        }
    }

    private func seekTo(_ seconds: Double, call: CAPPluginCall? = nil, restoringPosition: Bool = false,
                        preferLocalCopy: Bool = false) {
        cancelCrossfade()
        guard let item = player?.currentItem else { call?.resolve(snapshot()); return }
        let duration = resolvedDurationSeconds()
        let target = duration > 0 ? min(seconds, duration) : seconds
        seekID += 1
        seeking = true
        ended = false
        recoveryPosition = restoringPosition ? target : nil
        item.cancelPendingSeeks()
        localSeek?.call?.resolve(snapshot())
        localSeek = nil
        if let seekFile {
            if (item.asset as? AVURLAsset)?.url != seekFile {
                localSeek = (target, call)
                installSeekFile(seekFile)
                return
            }
            if item.status == .unknown {
                localSeek = (target, call)
                return
            }
        } else if preferLocalCopy || (item.status == .readyToPlay && !isItemSeekable(item)),
                  let asset = item.asset as? AVURLAsset,
                  let scheme = asset.url.scheme?.lowercased(), scheme == "http" || scheme == "https" {
            localSeek = (target, call)
            player?.pause()
            emitEvent("waiting")
            probeRemoteDurationIfNeeded(url: asset.url, forAsset: asset, force: true)
            return
        }
        performSeek(item, target: target, request: seekID, retry: false, call: call)
    }

    private func performSeek(_ item: AVPlayerItem, target: Double, request: Int, retry: Bool, call: CAPPluginCall?) {
        let time = CMTime(seconds: target, preferredTimescale: 600)
        let tolerance = retry ? CMTime(seconds: 0.1, preferredTimescale: 600) : .zero
        item.seek(to: time, toleranceBefore: tolerance, toleranceAfter: tolerance) { [weak self, weak item] finished in
            DispatchQueue.main.async {
                guard let self else { call?.resolve(); return }
                guard let item, self.player?.currentItem === item, self.seekID == request, !self.failed else {
                    call?.resolve(self.snapshot())
                    return
                }

                // AVPlayer может отменить точный seek или остаться у прежней позиции.
                // Останавливаем часы и повторяем один раз с допуском на границу аудиокадра.
                let position = item.currentTime().seconds
                let reached = finished && position.isFinite && abs(position - target) < 0.75
                if !reached && !retry && item.status == .readyToPlay {
                    self.player?.pause()
                    self.performSeek(item, target: target, request: request, retry: true, call: call)
                    return
                }

                // Длительность могла прийти из метаданных позднее, без пробы.
                // Если поток не дал перейти назад, готовим локальный источник по требованию.
                if !reached, let asset = item.asset as? AVURLAsset, !asset.url.isFileURL,
                   self.recoveryPosition != nil || (position.isFinite && target < position) || !self.isItemSeekable(item) {
                    self.localSeek = (target, call)
                    self.player?.pause()
                    self.emitEvent("waiting")
                    if let file = self.seekFile { self.installSeekFile(file) }
                    else { self.probeRemoteDurationIfNeeded(url: asset.url, forAsset: asset, force: true) }
                    return
                }

                let recovered = self.recoveryPosition != nil
                if recovered && !reached {
                    self.failPlayback(item)
                    call?.resolve(self.snapshot())
                    return
                }
                if reached { self.lastKnownPosition = position }
                self.recoveryPosition = nil
                self.seeking = false
                if recovered {
                    self.emitEvent("loadedmetadata")
                    self.emitEvent("canplay")
                }
                let end = self.resolvedDurationSeconds()
                if reached && self.shouldPlayWhenReady && end > 0 && position >= end {
                    self.finish(item)
                } else {
                    self.resumeAfterSeek()
                    if reached { self.emitEvent("seeked") }
                    self.emitEvent("timeupdate")
                    self.syncNowPlayingInfo()
                }
                call?.resolve(self.snapshot())
            }
        }
    }

    private func startPlayback() {
        guard let player, !seeking, !ended, !failed, !interrupted, shouldPlayWhenReady,
              let item = player.currentItem, item.status == .readyToPlay else { return }
        let position = item.currentTime().seconds
        if recoverFromUnexpectedRewind(item, position: position) { return }
        let duration = resolvedDurationSeconds()
        if duration > 0, position >= duration {
            finish(item)
            return
        }
        if (item.asset as? AVURLAsset)?.url.isFileURL == true {
            player.playImmediately(atRate: desiredRate)
        } else {
            // Для сети AVPlayer сам ждёт достаточного буфера.
            player.rate = desiredRate
        }
    }

    private func resumeAfterSeek() {
        if shouldPlayWhenReady && player?.timeControlStatus == .paused {
            startPlayback()
        }
    }

    @objc func setVolume(_ call: CAPPluginCall) {
        let volume = Float(max(0, min(1, call.getDouble("volume") ?? 1)))
        DispatchQueue.main.async {
            self.desiredVolume = volume
            if !self.crossfadeActive {
                self.player?.volume = volume
            }
            call.resolve()
        }
    }

    @objc func setRate(_ call: CAPPluginCall) {
        let rate = Float(max(0.25, min(4.0, call.getDouble("rate") ?? 1.0)))
        DispatchQueue.main.async {
            self.desiredRate = rate
            if let avPlayer = self.player, self.shouldPlayWhenReady, !self.seeking, !self.ended, !self.failed, !self.interrupted,
               avPlayer.timeControlStatus != .paused, let item = avPlayer.currentItem, item.status == .readyToPlay {
                let duration = self.resolvedDurationSeconds()
                if duration > 0, item.currentTime().seconds >= duration { self.finish(item) }
                else { avPlayer.rate = rate }
                self.syncNowPlayingInfo()
            }
            call.resolve()
        }
    }

    @objc func setEqBands(_ call: CAPPluginCall) {
        let raw = call.getArray("gains", Double.self) ?? [0, 0, 0, 0, 0]
        eq.setGains(raw)
        if !eq.isFlatNow {
            DispatchQueue.main.async {
                if let item = self.player?.currentItem, item.status == .readyToPlay {
                    self.attachAudioMixIfPossible(to: item)
                }
            }
        }
        call.resolve()
    }

    @objc func setCrossfade(_ call: CAPPluginCall) {
        let seconds = max(0.0, min(12.0, call.getDouble("seconds") ?? 0.0))
        DispatchQueue.main.async {
            self.crossfadeDuration = seconds
            if seconds <= 0 && self.crossfadeActive {
                self.cancelCrossfade()
            }
            call.resolve()
        }
    }

    // Каталог принадлежит только этому плагину. Инициализируется один раз на процесс,
    // поэтому незавершённые копии прошлого запуска можно удалить до первого чтения.
    private static let offlineDir: URL = {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("zypo-offline-audio", isDirectory: true)
        try? FileManager.default.removeItem(at: dir)
        return dir
    }()

    @objc func writeTempAudio(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), id.count == 32, id.allSatisfy({ $0.isHexDigit }),
              let offset = call.getInt("offset"), offset >= 0,
              let base64 = call.getString("base64"), !base64.isEmpty else {
            call.reject("Invalid audio chunk")
            return
        }
        let final = call.getBool("final") ?? false
        DispatchQueue.global(qos: .userInitiated).async {
            let dir = Self.offlineDir
            let part = dir.appendingPathComponent("\(id).part")
            let file = dir.appendingPathComponent("\(id).mp3")
            do {
                guard let data = Data(base64Encoded: base64) else { throw CocoaError(.fileReadCorruptFile) }
                try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                if offset == 0 {
                    try data.write(to: part, options: .withoutOverwriting)
                } else {
                    let handle = try FileHandle(forWritingTo: part)
                    defer { try? handle.close() }
                    guard try handle.seekToEnd() == UInt64(offset) else { throw CocoaError(.fileReadCorruptFile) }
                    try handle.write(contentsOf: data)
                }
                if final { try FileManager.default.moveItem(at: part, to: file) }
                call.resolve(["url": final ? file.absoluteString : ""])
            } catch {
                try? FileManager.default.removeItem(at: part)
                call.reject("Failed to write temp audio file: \(error.localizedDescription)")
            }
        }
    }

    @objc func getState(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(self.snapshot(includeSession: true))
        }
    }

    /// Хранит компактный контекст очереди в памяти плагина, чтобы после выгрузки WKWebView
    /// в фоне плеер восстанавливал весь плейлист и режим, даже если localStorage очистился.
    @objc func setSessionContext(_ call: CAPPluginCall) {
        let json = call.getString("json") ?? ""
        DispatchQueue.main.async {
            self.sessionContext = json
            call.resolve()
        }
    }

    @objc func setNowPlaying(_ call: CAPPluginCall) {
        let title = call.getString("title") ?? ""
        let artist = call.getString("artist") ?? ""
        let album = call.getString("album") ?? ""
        let artworkUrl = call.getString("artwork") ?? ""

        DispatchQueue.main.async {
            // Защита от затирания играющих метаданных пустым состоянием после перезагрузки WKWebView
            // или clearMediaSession(), иначе iOS рисует имя приложения «Zypo» и фолбэк-обложку.
            if !self.currentSrc.isEmpty && !self.ended
                && title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                && !self.nowPlayingTitle.isEmpty {
                call.resolve()
                return
            }
            self.installRemoteCommandsIfNeeded()
            self.updateMetadata(title: title, artist: artist, album: album, artworkUrl: artworkUrl)
            self.syncNowPlayingInfo()
            call.resolve()
        }
    }

    // Обложка экрана блокировки: не декодируем многомегапиксельный оригинал целиком.
    private static func lockScreenImage(_ data: Data) -> UIImage? {
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 1024,
            kCGImageSourceShouldCacheImmediately: true,
        ]
        if let source = CGImageSourceCreateWithData(data as CFData, nil),
           let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) {
            return UIImage(cgImage: image)
        }
        return UIImage(data: data)
    }

    private func updateMetadata(title: String, artist: String, album: String, artworkUrl: String) {
        self.nowPlayingTitle = title
        self.nowPlayingArtist = artist
        self.nowPlayingAlbum = album

        if artworkUrl != self.nowPlayingArtworkUrl {
            self.nowPlayingArtworkUrl = artworkUrl
            self.artworkTask?.cancel()
            self.artworkTask = nil
            self.nowPlayingArtwork = self.loadFallbackArtwork()
            if !artworkUrl.isEmpty && !artworkUrl.hasSuffix("/img/pulse/track.png"), let url = URL(string: artworkUrl) {
                let task = URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
                    guard let self, let data, let image = Self.lockScreenImage(data) else { return }
                    let art = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
                    DispatchQueue.main.async {
                        if self.nowPlayingArtworkUrl == artworkUrl {
                            self.nowPlayingArtwork = art
                            self.syncNowPlayingInfo()
                        }
                    }
                }
                self.artworkTask = task
                task.resume()
            }
        }
    }

    // WebView может прислать устаревшие секунды после разблокировки. Часы ведёт AVPlayer.
    @objc func setPositionState(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.syncNowPlayingInfo()
            call.resolve()
        }
    }

    @objc func setExternalPlayerState(_ call: CAPPluginCall) {
        let visible = call.getBool("visible") ?? false
        let stateJson = call.getString("stateJson") ?? "{}"
        ZypoExternalDisplayManager.shared.updateState(visible: visible, stateJson: stateJson)
        call.resolve()
    }

    deinit {
        cancelCrossfade()
        if let interruptionObserver { NotificationCenter.default.removeObserver(interruptionObserver) }
        clearSeekFile()
        cleanupItemObservers()
        if let timeObserver, let player {
            player.removeTimeObserver(timeObserver)
        }
    }
}
