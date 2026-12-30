// Mundum for Mac: a native window around the same web page, with access to the files a person opens.
import AppKit
import UniformTypeIdentifiers
import WebKit

let textTypes: Set<String> = ["md", "markdown", "mdown", "mdx", "txt"]
let imageTypes: Set<String> = ["png", "jpg", "jpeg", "gif", "webp", "svg", "heic", "avif", "bmp", "tiff"]
let skipped: Set<String> = ["node_modules", "Pods", "vendor"]

/// Interface text. English is the key.
let spanish = Locale.preferredLanguages.first?.hasPrefix("es") == true
func t(_ english: String, _ es: String) -> String { spanish ? es : english }

/// Serves the web files bundled inside the app.
final class Resources: NSObject, WKURLSchemeHandler {
    let root = Bundle.main.resourceURL!.appendingPathComponent("web").standardizedFileURL

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!
        let path = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        let file = root.appendingPathComponent(path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            return task.didFailWithError(URLError(.fileDoesNotExist))
        }
        let mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let isText = mime.hasPrefix("text/") || mime.contains("javascript")
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": isText ? mime + "; charset=utf-8" : mime, "Cache-Control": "no-store",
        ])!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

/// Dropped files open with their path, so they can be saved back to the original.
final class WebView: WKWebView {
    var onDrop: (([URL]) -> Void)?
    var lastPress: NSEvent?

    /// The bar holds buttons, so the page decides where a press moves the window.
    override var mouseDownCanMoveWindow: Bool { false }
    override func mouseDown(with e: NSEvent) {
        lastPress = e
        super.mouseDown(with: e)
    }

