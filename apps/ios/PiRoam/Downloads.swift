import QuickLook
import UIKit
import UniformTypeIdentifiers
import UserNotifications
import WebKit

/// Saves the page's downloads where Files shows them (On My iPhone > Pi Roam), opens each once saved, and offers it in a
/// notification that opens it, or shows it in Files.
final class Downloads: NSObject, WKDownloadDelegate, QLPreviewControllerDataSource, UNUserNotificationCenterDelegate {
    private weak var page: UIViewController?
    private var saving: [WKDownload: URL] = [:]
    private var showing: URL?

    init(page: UIViewController) {
        self.page = page
        super.init()
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        center.setNotificationCategories([UNNotificationCategory(identifier: "download", actions: [
            UNNotificationAction(identifier: "open", title: "Open", options: .foreground),
            UNNotificationAction(identifier: "files", title: "Show in Files", options: .foreground),
        ], intentIdentifiers: [])])
    }

    private var folder: URL { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0] }

    /// A free place for the file by its name: a second copy is numbered before its extension ("a (2).pdf"), and a name
    /// without one gets its type's, so it opens in the right app.
    func place(_ suggested: String, type: String?) -> URL {
        var name = suggested.replacingOccurrences(of: "/", with: "-").trimmingCharacters(in: .whitespaces)
        if name.isEmpty { name = "download" }
        if (name as NSString).pathExtension.isEmpty, let type, let ext = UTType(mimeType: type)?.preferredFilenameExtension {
            name += ".\(ext)"
        }
        let base = (name as NSString).deletingPathExtension, ext = (name as NSString).pathExtension
        var url = folder.appendingPathComponent(name)
        var copy = 2
        while FileManager.default.fileExists(atPath: url.path) {
            url = folder.appendingPathComponent(ext.isEmpty ? "\(base) (\(copy))" : "\(base) (\(copy)).\(ext)")
            copy += 1
        }
        return url
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let url = place(suggestedFilename, type: response.mimeType == "application/octet-stream" ? nil : response.mimeType)
        saving[download] = url
        completionHandler(url)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = saving.removeValue(forKey: download) else { return }
        show(url)
        offer(url)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData _: Data?) {
        let name = saving.removeValue(forKey: download)?.lastPathComponent ?? "the file"
        let alert = UIAlertController(title: "Couldn't save \(name)", message: error.localizedDescription, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        page?.present(alert, animated: true)
    }

    // MARK: Opening

    private func show(_ url: URL) {
        guard let page else { return }
        page.presentedViewController?.dismiss(animated: false)
        showing = url
        let preview = QLPreviewController()
        preview.dataSource = self
        page.present(preview, animated: true)
    }

    func numberOfPreviewItems(in _: QLPreviewController) -> Int { showing == nil ? 0 : 1 }

    func previewController(_: QLPreviewController, previewItemAt _: Int) -> QLPreviewItem { (showing ?? folder) as NSURL }

    // MARK: The notification

    private func offer(_ url: URL) {
        let center = UNUserNotificationCenter.current()
        center.requestAuthorization(options: [.alert, .sound]) { allowed, _ in
            guard allowed else { return }
            let content = UNMutableNotificationContent()
            content.title = url.lastPathComponent
            content.body = "Downloaded"
            content.categoryIdentifier = "download"
            content.userInfo = ["file": url.lastPathComponent]
            center.add(UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil))
        }
    }

    /// While the app is open the file is already showing, so the notification only waits in the list.
    func userNotificationCenter(_: UNUserNotificationCenter, willPresent _: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.list])
    }

    func userNotificationCenter(_: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
        defer { done() }
        guard let name = response.notification.request.content.userInfo["file"] as? String else { return }
        let url = folder.appendingPathComponent(name)
        guard FileManager.default.fileExists(atPath: url.path) else { return }
        if response.actionIdentifier == "files", let files = URL(string: "shareddocuments://" + (url.path.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? url.path)) {
            UIApplication.shared.open(files)
        } else {
            show(url)
        }
    }
}
