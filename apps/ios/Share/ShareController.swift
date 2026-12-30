import Social
import UIKit
import UniformTypeIdentifiers

/// What is shared from another app, as a sheet over it: the text, with room for a line of your own, and Send sends it to
/// Alfred (Assistants' share route) while you stay where you were. Pictures and files, and a link to Pi itself, go on to the
/// app, where Alfred's popup takes them.
final class ShareController: SLComposeServiceViewController {
    private var link: URL?
    /// A link to Pi itself shared alone, such as a sign-in link: the app opens it.
    private var piLink: URL?
    private var files: [[String: String]] = []
    private var ready = false
    private var sending = false

    override func viewDidLoad() {
        super.viewDidLoad()
        title = "Alfred"
        navigationController?.navigationBar.topItem?.rightBarButtonItem?.title = "Send"
        placeholder = "Message"
        Task { await gather() }
    }

    override func isContentValid() -> Bool { ready && !sending && !message.isEmpty }

    override func configurationItems() -> [Any]! {
        let open = SLComposeSheetConfigurationItem()!
        open.title = "Open in Pi Roam"
        open.tapHandler = { [weak self] in self?.toApp() }
        return [open]
    }

    /// What the other app gave: its text, a link, and files.
    private func gather() async {
        let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? []).flatMap { $0.attachments ?? [] }
        var text: [String] = []
        for provider in providers {
            if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier),
               let url = try? await provider.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL, !url.isFileURL {
                link = url
            } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier),
                      let words = try? await provider.loadItem(forTypeIdentifier: UTType.plainText.identifier) as? String {
                text.append(words)
            } else if let file = await file(provider) {
                files.append(file)
            }
        }
        await MainActor.run {
            let words = text.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            if link == nil, let only = Store.link(in: words), only.absoluteString == words { link = only }
            if !words.isEmpty, textView.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { textView.text = words }
            let home = Store.address?.host
            let alone = textView.text.trimmingCharacters(in: .whitespacesAndNewlines) == link?.absoluteString || words.isEmpty
            if alone, let link, home == nil || link.host == home { piLink = link }
            // No Pi yet, files, or a link to Pi itself: the app opens them.
            if home == nil || !files.isEmpty || piLink != nil { return toApp() }
            ready = true
            validateContent()
        }
    }

    private func file(_ provider: NSItemProvider) async -> [String: String]? {
        guard let type = provider.registeredTypeIdentifiers.compactMap(UTType.init).first(where: { $0.conforms(to: .data) || $0.conforms(to: .image) || $0.conforms(to: .movie) })
        else { return nil }
        let suggested = provider.suggestedName
        return await withCheckedContinuation { done in
            _ = provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { url, _ in
                guard let url, let data = try? Data(contentsOf: url) else { return done.resume(returning: nil) }
                let mime = UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? type.preferredMIMEType ?? "application/octet-stream"
                let name = suggested.map { $0 + ((($0 as NSString).pathExtension.isEmpty && !url.pathExtension.isEmpty) ? ".\(url.pathExtension)" : "") } ?? url.lastPathComponent
                done.resume(returning: ["name": name, "mime": mime, "data": data.base64EncodedString()])
            }
        }
    }

    /// The text as written, with the link under it when the text doesn't have it.
    private var message: String {
        let words = contentText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let link = link?.absoluteString, !words.contains(link) else { return words }
        return [words, link].filter { !$0.isEmpty }.joined(separator: "\n")
    }

    override func didSelectPost() {
        // The sheet stays until it is sent, so a failure can be tried again.
    }

    override func presentationAnimationDidFinish() {
        super.presentationAnimationDidFinish()
        // SLComposeServiceViewController closes itself on Post; Send is ours instead.
        let send = UIBarButtonItem(title: "Send", style: .done, target: self, action: #selector(send))
        navigationController?.navigationBar.topItem?.rightBarButtonItem = send
    }

    @objc private func send() {
        guard isContentValid(), let origin = Store.address else { return }
        sending = true
        validateContent()
        var request = URLRequest(url: origin.appendingPathComponent("x/tung.assistants/share"), timeoutInterval: 30)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(origin.absoluteString, forHTTPHeaderField: "Origin")
        if let token = Store.token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["text": message])
        URLSession.shared.dataTask(with: request) { _, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            DispatchQueue.main.async {
                self.sending = false
                self.validateContent()
                switch status {
                case 200: self.extensionContext?.completeRequest(returningItems: nil)
                // Signed out here: the app opens with it once, and keeps its sign-in for the next share.
                case 401, 403: self.toApp()
                default:
                    let alert = UIAlertController(title: "Couldn't send it", message: "Try again.", preferredStyle: .alert)
                    alert.addAction(UIAlertAction(title: "OK", style: .default))
                    self.present(alert, animated: true)
                }
            }
        }.resume()
    }

    /// Opens the app with what was shared, where Alfred's popup takes it (or a link to Pi opens). When iOS won't open it from
    /// here, the app takes it the next time it is opened.
    private func toApp() {
        let target: URL?
        if files.isEmpty, let link = piLink {
            var open = URLComponents(string: "piroam://open")!
            open.queryItems = [URLQueryItem(name: "url", value: link.absoluteString)]
            target = open.url
        } else {
            let payload: [String: Any] = ["text": message, "files": files]
            if let file = Store.shared, let data = try? JSONSerialization.data(withJSONObject: payload) { try? data.write(to: file) }
            target = URL(string: "piroam://share")
        }
        if let target { openApp(target) }
        extensionContext?.completeRequest(returningItems: nil)
    }

    private func openApp(_ url: URL) {
        var responder: UIResponder? = self
        while let next = responder {
            if let app = next as? UIApplication { return app.open(url) }
            responder = next.next
        }
    }
}
