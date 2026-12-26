import UIKit
import AVFoundation
import Capacitor
import WebKit

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Категорию задаём без setActive(true), чтобы открытие приложения не ставило на паузу музыку из других приложений.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [])
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleMediaServicesReset),
            name: AVAudioSession.mediaServicesWereResetNotification,
            object: AVAudioSession.sharedInstance()
        )
        _ = ZypoExternalDisplayManager.shared
        return true
    }

    @objc private func handleMediaServicesReset() {
        // Restore the category only. The owner of playback decides whether to resume.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [])
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Не вызываем setActive(true) при возврате в приложение, чтобы не прерывать воспроизведение других приложений.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let role = connectingSceneSession.role
        NSLog("[ZypoTV] configurationForConnecting role=%@", role.rawValue)
        if #unavailable(iOS 27.0), ZypoExternalDisplayManager.isExternalRole(role) {
            let config = UISceneConfiguration(name: "External Display Configuration",
                                              sessionRole: role)
            config.delegateClass = ExternalDisplaySceneDelegate.self
            return config
        }
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

extension ZypoExportRouter: Router {}

/// Основной экран: WebView занимает только безопасную зону (между статус-баром и индикатором «домой», над клавиатурой),
/// а вокруг — чёрный контейнер. Так фиксированные элементы страницы (меню, плееры, шапки) стоят на месте и не
/// «прыгают» при переходах, как это бывает при contentInset, а затемнение под статус-баром работает как на Android.
class MainViewController: CAPBridgeViewController {
    override func router() -> Router {
        return ZypoExportRouter()
    }

    /// Отступ сверху = безопасная зона окна (статус-бар/«остров»); safeAreaLayoutGuide контейнера, подставленного
    /// после загрузки, мог остаться нулевым — страница уезжала под статус-бар.
    private lazy var topConstraint: NSLayoutConstraint = {
        guard let web = webView else { return view.topAnchor.constraint(equalTo: view.topAnchor) }
        return web.topAnchor.constraint(equalTo: view.topAnchor)
    }()

    override func didReceiveMemoryWarning() {
        super.didReceiveMemoryWarning()
        if isViewLoaded { bridge?.triggerWindowJSEvent(eventName: "zypoMemoryWarning") }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let top = max(view.window?.safeAreaInsets.top ?? 0, view.safeAreaInsets.top)
        if topConstraint.constant != top {
            topConstraint.constant = top
            publishTopInset(top)
        }
        publishSplashCenter()
    }

    private var publishedSplashY: CGFloat = -1
    private var publishedTopInset: CGFloat = -1
    private var webLoadingObserver: NSKeyValueObservation?