    private func files(_ info: NSDraggingInfo) -> [URL] {
        info.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
    }
    override func draggingEntered(_ info: NSDraggingInfo) -> NSDragOperation {
        files(info).isEmpty ? super.draggingEntered(info) : .copy
    }
    override func draggingUpdated(_ info: NSDraggingInfo) -> NSDragOperation {
        files(info).isEmpty ? super.draggingUpdated(info) : .copy
    }
    override func performDragOperation(_ info: NSDraggingInfo) -> Bool {
        let urls = files(info)
        if urls.isEmpty { return super.performDragOperation(info) }
        onDrop?(urls)
        return true
    }
}

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    var window: NSWindow!
    var web: WebView!
    var ready = false
    var pending: [URL] = []
    var allowed: Set<String> = []
    var folder: URL?
    var images: [String: URL] = [:]
    var unsaved = 0

    // MARK: Launch

    func applicationDidFinishLaunching(_ n: Notification) {
        NSWindow.allowsAutomaticWindowTabbing = false
        NSApp.mainMenu = menuBar()
        UserDefaults.standard.register(defaults: ["WebContinuousSpellCheckingEnabled": true])
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(Resources(), forURLScheme: "mundum")
        // Lets the page use the system's Liquid Glass. It is not public API, so without it style.css draws its own glass.
        if config.preferences.responds(to: Selector(("_setUseSystemAppearance:"))) { config.preferences.setValue(true, forKey: "useSystemAppearance") }
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "mac")
        web = WebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.onDrop = { [weak self] in self?.open($0) }
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 840),
                           styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        window.title = "Mundum"
        // The page fills the window. The empty toolbar gives the window buttons room inside the sidebar.
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.titlebarSeparatorStyle = .none
        window.toolbar = NSToolbar(identifier: "main")
        window.toolbar?.allowsUserCustomization = false
        window.toolbarStyle = .unified
        window.contentView = web
        window.contentMinSize = NSSize(width: 420, height: 380)
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.center()
        window.setFrameAutosaveName("main")
        window.makeKeyAndOrderFront(nil)
        web.load(URLRequest(url: URL(string: "mundum://app/")!))
        #if E2E
        pending = CommandLine.arguments.dropFirst().map { URL(fileURLWithPath: $0) }
        #else
        NSApp.activate(ignoringOtherApps: true)
        #endif
    }

    func application(_ app: NSApplication, open urls: [URL]) { open(urls) }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }
    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
    func windowShouldClose(_ v: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }

    // Full screen has no window buttons, so it needs no toolbar and the page takes back their room.
    func windowWillEnterFullScreen(_ n: Notification) { window.toolbar?.isVisible = false; fullScreen(true) }
    func windowWillExitFullScreen(_ n: Notification) { window.toolbar?.isVisible = true; fullScreen(false) }
    func windowDidFailToEnterFullScreen(_ w: NSWindow) { window.toolbar?.isVisible = true; fullScreen(false) }
    func fullScreen(_ on: Bool) { js("Mundum.fullScreen(data)", on) }

    /// Double click on the bar does what the person chose in System Settings.
    func doubleClickBar() {
        switch UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") {
        case "None": break
        case "Minimize": window.performMiniaturize(nil)
        default: window.performZoom(nil)
        }
    }

    /// Unsaved work is stored as drafts, so quitting only asks when that fails or takes too long.
    func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
        guard unsaved > 0 else { return .terminateNow }
        var answered = false
        func answer(_ kept: Bool) {
            if answered { return }
            answered = true
            app.reply(toApplicationShouldTerminate: kept || confirmLoss())
        }
        web.callAsyncJavaScript("return await Mundum.keepDrafts()", arguments: [:], in: nil, in: .page) { r in answer((try? r.get()) as? Bool == true) }
        let timeout = Timer(timeInterval: 3, repeats: false) { _ in answer(false) }
        RunLoop.main.add(timeout, forMode: .common)
        return .terminateLater
    }

    /// If the page crashes it loads again and recovers the drafts.
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) {
        ready = false
        w.load(URLRequest(url: URL(string: "mundum://app/")!))
    }

    func confirmLoss() -> Bool {
        let a = NSAlert()
        a.messageText = unsaved == 1 ? t("One document has unsaved changes", "Hay un documento con cambios sin guardar")
            : t("\(unsaved) documents have unsaved changes", "Hay \(unsaved) documentos con cambios sin guardar")
        a.informativeText = t("If you quit now, those changes are lost.", "Si sales ahora, esos cambios se pierden.")
        a.addButton(withTitle: t("Stay in Mundum", "Seguir en Mundum"))
        a.addButton(withTitle: t("Quit without saving", "Salir sin guardar")).hasDestructiveAction = true
        return a.runModal() == .alertSecondButtonReturn
    }

    // MARK: Files

    func open(_ urls: [URL]) {
        guard ready else { pending += urls; return }
        window.makeKeyAndOrderFront(nil)
        for d in urls where d.hasDirectoryPath { js("Mundum.openFolder(data)", list(d)) }
        let files = urls.filter { !$0.hasDirectoryPath }.map(allow)
        if !files.isEmpty { js("Mundum.open(data)", files) }
    }

    func allow(_ url: URL) -> String {
        let path = url.standardizedFileURL.path
        allowed.insert(path)
        return path
    }

    func inside(_ url: URL, _ base: URL) -> Bool {
        url.resolvingSymlinksInPath().path.hasPrefix(base.resolvingSymlinksInPath().path + "/")
    }

    /// The page can only reach files the person opened, or text files inside the folder they chose.
    func file(_ id: Any?) throws -> URL {
        guard let id = id as? String else { throw CocoaError(.fileReadInvalidFileName) }
        let url = URL(fileURLWithPath: id).standardizedFileURL
        if allowed.contains(url.path) { return url }
        if let folder, textTypes.contains(url.pathExtension.lowercased()), inside(url, folder) { return url }
        throw CocoaError(.fileReadNoPermission)
    }

    func modified(_ url: URL) throws -> Int {
        let date = try FileManager.default.attributesOfItem(atPath: url.resolvingSymlinksInPath().path)[.modificationDate] as? Date
        return Int((date ?? .distantPast).timeIntervalSince1970 * 1000)
    }

    /// Writes a copy first and then swaps it in, so an interrupted save never leaves half a file.
    func write(_ text: String, to url: URL) throws {
        let fm = FileManager.default, target = url.resolvingSymlinksInPath(), data = Data(text.utf8)
        guard fm.fileExists(atPath: target.path) else { return try data.write(to: target, options: .atomic) }
        let tmp = try fm.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: target, create: true)
        defer { try? fm.removeItem(at: tmp) }
        let copy = tmp.appendingPathComponent(target.lastPathComponent)
        try data.write(to: copy)
        _ = try fm.replaceItemAt(target, withItemAt: copy)
    }

    func list(_ url: URL) -> [String: Any] {
        folder = url.standardizedFileURL
        images = [:]
        var files: [[String: String]] = []
        let base = folder!.path + "/"
        let e = FileManager.default.enumerator(at: folder!, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles, .skipsPackageDescendants])
        while let f = e?.nextObject() as? URL, files.count < 20000 {
            if skipped.contains(f.lastPathComponent) { e?.skipDescendants(); continue }
            let ext = f.pathExtension.lowercased()
            if textTypes.contains(ext) {
                let r = f.standardizedFileURL.path
                files.append(["id": r, "path": r.hasPrefix(base) ? String(r.dropFirst(base.count)) : f.lastPathComponent])
            } else if imageTypes.contains(ext) { images[f.lastPathComponent.lowercased()] = f }
        }
        return ["name": folder!.lastPathComponent, "files": files]
    }

    /// An image used by a document: next to it, inside the open folder or, as in Obsidian, by its name.
    func image(_ src: String, in document: URL) -> [String: Any]? {
        let nearby = document.deletingLastPathComponent()
        var candidates = [nearby, folder].compactMap { $0 }.map { $0.appendingPathComponent(src).standardizedFileURL }
        if let i = images[(src as NSString).lastPathComponent.lowercased()] { candidates.append(i) }
        for f in candidates where imageTypes.contains(f.pathExtension.lowercased()) {
            guard inside(f, nearby) || folder.map({ inside(f, $0) }) == true, let d = try? Data(contentsOf: f) else { continue }
            return ["bytes": d.base64EncodedString(), "type": UTType(filenameExtension: f.pathExtension)?.preferredMIMEType ?? "image/png"]
        }
        return nil
    }

    // MARK: Bridge with the page

    func js(_ code: String, _ data: Any = NSNull()) {
        web.callAsyncJavaScript(code, arguments: ["data": data], in: nil, in: .page) { r in
            if case let .failure(e) = r { NSLog("Mundum: %@", String(describing: e)) }
        }
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler reply: @escaping (Any?, String?) -> Void) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == "mundum", let p = m.body as? [String: Any] else { return reply(nil, "Not allowed") }
        do {
            switch p["do"] as? String {
            case "start":
                ready = true
                let saved = UserDefaults.standard
                let previous = (saved.stringArray(forKey: "open") ?? []).filter { FileManager.default.fileExists(atPath: $0) }
                let received = pending.filter { !$0.hasDirectoryPath }.map(allow)
                let dir = pending.last { $0.hasDirectoryPath } ?? saved.string(forKey: "folder").map { URL(fileURLWithPath: $0, isDirectory: true) }
                pending = []
                allowed.formUnion(previous)
                var r: [String: Any] = ["fullScreen": window.styleMask.contains(.fullScreen), "previous": previous.filter { !received.contains($0) }, "received": received, "current": saved.string(forKey: "current") ?? ""]
                if let dir, FileManager.default.fileExists(atPath: dir.path) { r["folder"] = list(dir) }
                reply(r, nil)
                #if E2E
                e2e()
                #endif
            case "open":
                let panel = NSOpenPanel()
                panel.allowsMultipleSelection = true
                panel.allowedContentTypes = textTypes.compactMap { UTType(filenameExtension: $0) } + [.plainText, .image] + [UTType(filenameExtension: "docx")].compactMap { $0 }
                panel.beginSheetModal(for: window) { r in reply(r == .OK ? panel.urls.map(self.allow) : [], nil) }
            case "openFolder":
                let panel = NSOpenPanel()
                panel.canChooseDirectories = true
                panel.canChooseFiles = false
                panel.prompt = t("Open folder", "Abrir carpeta")
                panel.beginSheetModal(for: window) { r in
                    guard r == .OK, let u = panel.url else { return reply(nil, nil) }
                    UserDefaults.standard.set(u.path, forKey: "folder")
                    reply(self.list(u), nil)
                }
            case "closeFolder":
                folder = nil
                images = [:]
                UserDefaults.standard.removeObject(forKey: "folder")
                reply(nil, nil)
            case "read":
                let u = try file(p["id"])
                reply(["bytes": try Data(contentsOf: u).base64EncodedString(), "name": u.lastPathComponent, "modified": try modified(u)], nil)
            case "modified":
                reply(try modified(try file(p["id"])), nil)
            case "write":
                let u = try file(p["id"])
                try write(p["text"] as? String ?? "", to: u)
                reply(try modified(u), nil)
            case "saveAs":
                let panel = NSSavePanel()
                panel.nameFieldStringValue = p["name"] as? String ?? "Untitled.md"
                panel.allowedContentTypes = [UTType(filenameExtension: "md") ?? .plainText]
                panel.allowsOtherFileTypes = true
                panel.beginSheetModal(for: window) { r in reply(r == .OK ? panel.url.map(self.allow) : nil, nil) }
            case "export":
                guard let bytes = Data(base64Encoded: p["bytes"] as? String ?? "") else { return reply(nil, "Nothing to write") }
                let panel = NSSavePanel()
                panel.nameFieldStringValue = p["name"] as? String ?? "Untitled.docx"
                panel.allowedContentTypes = [UTType(filenameExtension: "docx") ?? .data]
                panel.beginSheetModal(for: window) { r in
                    guard r == .OK, let u = panel.url else { return reply(nil, nil) }
                    do { try bytes.write(to: u, options: .atomic); reply(true, nil) } catch { reply(nil, error.localizedDescription) }
                }
            case "image":
                reply(image(p["src"] as? String ?? "", in: try file(p["document"])), nil)
            case "copy":
                let board = NSPasteboard.general
                board.clearContents()
                board.setString(p["text"] as? String ?? "", forType: .string)
                if let h = p["html"] as? String { board.setString("<meta charset=\"utf-8\">" + h, forType: .html) }
                reply(nil, nil)
            case "print":
                printDocument()
                reply(nil, nil)
            case "drag":
                if let press = web.lastPress, NSEvent.pressedMouseButtons & 1 == 1 { window.performDrag(with: press) }
                reply(nil, nil)
            case "doubleClick":
                doubleClickBar()
                reply(nil, nil)
            case "state":
                window.appearance = switch p["theme"] as? String {
                case "light": NSAppearance(named: .aqua)
                case "dark": NSAppearance(named: .darkAqua)
                default: nil
                }
                unsaved = p["unsaved"] as? Int ?? 0
                window.isDocumentEdited = unsaved > 0
                window.title = p["name"] as? String ?? "Mundum"
                let id = p["id"] as? String
                window.representedURL = id.map { URL(fileURLWithPath: $0) }
                UserDefaults.standard.set(p["open"] as? [String] ?? [], forKey: "open")
                UserDefaults.standard.set(id, forKey: "current")
                reply(nil, nil)
            #if E2E
            case "log":
                print(String(format: "%5.1fs", Date().timeIntervalSince(started)), p["text"] as? String ?? "")
                reply(nil, nil)
            #endif
            default:
                reply(nil, "Unknown action")
            }
        } catch { reply(nil, error.localizedDescription) }
    }

    func printDocument() {
        let info = NSPrintInfo.shared.copy() as! NSPrintInfo
        info.topMargin = 56; info.bottomMargin = 56; info.leftMargin = 51; info.rightMargin = 51
        info.isHorizontallyCentered = false
        info.isVerticallyCentered = false
        let op = web.printOperation(with: info)
        op.jobTitle = (window.title as NSString).deletingPathExtension
        op.view?.frame = NSRect(origin: .zero, size: info.paperSize)
        #if E2E
        if let pdf = ProcessInfo.processInfo.environment["E2E_PDF"] {
            op.printInfo.jobDisposition = .save
            op.printInfo.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = URL(fileURLWithPath: pdf)
            op.showsPrintPanel = false
        }
        #endif
        op.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }

    // MARK: Navigation: the window never leaves Mundum

    func webView(_ w: WKWebView, decidePolicyFor n: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = n.request.url, u.scheme != "mundum" || u.host != "app" else { return decisionHandler(.allow) }
        if n.navigationType == .linkActivated { openOutside(u) }
        decisionHandler(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for n: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if n.navigationType == .linkActivated, let u = n.request.url { openOutside(u) }
        return nil
    }
    func openOutside(_ u: URL) {
        if ["http", "https", "mailto", "tel"].contains(u.scheme?.lowercased() ?? "") { NSWorkspace.shared.open(u) }
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        let a = NSAlert()
        a.messageText = m
        a.addButton(withTitle: "OK")
        a.addButton(withTitle: t("Cancel", "Cancelar"))
        a.beginSheetModal(for: window) { done($0 == .alertFirstButtonReturn) }
    }

    // MARK: Menus

    @objc func command(_ item: NSMenuItem) { js("Mundum.command(data)", item.representedObject ?? "") }

    func menuBar() -> NSMenu {
        let bar = NSMenu()
        func menu(_ title: String, _ items: [NSMenuItem]) {
            let item = NSMenuItem(), menu = NSMenu(title: title)
            items.forEach(menu.addItem)
            item.submenu = menu
            bar.addItem(item)
        }
        /// An item handled by the page
        func own(_ title: String, _ name: String, _ key: String = "", _ modifiers: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let item = NSMenuItem(title: title, action: #selector(command(_:)), keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
            item.target = self
            item.representedObject = name
            return item
        }
        /// An item macOS already knows how to handle
        func system(_ title: String, _ action: String, _ key: String = "", _ modifiers: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let item = NSMenuItem(title: title, action: Selector((action)), keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
            return item
        }
        menu("Mundum", [
            system(t("About Mundum", "Acerca de Mundum"), "orderFrontStandardAboutPanel:"), .separator(),
            system(t("Hide Mundum", "Ocultar Mundum"), "hide:", "h"),
            system(t("Hide Others", "Ocultar otros"), "hideOtherApplications:", "h", [.command, .option]), .separator(),
            system(t("Quit Mundum", "Salir de Mundum"), "terminate:", "q"),
        ])
        menu(t("File", "Archivo"), [
            own(t("New", "Nuevo"), "new", "n"), own(t("Open…", "Abrir…"), "open", "o"),
            own(t("Open Folder…", "Abrir carpeta…"), "openFolder", "o", [.command, .shift]), .separator(),
            own(t("Save", "Guardar"), "save", "s"), own(t("Close Document", "Cerrar documento"), "close", "w"), .separator(),
            own(t("Export to Word…", "Exportar a Word…"), "exportWord", "e", [.command, .shift]), own(t("Print or Save as PDF…", "Imprimir o guardar en PDF…"), "print", "p"),
        ])
        menu(t("Edit", "Edición"), [
            system(t("Undo", "Deshacer"), "undo:", "z"), system(t("Redo", "Rehacer"), "redo:", "z", [.command, .shift]), .separator(),
            system(t("Cut", "Cortar"), "cut:", "x"), system(t("Copy", "Copiar"), "copy:", "c"), system(t("Paste", "Pegar"), "paste:", "v"),
            system(t("Select All", "Seleccionar todo"), "selectAll:", "a"), .separator(),
            own(t("Copy with Formatting", "Copiar con formato"), "copyFormatted", "c", [.command, .shift]), own(t("Find", "Buscar"), "find", "f"),
        ])
        menu(t("View", "Visualización"), [
            own(t("Read or Edit", "Leer o editar"), "switchMode", "e"), own(t("Show or Hide Sidebar", "Mostrar u ocultar el panel"), "sidebar", "s", [.command, .control]), .separator(),
            own(t("Larger Text", "Texto más grande"), "larger", "+"), own(t("Smaller Text", "Texto más pequeño"), "smaller", "-"), .separator(),
            system(t("Full Screen", "Pantalla completa"), "toggleFullScreen:", "f", [.command, .control]),
        ])
        menu(t("Window", "Ventana"), [system(t("Minimize", "Minimizar"), "performMiniaturize:", "m"), system("Zoom", "performZoom:")])
        return bar
    }
}

#if E2E
let started = Date()
setlinebuf(stdout)
// Test builds only: runs a script in the page, prints its result and takes a screenshot.
extension App {
    func e2e() {
        let env = ProcessInfo.processInfo.environment
        let script = try! String(contentsOfFile: env["E2E_SCRIPT"]!, encoding: .utf8)
        web.callAsyncJavaScript(script, arguments: ["dir": env["E2E_DIR"] ?? ""], in: nil, in: .page) { r in
            var failed = false
            switch r {
            case let .success(v): print(v as? String ?? "\(v)")
            case let .failure(e): failed = true; print("ERROR", (e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e)
            }
            self.web.takeSnapshot(with: nil) { img, _ in
                if let path = env["E2E_SHOT"], let t = img?.tiffRepresentation, let b = NSBitmapImageRep(data: t) {
                    try? b.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: path))
                }
                exit(failed ? 1 : 0)
            }
        }
    }
}
#endif

let delegate = App()
NSApplication.shared.delegate = delegate
NSApplication.shared.setActivationPolicy(.regular)
NSApplication.shared.run()
