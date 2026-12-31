import AVFoundation
import ObjectiveC
import UIKit
import WebKit

/// Pi in a full-screen web view that keeps hearing while the phone is locked, as long as the page holds the microphone.
final class Page: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply {
    private var web: WKWebView!
    private var downloads: Downloads!
    private let microphone = Microphone()
    /// What was shared and the page is yet to take; it stays until it does, also over a reload.
    private var shared: String?
    private var keyboard = false

    override func loadView() {
        downloads = Downloads(page: self)
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let content = config.userContentController
        content.add(self, name: "took")
        content.addScriptMessageHandler(self, contentWorld: .page, name: "microphone")
        microphone.heard = { [weak self] sound in self?.web.evaluateJavaScript("__piRoam.heard('\(sound)')") }
        web = WKWebView(frame: .zero, configuration: config)
        hideFormBar()
        // Pi draws edge to edge, under the status bar and the home indicator, in its own colours: it keeps its header and tab
        // bar clear of them by --safe-area-inset-* and its header by --titlebar-area-y, which the app sets, as Android's does.
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false
        web.backgroundColor = .systemBackground
        web.isInspectable = true
        // iOS's Back: a swipe from the left edge goes back in the page, as Android's Back does. Studio's own swipes leave
        // that edge to it.
        web.allowsBackForwardNavigationGestures = true
        web.navigationDelegate = self
        web.uiDelegate = self
        view = web
    }

    /// WebKit's bar over the keyboard (previous, next, done) means nothing to Pi, whose message box sends: its page view is
    /// given a class of its own that has no such bar.
    private func hideFormBar() {
        guard let content = web.scrollView.subviews.first(where: { NSStringFromClass(type(of: $0)).hasPrefix("WKContent") }),
              let base = object_getClass(content) else { return }
        let name = NSStringFromClass(base) + "_PiRoam"
        var bare: AnyClass? = NSClassFromString(name)
        if bare == nil, let made = objc_allocateClassPair(base, name, 0) {
            let none: @convention(block) (AnyObject) -> UIView? = { _ in nil }
            let getter = #selector(getter: UIResponder.inputAccessoryView)
            guard let method = class_getInstanceMethod(UIView.self, getter) else { return }
            class_addMethod(made, getter, imp_implementationWithBlock(none), method_getTypeEncoding(method))
            objc_registerClassPair(made)
            bare = made
        }
        if let bare { object_setClass(content, bare) }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        scripts()
        let center = NotificationCenter.default
        center.addObserver(forName: UIResponder.keyboardWillShowNotification, object: nil, queue: .main) { [weak self] _ in
            self?.keyboard = true
            self?.scripts()
        }
        center.addObserver(forName: UIResponder.keyboardWillHideNotification, object: nil, queue: .main) { [weak self] _ in
            self?.keyboard = false
            self?.scripts()
        }
        // After a link the app was opened with, which goes first.
        DispatchQueue.main.async {
            guard self.web.url == nil, !self.web.isLoading else { return }
            if let address = Store.address { self.web.load(URLRequest(url: address)) } else { self.askAddress(nil) }
        }
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        scripts()
    }

    // MARK: What the page is told

    /// The bars' sizes; while the keyboard is open the bottom is the keyboard's, so nothing waits for the home indicator.
    private var insets: String {
        let i = view.safeAreaInsets
        return "top:\(i.top)px;right:\(i.right)px;bottom:\(keyboard ? 0 : i.bottom)px;left:\(i.left)px"
    }

