import Foundation

/// What the app and its share extension both know, kept in their app group: Pi's address, the page's sign-in, and what was
/// shared and is yet to reach the page.
enum Store {
    static let group = "group.com.tungdu.pi"
    private static let defaults = UserDefaults(suiteName: group) ?? .standard

    /// Only the origin: a whole link may be a sign-in link, which is used up once opened.
    static var address: URL? {
        get { defaults.string(forKey: "address").flatMap(origin) }
        set { defaults.set(newValue.flatMap { origin($0.absoluteString) }?.absoluteString, forKey: "address") }
    }

    /// The page's sign-in (Pi keeps it in `localStorage`, no cookie), for the share extension to send with.
    static var token: String? {
        get { defaults.string(forKey: "token").flatMap { $0.isEmpty ? nil : $0 } }
        set { defaults.set(newValue, forKey: "token") }
    }

    /// What was shared, as `PiRoamApp.shared()` gives it: `{ text, files: [{ name, mime, data }] }`, data in base64.
    static var shared: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("shared.json")
    }

    /// The first link in some text, or the text itself made into one ("kitchen.tungdu.com").
    static func link(in text: String) -> URL? {
        let found = text.range(of: #"https?://\S+"#, options: .regularExpression).map { String(text[$0]) }
        var link = found ?? text.trimmingCharacters(in: .whitespacesAndNewlines)
        if link.isEmpty || link.contains(" ") { return nil }
        if !link.contains("://") { link = "https://" + link }
        return URL(string: link).flatMap { $0.host == nil ? nil : $0 }
    }

    static func origin(_ text: String) -> URL? {
        guard let url = link(in: text), let scheme = url.scheme, let host = url.host else { return nil }
        return URL(string: "\(scheme)://\(host)\(url.port.map { ":\($0)" } ?? "")")
    }
}
