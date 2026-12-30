import UIKit

@main
final class App: UIResponder, UIApplicationDelegate {}

/// The one window, with Pi in it. Links (`piroam://`) and the icon's long-press actions go to the page.
final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let page = Page()

    func scene(_ scene: UIScene, willConnectTo _: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = page
        window.makeKeyAndVisible()
        self.window = window
        options.urlContexts.first.map { page.handle($0.url) }
        options.shortcutItem.map { page.shortcut($0.type) }
    }

    func scene(_: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
        contexts.first.map { page.handle($0.url) }
    }

    func windowScene(_: UIWindowScene, performActionFor item: UIApplicationShortcutItem, completionHandler done: @escaping (Bool) -> Void) {
        page.shortcut(item.type)
        done(true)
    }

    func sceneDidBecomeActive(_: UIScene) { page.becameActive() }

    func sceneWillResignActive(_: UIScene) { page.keepSignIn() }
}
