import UIKit
import UniformTypeIdentifiers

/// What is shared from another app, as a sheet over it: a card with what was shared, a line of your own, and
/// Send sends both to Alfred (Assistants' share route) while you stay where you were. **Add to Scratch** puts the text, or the
/// pictures and files, in Scratch's list on Pi instead (`packages/scratch`). A link to Pi itself goes on to the app; so does
/// everything with the open button, where Alfred's popup takes it.
final class ShareController: UIViewController, UITextViewDelegate {
    private var link: URL?
    /// A link to Pi itself shared alone, such as a sign-in link: the app opens it.
    private var piLink: URL?
    private var files: [[String: String]] = []
    private var pictures: [UIImage] = []
    /// The words that were shared, with the link under them when they don't have it.
    private var shared = ""
    private var ready = false
    private var sending = false { didSet { update() } }

    private let card = UIStackView()
    private let field = UITextView()
    private let placeholder = UILabel()
    private let send = UIButton(type: .system)
    private let scratch = UIButton(type: .system)
    private var fieldHeight: NSLayoutConstraint!

    override func viewDidLoad() {
        super.viewDidLoad()
        build()
        Task { await gather() }
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        field.becomeFirstResponder()
    }

    override func traitCollectionDidChange(_ previous: UITraitCollection?) {
        super.traitCollectionDidChange(previous)
        // Layers don't follow light and dark by themselves.
        for each in [card, field.superview] { each?.layer.borderColor = Look.hair.cgColor }
    }

    // MARK: The sheet

