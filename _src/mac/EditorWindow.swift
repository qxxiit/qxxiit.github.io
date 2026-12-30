import Cocoa
import WebKit

// A window owns one strip. Each tab keeps its WKWebView mounted in the
// same content well, including while a different tab has keyboard focus.
final class EditorWindow: NSWindowController, NSWindowDelegate {
    private unowned let editor: Editor
    private let strip = TabStrip(frame:.zero)
    private let well = NSView()
    private var order = TabOrder()
    private var closing = false
    var tabs: [ManuscriptTab] { order.ids.compactMap { editor.controllers[$0] } }
    var current: ManuscriptTab? { order.selected.flatMap { editor.controllers[$0] } }
    var busy: Bool { closing || editor.quitting != nil }
    var session: RestoredWindow? {
        let all = tabs
        return RestoredWindow(tabs:all.map { ($0.key,$0.locked) },
                              selectedIndex:order.ids.firstIndex(where:{ $0 == order.selected }) ?? 0,
                              library:all.contains(where:{ !$0.isDocument }))
    }

    init(editor:Editor, document:Bool) {
        self.editor = editor
        let height:CGFloat = 38
        let frame = NSRect(x:0,y:0,width:document ? 840 : 1280,height:806+height)
        let win = NSWindow(contentRect:frame,styleMask:[.titled,.closable,.resizable,.miniaturizable,.fullSizeContentView],
                           backing:.buffered,defer:false)
        super.init(window:win)
        win.delegate = self
        win.isReleasedWhenClosed = false
        win.isRestorable = false
        win.tabbingMode = .disallowed
        win.titleVisibility = .hidden
        win.titlebarAppearsTransparent = true
        win.titlebarSeparatorStyle = .none
        win.contentMinSize = NSSize(width:document ? 600 : 910,height:585+height)
        if !document { win.setFrameAutosaveName("QxxiitWindow") }
        win.center()
        if document, let parent = NSApp.keyWindow {
            win.cascadeTopLeft(from:NSPoint(x:parent.frame.minX+22,y:parent.frame.maxY-22))
        }
        let root = win.contentView!
        let bounds = root.bounds
        well.frame = NSRect(x:0,y:0,width:bounds.width,height:bounds.height-height)
        well.autoresizingMask = [.width,.height]
        root.addSubview(well)
        let edge = win.standardWindowButton(.zoomButton).map { root.convert($0.bounds,from:$0).maxX + 12 } ?? 80
        let inset = max(80,edge)
        strip.frame = NSRect(x:inset,y:bounds.height-height,width:bounds.width-inset-6,height:height)
        strip.autoresizingMask = [.width,.minYMargin]
        root.addSubview(strip)
        strip.onAdd = { [weak self] in
            guard let self = self else { return }
            self.editor.open(in:self)
        }
        strip.onSelect = { [weak self] id in self?.select(id) }
        strip.onClose = { [weak self] id in self?.closeTab(id) }
        strip.onMove = { [weak self] id,index in
            guard let self = self, !self.busy else { return }
            self.order.move(id,to:index)
            self.refresh()
            self.editor.remember()
        }
    }
    required init?(coder:NSCoder) { fatalError("No nib") }

    func refresh() {
        window?.title = current?.documentTitle ?? "Qxxiit Editor"
        strip.update(tabs.map(\.item),selected:order.selected,english:language=="en")
    }
    func attach(_ tab:ManuscriptTab, select:Bool = true) {
        let old = current
        tab.host = self
        let page = tab.web!
        page.isHidden = true
        page.frame = well.bounds
        page.autoresizingMask = [.width,.height]
        well.addSubview(page)
        order.add(tab.id,select:select)
        transition(from:old)
    }
    func select(_ id:UUID) {
        guard !busy, order.selected != id, order.ids.contains(id) else { return }
        let old = current
        order.select(id)
        transition(from:old)
    }
    func step(_ offset:Int) {
        if let id = order.next(offset) { select(id) }
    }
    private func transition(from old:ManuscriptTab?) {
        let next = current
        if old !== next {
            old?.deactivate()
            next?.activate()
            old?.web.isHidden = true
        }
        refresh()
        editor.remember()
    }
    func focus(_ id:UUID) {
        guard let win = window else { return }
        if win.isMiniaturized { win.deminiaturize(nil) }
        select(id)
        win.makeKeyAndOrderFront(nil)
    }
    func windowWillReturnUndoManager(_ window:NSWindow) -> UndoManager? { current?.web.undoManager }

    // A move from the document menu transfers the existing view, never the
    // manuscript's contents. A drag on the strip can only change the order.
    func moveDocument(_ tab:ManuscriptTab, asTab:Bool) {
        guard !busy, current === tab, !tab.preparing else { return }
        let index = order.ids.firstIndex(of:tab.id)!
        guard let blank = editor.open(in:self,select:false) else { return }
        order.move(blank.id,to:index)
        if asTab {
            order.move(tab.id,to:order.ids.count-1)
            refresh()
        } else {
            detach(tab)
            let destination = editor.makeWindow(document:true)
            destination.attach(tab)
            destination.focus(tab.id)
        }
        editor.remember()
    }
    private func detach(_ tab:ManuscriptTab) {
        let old = current
        order.remove(tab.id)
        transition(from:old)
        tab.web.removeFromSuperview()
    }
    func discard(_ tab:ManuscriptTab) {
        detach(tab)
        editor.remove(tab.id)
        if order.ids.isEmpty { window?.close() }
    }
    func closeTab(_ id:UUID) {
        guard !busy, let tab = editor.controllers[id], tab.host === self, !tab.preparing else { return }
        tab.prepareClose { [weak self,weak tab] saved in
            guard let self = self, let tab = tab else { return }
            if saved {
                self.editor.recordClosed(tab)
                self.discard(tab)
            } else {
                tab.resume()
                tab.showSaveFailure()
            }
        }
    }
    func windowShouldClose(_ sender:NSWindow) -> Bool {
        guard !busy, !tabs.contains(where:\.preparing) else { return false }
        let batch = tabs
        if batch.isEmpty { return true }
        closing = true
        var group = QuitGroup(batch.map(\.id))
        for tab in batch {
            tab.prepareClose { [weak self] saved in
                guard let self = self, group.receive(from:tab.id,saved:saved) else { return }
                self.closing = false
                if let id = group.failure {
                    for item in batch { item.resume() }
                    self.editor.controllers[id]?.showSaveFailure()
                } else {
                    for item in batch { self.editor.recordClosed(item) }
                    sender.close()
                }
            }
        }
        return false
    }
    func windowWillClose(_ notification:Notification) {
        for tab in tabs { editor.remove(tab.id) }
        editor.removeWindow(self)
    }
}