    /// The page's bridge for every load, with what it should know from its start; and the same for the page that is open.
    private func scripts() {
        guard isViewLoaded else { return }
        let content = web.configuration.userContentController
        content.removeAllUserScripts()
        // What was shared last, as it may hold any word.
        let start = Self.bridge
            .replacingOccurrences(of: "INSETS", with: json(insets))
            .replacingOccurrences(of: "SHARED", with: json(shared))
        content.addUserScript(WKUserScript(source: start, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web.evaluateJavaScript("window.__piRoam && __piRoam.insets(\(json(insets)))")
    }

    private func json(_ text: String?) -> String {
        guard let text, let data = try? JSONSerialization.data(withJSONObject: text, options: .fragmentsAllowed) else { return "null" }
        return String(decoding: data, as: UTF8.self)
    }

    /// Hands the page what was shared; Assistants puts it in Alfred's message box.
    func give(_ payload: String) {
        shared = payload
        scripts()
        web.evaluateJavaScript("window.__piRoam && __piRoam.share(\(json(payload)))")
    }

    func keepSignIn() {
        web.evaluateJavaScript("localStorage.getItem('pi.sign-in') || ''") { value, _ in
            if let token = value as? String { Store.token = token }
        }
    }

    func becameActive() { takeShared() }

    /// What the share extension left for the app.
    private func takeShared() {
        guard let file = Store.shared, let data = try? Data(contentsOf: file) else { return }
        try? FileManager.default.removeItem(at: file)
        give(String(decoding: data, as: UTF8.self))
    }

    // MARK: Opening

    func handle(_ url: URL) {
        guard url.scheme == "piroam" else { return open(url.absoluteString) }
        switch url.host {
        case "share": takeShared()
        case "open":
            let link = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "url" }?.value
            if let link { open(link) }
        default: break
        }
    }

    func shortcut(_ type: String) {
        switch type {
        case "alfred": give(#"{"text":""}"#)
        case "address": askAddress(nil)
        // Scratch (`packages/scratch`): what is handed between devices.
        case "scratch": Store.address.flatMap { URL(string: "/?app=tung.scratch.app", relativeTo: $0) }.map { web.load(URLRequest(url: $0)) }
        default: break
        }
    }

    /// Opens any link of a Pi, a sign-in link too, and keeps only its origin as the address.
    private func open(_ text: String) {
        guard let url = Store.link(in: text) else { return }
        Store.address = url
        web.load(URLRequest(url: url))
    }

    private func askAddress(_ problem: String?) {
        guard presentedViewController == nil else { return }
        let alert = UIAlertController(title: "Pi's address or a sign-in link", message: problem, preferredStyle: .alert)
        alert.addTextField {
            $0.text = Store.address?.absoluteString ?? "https://kitchen.tungdu.com"
            $0.keyboardType = .URL
            $0.autocapitalizationType = .none
            $0.autocorrectionType = .no
            $0.clearButtonMode = .whileEditing
        }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        alert.addAction(UIAlertAction(title: "Open", style: .default) { [weak self] _ in
            self?.open(alert.textFields?.first?.text ?? "")
        })
        present(alert, animated: true)
    }

    // MARK: Navigation

    func webView(_: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { return decisionHandler(.download) }
        guard let url = action.request.url, action.targetFrame?.isMainFrame == true,
              url.scheme == "http" || url.scheme == "https", url.host != Store.address?.host
        else { return decisionHandler(.allow) }
        // Links to other hosts open in their own app.
        UIApplication.shared.open(url)
        decisionHandler(.cancel)
    }

    func webView(_: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        decisionHandler(!response.canShowMIMEType || disposition.lowercased().hasPrefix("attachment") ? .download : .allow)
    }

    func webView(_: WKWebView, navigationAction _: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = downloads
    }

    func webView(_: WKWebView, navigationResponse _: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = downloads
    }

    /// A link that opens a new window: Pi's own in this one, others in their app.
    func webView(_ web: WKWebView, createWebViewWith _: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures _: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if url.host == Store.address?.host { web.load(action.request) } else { UIApplication.shared.open(url) }
        }
        return nil
    }

    func webView(_: WKWebView, didFinish _: WKNavigation!) { keepSignIn() }

    /// A new page holds no microphone of the last one.
    func webView(_: WKWebView, didCommit _: WKNavigation!) { microphone.stop() }

    func webView(_: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError error: Error) {
        let error = error as NSError
        // Cancelled, or a load that became a download.
        if error.code == NSURLErrorCancelled || (error.domain == "WebKitErrorDomain" && error.code == 102) { return }
        askAddress("Couldn't open it: \(error.localizedDescription)")
    }

    /// iOS ends the page's process when it needs the memory, which leaves a blank page.
    func webViewWebContentProcessDidTerminate(_ web: WKWebView) {
        microphone.stop()
        web.reload()
    }

    // MARK: The page's asks

    func webView(_: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame _: WKFrameInfo, type _: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host == Store.address?.host ? .grant : .prompt)
    }