    /// Studio's look (`packages/studio/tokens.module.css`, `docs/look.md`): the grey ground with white panes on it, ink and
    /// second ink, one hairline for an edge, thin quiet icons, and Send the one ink button. Close, the name and open stand in the
    /// bar; what was shared is a pane under it; Add to Scratch and the message box sit over the keyboard.
    private func build() {
        view.backgroundColor = Look.ground
        let head = UIStackView(arrangedSubviews: [
            icon("xmark", action: #selector(cancel), label: "Close"),
            title("Alfred"),
            icon("arrow.up.forward.app", action: #selector(openInApp), label: "Open in Pi Roam"),
        ])
        head.alignment = .center

        card.axis = .horizontal
        card.alignment = .top
        card.spacing = 12
        card.isLayoutMarginsRelativeArrangement = true
        card.directionalLayoutMargins = .init(top: 12, leading: 12, bottom: 12, trailing: 12)
        card.backgroundColor = Look.pane
        card.layer.cornerRadius = 14
        card.layer.borderWidth = 1
        card.layer.borderColor = Look.hair.cgColor
        card.isHidden = true

        // A quiet button: second fill, a word and its thin icon, 8 corner, 36 high.
        var pill = UIButton.Configuration.filled()
        pill.attributedTitle = AttributedString("Add to Scratch", attributes: .init([.font: UIFont.systemFont(ofSize: 14, weight: .medium)]))
        pill.image = UIImage(systemName: "tray.and.arrow.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .light))
        pill.imagePadding = 6
        pill.background.cornerRadius = 8
        pill.cornerStyle = .fixed
        pill.baseBackgroundColor = Look.fill
        pill.baseForegroundColor = Look.ink
        pill.contentInsets = .init(top: 9, leading: 12, bottom: 9, trailing: 12)
        scratch.configuration = pill
        scratch.addTarget(self, action: #selector(toScratch), for: .touchUpInside)

        // The field a person writes in: a pane with a 20 corner, as Pi's message box under Studio.
        let box = UIView()
        box.backgroundColor = Look.pane
        box.layer.cornerRadius = 20
        box.layer.borderWidth = 1
        box.layer.borderColor = Look.hair.cgColor
        field.delegate = self
        field.font = .systemFont(ofSize: 16)
        field.textColor = Look.ink
        field.tintColor = Look.blue
        field.backgroundColor = .clear
        field.textContainerInset = .init(top: 12, left: 0, bottom: 12, right: 0)
        field.isScrollEnabled = false
        placeholder.text = "Message"
        placeholder.font = field.font
        placeholder.textColor = Look.second
        send.setImage(UIImage(systemName: "arrow.up", withConfiguration: UIImage.SymbolConfiguration(pointSize: 16, weight: .semibold)), for: .normal)
        send.tintColor = Look.onInk
        send.backgroundColor = Look.ink
        send.layer.cornerRadius = 18
        send.accessibilityLabel = "Send"
        send.addTarget(self, action: #selector(sendToAlfred), for: .touchUpInside)
        for each in [field, placeholder, send] {
            box.addSubview(each)
            each.translatesAutoresizingMaskIntoConstraints = false
        }
        fieldHeight = field.heightAnchor.constraint(equalToConstant: 48)

        let top = UIStackView(arrangedSubviews: [head, card])
        top.axis = .vertical
        top.spacing = 8
        let foot = UIStackView(arrangedSubviews: [scratch, box])
        foot.axis = .vertical
        foot.alignment = .leading
        foot.spacing = 8
        for each in [top, foot] {
            view.addSubview(each)
            each.translatesAutoresizingMaskIntoConstraints = false
        }

        NSLayoutConstraint.activate([
            top.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
            top.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 12),
            top.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -12),
            foot.topAnchor.constraint(greaterThanOrEqualTo: top.bottomAnchor, constant: 16),
            foot.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 12),
            foot.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -12),
            foot.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor, constant: -8),
            box.widthAnchor.constraint(equalTo: foot.widthAnchor),
            field.topAnchor.constraint(equalTo: box.topAnchor),
            field.bottomAnchor.constraint(equalTo: box.bottomAnchor),
            field.leadingAnchor.constraint(equalTo: box.leadingAnchor, constant: 12),
            field.trailingAnchor.constraint(equalTo: send.leadingAnchor, constant: -8),
            fieldHeight,
            placeholder.leadingAnchor.constraint(equalTo: field.leadingAnchor, constant: 5),
            placeholder.centerYAnchor.constraint(equalTo: box.topAnchor, constant: 24),
            send.widthAnchor.constraint(equalToConstant: 36),
            send.heightAnchor.constraint(equalToConstant: 36),
            send.trailingAnchor.constraint(equalTo: box.trailingAnchor, constant: -6),
            send.bottomAnchor.constraint(equalTo: box.bottomAnchor, constant: -6),
        ])
        update()
    }

