// Mundum para Mac: una ventana nativa alrededor de la misma web, con acceso a los archivos que abre la persona.
import AppKit
import UniformTypeIdentifiers
import WebKit

let extTexto: Set<String> = ["md", "markdown", "mdown", "mdx", "txt"]
let extImagen: Set<String> = ["png", "jpg", "jpeg", "gif", "webp", "svg", "heic", "avif", "bmp", "tiff"]
let ignoradas: Set<String> = ["node_modules", "Pods", "vendor"]

/// Sirve los archivos de la web desde dentro de la app.
final class Recursos: NSObject, WKURLSchemeHandler {
    let raiz = Bundle.main.resourceURL!.appendingPathComponent("web").standardizedFileURL

    func webView(_ webView: WKWebView, start tarea: WKURLSchemeTask) {
        let url = tarea.request.url!
        let ruta = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        let archivo = raiz.appendingPathComponent(ruta).standardizedFileURL
        guard archivo.path.hasPrefix(raiz.path + "/"), let datos = try? Data(contentsOf: archivo) else {
            return tarea.didFailWithError(URLError(.fileDoesNotExist))
        }
        let mime = UTType(filenameExtension: archivo.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let texto = mime.hasPrefix("text/") || mime.contains("javascript")
        tarea.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": texto ? mime + "; charset=utf-8" : mime, "Cache-Control": "no-store",
        ])!)
        tarea.didReceive(datos)
        tarea.didFinish()
    }

    func webView(_ webView: WKWebView, stop tarea: WKURLSchemeTask) {}
}

/// Al soltar archivos sobre la ventana se abren con su ruta, para poder guardar en el original.
final class Vista: WKWebView {
    var alSoltar: (([URL]) -> Void)?

