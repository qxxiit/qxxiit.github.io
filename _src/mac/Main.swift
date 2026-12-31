import Cocoa
import WebKit
import UniformTypeIdentifiers

private func jsValue(_ value: Any) -> String {
    guard let bytes = try? JSONSerialization.data(withJSONObject:value, options:.fragmentsAllowed) else { return "null" }
    return String(decoding:bytes, as:UTF8.self)
}

var language: String {
    UserDefaults.standard.string(forKey:"EditorLanguage") == "en" ? "en" : "ko"
}
private func ui(_ korean:String, _ english:String) -> String {
    language == "en" ? english : korean
}
private var grouped: Bool { UserDefaults.standard.bool(forKey:"ManuscriptGrouped") }

private enum SidebarPreferences {
    private static let defaults = UserDefaults.standard
    private static let widthKey = "SidebarWidth", autoHideKey = "SidebarAutoHide"
    private static func clamp(_ width:Int) -> Int { min(420,max(200,width)) }
    private static var width:Int { clamp(defaults.object(forKey:widthKey) as? Int ?? 276) }
    private static var autoHide:Bool { defaults.bool(forKey:autoHideKey) }
    static var json:String { jsValue(["width":width,"autoHide":autoHide] as [String:Any]) }

    // Merge only the fields sent by this window. A drag can finish after
    // another window has already changed the visibility mode.
    static func update(width:Int?,autoHide:Bool?) -> Bool {
        var changed = false
        if let width = width.map(clamp), width != self.width {
            defaults.set(width,forKey:widthKey)
            changed = true
        }
        if let autoHide = autoHide, autoHide != self.autoHide {
            defaults.set(autoHide,forKey:autoHideKey)
            changed = true
        }
        return changed
    }
}

// The engine also serves clients other than this app. Only localize known
// startup stages, never document names, article text, or other engine data.
private func startupStage(_ stage:String) -> String {
    guard language == "en" else { return stage }
    switch stage {
    case "보관함 준비 중": return "Preparing library"
    case "초안 폴더 확인 중": return "Checking drafts"
    case "공개 원고 확인 중": return "Checking public posts"
    case "티스토리 백업 확인 중": return "Checking Tistory backup"
    case "원고 목록 정리 중": return "Organizing posts"
    case "원고 불러오기": return "Loading posts"
    case "원고 표시 중": return "Opening library"
    default: return stage
    }
}

final class Editor: NSObject, NSApplicationDelegate {
    private(set) var controllers: [UUID:ManuscriptTab] = [:]
    private var windows: [EditorWindow] = []
    private var closed: [String?] = []
    private var library: ManuscriptTab? { controllers.values.first { !$0.isDocument } }
    private var front: EditorWindow? { NSApp.keyWindow?.windowController as? EditorWindow }
    private(set) var quitting: QuitGroup?
    private var sessions = DocumentSessions()
    private var batchKeys: Set<String> = []
    let requests = RequestQueues()
    private var source = "", node = ""
    private var terminating = false
    private var menuTitles: [(item:NSMenuItem, ko:String, en:String)] = []
    private var languageItems: [String:NSMenuItem] = [:]