    /// A bar icon: thin, in second ink, no background, 44 to press.
    private func icon(_ symbol: String, action: Selector, label: String) -> UIButton {
        let button = UIButton(type: .system)
        button.setImage(UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 18, weight: .light)), for: .normal)
        button.tintColor = Look.second
        button.accessibilityLabel = label
        button.addTarget(self, action: action, for: .touchUpInside)
        button.widthAnchor.constraint(equalToConstant: 44).isActive = true
        button.heightAnchor.constraint(equalToConstant: 44).isActive = true
        return button
    }

    /// A page's name in the bar: 16, 600.
    private func title(_ text: String) -> UILabel {
        let label = UILabel()
        label.text = text
        label.font = .systemFont(ofSize: 16, weight: .semibold)
        label.textColor = Look.ink
        label.textAlignment = .center
        return label
    }

    /// What was shared, as Android's sheet shows it: a mark, a name and a few lines, or the pictures.
    private func fillCard() {
        card.arrangedSubviews.forEach { $0.removeFromSuperview() }
        let words = UIStackView()
        words.axis = .vertical
        words.spacing = 2
        let heading = UILabel()
        heading.font = .systemFont(ofSize: 14, weight: .medium)
        heading.textColor = Look.ink
        let lines = UILabel()
        lines.font = .systemFont(ofSize: 14)
        lines.textColor = Look.second
        lines.numberOfLines = 3
        if !files.isEmpty {
            for picture in pictures.prefix(3) {
                let image = UIImageView(image: picture)
                image.contentMode = .scaleAspectFill
                image.clipsToBounds = true
                image.layer.cornerRadius = 8
                image.widthAnchor.constraint(equalToConstant: 44).isActive = true
                image.heightAnchor.constraint(equalToConstant: 44).isActive = true
                card.addArrangedSubview(image)
            }
            if pictures.isEmpty { card.addArrangedSubview(mark("doc")) }
            let allPictures = pictures.count == files.count
            heading.text = files.count == 1 ? files[0]["name"] : "\(files.count) \(allPictures ? "pictures" : "files")"
            lines.text = shared.isEmpty ? nil : shared
        } else {
            card.addArrangedSubview(mark(link == nil ? "text.quote" : "link"))
            heading.text = link?.host?.replacingOccurrences(of: "www.", with: "")
            lines.text = shared
        }
        heading.isHidden = heading.text == nil
        lines.isHidden = lines.text?.isEmpty ?? true
        words.addArrangedSubview(heading)
        words.addArrangedSubview(lines)
        card.addArrangedSubview(words)
        card.alignment = pictures.isEmpty ? .top : .center
        card.isHidden = files.isEmpty && shared.isEmpty
    }

    private func mark(_ symbol: String) -> UIImageView {
        let image = UIImageView(image: UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 16, weight: .light)))
        image.tintColor = Look.second
        image.contentMode = .center
        image.widthAnchor.constraint(equalToConstant: 20).isActive = true
        image.heightAnchor.constraint(equalToConstant: 20).isActive = true
        return image
    }

    func textViewDidChange(_: UITextView) { update() }

    private func update() {
        guard isViewLoaded else { return }
        placeholder.isHidden = !field.text.isEmpty
        // Grows with what is written, up to five lines or so, then scrolls.
        let height = field.sizeThatFits(CGSize(width: field.bounds.width, height: .greatestFiniteMagnitude)).height
        fieldHeight.constant = min(max(height, 48), 140)
        field.isScrollEnabled = height > 140
        let can = ready && !sending
        send.isEnabled = can && !message.isEmpty
        send.alpha = send.isEnabled ? 1 : 0.3
        scratch.isEnabled = can && (!files.isEmpty || !message.isEmpty)
    }

    // MARK: What was shared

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
            let home = Store.address?.host
            if files.isEmpty, words.isEmpty || words == link?.absoluteString, let link, home == nil || link.host == home { piLink = link }
            // No Pi yet, or a link to Pi itself: the app opens them.
            if home == nil || piLink != nil { return toApp() }
            if let link = link?.absoluteString, !words.contains(link) { shared = [words, link].filter { !$0.isEmpty }.joined(separator: "\n") }
            else { shared = words }
            pictures = files.compactMap { $0["mime"]?.hasPrefix("image/") == true ? $0["data"].flatMap { Data(base64Encoded: $0) }.flatMap(UIImage.init) : nil }
            fillCard()
            ready = true
            update()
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

    /// Your line, then what was shared.
    private var message: String {
        let line = field.text.trimmingCharacters(in: .whitespacesAndNewlines)
        return [line, shared].filter { !$0.isEmpty }.joined(separator: "\n\n")
    }

    // MARK: Where it goes

    @objc private func sendToAlfred() {
        guard ready, !sending, !message.isEmpty, let origin = Store.address else { return }
        if !files.isEmpty { return toApp() }
        sending = true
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
                switch status {
                case 200: self.done()
                // Signed out here: the app opens with it once, and keeps its sign-in for the next share.
                case 401, 403: self.toApp()
                default: self.failed("Couldn't send it")
                }
            }
        }.resume()
    }

    /// Puts what was shared in Scratch: each file by its file route, else the text by its add route, signed in as the page is.
    @objc private func toScratch() {
        guard ready, !sending, let origin = Store.address else { return }
        var requests: [URLRequest] = []
        for file in files {
            var query = URLComponents()
            query.queryItems = [URLQueryItem(name: "name", value: file["name"]), URLQueryItem(name: "from", value: "iPhone")]
            let body = file["data"].flatMap { Data(base64Encoded: $0) }
            requests.append(scratchRequest(origin, "x/tung.scratch/file", query: query.percentEncodedQuery,
                                           type: file["mime"] ?? "application/octet-stream", body: body))
        }
        if files.isEmpty, !message.isEmpty {
            let body = try? JSONSerialization.data(withJSONObject: ["text": message, "from": "iPhone"])
            requests.append(scratchRequest(origin, "x/tung.scratch/add", type: "application/json", body: body))
        }
        guard !requests.isEmpty else { return }
        sending = true
        Task { @MainActor in
            var statuses: [Int] = []
            for request in requests {
                statuses.append(((try? await URLSession.shared.data(for: request))?.1 as? HTTPURLResponse)?.statusCode ?? 0)
            }
            sending = false
            if statuses.allSatisfy({ $0 == 200 }) { done() }
            // Signed out here: the app opens once, and keeps its sign-in for the next share.
            else if statuses.contains(where: { $0 == 401 || $0 == 403 }) { toApp() }
            else { failed("Couldn't add it to Scratch") }
        }
    }

    private func scratchRequest(_ origin: URL, _ path: String, query: String? = nil, type: String, body: Data?) -> URLRequest {
        var url = URLComponents(url: origin.appendingPathComponent(path), resolvingAgainstBaseURL: false)!
        url.percentEncodedQuery = query
        var request = URLRequest(url: url.url!, timeoutInterval: 120)
        request.httpMethod = "POST"
        request.setValue(type, forHTTPHeaderField: "Content-Type")
        request.setValue(origin.absoluteString, forHTTPHeaderField: "Origin")
        if let token = Store.token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        request.httpBody = body
        return request
    }

    private func failed(_ title: String) {
        let alert = UIAlertController(title: title, message: "Try again.", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }

    @objc private func openInApp() { toApp() }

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
        done()
    }

    private func openApp(_ url: URL) {
        var responder: UIResponder? = self
        while let next = responder {
            if let app = next as? UIApplication { return app.open(url) }
            responder = next.next
        }
    }

    @objc private func cancel() {
        extensionContext?.cancelRequest(withError: NSError(domain: NSCocoaErrorDomain, code: NSUserCancelledError))
    }

    private func done() { extensionContext?.completeRequest(returningItems: nil) }
}

/// Studio's colours, light and dark, from `packages/studio/tokens.module.css`. A native sheet can't read the page's tokens.
private enum Look {
    static let ground = pair(0xf1f1ef, 0x0b0b0c)
    static let pane = pair(0xffffff, 0x151517)
    static let fill = pair(0xeaeae7, 0x242428)
    static let ink = pair(0x161615, 0xf3f3f1)
    static let onInk = pair(0xffffff, 0x161615)
    static let second = pair(0x595955, 0xa1a19d)
    static let blue = pair(0x3a7bf0, 0x6b9dff)
    static let hair = UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 1, alpha: 0.075) : UIColor(red: 22 / 255, green: 22 / 255, blue: 20 / 255, alpha: 0.07) }

    private static func pair(_ light: Int, _ dark: Int) -> UIColor {
        UIColor { rgb($0.userInterfaceStyle == .dark ? dark : light) }
    }

    private static func rgb(_ hex: Int) -> UIColor {
        UIColor(red: CGFloat(hex >> 16 & 0xff) / 255, green: CGFloat(hex >> 8 & 0xff) / 255, blue: CGFloat(hex & 0xff) / 255, alpha: 1)
    }
}