    private func archivos(_ info: NSDraggingInfo) -> [URL] {
        info.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
    }
    override func draggingEntered(_ info: NSDraggingInfo) -> NSDragOperation {
        archivos(info).isEmpty ? super.draggingEntered(info) : .copy
    }
    override func draggingUpdated(_ info: NSDraggingInfo) -> NSDragOperation {
        archivos(info).isEmpty ? super.draggingUpdated(info) : .copy
    }
    override func performDragOperation(_ info: NSDraggingInfo) -> Bool {
        let urls = archivos(info)
        if urls.isEmpty { return super.performDragOperation(info) }
        alSoltar?(urls)
        return true
    }
}

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    var ventana: NSWindow!
    var web: Vista!
    var lista = false
    var pendientes: [URL] = []
    var permitidos: Set<String> = []
    var carpeta: URL?
    var imagenes: [String: URL] = [:]
    var sucios = 0

    // MARK: Arranque

    func applicationDidFinishLaunching(_ n: Notification) {
        NSWindow.allowsAutomaticWindowTabbing = false
        NSApp.mainMenu = menu()
        let conf = WKWebViewConfiguration()
        conf.setURLSchemeHandler(Recursos(), forURLScheme: "mundum")
        conf.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "mac")
        web = Vista(frame: .zero, configuration: conf)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.alSoltar = { [weak self] in self?.abrir($0) }
        ventana = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 840),
                           styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        ventana.title = "Mundum"
        ventana.contentView = web
        ventana.contentMinSize = NSSize(width: 420, height: 380)
        ventana.isReleasedWhenClosed = false
        ventana.delegate = self
        ventana.center()
        ventana.setFrameAutosaveName("principal")
        ventana.makeKeyAndOrderFront(nil)
        web.load(URLRequest(url: URL(string: "mundum://app/")!))
        #if E2E
        pendientes = CommandLine.arguments.dropFirst().map { URL(fileURLWithPath: $0) }
        #else
        NSApp.activate(ignoringOtherApps: true)
        #endif
    }

    func application(_ app: NSApplication, open urls: [URL]) { abrir(urls) }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }
    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
    func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply { puedeCerrar() ? .terminateNow : .terminateCancel }
    func windowShouldClose(_ v: NSWindow) -> Bool {
        guard puedeCerrar() else { return false }
        sucios = 0
        return true
    }

    func puedeCerrar() -> Bool {
        guard sucios > 0 else { return true }
        let a = NSAlert()
        a.messageText = sucios == 1 ? "Hay un documento con cambios sin guardar" : "Hay \(sucios) documentos con cambios sin guardar"
        a.informativeText = "Si sales ahora, esos cambios se pierden."
        a.addButton(withTitle: "Seguir en Mundum")
        a.addButton(withTitle: "Salir sin guardar").hasDestructiveAction = true
        return a.runModal() == .alertSecondButtonReturn
    }

    // MARK: Archivos

    func abrir(_ urls: [URL]) {
        guard lista else { pendientes += urls; return }
        ventana.makeKeyAndOrderFront(nil)
        for d in urls where d.hasDirectoryPath { js("Mundum.carpeta(dato)", listar(d)) }
        let archivos = urls.filter { !$0.hasDirectoryPath }.map(permitir)
        if !archivos.isEmpty { js("Mundum.abrir(dato)", archivos) }
    }

    func permitir(_ url: URL) -> String {
        let ruta = url.standardizedFileURL.path
        permitidos.insert(ruta)
        return ruta
    }

    func dentro(_ url: URL, de base: URL) -> Bool {
        url.resolvingSymlinksInPath().path.hasPrefix(base.resolvingSymlinksInPath().path + "/")
    }

    /// Solo se lee o escribe lo que la persona ha abierto, o textos de la carpeta que ha elegido.
    func ruta(_ id: Any?) throws -> URL {
        guard let id = id as? String else { throw CocoaError(.fileReadInvalidFileName) }
        let url = URL(fileURLWithPath: id).standardizedFileURL
        if permitidos.contains(url.path) { return url }
        if let carpeta, extTexto.contains(url.pathExtension.lowercased()), dentro(url, de: carpeta) { return url }
        throw CocoaError(.fileReadNoPermission)
    }

    func fecha(_ url: URL) throws -> Int {
        let f = try FileManager.default.attributesOfItem(atPath: url.resolvingSymlinksInPath().path)[.modificationDate] as? Date
        return Int((f ?? .distantPast).timeIntervalSince1970 * 1000)
    }

    /// Escribe primero una copia y luego la cambia por el original: un corte a medias no deja el archivo roto.
    func guardar(_ texto: String, en url: URL) throws {
        let fm = FileManager.default, destino = url.resolvingSymlinksInPath(), datos = Data(texto.utf8)
        guard fm.fileExists(atPath: destino.path) else { return try datos.write(to: destino, options: .atomic) }
        let tmp = try fm.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: destino, create: true)
        defer { try? fm.removeItem(at: tmp) }
        let copia = tmp.appendingPathComponent(destino.lastPathComponent)
        try datos.write(to: copia)
        _ = try fm.replaceItemAt(destino, withItemAt: copia)
    }

    func listar(_ url: URL) -> [String: Any] {
        carpeta = url.standardizedFileURL
        imagenes = [:]
        var md: [[String: String]] = []
        let base = carpeta!.path + "/"
        let e = FileManager.default.enumerator(at: carpeta!, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles, .skipsPackageDescendants])
        while let f = e?.nextObject() as? URL, md.count < 20000 {
            if ignoradas.contains(f.lastPathComponent) { e?.skipDescendants(); continue }
            let ext = f.pathExtension.lowercased()
            if extTexto.contains(ext) {
                let r = f.standardizedFileURL.path
                md.append(["id": r, "rel": r.hasPrefix(base) ? String(r.dropFirst(base.count)) : f.lastPathComponent])
            } else if extImagen.contains(ext) { imagenes[f.lastPathComponent.lowercased()] = f }
        }
        return ["nombre": carpeta!.lastPathComponent, "md": md]
    }

    /// Imagen citada por un documento: junto a él, dentro de la carpeta abierta o, como en Obsidian, por su nombre.
    func imagen(_ src: String, doc: URL) -> [String: Any]? {
        let junto = doc.deletingLastPathComponent()
        var opciones = [junto, carpeta].compactMap { $0 }.map { $0.appendingPathComponent(src).standardizedFileURL }
        if let i = imagenes[(src as NSString).lastPathComponent.lowercased()] { opciones.append(i) }
        for f in opciones where extImagen.contains(f.pathExtension.lowercased()) {
            guard dentro(f, de: junto) || carpeta.map({ dentro(f, de: $0) }) == true, let d = try? Data(contentsOf: f) else { continue }
            return ["bytes": d.base64EncodedString(), "tipo": UTType(filenameExtension: f.pathExtension)?.preferredMIMEType ?? "image/png"]
        }
        return nil
    }

    // MARK: Puente con la página

    func js(_ codigo: String, _ dato: Any = NSNull()) {
        web.callAsyncJavaScript(codigo, arguments: ["dato": dato], in: nil, in: .page) { r in
            if case let .failure(e) = r { NSLog("Mundum: %@", String(describing: e)) }
        }
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler responder: @escaping (Any?, String?) -> Void) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == "mundum", let p = m.body as? [String: Any] else { return responder(nil, "No permitido") }
        do {
            switch p["a"] as? String {
            case "inicio":
                lista = true
                let memoria = UserDefaults.standard
                let previos = (memoria.stringArray(forKey: "documentos") ?? []).filter { FileManager.default.fileExists(atPath: $0) }
                let nuevos = pendientes.filter { !$0.hasDirectoryPath }.map(permitir)
                let dir = pendientes.last { $0.hasDirectoryPath } ?? memoria.string(forKey: "carpeta").map { URL(fileURLWithPath: $0, isDirectory: true) }
                pendientes = []
                permitidos.formUnion(previos)
                var r: [String: Any] = ["previos": previos.filter { !nuevos.contains($0) }, "nuevos": nuevos, "actual": memoria.string(forKey: "actual") ?? ""]
                if let dir, FileManager.default.fileExists(atPath: dir.path) { r["carpeta"] = listar(dir) }
                responder(r, nil)
                #if E2E
                e2e()
                #endif
            case "abrir":
                let panel = NSOpenPanel()
                panel.allowsMultipleSelection = true
                panel.allowedContentTypes = extTexto.compactMap { UTType(filenameExtension: $0) } + [.plainText, .image]
                panel.beginSheetModal(for: ventana) { r in responder(r == .OK ? panel.urls.map(self.permitir) : [], nil) }
            case "carpeta":
                let panel = NSOpenPanel()
                panel.canChooseDirectories = true
                panel.canChooseFiles = false
                panel.prompt = "Abrir carpeta"
                panel.beginSheetModal(for: ventana) { r in
                    guard r == .OK, let u = panel.url else { return responder(nil, nil) }
                    UserDefaults.standard.set(u.path, forKey: "carpeta")
                    responder(self.listar(u), nil)
                }
            case "cerrarCarpeta":
                carpeta = nil
                imagenes = [:]
                UserDefaults.standard.removeObject(forKey: "carpeta")
                responder(nil, nil)
            case "leer":
                let u = try ruta(p["id"])
                responder(["bytes": try Data(contentsOf: u).base64EncodedString(), "nombre": u.lastPathComponent, "fecha": try fecha(u)], nil)
            case "fecha":
                responder(try fecha(try ruta(p["id"])), nil)
            case "guardar":
                let u = try ruta(p["id"])
                try guardar(p["texto"] as? String ?? "", en: u)
                responder(try fecha(u), nil)
            case "guardarComo":
                let panel = NSSavePanel()
                panel.nameFieldStringValue = p["nombre"] as? String ?? "Sin título.md"
                panel.allowedContentTypes = [UTType(filenameExtension: "md") ?? .plainText]
                panel.allowsOtherFileTypes = true
                panel.beginSheetModal(for: ventana) { r in responder(r == .OK ? panel.url.map(self.permitir) : nil, nil) }
            case "imagen":
                responder(imagen(p["src"] as? String ?? "", doc: try ruta(p["doc"])), nil)
            case "copiar":
                let t = NSPasteboard.general
                t.clearContents()
                t.setString(p["texto"] as? String ?? "", forType: .string)
                if let h = p["html"] as? String { t.setString("<meta charset=\"utf-8\">" + h, forType: .html) }
                responder(nil, nil)
            case "imprimir":
                imprimir()
                responder(nil, nil)
            case "estado":
                sucios = p["sucios"] as? Int ?? 0
                ventana.isDocumentEdited = sucios > 0
                ventana.title = p["nombre"] as? String ?? "Mundum"
                let id = p["id"] as? String
                ventana.representedURL = id.map { URL(fileURLWithPath: $0) }
                UserDefaults.standard.set(p["abiertos"] as? [String] ?? [], forKey: "documentos")
                UserDefaults.standard.set(id, forKey: "actual")
                responder(nil, nil)
            default:
                responder(nil, "Acción desconocida")
            }
        } catch { responder(nil, error.localizedDescription) }
    }

    func imprimir() {
        let info = NSPrintInfo.shared.copy() as! NSPrintInfo
        info.topMargin = 56; info.bottomMargin = 56; info.leftMargin = 51; info.rightMargin = 51
        info.isHorizontallyCentered = false
        info.isVerticallyCentered = false
        let op = web.printOperation(with: info)
        op.jobTitle = (ventana.title as NSString).deletingPathExtension
        op.view?.frame = NSRect(origin: .zero, size: info.paperSize)
        #if E2E
        if let pdf = ProcessInfo.processInfo.environment["E2E_PDF"] {
            op.printInfo.jobDisposition = .save
            op.printInfo.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = URL(fileURLWithPath: pdf)
            op.showsPrintPanel = false
        }
        #endif
        op.runModal(for: ventana, delegate: nil, didRun: nil, contextInfo: nil)
    }

    // MARK: Navegación: la ventana nunca sale de Mundum

    func webView(_ w: WKWebView, decidePolicyFor n: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = n.request.url, u.scheme != "mundum" || u.host != "app" else { return decisionHandler(.allow) }
        if n.navigationType == .linkActivated { fuera(u) }
        decisionHandler(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for n: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if n.navigationType == .linkActivated, let u = n.request.url { fuera(u) }
        return nil
    }
    func fuera(_ u: URL) {
        if ["http", "https", "mailto", "tel"].contains(u.scheme?.lowercased() ?? "") { NSWorkspace.shared.open(u) }
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler fin: @escaping (Bool) -> Void) {
        let a = NSAlert()
        a.messageText = m
        a.addButton(withTitle: "Aceptar")
        a.addButton(withTitle: "Cancelar")
        a.beginSheetModal(for: ventana) { fin($0 == .alertFirstButtonReturn) }
    }

    // MARK: Menús

    @objc func accion(_ s: NSMenuItem) { js("Mundum.accion(dato)", s.representedObject ?? "") }

    func menu() -> NSMenu {
        let barra = NSMenu()
        func grupo(_ titulo: String, _ items: [NSMenuItem]) {
            let i = NSMenuItem(), m = NSMenu(title: titulo)
            items.forEach(m.addItem)
            i.submenu = m
            barra.addItem(i)
        }
        func propia(_ t: String, _ a: String, _ k: String = "", _ mod: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = NSMenuItem(title: t, action: #selector(accion(_:)), keyEquivalent: k)
            i.keyEquivalentModifierMask = mod
            i.target = self
            i.representedObject = a
            return i
        }
        func normal(_ t: String, _ s: String, _ k: String = "", _ mod: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = NSMenuItem(title: t, action: Selector((s)), keyEquivalent: k)
            i.keyEquivalentModifierMask = mod
            return i
        }
        grupo("Mundum", [normal("Acerca de Mundum", "orderFrontStandardAboutPanel:"), .separator(),
                         normal("Ocultar Mundum", "hide:", "h"), normal("Ocultar otros", "hideOtherApplications:", "h", [.command, .option]), .separator(),
                         normal("Salir de Mundum", "terminate:", "q")])
        grupo("Archivo", [propia("Nuevo", "nuevo", "n"), propia("Abrir…", "abrir", "o"), propia("Abrir carpeta…", "carpeta", "o", [.command, .shift]), .separator(),
                          propia("Guardar", "guardar", "s"), propia("Cerrar documento", "cerrar", "w"), .separator(),
                          propia("Imprimir o guardar en PDF…", "imprimir", "p")])
        grupo("Edición", [normal("Deshacer", "undo:", "z"), normal("Rehacer", "redo:", "z", [.command, .shift]), .separator(),
                          normal("Cortar", "cut:", "x"), normal("Copiar", "copy:", "c"), normal("Pegar", "paste:", "v"), normal("Seleccionar todo", "selectAll:", "a"), .separator(),
                          propia("Copiar con formato", "copiar", "c", [.command, .shift]), propia("Buscar", "buscar", "f")])
        grupo("Visualización", [propia("Leer o editar", "modo", "e"), propia("Mostrar u ocultar el panel", "panel", "s", [.command, .control]), .separator(),
                                propia("Texto más grande", "mas", "+"), propia("Texto más pequeño", "menos", "-"), .separator(),
                                normal("Pantalla completa", "toggleFullScreen:", "f", [.command, .control])])
        grupo("Ventana", [normal("Minimizar", "performMiniaturize:", "m"), normal("Zoom", "performZoom:")])
        return barra
    }
}

#if E2E
// Solo en la compilación de pruebas: ejecuta un guion en la página, imprime el resultado y guarda una captura.
extension App {
    func e2e() {
        let env = ProcessInfo.processInfo.environment
        let guion = try! String(contentsOfFile: env["E2E_SCRIPT"]!, encoding: .utf8)
        web.callAsyncJavaScript(guion, arguments: ["dir": env["E2E_DIR"] ?? ""], in: nil, in: .page) { r in
            var fallo = false
            switch r {
            case let .success(v): print(v as? String ?? "\(v)")
            case let .failure(e): fallo = true; print("ERROR", (e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e)
            }
            self.web.takeSnapshot(with: nil) { img, _ in
                if let ruta = env["E2E_SHOT"], let t = img?.tiffRepresentation, let b = NSBitmapImageRep(data: t) {
                    try? b.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: ruta))
                }
                exit(fallo ? 1 : 0)
            }
        }
    }
}
#endif

let delegado = App()
NSApplication.shared.delegate = delegado
NSApplication.shared.setActivationPolicy(.regular)
NSApplication.shared.run()