    @discardableResult
    private func item(_ menu:NSMenu, _ ko:String, _ en:String, _ action:Selector? = nil, _ key:String = "") -> NSMenuItem {
        let item = menu.addItem(withTitle:ui(ko,en),action:action,keyEquivalent:key)
        menuTitles.append((item,ko,en))
        return item
    }
    @objc private func selectLanguage(_ sender:NSMenuItem) {
        if let code = sender.representedObject as? String { changeLanguage(code) }
    }
    func changeLanguage(_ code:String) {
        guard languageItems[code] != nil, code != language else { return }
        UserDefaults.standard.set(code,forKey:"EditorLanguage")
        // Keep AppKit's live window list, first responder and tab groups.
        for label in menuTitles {
            let title = ui(label.ko,label.en)
            label.item.title = title
            label.item.submenu?.title = title
        }
        for (key,item) in languageItems { item.state = key == code ? .on : .off }
        for controller in controllers.values { controller.updateLanguage() }
        for host in windows { host.refresh() }
    }
    func changeGrouping(_ enabled:Bool, from sender:UUID) {
        UserDefaults.standard.set(enabled,forKey:"ManuscriptGrouped")
        for controller in controllers.values where controller.id != sender {
            controller.updateGrouping()
        }
    }
    func changeSidebar(width:Int?,autoHide:Bool?) {
        guard SidebarPreferences.update(width:width,autoHide:autoHide) else { return }
        let snapshot = SidebarPreferences.json
        for controller in controllers.values { controller.updateSidebar(snapshot) }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let app = NSApplication.shared
        NSWindow.allowsAutomaticWindowTabbing = false
        let menu = NSMenu()
        let file = NSMenu()
        menu.addItem(withTitle:"Qxxiit",action:nil,keyEquivalent:"").submenu = file
        item(file,"Qxxiit Editor 가리기","Hide Qxxiit Editor",#selector(NSApplication.hide(_:)),"h")
        file.addItem(.separator())
        item(file,"Qxxiit Editor 종료","Quit Qxxiit Editor",#selector(NSApplication.terminate(_:)),"q")
        let edit = NSMenu(title:ui("편집","Edit"))
        item(menu,"편집","Edit").submenu = edit
        for (ko,en,selector,key) in [("실행 취소","Undo","undo:","z"),("다시 실행","Redo","redo:","Z"),("잘라내기","Cut","cut:","x"),("복사","Copy","copy:","c"),("붙여넣기","Paste","paste:","v"),("전체 선택","Select All","selectAll:","a")] {
            item(edit,ko,en,NSSelectorFromString(selector),key)
        }
        let langs = NSMenu(title:ui("언어","Language"))
        item(menu,"언어","Language").submenu = langs
        for (code,label) in [("ko","한국어"),("en","English")] {
            let choice = langs.addItem(withTitle:label,action:#selector(selectLanguage(_:)),keyEquivalent:"")
            choice.target = self
            choice.representedObject = code
            choice.state = language == code ? .on : .off
            languageItems[code] = choice
        }
        let windows = NSMenu(title:ui("창","Window"))
        item(menu,"창","Window").submenu = windows
        item(windows,"보관함 보기","Show Library",#selector(showLibrary)).target = self
        item(windows,"새 탭","New Tab",#selector(newTab),"t").target = self
        let reopen = item(windows,"닫은 탭 다시 열기","Reopen Closed Tab",#selector(reopenTab),"t")
        reopen.target = self
        reopen.keyEquivalentModifierMask = [.command,.shift]
        item(windows,"탭 닫기","Close Tab",#selector(closeTab),"w").target = self
        let closeWindow = item(windows,"창 닫기","Close Window",#selector(NSWindow.performClose(_:)),"w")
        closeWindow.keyEquivalentModifierMask = [.command,.shift]
        item(windows,"최소화","Minimize",#selector(NSWindow.performMiniaturize(_:)),"m")
        windows.addItem(.separator())
        let previous = item(windows,"이전 탭 보기","Show Previous Tab",#selector(previousTab),"\t")
        previous.target = self
        previous.keyEquivalentModifierMask = [.control,.shift]
        let next = item(windows,"다음 탭 보기","Show Next Tab",#selector(nextTab),"\t")
        next.target = self
        next.keyEquivalentModifierMask = [.control]
        app.mainMenu = menu
        app.windowsMenu = windows
        // WebKit consumes Control-Tab as focus traversal before the Window
        // menu sees it. Intercept only these two chords in editor windows.
        NSEvent.addLocalMonitorForEvents(matching:.keyDown) { event in
            let flags = event.modifierFlags.intersection([.control,.option,.command,.shift])
            guard event.keyCode == 48, flags == [.control] || flags == [.control,.shift],
                  let host = event.window?.windowController as? EditorWindow,
                  event.window?.attachedSheet == nil else { return event }
            host.step(flags.contains(.shift) ? -1 : 1)
            return nil
        }
        let builtIn = Bundle.main.object(forInfoDictionaryKey:"WorkspacePath") as? String ?? ""
        source = builtIn.isEmpty ? Bundle.main.bundleURL.deletingLastPathComponent().path : builtIn
        guard let binary = ["/opt/homebrew/bin/node","/usr/local/bin/node"].first(where: FileManager.default.isExecutableFile(atPath:)) else {
            let alert = NSAlert()
            alert.messageText = ui("Node.js 22 이상을 설치한 뒤 다시 실행하세요.","Install Node.js 22 or later, then reopen the app.")
            alert.runModal()
            app.terminate(nil)
            return
        }
        node = binary
        restore()
        app.activate(ignoringOtherApps:true)
    }

    @objc func showLibrary() {
        guard quitting == nil else { return }
        if let library = library { library.focus(); return }
        open(document:false)
    }
    @objc func newTab() { open(in:front) }
    @objc func closeTab() {
        guard let tab = front?.current else { return }
        tab.host.closeTab(tab.id)
    }
    @objc func nextTab() { front?.step(1) }
    @objc func previousTab() { front?.step(-1) }
    @objc func reopenTab() {
        guard quitting == nil, front?.busy != true, let entry = closed.popLast() else { return }
        open(key:entry,in:front)
    }
    func recordClosed(_ tab:ManuscriptTab) {
        closed.append(tab.placeholder ? nil : tab.key)
        if closed.count > 30 { closed.removeFirst() }
    }
    func applicationShouldHandleReopen(_ sender:NSApplication, hasVisibleWindows flag:Bool)->Bool {
        if !flag { showLibrary() }
        return true
    }
    func makeWindow(document:Bool) -> EditorWindow {
        let host = EditorWindow(editor:self,document:document)
        windows.append(host)
        return host
    }
    func removeWindow(_ host:EditorWindow) {
        windows.removeAll { $0 === host }
        remember()
    }
    @discardableResult
    func open(document:Bool = true, key:String? = nil, in host:EditorWindow? = nil,
              select:Bool = true, restoring:Bool = false) -> ManuscriptTab? {
        guard quitting == nil, host?.busy != true else { return nil }
        let id = UUID()
        if let key = key, !claim(key,for:id) { return nil }
        let target = host ?? makeWindow(document:document)
        let tab = ManuscriptTab(id:id,editor:self,host:target,source:source,node:node,document:document,restoring:restoring)
        controllers[id] = tab
        tab.load(initial:key,selected:select)
        target.attach(tab,select:select)
        if select && !restoring { target.focus(id) }
        return tab
    }

    // Keep only IDs in the local preferences. In particular a closed locked
    // document is available via Reopen only during this process's lifetime.
    private let sessionKey = "EditorTabSessionV1"
    func remember(force:Bool = false) {
        guard !terminating, force || !controllers.values.contains(where:{ $0.restoring && !$0.startupFailed }) else { return }
        let groups = windows.compactMap(\.session)
        if let data = try? JSONEncoder().encode(groups) {
            UserDefaults.standard.set(data,forKey:sessionKey)
        }
    }
    private func restore() {
        guard let data = UserDefaults.standard.data(forKey:sessionKey),
              let groups = try? JSONDecoder().decode([RestoredWindow].self,from:data)
        else { showLibrary(); return }
        var seen = Set<String>()
        for group in groups {
            let keys = group.keys.filter { seen.insert($0).inserted }
            guard !keys.isEmpty else { continue }
            let isLibrary = group.library && library == nil
            let host = makeWindow(document:!isLibrary)
            for (index,key) in keys.enumerated() {
                open(document:!isLibrary || index != 0,key:key,in:host,
                     select:index == min(group.selected,keys.count-1),restoring:true)
            }
            if let selected = host.current { host.focus(selected.id) }
        }
        if windows.isEmpty { showLibrary() }
    }
    func skipRestore(_ tab:ManuscriptTab) {
        guard tab.restoring else { return }
        tab.restoring = false
        guard quitting == nil, !tab.host.busy, !tab.preparing else {
            sessions.release(tab.id)
            return
        }
        tab.host.discard(tab)
        if windows.isEmpty { showLibrary() }
        remember()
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
        if action == "trash", let key = key { closed.removeAll { $0 == key } }
        for controller in controllers.values where controller.id != sender {
            controller.libraryChanged(action:action,key:key)
        }
    }
    // Only one live tab polls the blog. Keep the queue in memory and hand
    // polling to another ready WebView if this one closes or terminates.
    private var publicationReaders: [UUID] = []
    func publicationReady(_ id:UUID, ready:Bool) {
        let old = publicationReaders.first
        if ready {
            if !publicationReaders.contains(id) { publicationReaders.append(id) }
        } else {
            publicationReaders.removeAll { $0 == id }
        }
        if let next = publicationReaders.first, next != old {
            controllers[next]?.web.evaluateJavaScript("window.setPublicationLeader?.(true);void 0")
        }
    }
    // Relay status between the app's local WebViews without persisting it
    // in a session or writing it into the site.
    func relayPublication(from sender:UUID, key:String? = nil, publication:[String:Any]? = nil) {
        let script: String
        if let key = key {
            let value = publication.map(jsValue) ?? "null"
            script = "window.publicationChanged?.(\(jsValue(key)),\(value));void 0"
        } else {
            script = "window.reportPublication?.();void 0"
        }
        for controller in controllers.values where controller.id != sender {
            controller.web.evaluateJavaScript(script)
        }
    }
    func remove(_ id:UUID) {
        sessions.release(id)
        let tab = controllers.removeValue(forKey:id)
        tab?.dispose()
        publicationReady(id,ready:false)
        if tab?.restoring == true { remember() }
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
            remember(force:true)
            terminating = true
            NSApp.reply(toApplicationShouldTerminate:true)
        }
    }
}

final class TabWebView: WKWebView {
    private let history = UndoManager()
    override var undoManager: UndoManager? { history }
}

final class ManuscriptTab: NSObject, WKNavigationDelegate, WKScriptMessageHandler, WKUIDelegate {
    let id: UUID
    let isDocument: Bool
    private unowned let editor: Editor
    private let sourceDir: String
    private let nodePath: String
    private let engine = Bundle.main.resourceURL!.appendingPathComponent("engine/mac/engine.mjs").path
    private let page = Bundle.main.resourceURL!.appendingPathComponent("ui/index.html")
    var host: EditorWindow
    private var hostWindow: NSWindow { host.window! }
    private(set) var web: TabWebView!
    private var discovery: (id:Int, worker:Process)?
    private var lifetimeEnded = false
    private var exporting = false
    private var ready = false
    private var pendingLayout: Bool?
    private var refreshNeeded = false
    private var closeToken: String?
    private var closeReply: ((Bool) -> Void)?
    private var manuscriptTitle: String?
    var restoring: Bool
    private(set) var key: String?
    private(set) var locked = false
    private(set) var placeholder = false
    private(set) var startupFailed = false
    private var pausedStartup = false
    private var dirty = false
    private var publication: TabStrip.Publication?
    private var composing = false
    private var inputSource: NSTextInputSourceIdentifier?
    private weak var responder: NSResponder?
    private var status: String? { didSet { if host.current === self { host.window?.title = documentTitle } } }
    var documentTitle: String {
        if let status = status { return status }
        guard let title = manuscriptTitle else { return "Qxxiit Editor" }
        return (title.isEmpty ? ui("제목 없음","Untitled") : title) + " · Qxxiit Editor"
    }
    var item: TabStrip.Item {
        let caption = manuscriptTitle.map { $0.isEmpty ? ui("제목 없음","Untitled") : $0 }
            ?? (isDocument ? ui("새 탭","New Tab") : ui("보관함","Library"))
        return TabStrip.Item(id:id,title:caption,dirty:dirty,locked:locked,publication:publication)
    }
    private let studyImport = StudyImport()
    private let manuscriptOrders = ["recent","newest","oldest","title"]
    var preparing: Bool { closeToken != nil }

    init(id:UUID, editor:Editor, host:EditorWindow, source:String, node:String, document:Bool, restoring:Bool) {
        self.id = id
        self.editor = editor
        self.host = host
        sourceDir = source
        nodePath = node
        isDocument = document
        self.restoring = restoring
        super.init()
    }

    func load(initial:String?, selected:Bool) {
        let config = WKWebViewConfiguration()
        config.preferences.inactiveSchedulingPolicy = .none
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
        let preferences = "window.editorLanguage='\(language)';window.initialGrouped=\(grouped);window.initialSidebar=\(SidebarPreferences.json);window.initialAutoMath=\(autoMath);window.initialSort='\(order)';window.missingFaces=\(missing);window.documentWindow=\(isDocument);window.initialDocumentKey=\(identity);window.restoringTab=\(restoring);window.initialTabActive=\(selected);"
        config.userContentController.addUserScript(WKUserScript(source:preferences,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        config.userContentController.add(self,name:"editor")
        config.userContentController.add(self,name:"editorLanguage")
        web = TabWebView(frame:.zero,configuration:config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false
        web.loadFileURL(page,allowingReadAccessTo:page.deletingLastPathComponent())
    }
    func focus() {
        if !lifetimeEnded { host.focus(id) }
    }
    func deactivate() {
        guard !lifetimeEnded else { return }
        if let field = hostWindow.firstResponder as? NSView, field === web || field.isDescendant(of:web) {
            responder = field
            inputSource = field.inputContext?.selectedKeyboardInputSource
        }
        web.evaluateJavaScript("window.setTabActive?.(false);void 0")
    }
    func activate() {
        web.isHidden = false
        hostWindow.makeFirstResponder(responder ?? web)
        if hostWindow.isKeyWindow, let source = inputSource, let context = (hostWindow.firstResponder as? NSView)?.inputContext,
           source != context.selectedKeyboardInputSource {
            context.selectedKeyboardInputSource = source
        }
        web.evaluateJavaScript("window.setTabActive?.(true);void 0")
    }
    private func documentMenu(key:String) {
        let menu = NSMenu()
        for (i,title) in [ui("새 창에서 열기","Open in New Window"),ui("새 탭에서 열기","Open in New Tab")].enumerated() {
            let item = menu.addItem(withTitle:title,action:#selector(openEntry(_:)),keyEquivalent:"")
            item.target = self
            item.representedObject = key
            item.tag = i
        }
        menu.popUp(positioning:nil,at:NSEvent.mouseLocation,in:nil)
    }
    @objc private func openEntry(_ sender:NSMenuItem) {
        guard let key = sender.representedObject as? String else { return }
        editor.open(key:key,in:sender.tag == 1 ? host : nil)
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
    func updateLanguage() {
        web.evaluateJavaScript("window.setEditorLanguage?.('\(language)');void 0")
    }
    func updateGrouping() {
        web.evaluateJavaScript("window.setGrouped?.(\(grouped));void 0")
    }
    func updateSidebar(_ snapshot:String) {
        guard !lifetimeEnded else { return }
        web.evaluateJavaScript("window.setSidebarPreferences?.(\(snapshot));void 0")
    }
    private func stopDiscovery() {
        if let worker = discovery?.worker,worker.isRunning { worker.terminate() }
        discovery = nil
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // A sibling may have changed preferences while this tab was loading.
        let startup = """
        if (window.editorLanguage !== '\(language)') window.setEditorLanguage?.('\(language)');
        if (window.initialGrouped !== \(grouped)) window.setGrouped?.(\(grouped));
        window.setSidebarPreferences?.(\(SidebarPreferences.json));
        window.setTabActive?.(\(host.current === self));
        window.startEditor();void 0
        """
        webView.evaluateJavaScript(startup) { [weak self] _,error in
            if error != nil { self?.status = ui("Qxxiit Editor · 화면을 시작하지 못했습니다","Qxxiit Editor · Could not start the editor") }
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView) {
        editor.publicationReady(id,ready:false)
        status = ui("편집기 응답 중단 · 원고 저장을 확인하세요","Editor stopped responding · Check your saved work")
        if let token = closeToken { finishClose(token:token,saved:false) }
    }
    private func deliver(_ result:[String:Any]){
        guard !lifetimeEnded, let json = try? JSONSerialization.data(withJSONObject:result) else { return }
        let encoded = json.base64EncodedString()
        web.evaluateJavaScript("window.receive(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('"+encoded+"'), c=>c.charCodeAt(0))))); void 0") { [weak self] _,err in
            guard let self = self, !self.lifetimeEnded else { return }
            if let error = err as NSError? {
                self.status = ui("Qxxiit Editor · 응답 오류 ","Qxxiit Editor · Response error ") + String(error.code)
            } else {self.status = nil}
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
            case "new" where doc?["unsaved"] as? Bool == true:
                break // Window-local placeholder. The first save notifies peers.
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
        panel.title = backup ? ui("티스토리 백업 연결","Connect Tistory Backup") : ui("원고 폴더 연결","Connect Posts Folder")
        panel.prompt = ui("이 폴더 선택","Choose This Folder")
        panel.message = backup ? ui("잠긴 글을 불러올 기존 private-backups 폴더를 선택하세요.","Choose the existing private-backups folder to load locked posts.") : ui("qxxiit-pages 안의 _src 폴더를 선택하세요. 원고를 읽고 이 폴더에 초안을 저장합니다.","Choose the _src folder in qxxiit-pages. The editor reads posts and saves drafts there.")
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
                self.deliver(["id":id,"ok":false,"error":backup ? ui("기존 private-backups 폴더를 선택하세요.","Choose the existing private-backups folder.") : ui("qxxiit-pages 안의 _src 폴더를 선택하세요.","Choose the _src folder in qxxiit-pages.")]);return
            }
            self.deliver(["id":id,"ok":true,"value":true])
        }
    }
    private func saveMarkdown(_ cmd:[String:Any], id:Int){
        guard !exporting, let markdown = cmd["md"] as? String else {
            deliver(["id":id,"ok":false,"error":ui("이미 저장 창을 열었습니다.","A save dialog is already open.")]);return
        }
        exporting = true
        let panel = NSSavePanel()
        let plain = cmd["format"] as? String == "text"
        let rich = cmd["format"] as? String == "rich"
        let ext = rich ? "qxxiit" : (plain ? "txt" : "md")
        let title = (cmd["title"] as? String ?? "").components(separatedBy:CharacterSet(charactersIn:"/:").union(.controlCharacters)).joined(separator:"-").trimmingCharacters(in:CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn:".")))
        let secret = cmd["secret"] as? Bool == true
        panel.title = rich ? ui("서식 있는 원고 내보내기","Export Rich Text") : (plain ? ui("텍스트 내보내기","Export Plain Text") : ui("Markdown 내보내기","Export Markdown"))
        panel.nameFieldStringValue = (secret || title.isEmpty ? "qxxiit" : String(title.prefix(64))) + "." + ext
        panel.allowedContentTypes = [UTType(filenameExtension:ext) ?? (rich ? .data : .plainText)]
        panel.canCreateDirectories = true
        let detail: String
        if rich {
            detail = ui("제목, 본문, 서식과 첨부 이미지를 .qxxiit 파일에 함께 저장합니다. 파일을 다시 열면 새 초안으로 가져옵니다.","The .qxxiit file includes the title, text, formatting, and images. Opening the file imports a new draft.")
        } else {
            detail = plain ? ui("본문을 UTF-8 텍스트로 저장합니다. 이미지는 텍스트 데이터로 포함됩니다.","Save the body as UTF-8 text, including images encoded as text.") : ui("제목과 본문을 Markdown 파일로 저장합니다. 첨부한 이미지가 포함됩니다.","Save the title, body, and attached images as Markdown.")
        }
        panel.message = secret ? ui("잠긴 원고를 비밀번호 없이 저장합니다. 나만 볼 수 있는 폴더를 선택하세요. ","This copy of your locked post will have no password. Choose a folder only you can access. ") + detail : detail
        panel.beginSheetModal(for:hostWindow) { result in
            self.exporting = false
            guard result == .OK, let url = panel.url else {
                self.deliver(["id":id,"ok":true,"value":false]);return
            }
            do {
                try Data(markdown.utf8).write(to:url,options:.atomic)
                self.deliver(["id":id,"ok":true,"value":true])
            } catch {
                self.deliver(["id":id,"ok":false,"error":ui("저장하지 못했어요. 저장 위치와 여유 공간을 확인하세요.","Could not save. Check the destination and available disk space.")])
            }
        }
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage){
        guard !lifetimeEnded else { return }
        guard message.frameInfo.isMainFrame, web.url?.standardizedFileURL.path == page.standardizedFileURL.path else { return }
        if message.name == "editorLanguage" {
            if let code = message.body as? String { editor.changeLanguage(code) }
            return
        }
        guard let cmd = message.body as? [String:Any],let action = cmd["action"] as? String else {return}
        let key = cmd["key"] as? String ?? (cmd["input"] as? [String:Any])?["key"] as? String
        switch action {
        case "studyPDFOpen","studyPDFPage","studyPDFClose","studyPDFFormula","studyPDFCrop","studyPDFRescan":
            studyImport.handle(cmd) { [weak self] result in self?.deliver(result) }
            return
        case "studySummary":
            guard let requestID=cmd["id"] as? Int else {return}
            let sample=cmd["text"] as? String ?? ""
            StudySummary.generate(sample,english:cmd["english"] as? Bool == true) { [weak self] answer in
                self?.deliver(["id":requestID,"ok":true,"value":answer ?? ""])
            }
            return
        case "restoreFailed":
            startupFailed = true
            editor.remember()
            return
        case "skipRestore":
            // If a simultaneous quit fails, this is now a usable empty tab.
            ready = true
            editor.skipRestore(self)
            return
        case "composing":
            composing = cmd["active"] as? Bool == true
            return
        case "moveDocument":
            if let key = key, key == self.key { host.moveDocument(self,asTab:cmd["tab"] as? Bool == true) }
            return
        case "ready":
            ready = true
            restoring = false
            editor.publicationReady(id,ready:true)
            editor.remember()
            if refreshNeeded { refreshNeeded = false; libraryChanged(action:"refresh",key:nil) }
            if let studio = pendingLayout { pendingLayout = nil; requestLayout(studio:studio) }
            return
        case "openWindow","documentMenu":
            defer {
                if action == "documentMenu", !lifetimeEnded {
                    web.evaluateJavaScript("window.sidebarMenuClosed?.();void 0")
                }
            }
            guard let key = key, !preparing else { return }
            if action == "documentMenu" { documentMenu(key:key) }
            else { editor.open(key:key,in:cmd["tab"] as? Bool == true ? host : nil) }
            return
        case "claimDocument":
            if let key = key, let request = cmd["id"] as? Int {
                deliver(["id":request,"ok":true,"value":editor.claim(key,for:id)])
            }
            return
        case "cancelClaim":
            if let key = key { editor.cancel(key,for:id) }
            return
        case "publicationChanged":
            guard let key = key else { return }
            editor.relayPublication(from:id,key:key,publication:cmd["publication"] as? [String:Any])
            return
        case "requestPublications":
            editor.relayPublication(from:id)
            return
        case "activeDocument":
            if editor.activate(key,for:id) {
                let title = (cmd["title"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
                manuscriptTitle = key == nil ? nil : String(title.prefix(80))
                let previousKey = self.key, wasLocked = locked
                self.key = key
                locked = key != nil && cmd["locked"] as? Bool != false
                dirty = cmd["dirty"] as? Bool == true
                publication = key == nil ? nil : TabStrip.Publication(cmd["publication"])
                placeholder = cmd["placeholder"] as? Bool == true
                host.refresh()
                if previousKey != key || wasLocked != locked { editor.remember() }
            }
            return
        case "manageLayout":
            editor.manageLayout(studio:cmd["studio"] as? Bool == true)
            return
        case "setGrouped":
            if let enabled = cmd["enabled"] as? Bool { editor.changeGrouping(enabled,from:id) }
            return
        case "setSidebar":
            editor.changeSidebar(width:cmd["width"] as? Int,autoHide:cmd["autoHide"] as? Bool)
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
            status = ui("Qxxiit Editor · 요청 형식 오류","Qxxiit Editor · Invalid request");return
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
            status = ui("Qxxiit Editor · 원고 읽는 중","Qxxiit Editor · Reading posts")
        }
        var lanes = Set<String>()
        if let key = key, action != "checkPublications" { lanes.insert(key) }
        if ["home","saveHome","publishHome"].contains(action) {
            guard !isDocument else {
                deliver(["id":id,"ok":false,"error":ui("보관함 창에서 페이지를 편집하세요.","Edit pages in the library window.")])
                return
            }
            lanes.insert("@layout")
        }
        if action == "publishBatch" {
            let keys = Set((cmd["input"] as? [[String:Any]] ?? []).compactMap{$0["key"] as? String})
            guard editor.beginBatch(keys,from:self.id) else {
                deliver(["id":id,"ok":false,"error":ui("다른 창에서 열어 둔 원고를 닫고 다시 시도하세요.","Close the posts open in other windows and try again.")])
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
                if initial {DispatchQueue.main.async {self.status = ui("Qxxiit Editor · 원고 폴더 연결 중","Qxxiit Editor · Connecting to posts folder")}}
                if action == "list" {
                    // Make file access visible as a request by the foreground
                    // application before handing the project to the child.
                    do {
                        let names = try FileManager.default.contentsOfDirectory(atPath:project + "/posts")
                        guard names.contains(where: { $0.hasSuffix(".md.enc") }) || FileManager.default.fileExists(atPath:project + "/.private/keys/post-source.key") else {
                            fail(ui("원고가 있는 기존 qxxiit-pages의 _src 폴더를 확인하세요.","Check the existing _src folder containing posts in qxxiit-pages."));return
                        }
                    } catch {
                        fail(ui("원고 폴더를 열지 못했어요. 폴더 위치와 접근 권한을 확인하세요.","Could not open the posts folder. Check its location and permissions."))
                        return
                    }
                }
                if initial {DispatchQueue.main.async {self.status = ui("Qxxiit Editor · Node.js 실행 중","Qxxiit Editor · Starting Node.js")}}
                worker.currentDirectoryURL = URL(fileURLWithPath:project,isDirectory:true)
                try worker.run()
                DispatchQueue.main.async {
                    if initial && self.discovery?.id != id {
                        if worker.isRunning {worker.terminate()}
                        return
                    }
                    if initial {self.status = ui("Qxxiit Editor · 원고 읽기 준비 중","Qxxiit Editor · Preparing to load posts")}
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
                                    let label = startupStage(stage)
                                    self.status = "Qxxiit Editor · " + label
                                    if let backup = response["backup"] as? Bool {
                                        self.deliver(["startup":id,"stage":label,"backup":backup])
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
                if !received {fail(ui("원고 폴더 접근 권한을 확인하세요. 실행 결과 ","Check access to the posts folder. Exit code ") + String(worker.terminationStatus))}
            } catch {fail(ui("편집기 통신 오류 ","Editor communication error ") + String((error as NSError).code))}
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
        guard !preparing, !exporting, !composing, hostWindow.attachedSheet == nil else { reply(false); return }
        let token = UUID().uuidString
        closeToken = token
        if !ready && key == nil && !dirty {
            // No editable data yet. Keep a late startup from accepting input
            // after this member has acknowledged a multi-tab close.
            pausedStartup = true
            web.isHidden = true
            reply(true)
            return
        }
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
        if pausedStartup {
            pausedStartup = false
            if host.current === self { activate() }
            return
        }
        web.evaluateJavaScript("window.resumeEditing('\(token)');void 0")
    }
    func showSaveFailure() {
        focus()
        guard hostWindow.attachedSheet == nil else { return }
        let alert = NSAlert()
        alert.messageText = ui("원고 저장을 확인하지 못했어요.","Could not confirm that your work was saved.")
        alert.informativeText = ui("탭을 열어 두었습니다. 이 탭의 저장 상태와 진행 중인 작업을 확인한 뒤 다시 시도하세요.","This tab is still open. Check its save status and any ongoing tasks, then try again.")
        alert.addButton(withTitle:ui("계속 편집","Continue Editing"))
        alert.beginSheetModal(for:hostWindow)
    }
    func dispose() {
        lifetimeEnded = true
        stopDiscovery()
        web.configuration.userContentController.removeScriptMessageHandler(forName:"editor")
        web.configuration.userContentController.removeScriptMessageHandler(forName:"editorLanguage")
        web.navigationDelegate = nil
        web.uiDelegate = nil
        web.stopLoading()
        web.removeFromSuperview()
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