    func webView(_: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame _: WKFrameInfo, completionHandler done: @escaping () -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in done() })
        present(alert, animated: true)
    }

    func webView(_: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame _: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in done(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in done(true) })
        present(alert, animated: true)
    }

    func webView(_: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame _: WKFrameInfo, completionHandler done: @escaping (String?) -> Void) {
        let alert = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        alert.addTextField { $0.text = defaultText }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in done(nil) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in done(alert.textFields?.first?.text) })
        present(alert, animated: true)
    }

    // MARK: Messages from the page

    /// The page took what was shared.
    func userContentController(_: WKUserContentController, didReceive _: WKScriptMessage) {
        shared = nil
        scripts()
    }

    func userContentController(_: WKUserContentController, didReceive message: WKScriptMessage, replyHandler reply: @escaping (Any?, String?) -> Void) {
        listen(message.body as? [String: Any], reply)
    }

    /// Opens the microphone for the page (`{ rate }`), or closes it (`null`). iOS shows that it is on by itself.
    private func listen(_ ask: [String: Any]?, _ reply: @escaping (Any?, String?) -> Void) {
        guard let ask, let rate = ask["rate"] as? Double else {
            microphone.stop()
            return reply(true, nil)
        }
        AVAudioApplication.requestRecordPermission { allowed in
            DispatchQueue.main.async { reply(allowed && self.microphone.start(rate: rate), nil) }
        }
    }

    // The page's bridge: `PiRoamApp.shared()` as in Android's app, the bars' sizes, and the microphone. No `clip` or `paste`:
    // iOS asks before every read of what another app copied, so Studio leaves pasting to the page, as in Safari.
    private static let bridge = """
    (() => {
      if (window.PiRoamApp) return
      let shared = SHARED
      const post = (name, body) => webkit.messageHandlers[name].postMessage(body)
      window.PiRoamApp = {
        shared() { const s = shared; shared = null; if (s) post("took", ""); return s || "" },
      }
      const insets = (all) => {
        const s = document.documentElement.style
        for (const side of all.split(";").filter(Boolean)) {
          const [name, value] = side.split(":")
          s.setProperty("--safe-area-inset-" + name, value)
          // Pi's header moves down by the titlebar area's top, as in its other apps.
          if (name === "top") s.setProperty("--titlebar-area-y", value)
        }
      }
      // No autocorrect in Pi's fields: iOS then leaves out its row of suggested words over the keyboard.
      const FIELDS = 'textarea,input:not([type]),input[type=text],input[type=search],[contenteditable]:not([contenteditable=false])'
      const plain = (target) => {
        const field = target instanceof Element && target.closest(FIELDS)
        if (!field || field.getAttribute("autocorrect") === "off") return
        field.setAttribute("autocorrect", "off")
        field.setAttribute("autocomplete", "off")
        field.setAttribute("spellcheck", "false")
      }
      // Before the field takes the focus, as the keyboard is made then.
      for (const kind of ["touchstart", "mousedown", "focusin"]) addEventListener(kind, (event) => plain(event.target), true)
      window.__piRoam = {
        share(json) { shared = json; dispatchEvent(new Event("piroamshare")) },
        insets,
      }
      if (document.documentElement) insets(INSETS)
      else document.addEventListener("readystatechange", () => insets(INSETS), { once: true })

      // The microphone comes from the app (`Microphone`), which iOS lets keep recording while the phone is locked.
      const md = navigator.mediaDevices
      if (!md) return
      const get = md.getUserMedia.bind(md)
      const ears = new Set()
      window.__piRoam.heard = (sound) => {
        const bytes = atob(sound), samples = new Float32Array(bytes.length >> 1)
        for (let i = 0; i < samples.length; i++) {
          const value = bytes.charCodeAt(2 * i) | (bytes.charCodeAt(2 * i + 1) << 8)
          samples[i] = (value >= 32768 ? value - 65536 : value) / 32768
        }
        for (const ear of ears) ear.push(samples)
      }
      md.getUserMedia = async (constraints) => {
        if (!constraints || !constraints.audio || constraints.video) return get(constraints)
        const context = new AudioContext()
        context.resume()
        if (!(await post("microphone", { rate: context.sampleRate }))) {
          context.close()
          throw new DOMException("The microphone isn't allowed", "NotAllowedError")
        }
        // iOS may hold the context back (no tap, or the microphone starting interrupted it): it is started again.
        const wake = () => { if (context.state !== "running" && context.state !== "closed") context.resume().catch(() => {}) }
        context.onstatechange = wake
        wake()
        const chunks = []
        let offset = 0
        // Half a second at most waits, so a page that was held back doesn't hear the past.
        const ear = { push: (samples) => { chunks.push(samples); while (chunks.length > 12) chunks.shift() } }
        ears.add(ear)
        const node = context.createScriptProcessor(1024, 1, 1)
        node.onaudioprocess = (event) => {
          const out = event.outputBuffer.getChannelData(0)
          let at = 0
          while (at < out.length && chunks.length) {
            const chunk = chunks[0], take = Math.min(out.length - at, chunk.length - offset)
            out.set(chunk.subarray(offset, offset + take), at)
            at += take
            offset += take
            if (offset >= chunk.length) { chunks.shift(); offset = 0 }
          }
          out.fill(0, at)
        }
        const sink = context.createMediaStreamDestination()
        node.connect(sink)
        const track = sink.stream.getAudioTracks()[0]
        const end = () => {
          if (!ears.delete(ear)) return
          context.close()
          if (ears.size === 0) post("microphone", null)
        }
        const stop = track.stop.bind(track)
        track.stop = () => { stop(); end() }
        track.addEventListener("ended", end)
        track.applyConstraints = async () => {}
        track.getSettings = () => ({ deviceId: "piroam", echoCancellation: false, sampleRate: context.sampleRate, channelCount: 1 })
        return sink.stream
      }
    })()
    """
}
