import Cocoa
import WebKit
import UniformTypeIdentifiers

final class Editor: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler, WKUIDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var active: Process?
    private var discovery: (id: Int, worker: Process)?
    private func stopDiscovery() {
        if let running = discovery?.worker, running.isRunning {running.terminate()}
        discovery = nil
    }
    private var engine = "", sourceDir = "", nodePath = ""
    private let writer = DispatchQueue(label: "editor.requests",qos:.userInitiated)
    private enum CloseRequest {case window, application}
    private var closing: CloseRequest?
    private var mayQuit = false
    private var exporting = false
    private var page: URL!
    private let manuscriptOrders = ["recent","newest","oldest","title"]
    private func stop(_ reason: String) {
        let alert = NSAlert()
        alert.messageText = "편집기를 열지 못했어요"
        alert.informativeText = reason
        alert.runModal()
        mayQuit = true
        NSApp.terminate(nil)
    }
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
        windows.addItem(withTitle:"창 닫기",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        windows.addItem(withTitle:"최소화",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        app.mainMenu = menu
        let root = Bundle.main.resourceURL!
        let fm = FileManager.default
        let builtIn = Bundle.main.object(forInfoDictionaryKey:"WorkspacePath") as? String ?? ""
        let adjacent = Bundle.main.bundleURL.deletingLastPathComponent().path
        // The first access to Documents may require consent. Make the
        // window and its recovery controls available before touching posts.
        let source = builtIn.isEmpty ? adjacent : builtIn
        let bins = ["/opt/homebrew/bin/node","/usr/local/bin/node"]
        guard let node = bins.first(where:fm.isExecutableFile(atPath:)) else {stop("Node.js 22 이상을 설치한 뒤 다시 실행하세요.");return}
        sourceDir = source
        nodePath = node
        engine = root.appendingPathComponent("engine/mac/engine.mjs").path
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
        let preferences = "window.initialAutoMath=\(autoMath);window.initialSort='\(order)';window.missingFaces=\(missing);"
        config.userContentController.addUserScript(WKUserScript(source:preferences,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        config.userContentController.add(self,name:"editor")
        page = root.appendingPathComponent("ui/index.html")
        web = WKWebView(frame:NSRect(x:0,y:0,width:1280,height:806),configuration:config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false
        window = NSWindow(contentRect:web.frame, styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
        window.delegate = self
        window.isReleasedWhenClosed = false
        window.title = "Qxxiit Editor"
        window.contentView = web
        window.contentMinSize = NSSize(width:910,height:585)
        window.setFrameAutosaveName("QxxiitWindow")
        window.center()
        window.makeKeyAndOrderFront(nil)
        app.activate(ignoringOtherApps:true)
        web.loadFileURL(page,allowingReadAccessTo:page.deletingLastPathComponent())
    }
    func applicationShouldHandleReopen(_ sender:NSApplication, hasVisibleWindows flag:Bool)->Bool {
        if let window = window {
            if window.isMiniaturized {window.deminiaturize(nil)}
            window.makeKeyAndOrderFront(nil)
        }
        return true
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.evaluateJavaScript("window.startEditor();void 0") { _,error in
            if error != nil { self.window.title = "Qxxiit Editor · 화면을 시작하지 못했습니다" }
        }
    }
    func deliver(_ result:[String:Any]){
        guard let json = try? JSONSerialization.data(withJSONObject:result) else { return }
        let encoded = json.base64EncodedString()
        web.evaluateJavaScript("window.receive(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('"+encoded+"'), c=>c.charCodeAt(0))))); void 0") { _,err in
            if let error = err as NSError? {
                self.window.title = "Qxxiit Editor · 응답 오류 " + String(error.code)
            } else {self.window.title = "Qxxiit Editor"}
        }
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
        panel.beginSheetModal(for: window) { result in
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
        panel.beginSheetModal(for:window) { result in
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
        if action == "list" {window.title = "Qxxiit Editor · 목록 확인 중"}
        if action == "close" {
            finishClose(saved:cmd["saved"] as? Bool ?? false)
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
            window.title = "Qxxiit Editor · 요청 형식 오류";return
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
        if action == "list" {window.title = "Qxxiit Editor · 원고 읽는 중"}
        // Only initial, read-only discovery may be retried while a system
        // prompt is pending. Mutations always run on the serial queue.
        let initial = action == "list" && (cmd["startup"] as? Bool == true)
        if initial {
            stopDiscovery()
            discovery = (id,worker)
        }
        let queue = initial ? DispatchQueue.global(qos:.userInitiated) : writer
        queue.async {
            defer {
                if initial {DispatchQueue.main.async {if self.discovery?.id == id {self.discovery = nil}}}
            }
            func fail(_ msg:String) {
                DispatchQueue.main.async {self.deliver(["id":id,"ok":false,"error":msg])}
            }
            do {
                if action == "list" {DispatchQueue.main.async {self.window.title = "Qxxiit Editor · 원고 폴더 연결 중"}}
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
                if action == "list" {DispatchQueue.main.async {self.window.title = "Qxxiit Editor · Node.js 실행 중"}}
                worker.currentDirectoryURL = URL(fileURLWithPath:project,isDirectory:true)
                try worker.run()
                DispatchQueue.main.async {
                    if initial && self.discovery?.id != id {
                        if worker.isRunning {worker.terminate()}
                        return
                    }
                    if !initial {self.active = worker}
                    if action == "list" {self.window.title = "Qxxiit Editor · 원고 읽기 준비 중"}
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
                                if action == "list" {DispatchQueue.main.async {
                                    guard !initial || self.discovery?.id == id else {return}
                                    self.window.title = "Qxxiit Editor · " + stage
                                    if initial, let backup = response["backup"] as? Bool {
                                        self.deliver(["startup":id,"stage":stage,"backup":backup])
                                    }
                                }}
                                buffer.removeSubrange(...end)
                                continue
                            }
                            if response["id"] != nil {received = true}
                            DispatchQueue.main.async {self.deliver(response)}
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
        panel.beginSheetModal(for:window) { response in completionHandler(response == .OK ? panel.urls:nil) }
    }
    // Both close and quit flush the editor once. Only quit needs a reply to AppKit.
    private func requestClose(_ request:CloseRequest) {
        if closing == nil {
            closing = request
            web.evaluateJavaScript("window.finishEditing()") { _,error in
                if error != nil { self.finishClose(saved:false) }
            }
        } else if request == .application {
            closing = .application
        }
    }
    private func finishClose(saved:Bool) {
        guard let request = closing else {return}
        var proceed = saved
        if !saved {
            let alert = NSAlert()
            alert.messageText = "원고 저장을 확인하지 못했어요."
            alert.informativeText = "발행이나 저장이 진행 중이면 완료된 뒤 다시 시도하세요."
            alert.addButton(withTitle:"계속 편집")
            if request == .application {
                alert.informativeText += " 저장하지 않고 종료하면 마지막 변경이 사라질 수 있어요."
                alert.addButton(withTitle:"저장하지 않고 종료")
            }
            proceed = alert.runModal() == .alertSecondButtonReturn
        }
        closing = nil
        if request == .window {
            if proceed {window.close()}
            return
        }
        if proceed {stopDiscovery();mayQuit = true}
        NSApp.reply(toApplicationShouldTerminate:proceed)
    }
    func windowShouldClose(_ sender:NSWindow)->Bool {
        if !exporting {requestClose(.window)}
        return false
    }
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply {
        if exporting {return .terminateCancel}
        if mayQuit || web == nil {return .terminateNow}
        requestClose(.application)
        return .terminateLater
    }
    func applicationWillTerminate(_ notification:Notification){mayQuit=true;if let worker=active,worker.isRunning {worker.terminate()}}
}
let app = NSApplication.shared
let editor = Editor()
app.setActivationPolicy(.regular)
app.delegate = editor
app.run()
