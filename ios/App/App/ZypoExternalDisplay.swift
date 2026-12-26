import Foundation
import UIKit
import WebKit
import UniformTypeIdentifiers

/// Раздаёт локальный бандл `public/` (экспорт Next.js) для внешнего дисплея AirPlay/HDMI по схеме `zypo-tv://localhost/...`,
/// не пересекаясь с основным `CAPBridgeViewController` и не требуя сети для UI.
final class ZypoLocalAssetsSchemeHandler: NSObject, WKURLSchemeHandler {
    private let publicRoot: URL

    init(publicRoot: URL) {
        self.publicRoot = publicRoot
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }

        var path = url.path
        if path.isEmpty || path == "/" {
            path = "/pulse/tv/index.html"
        } else if path.hasSuffix("/") {
            path += "index.html"
        }

        let trimmed = path.hasPrefix("/") ? String(path.dropFirst()) : path
        var fileURL = publicRoot.appendingPathComponent(trimmed).standardizedFileURL

        if !fileURL.path.hasPrefix(publicRoot.standardizedFileURL.path) {
            urlSchemeTask.didFailWithError(URLError(.noPermissionsToReadFile))
            return
        }

        var isDir: ObjCBool = false
        if FileManager.default.fileExists(atPath: fileURL.path, isDirectory: &isDir), isDir.boolValue {
            fileURL = fileURL.appendingPathComponent("index.html")
        }

        guard let data = try? Data(contentsOf: fileURL) else {
            let response = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(Data())
            urlSchemeTask.didFinish()
            return
        }

        let mime = mimeType(for: fileURL.pathExtension)
        let response = HTTPURLResponse(
            url: url,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": mime,
                "Content-Length": "\(data.count)",
                "Cache-Control": "no-cache",
            ]
        )!
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private func mimeType(for ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        default:
            if let utType = UTType(filenameExtension: ext), let preferred = utType.preferredMIMEType {
                return preferred
            }
            return "application/octet-stream"
        }
    }
}

/// Контроллер внешнего экрана (ТВ / AirPlay Mirroring / HDMI): чистый WKWebView с `/pulse/tv/`.
final class ZypoExternalDisplayViewController: UIViewController, WKNavigationDelegate {
    private var webView: WKWebView?
    private var isLoaded = false
    private var pendingPayload: String?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        if let publicRoot = Bundle.main.resourceURL?.appendingPathComponent("public") {
            config.setURLSchemeHandler(ZypoLocalAssetsSchemeHandler(publicRoot: publicRoot), forURLScheme: "zypo-tv")
        }

        let web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = true
        web.backgroundColor = .black
        web.scrollView.isScrollEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = self
        view.addSubview(web)
        self.webView = web

        if let tvURL = URL(string: "zypo-tv://localhost/pulse/tv/") {
            web.load(URLRequest(url: tvURL))
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isLoaded = true
        if let json = pendingPayload {
            pendingPayload = nil
            pushStateJson(json)
        }
    }

    func pushStateJson(_ json: String) {
        guard isLoaded, let webView else {
            pendingPayload = json
            return
        }
        // didFinish может опередить useEffect страницы /pulse/tv/.
        webView.evaluateJavaScript("""
            if (window.__ZYPO_TV_UPDATE__) {
                window.__ZYPO_TV_UPDATE__(\(json));
            } else {
                window.__ZYPO_TV_PENDING__ = \(json);
            }
            void 0;
            """, completionHandler: nil)
    }

    func pushTick(time: Double, isPlaying: Bool, duration: Double, rate: Double) {
        guard isLoaded, let webView else { return }
        let t = time.isFinite ? time : 0
        let d = duration.isFinite ? duration : 0
        let r = rate.isFinite && rate > 0 ? rate : 1
        let playing = isPlaying ? "true" : "false"
        webView.evaluateJavaScript("window.__ZYPO_TV_TICK__ && window.__ZYPO_TV_TICK__(\(t), \(playing), \(d), \(r));", completionHandler: nil)
    }
}

/// Менеджер внешнего дисплея: подключает отдельное UIWindow при AirPlay Screen Mirroring / HDMI
/// и показывает наш полный плеер без кнопок, только когда на телефоне открыт полноэкранный Pulse.
final class ZypoExternalDisplayManager {
    static let shared = ZypoExternalDisplayManager()