    /// Сплеш (LaunchScreen.storyboard) центрирует логотип в безопасной зоне окна, а не по центру экрана.
    /// Отдаём странице точную координату этого центра относительно верха WebView (--splash-y): загрузчик
    /// встаёт ровно туда, не завися от dvh, viewport-fit и того, где кончается WebView на конкретной версии iOS.
    private func publishSplashCenter() {
        guard let web = webView, let window = view.window else { return }
        let insets = window.safeAreaInsets
        // Считаем от topConstraint.constant (а не от текущего frame webView, который до layoutIfNeeded ещё 0),
        // иначе на первом проходе y завышается на высоту статус-бара и логотип уезжает вниз.
        let safeCenter = (insets.top + window.bounds.height - insets.bottom) / 2
        let y = (safeCenter - topConstraint.constant).rounded()
        guard y > 0 else { return }
        if y != publishedSplashY {
            publishedSplashY = y
            // В window, а не только в атрибуты <html>: их React может сбросить при гидратации.
            let js = "window.__zypoSplashY=\(y);"
            web.configuration.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        web.evaluateJavaScript("window.__zypoSplashY=\(publishedSplashY);window.dispatchEvent(new Event('zypo:splash-y'))", completionHandler: nil)
    }

    /// WebView начинается под статус-баром, а нативный сплеш центрируется по всему экрану: страница сдвигает свой
    /// загрузчик на половину этого отступа (--native-top-inset, см. .brand-loader-screen), и логотип не «съезжает» вниз.
    private func publishTopInset(_ top: CGFloat) {
        guard let web = webView else { return }
        if top != publishedTopInset {
            publishedTopInset = top
            let js = "document.documentElement.setAttribute('data-ios-app','');document.documentElement.style.setProperty('--native-top-inset','\(top)px')"
            web.configuration.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        web.evaluateJavaScript("document.documentElement.setAttribute('data-ios-app','');document.documentElement.style.setProperty('--native-top-inset','\(publishedTopInset)px')", completionHandler: nil)
    }

    // CAPBridgeViewController.loadView() назначает view = webView и сразу загружает плагины.
    // SplashScreen запоминает эту view и рисует в ней заставку размером с окно. В viewDidLoad
    // менять родителя уже поздно: вместе с WebView заставка опустится на высоту статус-бара.
    override var view: UIView! {
        get { super.view }
        set {
            guard let web = webView, newValue === web else {
                super.view = newValue
                return
            }
            let container = UIView()
            container.backgroundColor = .black
            web.translatesAutoresizingMaskIntoConstraints = false
            container.addSubview(web)
            if #available(iOS 17.0, *) { container.keyboardLayoutGuide.usesBottomSafeArea = false }
            super.view = container
            NSLayoutConstraint.activate([
                web.leadingAnchor.constraint(equalTo: container.leadingAnchor),
                web.trailingAnchor.constraint(equalTo: container.trailingAnchor),
                topConstraint,
                // Без клавиатуры — низ экрана (под индикатором «домой» страница сама держит отступ через env(safe-area-inset-bottom));
                // с клавиатурой — поднимается над ней.
                web.bottomAnchor.constraint(equalTo: container.keyboardLayoutGuide.topAnchor),
            ])
        }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        ZypoExternalDisplayManager.shared.registerDisplay(on: self)
        guard let web = webView else { return }
        // viewDidLayoutSubviews часто отрабатывает до коммита первого документа, а после загрузки y уже не меняется —
        // из-за этого evaluateJavaScript уходил в пустой документ, а userScript не успевал к первому старту.
        webLoadingObserver = web.observe(\.isLoading, options: [.new]) { [weak self] _, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if self.publishedTopInset >= 0 {
                    self.publishTopInset(self.publishedTopInset)
                }
                self.publishSplashCenter()
            }
        }
    }

    override func capacitorDidLoad() {
        if let web = webView {
            // WebKit checks touch-callout on the hit-tested element before
            // opening a link preview, including when an icon is pressed.
            let noLocalLinkCallout = """
            (() => {
                if (location.protocol !== 'capacitor:' || location.host !== 'localhost') return;
                const install = () => {
                    const style = document.createElement('style');
                    const localLink = 'a[href^="/"]:not([href^="//"]), a[href]:not([href*=":"]):not([href^="//"]), a[href="capacitor://localhost"], a[href^="capacitor://localhost/"]';
                    style.textContent = ':is(' + localLink + '), :is(' + localLink + ') * { -webkit-touch-callout: none; }';
                    document.documentElement.appendChild(style);
                };
                if (document.documentElement) install();
                else document.addEventListener('DOMContentLoaded', install, { once: true });
            })();
            """
            web.configuration.userContentController.addUserScript(
                WKUserScript(source: noLocalLinkCallout, injectionTime: .atDocumentStart, forMainFrameOnly: true)
            )
        }
        bridge?.registerPluginInstance(ZypoAudioPlugin())
        bridge?.registerPluginInstance(ZypoLaunchPlugin())
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}

/// Увеличиваем сам знак из LaunchScreen.storyboard вокруг центра его safe area.
/// Фон и завершение показа остаются за SplashScreen.hide().
@objc(ZypoLaunchPlugin)
final class ZypoLaunchPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "ZypoLaunchPlugin"
    let jsName = "ZypoLaunch"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "zoom", returnType: CAPPluginReturnPromise)]

    @objc func zoom(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard !UIAccessibility.isReduceMotionEnabled,
                  let logo = self?.bridge?.viewController?.view.viewWithTag(7319) as? UIImageView,
                  logo.transform.isIdentity else {
                call.resolve()
                return
            }
            let duration = Double(call.getInt("duration") ?? 140) / 1000
            UIView.animate(withDuration: duration, delay: 0, options: .curveLinear) {
                logo.transform = CGAffineTransform(scaleX: 7, y: 7)
            }
            call.resolve()
        }
    }
}
