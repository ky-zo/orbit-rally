import UIKit
import WebKit
import UniformTypeIdentifiers

@main
final class App: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = RaceController()
        window.makeKeyAndVisible()
        self.window = window
        application.isIdleTimerDisabled = true
        return true
    }
}

// Resolve only files in the signed app bundle. No network fallback for game code.
final class Assets: NSObject, WKURLSchemeHandler {
    let root = Bundle.main.resourceURL!.appendingPathComponent("Web", isDirectory: true)

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == "orbit-rally.vercel.app" else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        let file = root.appendingPathComponent(url.path == "/" ? "index.html" : url.path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let types = ["js":"text/javascript", "css":"text/css", "html":"text/html", "woff2":"font/woff2",
                     "svg":"image/svg+xml", "webp":"image/webp"]
        let mime = types[file.pathExtension] ?? UTType(filenameExtension: file.pathExtension)?.preferredMIMEType
        task.didReceive(URLResponse(url: url, mimeType: mime, expectedContentLength: data.count, textEncodingName: nil))
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

final class RaceController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private var web: WKWebView!
    private let engine = UIImpactFeedbackGenerator(style: .light)
    private let gate = UISelectionFeedbackGenerator()
    private let home = URL(string: "orbit://orbit-rally.vercel.app/")!
    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { [.bottom, .left, .right] }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(Assets(), forURLScheme: "orbit")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(self, name: "rally")
        #if DEBUG && targetEnvironment(simulator)
        // Drive real menus in simulator smoke tests without modifying the release bundle.
        if let scenario = ProcessInfo.processInfo.environment["RALLY_SCENARIO"] {
            let choices = ["race", "championship", "garage", "friends", "free-drive", "settings", "times", "grand-prix", "host"]
            if choices.contains(scenario) {
                let track = Int(ProcessInfo.processInfo.environment["RALLY_TRACK"] ?? "") ?? 0
                let script = """
                    const prefs = JSON.parse(localStorage.getItem('orbit-rally.v2') || '{}')
                    Object.assign(prefs, {track: \(track), camera: 'steady', solo: true, auto: true, driver: {name:'Racer',model:0,paint:1}})
                    localStorage.setItem('orbit-rally.v2', JSON.stringify(prefs))
                    window.addEventListener('load', () => {
                      const tap = action => document.querySelector('[data-action="' + action + '"]')?.click()
                      if ('\(scenario)' === 'host') tap('friends')
                      tap('\(scenario)')
                    })
                    """
                config.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            }
        }
        #endif
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.isScrollEnabled = false
        web.scrollView.pinchGestureRecognizer?.isEnabled = false
        web.allowsLinkPreview = false
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.33, green: 0.78, blue: 0.97, alpha: 1)
        view = web
        NotificationCenter.default.addObserver(self, selector: #selector(suspendRace), name: UIApplication.willResignActiveNotification, object: nil)
        web.load(URLRequest(url: home))
    }

    @objc private func suspendRace() {
        web.evaluateJavaScript("window.dispatchEvent(new Event('rally-suspend'))")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url: home))
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url == home && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url == home,
              let text = message.body as? String else { return }
        switch text {
        case "checkpoint": gate.selectionChanged()
        case "boost": engine.impactOccurred(intensity: 0.7)
        case "privacy": UIApplication.shared.open(URL(string: "https://orbit-rally.vercel.app/privacy.html")!)
        default:
            guard let url = URL(string: text), url.scheme == "https", url.host == home.host,
                  url.path == "/", presentedViewController == nil else { return }
            let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            present(sheet, animated: true)
        }
    }
}