    static func isExternalRole(_ role: UISceneSession.Role) -> Bool {
        if #available(iOS 16.0, *) {
            if role == .windowExternalDisplayNonInteractive { return true }
        }
        return role == .windowExternalDisplay
    }

    private var externalWindow: UIWindow?
    private var controller: ZypoExternalDisplayViewController?
    private var isPlayerVisible = false
    private var lastStateJson: String?

    private var setDisplayEnabled: ((Bool) -> Void)?

    func registerDisplay(on host: UIViewController) {
        #if compiler(>=6.4)
        if #available(iOS 27.0, *) {
            // Начиная с iOS 27 UIKit создаёт сцену только по регистрации основного контроллера.
            let configuration = UISceneConfiguration()
            configuration.delegateClass = ExternalDisplaySceneDelegate.self
            let accessory = UISceneAccessory.externalNonInteractive(sceneConfiguration: configuration)
            let registration = host.registerSceneAccessory(accessory)
            registration.isEnabled = isPlayerVisible
            setDisplayEnabled = { registration.isEnabled = $0 }
        }
        #endif
    }

    private init() {
        if #available(iOS 27.0, *) { return }
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleScreenDidConnect(_:)),
            name: UIScreen.didConnectNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleScreenDidDisconnect(_:)),
            name: UIScreen.didDisconnectNotification,
            object: nil
        )
    }

    /// Синхронное подключение из `ExternalDisplaySceneDelegate.scene(_:willConnectTo:)` —
    /// UIKit требует, чтобы `window` был создан и видим (`isHidden = false`) до выхода из `willConnectTo`,
    /// иначе iOS навсегда откатывается на портретное зеркалирование экрана.
    @discardableResult
    func attach(scene: UIWindowScene) -> UIWindow {
        if let existing = externalWindow, existing.windowScene === scene {
            existing.makeKeyAndVisible()
            return existing
        }
        NSLog("[ZypoTV] attach external scene role=%@ bounds=%@", scene.session.role.rawValue, NSCoder.string(for: scene.screen.bounds))
        let window = UIWindow(windowScene: scene)
        window.frame = scene.screen.bounds
        let vc = ZypoExternalDisplayViewController()
        window.rootViewController = vc
        window.backgroundColor = .black
        window.makeKeyAndVisible()
        self.externalWindow = window
        self.controller = vc
        if let json = lastStateJson {
            vc.pushStateJson(json)
        }
        return window
    }

    func detach(scene: UIWindowScene) {
        guard externalWindow?.windowScene === scene else { return }
        externalWindow?.isHidden = true
        externalWindow = nil
        controller = nil
    }

    @objc private func handleScreenDidConnect(_ notification: Notification) {
        guard externalWindow == nil else { return }
        _ = attachConnectedExternalScene()
    }

    @objc private func handleScreenDidDisconnect(_ notification: Notification) {
        guard let screen = notification.object as? UIScreen, externalWindow?.screen === screen else { return }
        externalWindow?.isHidden = true
        externalWindow = nil
        controller = nil
    }

    @discardableResult
    private func attachConnectedExternalScene() -> Bool {
        for scene in UIApplication.shared.connectedScenes {
            if let ws = scene as? UIWindowScene, Self.isExternalRole(ws.session.role) {
                attach(scene: ws)
                return true
            }
        }
        return false
    }

    func updateState(visible: Bool, stateJson: String) {
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.isPlayerVisible = visible
            self.lastStateJson = stateJson
            if let setDisplayEnabled = self.setDisplayEnabled {
                setDisplayEnabled(visible)
                if visible { self.controller?.pushStateJson(stateJson) }
                return
            }
            if self.externalWindow == nil {
                _ = self.attachConnectedExternalScene()
            }
            self.externalWindow?.isHidden = false
            self.controller?.pushStateJson(stateJson)
        }
    }

    func pushTick(time: Double, isPlaying: Bool, duration: Double, rate: Double) {
        guard isPlayerVisible else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self, self.isPlayerVisible else { return }
            self.controller?.pushTick(time: time, isPlaying: isPlaying, duration: duration, rate: rate)
        }
    }
}

/// SceneDelegate для внешнего экрана (UIWindowSceneSessionRoleExternalDisplayNonInteractive).
class ExternalDisplaySceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        self.window = ZypoExternalDisplayManager.shared.attach(scene: windowScene)
    }

    func sceneDidDisconnect(_ scene: UIScene) {
        guard let windowScene = scene as? UIWindowScene else { return }
        ZypoExternalDisplayManager.shared.detach(scene: windowScene)
        self.window = nil
    }
}
