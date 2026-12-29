import Cocoa
import WebKit
import UniformTypeIdentifiers

private func jsValue(_ value: Any) -> String {
    guard let bytes = try? JSONSerialization.data(withJSONObject:value, options:.fragmentsAllowed) else { return "null" }
    return String(decoding:bytes, as:UTF8.self)
}

final class Editor: NSObject, NSApplicationDelegate {
    private var controllers: [UUID:ManuscriptWindow] = [:]
    private var library: ManuscriptWindow? { controllers.values.first { !$0.isDocument } }
    private var front: ManuscriptWindow? { NSApp.keyWindow?.windowController as? ManuscriptWindow }
    private(set) var quitting: QuitGroup?
    private var sessions = DocumentSessions()
    private var batchKeys: Set<String> = []
    let requests = RequestQueues()
    private var source = "", node = ""
    private var terminating = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        let app = NSApplication.shared
        let menu = NSMenu()
        let file = NSMenu()
        menu.addItem(withTitle:"Qxxiit",action:nil,keyEquivalent:"").submenu = file
        file.addItem(withTitle:"Qxxiit Editor 가리기",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        file.addItem(.separator())
        file.addItem(withTitle:"Qxxiit Editor 종료",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let edit = NSMenu(title:"편집")
        menu.addItem(withTitle:"편집",action:nil,keyEquivalent:"").submenu = edit
        for (title,selector,key) in [("실행 취소","undo:","z"),("다시 실행","redo:","Z"),("잘라내기","cut:","x"),("복사","copy:","c"),("붙여넣기","paste:","v"),("전체 선택","selectAll:","a")] {
            edit.addItem(withTitle:title,action:NSSelectorFromString(selector),keyEquivalent:key)
        }
        let windows = NSMenu(title:"창")
        menu.addItem(withTitle:"창",action:nil,keyEquivalent:"").submenu = windows
        windows.addItem(withTitle:"보관함 보기",action:#selector(showLibrary),keyEquivalent:"").target = self
        windows.addItem(withTitle:"새 탭",action:#selector(newTab),keyEquivalent:"").target = self
        windows.addItem(withTitle:"창 닫기",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        windows.addItem(withTitle:"최소화",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        windows.addItem(.separator())
        windows.addItem(withTitle:"탭 막대 보기",action:#selector(NSWindow.toggleTabBar(_:)),keyEquivalent:"")
        windows.addItem(withTitle:"이전 탭 보기",action:#selector(NSWindow.selectPreviousTab(_:)),keyEquivalent:"[").keyEquivalentModifierMask = [.command,.shift]
        windows.addItem(withTitle:"다음 탭 보기",action:#selector(NSWindow.selectNextTab(_:)),keyEquivalent:"]").keyEquivalentModifierMask = [.command,.shift]
        windows.addItem(withTitle:"탭을 새 창으로 이동",action:#selector(NSWindow.moveTabToNewWindow(_:)),keyEquivalent:"")
        windows.addItem(withTitle:"모든 창 통합",action:#selector(NSWindow.mergeAllWindows(_:)),keyEquivalent:"")
        app.mainMenu = menu
        app.windowsMenu = windows
        let builtIn = Bundle.main.object(forInfoDictionaryKey:"WorkspacePath") as? String ?? ""
        source = builtIn.isEmpty ? Bundle.main.bundleURL.deletingLastPathComponent().path : builtIn
        guard let binary = ["/opt/homebrew/bin/node","/usr/local/bin/node"].first(where: FileManager.default.isExecutableFile(atPath:)) else {
            let alert = NSAlert()
            alert.messageText = "Node.js 22 이상을 설치한 뒤 다시 실행하세요."
            alert.runModal()
            app.terminate(nil)
            return
        }
        node = binary
        showLibrary()
        app.activate(ignoringOtherApps:true)
    }

    @objc func showLibrary() {
        guard quitting == nil else { return }
        if let library = library { library.focus(); return }
        open(document:false)
    }
    @objc func newTab() { open(tabOf:front) }
    func applicationShouldHandleReopen(_ sender:NSApplication, hasVisibleWindows flag:Bool)->Bool {
        showLibrary()
        return true
    }
    func open(document:Bool = true, key:String? = nil, tabOf sourceWindow:ManuscriptWindow? = nil) {
        guard quitting == nil else { return }
        let id = UUID()
        if let key = key, !claim(key, for:id) { return }
        let controller = ManuscriptWindow(id:id, editor:self, source:source, node:node, document:document)
        controllers[id] = controller
        controller.present(initial:key, tabOf:sourceWindow?.window)
    }
    func claim(_ key:String, for id:UUID) -> Bool {
        guard !batchKeys.contains(key) else { NSSound.beep(); return false }
        if sessions.claim(key,for:id) { return true }
        if let other = sessions.owner(of:key) { controllers[other]?.focus() }
        return false
    }
    func cancel(_ key:String, for id:UUID) { sessions.cancel(key,for:id) }
    func activate(_ key:String?, for id:UUID) -> Bool { sessions.activate(key,for:id) }
    func beginBatch(_ keys:Set<String>, from id:UUID) -> Bool {
        guard batchKeys.isEmpty, keys.allSatisfy({ key in
            guard let owner = sessions.owner(of:key) else { return true }
            return owner == id
        }) else { return false }
        batchKeys = keys
        return true
    }
    func endBatch() { batchKeys.removeAll() }
    func manageLayout(studio:Bool) {
        showLibrary()
        library?.requestLayout(studio:studio)
    }
    func changed(_ action:String, key:String?, from sender:UUID) {
        for controller in controllers.values where controller.id != sender {
            controller.libraryChanged(action:action,key:key)
        }
    }
    func remove(_ id:UUID) {
        sessions.release(id)
        controllers[id] = nil
    }
    func applicationShouldTerminate(_ sender:NSApplication) -> NSApplication.TerminateReply {
        if terminating || controllers.isEmpty { return .terminateNow }
        if quitting != nil { return .terminateLater }
        if let busy = controllers.values.first(where: { $0.preparing }) {
            busy.focus()
            return .terminateCancel
        }
        let group = Array(controllers.values)
        quitting = QuitGroup(group.map(\.id))
        DispatchQueue.main.async { [self] in
            for controller in group {
                controller.prepareClose { [weak self] saved in self?.prepared(controller.id,saved:saved) }
            }
        }
        return .terminateLater
    }
    private func prepared(_ id:UUID, saved:Bool) {
        guard quitting?.receive(from:id,saved:saved) == true else { return }
        if let failed = quitting?.failure {
            quitting = nil
            for item in controllers.values { item.resume() }
            NSApp.reply(toApplicationShouldTerminate:false)
            controllers[failed]?.showSaveFailure()
        } else {
            terminating = true
            NSApp.reply(toApplicationShouldTerminate:true)
        }
    }
}

final class ManuscriptWindow: NSWindowController, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler, WKUIDelegate {
    let id: UUID
    let isDocument: Bool
    private unowned let editor: Editor
    private let sourceDir: String
    private let nodePath: String
    private let engine = Bundle.main.resourceURL!.appendingPathComponent("engine/mac/engine.mjs").path
    private let page = Bundle.main.resourceURL!.appendingPathComponent("ui/index.html")
    private var hostWindow: NSWindow { window! }
    private var web: WKWebView!
    private var discovery: (id:Int, worker:Process)?
    private var lifetimeEnded = false
    private var exporting = false
    private var ready = false
    private var pendingLayout: Bool?
    private var refreshNeeded = false
    private var closeToken: String?
    private var closeReply: ((Bool) -> Void)?
    private var documentTitle = "Qxxiit Editor"
    private let manuscriptOrders = ["recent","newest","oldest","title"]
    var preparing: Bool { closeToken != nil }

    init(id:UUID, editor:Editor, source:String, node:String, document:Bool) {
        self.id = id
        self.editor = editor
        sourceDir = source
        nodePath = node
        isDocument = document
        let frame = NSRect(x:0,y:0,width:document ? 840 : 1280,height:806)
        let win = NSWindow(contentRect:frame,styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
        super.init(window:win)
        win.delegate = self
        win.isReleasedWhenClosed = false
        win.tabbingIdentifier = "io.github.qxxiit.editor.manuscripts"
        win.contentMinSize = NSSize(width:document ? 600 : 910,height:585)
        if !document { win.setFrameAutosaveName("QxxiitWindow") }
        win.center()
        if document, let parent = NSApp.keyWindow {
            win.cascadeTopLeft(from:NSPoint(x:parent.frame.minX+22,y:parent.frame.maxY-22))
        }
    }
    required init?(coder:NSCoder) { fatalError("No nib") }

    func present(initial:String?, tabOf parent:NSWindow?) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let autoMath = UserDefaults.standard.object(forKey:"AutoMath") as? Bool ?? true
        let savedOrder = UserDefaults.standard.string(forKey:"ManuscriptOrder") ?? "recent"
        let order = manuscriptOrders.contains(savedOrder) ? savedOrder : "recent"
        // Only expose missing indexes for the named faces offered by this picker.
        let families = (Bundle.main.object(forInfoDictionaryKey:"EditorFaces") as? String ?? "").components(separatedBy:"|")
        let available = Set(NSFontManager.shared.availableFontFamilies.map { $0.lowercased().replacingOccurrences(of:" ",with:"") })
        let missing = families.indices.filter { i in
            let name = families[i]
            return !name.isEmpty && !available.contains(name.lowercased().replacingOccurrences(of:" ",with:"")) && NSFont(name:name,size:14) == nil
        }
        let identity = initial.map { jsValue($0) } ?? "null"
        let preferences = "window.initialAutoMath=\(autoMath);window.initialSort='\(order)';window.missingFaces=\(missing);window.documentWindow=\(isDocument);window.initialDocumentKey=\(identity);"
        config.userContentController.addUserScript(WKUserScript(source:preferences,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        config.userContentController.add(self,name:"editor")
        web = WKWebView(frame:hostWindow.contentLayoutRect,configuration:config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false
        hostWindow.contentView = web
        hostWindow.title = documentTitle
        if let parent = parent {
            parent.addTabbedWindow(hostWindow,ordered:.above)
            focus()
        } else {
            // Honour explicit new-window commands even on Macs set to always
            // open tabs. Afterwards keep the native tab bar and merge actions.
            hostWindow.tabbingMode = .disallowed
            hostWindow.makeKeyAndOrderFront(nil)
            hostWindow.tabbingMode = .automatic
        }
        web.loadFileURL(page,allowingReadAccessTo:page.deletingLastPathComponent())
    }
    func focus() {
        guard !lifetimeEnded else { return }
        if hostWindow.isMiniaturized { hostWindow.deminiaturize(nil) }
        if let group = hostWindow.tabGroup { group.selectedWindow = hostWindow }
        hostWindow.makeKeyAndOrderFront(nil)
    }
    override func newWindowForTab(_ sender: Any?) { editor.open(tabOf:self) }
    private func documentMenu(key:String) {
        let menu = NSMenu()
        for (i,title) in ["새 창에서 열기","새 탭에서 열기"].enumerated() {
            let item = menu.addItem(withTitle:title,action:#selector(openEntry(_:)),keyEquivalent:"")
            item.target = self
            item.representedObject = key
            item.tag = i
        }
        menu.popUp(positioning:nil,at:NSEvent.mouseLocation,in:nil)
    }
    @objc private func openEntry(_ sender:NSMenuItem) {
        guard let key = sender.representedObject as? String else { return }
        editor.open(key:key,tabOf:sender.tag == 1 ? self : nil)
    }
    func requestLayout(studio:Bool) {
        guard !isDocument else { return }
        guard ready else { pendingLayout = studio; return }
        web.evaluateJavaScript("window.manageLayout(\(studio));void 0")
    }
    func libraryChanged(action:String, key:String?) {
        guard ready else { refreshNeeded = true; return }
        let event: [String:Any] = ["action":action, "key":key as Any? ?? NSNull()]
        web.evaluateJavaScript("window.libraryChanged(\(jsValue(event)));void 0")
    }
    private func stopDiscovery() {
        if let worker = discovery?.worker,worker.isRunning { worker.terminate() }
        discovery = nil
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.evaluateJavaScript("window.startEditor();void 0") { [weak self] _,error in
            if error != nil { self?.window?.title = "Qxxiit Editor · 화면을 시작하지 못했습니다" }
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView) {
        window?.title = "편집기 응답 중단 · 원고 저장을 확인하세요"
        if let token = closeToken { finishClose(token:token,saved:false) }
    }
    private func deliver(_ result:[String:Any]){
        guard !lifetimeEnded, let json = try? JSONSerialization.data(withJSONObject:result) else { return }
        let encoded = json.base64EncodedString()
        web.evaluateJavaScript("window.receive(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('"+encoded+"'), c=>c.charCodeAt(0))))); void 0") { [weak self] _,err in
            guard let self = self, !self.lifetimeEnded else { return }
            if let error = err as NSError? {
                self.window?.title = "Qxxiit Editor · 응답 오류 " + String(error.code)
            } else {self.window?.title = self.documentTitle}
        }
    }
    private func receive(_ reply:[String:Any],action:String,key:String?) {
        if reply["id"] != nil && action == "publishBatch" { editor.endBatch() }
        if reply["ok"] as? Bool == true {
            let doc = reply["value"] as? [String:Any]
            let changedKey = key ?? doc?["key"] as? String
            if !lifetimeEnded && action == "new", let created = changedKey {
                _ = editor.claim(created,for:id)
            }
            switch action {
            case "new","save","publish","publishBatch","trash","restoreTrash","purgeTrash","saveHome","publishHome","connect","disconnect":
                editor.changed(action,key:changedKey,from:id)
            default:break
            }
        }
        deliver(reply)
    }
    // The user may grant access to the known project through the standard
    // macOS folder chooser. Never switch to a different workspace implicitly.
    private func chooseProject(id:Int,backup:Bool){
        let project = URL(fileURLWithPath:sourceDir,isDirectory:true).standardizedFileURL
        let folder = backup ? project.deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("private-backups",isDirectory:true) : project
        let panel = NSOpenPanel()
        panel.title = backup ? "티스토리 백업 연결" : "원고 폴더 연결"
        panel.prompt = "이 폴더 선택"
        panel.message = backup ? "잠긴 글을 불러올 기존 private-backups 폴더를 선택하세요." : "qxxiit-pages 안의 _src 폴더를 선택하세요. 원고를 읽고 이 폴더에 초안을 저장합니다."
        panel.directoryURL = folder
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.canCreateDirectories = false
        panel.allowsMultipleSelection = false
        panel.beginSheetModal(for: hostWindow) { result in
            guard result == .OK, let chosen = panel.url else {
                self.deliver(["id":id,"ok":true,"value":false]);return
            }
            guard chosen.standardizedFileURL.path == folder.path else {
                self.deliver(["id":id,"ok":false,"error":backup ? "기존 private-backups 폴더를 선택하세요." : "qxxiit-pages 안의 _src 폴더를 선택하세요."]);return
            }
            self.deliver(["id":id,"ok":true,"value":true])
        }
    }
    private func saveMarkdown(_ cmd:[String:Any], id:Int){
        guard !exporting, let markdown = cmd["md"] as? String else {
            deliver(["id":id,"ok":false,"error":"이미 저장 창을 열었습니다."]);return
        }
        exporting = true
        let panel = NSSavePanel()
        let plain = cmd["format"] as? String == "text"
        let rich = cmd["format"] as? String == "rich"
        let ext = rich ? "qxxiit" : (plain ? "txt" : "md")
        let title = (cmd["title"] as? String ?? "").components(separatedBy:CharacterSet(charactersIn:"/:").union(.controlCharacters)).joined(separator:"-").trimmingCharacters(in:CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn:".")))
        let secret = cmd["secret"] as? Bool == true
        panel.title = rich ? "서식 있는 원고 내보내기" : (plain ? "텍스트 내보내기" : "Markdown 내보내기")
        panel.nameFieldStringValue = (secret || title.isEmpty ? "qxxiit" : String(title.prefix(64))) + "." + ext
        panel.allowedContentTypes = [UTType(filenameExtension:ext) ?? (rich ? .data : .plainText)]
        panel.canCreateDirectories = true
        let detail: String
        if rich {
            detail = "제목, 본문, 서식과 첨부 이미지를 .qxxiit 파일에 함께 저장합니다. 파일을 다시 열면 새 초안으로 가져옵니다."
        } else {
            detail = plain ? "본문을 UTF-8 텍스트로 저장합니다. 이미지는 텍스트 데이터로 포함됩니다." : "제목과 본문을 Markdown 파일로 저장합니다. 첨부한 이미지가 포함됩니다."
        }
        panel.message = secret ? "잠긴 원고를 비밀번호 없이 저장합니다. 나만 볼 수 있는 폴더를 선택하세요. " + detail : detail
        panel.beginSheetModal(for:hostWindow) { result in
            self.exporting = false
            guard result == .OK, let url = panel.url else {
                self.deliver(["id":id,"ok":true,"value":false]);return
            }
            do {
                try Data(markdown.utf8).write(to:url,options:.atomic)
                self.deliver(["id":id,"ok":true,"value":true])
            } catch {
                self.deliver(["id":id,"ok":false,"error":"저장하지 못했어요. 저장 위치와 여유 공간을 확인하세요."])
            }
        }
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage){
        guard message.frameInfo.isMainFrame, web.url?.standardizedFileURL.path == page.standardizedFileURL.path,
            let cmd = message.body as? [String:Any],let action = cmd["action"] as? String else {return}
        let key = cmd["key"] as? String ?? (cmd["input"] as? [String:Any])?["key"] as? String
        switch action {
        case "ready":
            ready = true
            if refreshNeeded { refreshNeeded = false; libraryChanged(action:"refresh",key:nil) }
            if let studio = pendingLayout { pendingLayout = nil; requestLayout(studio:studio) }
            return
        case "openWindow","documentMenu":
            guard let key = key, !preparing else { return }
            if action == "documentMenu" { documentMenu(key:key) }
            else { editor.open(key:key,tabOf:cmd["tab"] as? Bool == true ? self : nil) }
            return
        case "claimDocument":
            if let key = key, let request = cmd["id"] as? Int {
                deliver(["id":request,"ok":true,"value":editor.claim(key,for:id)])
            }
            return
        case "cancelClaim":
            if let key = key { editor.cancel(key,for:id) }
            return
        case "activeDocument":
            if editor.activate(key,for:id) {
                let title = (cmd["title"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
                documentTitle = key == nil ? "Qxxiit Editor" : (title.isEmpty ? "제목 없음" : String(title.prefix(80)))+" · Qxxiit Editor"
                hostWindow.title = documentTitle
            }
            return
        case "manageLayout":
            editor.manageLayout(studio:cmd["studio"] as? Bool == true)
            return
        case "close":
            if let token = cmd["token"] as? String { finishClose(token:token,saved:cmd["saved"] as? Bool == true) }
            return
        default:break
        }
        if action == "setSort" {
            if let order = cmd["sort"] as? String, manuscriptOrders.contains(order) {
                UserDefaults.standard.set(order,forKey:"ManuscriptOrder")
            }
            return
        }
        if action == "setAutoMath" {
            if let enabled = cmd["enabled"] as? Bool { UserDefaults.standard.set(enabled, forKey:"AutoMath") }
            return
        }
        if action == "device" {NSWorkspace.shared.open(URL(string:"https://github.com/login/device")!);return}
        if action == "chooseProject", let id = cmd["id"] as? Int {
            chooseProject(id:id,backup:cmd["backup"] as? Bool == true);return
        }
        if action == "cancelStartup" {
            if let id = cmd["request"] as? Int, discovery?.id == id {stopDiscovery()}
            return
        }
        if action == "exportMarkdown", let id = cmd["id"] as? Int {saveMarkdown(cmd,id:id);return}
        if action == "view" || action == "copy" {
            guard let raw = cmd["url"] as? String,let url = URL(string:raw),url.scheme=="https",
                  url.host=="qxxiit.github.io",url.user==nil,url.password==nil else {return}
            if action == "view" {NSWorkspace.shared.open(url)}
            else {NSPasteboard.general.clearContents();NSPasteboard.general.setString(raw,forType:.string)}
            return
        }
        guard let id = cmd["id"] as? Int, var data = try? JSONSerialization.data(withJSONObject:cmd) else {
            hostWindow.title = "Qxxiit Editor · 요청 형식 오류";return
        }
        data.append(10)
        let request = data
        let worker = Process()
        let input = Pipe(),output = Pipe()
        let project = sourceDir
        worker.executableURL = URL(fileURLWithPath:nodePath)
        worker.arguments = [engine]
        worker.standardInput = input
        worker.standardOutput = output
        worker.standardError = FileHandle.nullDevice
        var env = ["HOME":NSHomeDirectory(),"PATH":"/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin","TMPDIR":NSTemporaryDirectory(),"LANG":"en_US.UTF-8"]
        env["SSH_AUTH_SOCK"] = ProcessInfo.processInfo.environment["SSH_AUTH_SOCK"]
        worker.environment = env
        let initial = action == "list" && (cmd["startup"] as? Bool == true)
        if initial {
            stopDiscovery()
            discovery = (id,worker)
            hostWindow.title = "Qxxiit Editor · 원고 읽는 중"
        }
        var lanes = Set<String>()
        if let key = key { lanes.insert(key) }
        if ["home","saveHome","publishHome"].contains(action) {
            guard !isDocument else {
                deliver(["id":id,"ok":false,"error":"보관함 창에서 페이지를 편집하세요."])
                return
            }
            lanes.insert("@layout")
        }
        if action == "publishBatch" {
            let keys = Set((cmd["input"] as? [[String:Any]] ?? []).compactMap{$0["key"] as? String})
            guard editor.beginBatch(keys,from:self.id) else {
                deliver(["id":id,"ok":false,"error":"다른 창에서 열어 둔 원고를 닫고 다시 시도하세요."])
                return
            }
            lanes.formUnion(keys)
        }
        let remote = ["publish","publishHome","publishBatch"].contains(action) ||
            (action == "trash" && cmd["expectedVersion"] is String)
        editor.requests.submit(lanes,publish:remote) {
            defer {
                if initial {DispatchQueue.main.async {if self.discovery?.id == id {self.discovery = nil}}}
            }
            func fail(_ msg:String) {
                DispatchQueue.main.async {self.receive(["id":id,"ok":false,"error":msg],action:action,key:key)}
            }
            do {
                if initial {DispatchQueue.main.async {self.window?.title = "Qxxiit Editor · 원고 폴더 연결 중"}}
                if action == "list" {
                    // Make file access visible as a request by the foreground
                    // application before handing the project to the child.
                    do {
                        let names = try FileManager.default.contentsOfDirectory(atPath:project + "/posts")
                        guard names.contains(where: { $0.hasSuffix(".md.enc") }) || FileManager.default.fileExists(atPath:project + "/.private/keys/post-source.key") else {
                            fail("원고가 있는 기존 qxxiit-pages의 _src 폴더를 확인하세요.");return
                        }
                    } catch {
                        fail("원고 폴더를 열지 못했어요. 폴더 위치와 접근 권한을 확인하세요.")
                        return
                    }
                }
                if initial {DispatchQueue.main.async {self.window?.title = "Qxxiit Editor · Node.js 실행 중"}}
                worker.currentDirectoryURL = URL(fileURLWithPath:project,isDirectory:true)
                try worker.run()
                DispatchQueue.main.async {
                    if initial && self.discovery?.id != id {
                        if worker.isRunning {worker.terminate()}
                        return
                    }
                    if initial {self.window?.title = "Qxxiit Editor · 원고 읽기 준비 중"}
                }
                try input.fileHandleForWriting.write(contentsOf:request)
                try input.fileHandleForWriting.close()
                var buffer = Data(),received = false
                while true {
                    let part = output.fileHandleForReading.availableData
                    if part.isEmpty { break }
                    buffer.append(part)
                    while let end = buffer.firstIndex(of:10) {
                        let line = buffer.prefix(upTo:end)
                        if let response = try JSONSerialization.jsonObject(with:line) as? [String:Any] {
                            if let stage=response["boot"] as? String {
                                if initial {DispatchQueue.main.async {
                                    guard self.discovery?.id == id else {return}
                                    self.window?.title = "Qxxiit Editor · " + stage
                                    if let backup = response["backup"] as? Bool {
                                        self.deliver(["startup":id,"stage":stage,"backup":backup])
                                    }
                                }}
                                buffer.removeSubrange(...end)
                                continue
                            }
                            if response["id"] != nil {received = true}
                            DispatchQueue.main.async {self.receive(response,action:action,key:key)}
                        }
                        buffer.removeSubrange(...end)
                    }
                }
                worker.waitUntilExit()
                if !received {fail("원고 폴더 접근 권한을 확인하세요. 실행 결과 " + String(worker.terminationStatus))}
            } catch {fail("편집기 통신 오류 " + String((error as NSError).code))}
        }
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        let allowed = action.targetFrame?.isMainFrame == true && action.request.url?.standardizedFileURL == page.standardizedFileURL
        decisionHandler(allowed ? .allow : .cancel)
    }
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ([URL]?)->Void){
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.beginSheetModal(for:hostWindow) { response in completionHandler(response == .OK ? panel.urls:nil) }
    }
    // Each close transaction has a unique identity so a late reply cannot
    // close a window after an aborted quit or a second Cmd-W.
    func prepareClose(_ reply:@escaping (Bool) -> Void) {
        guard !preparing, !exporting, hostWindow.attachedSheet == nil else { reply(false); return }
        let token = UUID().uuidString
        closeToken = token
        closeReply = reply
        web.evaluateJavaScript("window.finishEditing('\(token)');void 0") { [weak self] _,error in
            if error != nil { self?.finishClose(token:token,saved:false) }
        }
        DispatchQueue.main.asyncAfter(deadline:.now()+30) { [weak self] in
            self?.finishClose(token:token,saved:false)
        }
    }
    private func finishClose(token:String,saved:Bool) {
        guard token == closeToken,let reply = closeReply else { return }
        closeReply = nil
        reply(saved)
    }
    func resume() {
        guard let token = closeToken else { return }
        closeToken = nil
        closeReply = nil
        web.evaluateJavaScript("window.resumeEditing('\(token)');void 0")
    }
    func showSaveFailure() {
        focus()
        guard hostWindow.attachedSheet == nil else { return }
        let alert = NSAlert()
        alert.messageText = "원고 저장을 확인하지 못했어요."
        alert.informativeText = "창을 열어 두었습니다. 이 창의 저장 상태와 진행 중인 작업을 확인한 뒤 다시 시도하세요."
        alert.addButton(withTitle:"계속 편집")
        alert.beginSheetModal(for:hostWindow)
    }
    func windowShouldClose(_ sender:NSWindow)->Bool {
        guard editor.quitting == nil, !preparing else { return false }
        prepareClose { [weak self] saved in
            guard let self = self else { return }
            if saved { self.window?.close() }
            else { self.resume(); self.showSaveFailure() }
        }
        return false
    }
    func windowWillClose(_ notification:Notification) {
        lifetimeEnded = true
        stopDiscovery()
        web.configuration.userContentController.removeScriptMessageHandler(forName:"editor")
        web.navigationDelegate = nil
        web.uiDelegate = nil
        editor.remove(id)
    }
}
@main
enum Launch {
    static func main() {
        let app = NSApplication.shared
        let editor = Editor()
        app.setActivationPolicy(.regular)
        app.delegate = editor
        withExtendedLifetime(editor) { app.run() }
    }
}
