import OSLog
import UIKit
import WebKit

@main
final class App: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    let window = UIWindow(frame: UIScreen.main.bounds)
    window.rootViewController = RaceController()
    window.makeKeyAndVisible()
    self.window = window
    application.isIdleTimerDisabled = true
    return true
  }
}

final class RaceController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
  private var web: WKWebView!
  private let engine = UIImpactFeedbackGenerator(style: .light)
  private let gate = UISelectionFeedbackGenerator()
  // Used only as an origin for live rooms. All document bytes come from the signed app.
  private let home = URL(string: "https://orbit-rally.vercel.app/")!
  private let cover = UIStackView()
  private let status = UILabel()
  private let retry = UIButton(type: .system)
  private var watchdog: Timer?
  private var safeMode = false
  private var running = false
  private let log = Logger(subsystem: "com.kyzo.orbitrally", category: "Startup")
  private var stage = "bundle" {
    didSet { log.notice("Startup stage: \(self.stage, privacy: .public)") }
  }
  override var prefersStatusBarHidden: Bool { true }
  override var prefersHomeIndicatorAutoHidden: Bool { true }
  override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { [.bottom, .left, .right] }
  override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

  private var release: String {
    let version =
      Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
    let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "?"
    return "\(version) (\(build))"
  }

  override func loadView() {
    log.notice("Starting Orbit Rally \(self.release, privacy: .public)")
    let config = WKWebViewConfiguration()
    let bootstrap = """
      (() => {
        const report = text => window.webkit.messageHandlers.rally.postMessage(text)
        report('document')
        window.addEventListener('error', event => {
          if (event instanceof ErrorEvent) {
            report('error ' + event.lineno + ':' + event.colno + ' ' + event.message.slice(0, 120))
          }
        })
        window.addEventListener('unhandledrejection', () => report('error promise'))
      })()
      """
    config.userContentController.addUserScript(
      WKUserScript(source: bootstrap, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    config.allowsInlineMediaPlayback = true
    config.mediaTypesRequiringUserActionForPlayback = []
    config.userContentController.add(self, name: "rally")
    #if DEBUG && targetEnvironment(simulator)
      // Drive real menus in simulator smoke tests without modifying the release bundle.
      if let scenario = ProcessInfo.processInfo.environment["RALLY_SCENARIO"] {
        let choices = [
          "race", "championship", "garage", "friends", "free-drive", "settings", "times",
          "grand-prix", "host", "practice",
        ]
        if choices.contains(scenario) {
          let track = Int(ProcessInfo.processInfo.environment["RALLY_TRACK"] ?? "") ?? 0
          let script = """
            const prefs = JSON.parse(localStorage.getItem('orbit-rally.v2') || '{}')
            Object.assign(prefs, {track: \(track), camera: 'steady', practiced: '\(scenario)' !== 'practice', solo: true, auto: true, driver: {name:'Racer',model:0,paint:1}})
            localStorage.setItem('orbit-rally.v2', JSON.stringify(prefs))
            window.addEventListener('load', () => {
              const tap = action => document.querySelector('[data-action="' + action + '"]')?.click()
              if ('\(scenario)' === 'host') tap('friends')
              tap('\(scenario)')
            })
            """
          config.userContentController.addUserScript(
            WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
      }
    #endif
    web = WKWebView(frame: .zero, configuration: config)
    web.navigationDelegate = self
    web.scrollView.contentInsetAdjustmentBehavior = .never
    web.scrollView.isScrollEnabled = false
    web.scrollView.pinchGestureRecognizer?.isEnabled = false
    web.allowsLinkPreview = false
    let root = UIView()
    root.backgroundColor = UIColor(red: 0.06, green: 0.14, blue: 0.32, alpha: 1)
    view = root
    web.frame = root.bounds
    web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    root.addSubview(web)
    web.isOpaque = false
    web.backgroundColor = UIColor(red: 0.33, green: 0.78, blue: 0.97, alpha: 1)
    let title = UILabel()
    title.text = "ORBIT RALLY"
    title.font = .systemFont(ofSize: 36, weight: .black)
    title.textColor = .systemYellow
    status.font = .preferredFont(forTextStyle: .headline)
    status.textColor = .white
    status.numberOfLines = 0
    status.textAlignment = .center
    retry.configuration = .filled()
    retry.setTitle("Try again", for: .normal)
    retry.addTarget(self, action: #selector(restart), for: .touchUpInside)
    cover.axis = .vertical
    cover.alignment = .center
    cover.spacing = 16
    for item in [title, status, retry] { cover.addArrangedSubview(item) }
    cover.translatesAutoresizingMaskIntoConstraints = false
    root.addSubview(cover)
    NSLayoutConstraint.activate([
      cover.centerXAnchor.constraint(equalTo: root.centerXAnchor),
      cover.centerYAnchor.constraint(equalTo: root.centerYAnchor),
      cover.widthAnchor.constraint(
        lessThanOrEqualTo: root.safeAreaLayoutGuide.widthAnchor, constant: -32),
    ])
    NotificationCenter.default.addObserver(
      self, selector: #selector(suspendRace), name: UIApplication.willResignActiveNotification,
      object: nil)
    start()
  }

  @objc private func restart() {
    if !safeMode {
      safeMode = true
      let script = WKUserScript(
        source: "window.rallySafeMode = true", injectionTime: .atDocumentStart,
        forMainFrameOnly: true)
      web.configuration.userContentController.addUserScript(script)
    }
    start()
  }

  private func start() {
    watchdog?.invalidate()
    stage = "bundle"
    running = false
    web.alpha = 0.01
    web.isUserInteractionEnabled = false
    cover.isHidden = false
    retry.isHidden = true
    status.text = safeMode ? "Starting with lighter graphics…" : "Loading the grid…"
    guard
      let file = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web"),
      let bytes = try? Data(contentsOf: file)
    else {
      status.text = "Game files missing. Please reinstall Orbit Rally."
      return
    }
    stage = "navigation"
    watchdog = Timer.scheduledTimer(withTimeInterval: 15, repeats: false) { [weak self] _ in
      self?.failed("The game took too long to start.")
    }
    web.load(bytes, mimeType: "text/html", characterEncodingName: "utf-8", baseURL: home)
  }

  private func failed(_ reason: String) {
    guard !running, retry.isHidden else { return }
    log.error("Launch failed at \(self.stage, privacy: .public): \(reason, privacy: .private)")
    watchdog?.invalidate()
    if !safeMode {
      restart()
    } else {
      status.text = "\(reason)\n\(release) · iOS \(UIDevice.current.systemVersion) · \(stage)"
      retry.isHidden = false
    }
  }

  @objc private func suspendRace() {
    web.evaluateJavaScript("window.dispatchEvent(new Event('rally-suspend'))")
  }

  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    if running { restart() } else { failed("The game stopped loading.") }
  }

  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error
  ) {
    if (error as NSError).code != NSURLErrorCancelled {
      failed("Loading failed (\((error as NSError).code)).")
    }
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    if (error as NSError).code != NSURLErrorCancelled {
      failed("Opening failed (\((error as NSError).code)).")
    }
  }

  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    let local = action.request.url == home || action.request.url?.absoluteString == "about:blank"
    decisionHandler(
      local && action.navigationType == .other && action.targetFrame?.isMainFrame == true
        ? .allow : .cancel)
  }

  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    guard message.frameInfo.isMainFrame, message.webView === web,
      let text = message.body as? String
    else { return }
    switch text {
    case "document", "graphics", "scene", "frame":
      stage = text
    case "ready":
      stage = "ready"
      running = true
      watchdog?.invalidate()
      cover.isHidden = true
      web.isUserInteractionEnabled = true
      web.alpha = 1
    case "graphics-error": failed("Graphics are unavailable. Try opening the game again.")
    case let error where error.hasPrefix("error "):
      failed("Startup \(error)")
    case "checkpoint": gate.selectionChanged()
    case "boost": engine.impactOccurred(intensity: 0.7)
    case "privacy": UIApplication.shared.open(URL(string: "https://orbitrally.kyzo.io/privacy")!)
    default:
      guard let url = URL(string: text), url.scheme == "https", url.host == home.host,
        url.path == "/", presentedViewController == nil
      else { return }
      let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
      sheet.popoverPresentationController?.sourceView = view
      sheet.popoverPresentationController?.sourceRect = CGRect(
        x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
      present(sheet, animated: true)
    }
  }
}
