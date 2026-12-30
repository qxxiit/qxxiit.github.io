import Cocoa

// These buttons never become first responder. In particular, clicking a close
// button or reordering the row must not end the editor's input session.
final class TabStrip: NSView {
    struct Publication {
        enum State: String { case draft, modified, uploading, published, failed, check, unknown }
        let state: State
        let label: String
        let detail: String

        init?(_ value:Any?) {
            guard let data = value as? [String:Any], let raw = data["state"] as? String,
                  let state = State(rawValue:raw), let label = data["label"] as? String,
                  !label.isEmpty else { return nil }
            self.state = state
            self.label = String(label.prefix(120))
            self.detail = String((data["detail"] as? String ?? "").prefix(512))
        }
    }

    struct Item {
        let id: UUID
        let title: String
        let dirty: Bool
        let locked: Bool
        var publication: Publication?
    }

    var onSelect: ((UUID) -> Void)?
    var onClose: ((UUID) -> Void)?
    var onAdd: (() -> Void)?
    var onMove: ((UUID,Int) -> Void)?

    private let viewport = Viewport()
    private let row = NSView()
    private let plus = NSButton()
    private var tabs: [Tab] = []
    private var selected: UUID?
    private var revealSelection = false
    private var pitch: CGFloat = 0
    private var drag: (tab:Tab, x:CGFloat, grip:CGFloat, slot:Int)?
    private var scrollTimer: Timer?

    override init(frame:NSRect) {
        super.init(frame:frame)
        viewport.drawsBackground = false
        viewport.automaticallyAdjustsContentInsets = false
        viewport.horizontalScrollElasticity = .none
        viewport.documentView = row
        addSubview(viewport)
        Self.configure(plus,symbol:"plus",size:14)
        plus.target = self
        plus.action = #selector(addTab)
        addSubview(plus)
        NSWorkspace.shared.notificationCenter.addObserver(self,selector:#selector(motionChanged),
            name:NSWorkspace.accessibilityDisplayOptionsDidChangeNotification,object:nil)
    }
    required init?(coder:NSCoder) { fatalError("No nib") }

    private static func configure(_ button:NSButton,symbol:String,size:CGFloat) {
        button.refusesFirstResponder = true
        button.title = ""
        button.bezelStyle = .accessoryBarAction
        button.showsBorderOnlyWhileMouseInside = true
        button.imagePosition = .imageOnly
        button.image = NSImage(systemSymbolName:symbol,accessibilityDescription:nil)
        button.symbolConfiguration = .init(pointSize:size,weight:.medium)
        button.contentTintColor = .secondaryLabelColor
    }
    @objc private func addTab() { onAdd?() }
    @objc private func motionChanged() { for tab in tabs { tab.updateMotion() } }

    func update(_ items:[Item],selected:UUID?,english:Bool) {
        let ids = items.map(\.id)
        if ids != tabs.map(\.id) {
            endDrag()
            let previous = Dictionary(uniqueKeysWithValues:tabs.map { ($0.id,$0) })
            tabs = ids.map { id in
                if let existing = previous[id] { return existing }
                let tab = Tab(id:id,strip:self)
                row.addSubview(tab)
                row.addSubview(tab.close)
                return tab
            }
            for (id,tab) in previous where !ids.contains(id) {
                tab.close.removeFromSuperview()
                tab.removeFromSuperview()
            }
            revealSelection = true
        }
        if selected != self.selected { revealSelection = true }
        self.selected = selected
        plus.toolTip = english ? "New Tab  ⌘T" : "새 탭  ⌘T"
        plus.setAccessibilityLabel(english ? "New Tab" : "새 탭")
        for (tab,item) in zip(tabs,items) {
            tab.update(item,selected:item.id == selected,english:english)
        }
        needsLayout = true
    }

    override func layout() {
        super.layout()
        let width = max(0,bounds.width - 40)
        pitch = min(232,max(120,floor(width / CGFloat(max(1,tabs.count)))))
        let extent = pitch * CGFloat(tabs.count)
        let visibleWidth = min(width,extent)
        if visibleWidth != viewport.frame.width { revealSelection = true }
        viewport.frame = NSRect(x:0,y:0,width:visibleWidth,height:bounds.height)
        row.frame.size = NSSize(width:extent,height:bounds.height)
        plus.frame = NSRect(x:visibleWidth+3,y:floor(bounds.midY-14),width:28,height:28)
        placeTabs()
        if revealSelection, drag == nil, let tab = tabs.first(where:{ $0.id == selected }) {
            row.scrollToVisible(tab.frame)
            revealSelection = false
        }
    }

    // Keep the empty part of the title bar draggable.
    override func mouseDown(with event:NSEvent) { window?.performDrag(with:event) }

    private func placeTabs() {
        var order = tabs
        if let d = drag {
            order.removeAll { $0 === d.tab }
            order.insert(d.tab,at:d.slot)
        }
        for (index,tab) in order.enumerated() {
            var x = CGFloat(index) * pitch
            if let d = drag, d.tab === tab {
                x = min(row.bounds.width - pitch,max(0,d.x + viewport.contentView.bounds.minX - d.grip))
            }
            tab.frame = NSRect(x:round(x),y:floor(bounds.midY-15),width:pitch,height:30)
            tab.close.frame = NSRect(x:tab.frame.maxX-26,y:tab.frame.midY-10,width:20,height:20)
        }
    }

    // Preview locally until mouse-up. Avoid a system drag session, which can
    // target a different window or disclose the title through the pasteboard.
    private func move(_ tab:Tab,point:NSPoint,grip:CGFloat) {
        guard let slot = tabs.firstIndex(where:{ $0 === tab }), pitch > 0 else { return }
        if drag == nil {
            row.addSubview(tab,positioned:.above,relativeTo:nil)
            row.addSubview(tab.close,positioned:.above,relativeTo:nil)
            tab.needsDisplay = true
        }
        let x = viewport.convert(point,from:nil).x
        drag = (tab,x,grip,slot)
        positionDrag()
        if scrollTimer == nil {
            let timer = Timer(timeInterval:1.0/30,target:self,selector:#selector(scrollDrag),userInfo:nil,repeats:true)
            RunLoop.main.add(timer,forMode:.common)
            scrollTimer = timer
        }
    }
    @objc private func scrollDrag() {
        guard let d = drag, window?.isKeyWindow == true else { endDrag(); return }
        let delta: CGFloat = d.x < 20 ? -12 : d.x > viewport.bounds.width - 20 ? 12 : 0
        if delta != 0 && viewport.shift(delta) { positionDrag() }
    }
    private func positionDrag() {
        guard let d = drag else { return }
        let x = d.x + viewport.contentView.bounds.minX - d.grip
        drag?.slot = min(tabs.count-1,max(0,Int((x/pitch).rounded())))
        placeTabs()
    }
    private func endDrag(commit:Bool = false) {
        guard let d = drag else { return }
        scrollTimer?.invalidate()
        scrollTimer = nil
        drag = nil
        d.tab.needsDisplay = true
        if commit && tabs[d.slot] !== d.tab { onMove?(d.tab.id,d.slot) }
        needsLayout = true
    }
    override func viewWillMove(toWindow newWindow:NSWindow?) {
        if newWindow == nil { endDrag() }
        super.viewWillMove(toWindow:newWindow)
    }

    private final class Viewport: NSScrollView {
        override var mouseDownCanMoveWindow: Bool { false }
        override func scrollWheel(with event:NSEvent) {
            let x = event.scrollingDeltaX, y = event.scrollingDeltaY
            let delta = abs(x) > abs(y) ? x : y
            _ = shift(-delta * (event.hasPreciseScrollingDeltas ? 1 : 24))
        }
        func shift(_ delta:CGFloat) -> Bool {
            let clip = contentView
            let limit = max(0,(documentView?.bounds.width ?? 0) - clip.bounds.width)
            let x = min(limit,max(0,clip.bounds.minX + delta))
            guard x != clip.bounds.minX else { return false }
            clip.scroll(to:NSPoint(x:x,y:0))
            reflectScrolledClipView(clip)
            return true
        }
    }

    private final class Tab: NSButton {
        let id: UUID
        let close = NSButton()
        private weak var strip: TabStrip?
        private var start: NSPoint?
        private var grip: CGFloat = 0
        private var moving = false
        private var dirty = false, locked = false
        private var active = false
        private var publication: Publication?
        private var uploadDot: CALayer?
        private static let lock = NSImage(systemSymbolName:"lock.fill",accessibilityDescription:nil)?
            .withSymbolConfiguration(.init(paletteColors:[.secondaryLabelColor]))
        private static let pencil = NSImage(systemSymbolName:"pencil",accessibilityDescription:nil)?
            .withSymbolConfiguration(.init(paletteColors:[.labelColor]))

        init(id:UUID,strip:TabStrip) {
            self.id = id
            self.strip = strip
            super.init(frame:.zero)
            refusesFirstResponder = true
            isBordered = false
            target = self
            action = #selector(selectTab)
            TabStrip.configure(close,symbol:"xmark",size:10)
            close.target = self
            close.action = #selector(closeTab)
        }
        required init?(coder:NSCoder) { fatalError("No nib") }
        override var mouseDownCanMoveWindow: Bool { false }
        @objc private func selectTab() { strip?.onSelect?(id) }
        @objc private func closeTab() { strip?.onClose?(id) }

        func update(_ item:Item,selected:Bool,english:Bool) {
            title = item.title
            dirty = item.dirty
            locked = item.locked
            active = selected
            publication = item.publication
            updateMotion()
            var description = [title]
            if locked { description.append(english ? "Locked" : "잠김") }
            if dirty { description.append(english ? "Not saved to Mac" : "Mac에 저장 안 됨") }
            if let publication = publication { description.append(publication.label) }
            let name = description.joined(separator:", ")
            let detail = publication?.detail ?? ""
            toolTip = detail.isEmpty ? name : name + "\n" + detail
            setAccessibilityLabel(name)
            setAccessibilityHelp(detail)
            setAccessibilitySelected(selected)
            close.toolTip = english ? "Close Tab" : "탭 닫기"
            close.setAccessibilityLabel(english ? "Close \(title)" : "\(title) 탭 닫기")
            needsDisplay = true
        }

        // Animate just the blue dot. Redrawing the strip on a timer would
        // also redraw titles in otherwise idle, background windows.
        func updateMotion() {
            guard publication?.state == .uploading else {
                uploadDot?.removeFromSuperlayer()
                uploadDot = nil
                return
            }
            let dot = uploadDot ?? CALayer()
            if uploadDot == nil {
                wantsLayer = true
                dot.frame = CGRect(x:10,y:19,width:6,height:6)
                dot.cornerRadius = 3
                dot.backgroundColor = NSColor.systemBlue.cgColor
                layer?.addSublayer(dot)
                uploadDot = dot
            }
            if NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
                dot.removeAnimation(forKey:"progress")
            } else if dot.animation(forKey:"progress") == nil {
                let move = CABasicAnimation(keyPath:"transform.translation.x")
                move.fromValue = -2
                move.toValue = 2
                move.duration = 0.55
                move.autoreverses = true
                move.repeatCount = .infinity
                move.timingFunction = CAMediaTimingFunction(name:.easeInEaseOut)
                dot.add(move,forKey:"progress")
            }
        }

        override func mouseDown(with event:NSEvent) {
            start = event.locationInWindow
            grip = convert(event.locationInWindow,from:nil).x
            moving = false
        }
        override func mouseDragged(with event:NSEvent) {
            guard let start = start else { return }
            let point = event.locationInWindow
            guard moving || abs(point.x - start.x) >= 4 else { return }
            moving = true
            strip?.move(self,point:point,grip:grip)
        }
        override func mouseUp(with event:NSEvent) {
            guard start != nil else { return }
            start = nil
            if moving { strip?.endDrag(commit:true) }
            else if bounds.contains(convert(event.locationInWindow,from:nil)) { selectTab() }
        }

        override func draw(_ dirtyRect:NSRect) {
            if active || strip?.drag?.tab === self {
                let shape = NSBezierPath(roundedRect:bounds.insetBy(dx:2,dy:0.5),xRadius:8,yRadius:8)
                NSColor.controlBackgroundColor.setFill()
                shape.fill()
                NSColor.separatorColor.setStroke()
                shape.lineWidth = 0.5
                shape.stroke()
            } else {
                NSColor.separatorColor.setFill()
                NSRect(x:bounds.maxX-0.5,y:6,width:0.5,height:18).fill()
            }
            let y: CGFloat = publication == nil ? 15 : 9
            var x: CGFloat = 9
            if dirty {
                Self.pencil?.draw(in:NSRect(x:x,y:y-5.5,width:11,height:11),from:.zero,
                                  operation:.sourceOver,fraction:1,respectFlipped:true,hints:nil)
                x += 14
            }
            if locked {
                Self.lock?.draw(in:NSRect(x:x,y:y-6,width:10,height:12),from:.zero,
                                operation:.sourceOver,fraction:1,respectFlipped:true,hints:nil)
                x += 13
            }
            let font = NSFont.systemFont(ofSize:publication == nil ? 12 : 11.5,weight:active ? .medium : .regular)
            drawText(title,at:x,center:y,font:font,color:active ? .labelColor : .secondaryLabelColor)
            guard let publication = publication else { return }
            let dot = NSBezierPath(ovalIn:NSRect(x:10,y:19,width:6,height:6))
            var offset: CGFloat = 21
            switch publication.state {
            case .published:
                offset = 9
            case .draft:
                NSColor.secondaryLabelColor.setStroke()
                dot.lineWidth = 1.25
                dot.stroke()
            case .modified:
                NSColor.systemOrange.setFill()
                dot.fill()
            case .uploading:
                break // Separate layer, also visible when motion is reduced.
            case .failed:
                drawText("!",at:11,center:22,font:.systemFont(ofSize:12,weight:.heavy),color:.systemRed)
            case .check, .unknown:
                drawText("?",at:10,center:22,font:.systemFont(ofSize:11,weight:.semibold),color:.secondaryLabelColor)
            }
            drawText(publication.label,at:offset,center:22,font:.systemFont(ofSize:10),color:.secondaryLabelColor)
        }

        private func drawText(_ value:String,at x:CGFloat,center y:CGFloat,font:NSFont,color:NSColor) {
            let style = NSMutableParagraphStyle()
            style.lineBreakMode = .byTruncatingTail
            let text = NSAttributedString(string:value,attributes:[.font:font,.paragraphStyle:style,.foregroundColor:color])
            text.draw(in:NSRect(x:x,y:floor(y-text.size().height/2),
                                width:max(0,bounds.width-x-28),height:ceil(text.size().height)))
        }
    }
}
