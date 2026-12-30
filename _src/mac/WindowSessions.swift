import Foundation

// A tab keeps its identity across moves and asynchronous saves. The order is
// local to one window, while DocumentSessions owns the app-wide key claims.
struct TabOrder {
    private(set) var ids: [UUID] = []
    private(set) var selected: UUID?

    mutating func add(_ id: UUID, select: Bool = true) {
        if !ids.contains(id) { ids.append(id) }
        if select || selected == nil { selected = id }
    }
    mutating func select(_ id: UUID) {
        if ids.contains(id) { selected = id }
    }
    mutating func move(_ id: UUID, to index: Int) {
        guard let old = ids.firstIndex(of:id) else { return }
        ids.remove(at:old)
        ids.insert(id,at:min(max(0,index),ids.count))
    }
    mutating func remove(_ id: UUID) {
        guard let index = ids.firstIndex(of:id) else { return }
        ids.remove(at:index)
        if selected == id { selected = ids.indices.contains(index) ? ids[index] : ids.last }
    }
    func next(_ offset: Int) -> UUID? {
        guard let selected = selected, let index = ids.firstIndex(of:selected) else { return nil }
        return ids[(index + offset % ids.count + ids.count) % ids.count]
    }
}

// Persist only eligible keys. Their current visibility must be checked
// against the local library again before any restored tab loads a document.
struct RestoredWindow: Codable {
    let keys: [String]
    let selected: Int
    let library: Bool

    init?(tabs: [(key:String?,locked:Bool)], selectedIndex: Int, library: Bool) {
        let locked = Set(tabs.compactMap { $0.locked ? $0.key : nil })
        var keys: [String] = []
        var seen: Set<String> = []
        var selected = 0
        for (index,tab) in tabs.enumerated() {
            // If selection was omitted, prefer the next surviving tab.
            if index == selectedIndex { selected = keys.count }
            guard let key = tab.key, !key.isEmpty,
                  key.rangeOfCharacter(from:.whitespacesAndNewlines) == nil,
                  !locked.contains(key) else { continue }
            if seen.insert(key).inserted {
                keys.append(key)
            } else if index == selectedIndex {
                selected = keys.firstIndex(of:key) ?? 0
            }
        }
        guard !keys.isEmpty else { return nil }
        self.keys = keys
        self.selected = min(selected,keys.count-1)
        self.library = library
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy:CodingKeys.self)
        let keys = try values.decode([String].self,forKey:.keys)
        let selected = try values.decode(Int.self,forKey:.selected)
        let library = try values.decode(Bool.self,forKey:.library)
        guard let snapshot = Self(tabs:keys.map { ($0,false) },selectedIndex:selected,library:library) else {
            throw DecodingError.dataCorruptedError(forKey:.keys,in:values,debugDescription:"Empty tab session")
        }
        self = snapshot
    }
}

// Touched on the main thread. Reserve the destination before the asynchronous
// read begins, keeping the previous manuscript until switching really succeeds.
struct DocumentSessions {
    private var active: [UUID:String] = [:]
    private var pending: [UUID:String] = [:]

    func owner(of key: String) -> UUID? {
        active.first { $0.value == key }?.key ?? pending.first { $0.value == key }?.key
    }
    mutating func claim(_ key: String, for id: UUID) -> Bool {
        if let owner = owner(of: key), owner != id { return false }
        pending[id] = key
        return true
    }
    mutating func cancel(_ key: String, for id: UUID) {
        if pending[id] == key { pending[id] = nil }
    }
    mutating func activate(_ key: String?, for id: UUID) -> Bool {
        if let key = key, owner(of:key) != id { return false }
        active[id] = key
        // Releasing a deleted article must not drop a different in-flight claim.
        if key == pending[id] { pending[id] = nil }
        return true
    }
    mutating func release(_ id: UUID) {
        active[id] = nil
        pending[id] = nil
    }
}

// No window closes during the prepare phase of Cmd-Q. The first failure is
// brought forward only after every participating window has finished saving.
struct QuitGroup {
    private var pending: Set<UUID>
    private(set) var failure: UUID?
    init(_ windows: [UUID]) { pending = Set(windows) }
    mutating func receive(from id: UUID, saved: Bool) -> Bool {
        guard pending.remove(id) != nil else { return false }
        if !saved && failure == nil { failure = id }
        return pending.isEmpty
    }
}

// Each work item is submitted from the main thread. Writes involving the same
// document are ordered, as are commits to the same Git branch. Independent
// autosaves do not wait behind network, login or other document operations.
final class RequestQueues {
    private let workers: OperationQueue = {
        let workers = OperationQueue()
        workers.name = "editor.requests"
        workers.qualityOfService = .userInitiated
        return workers
    }()
    private var tails: [String:Operation] = [:]
    @discardableResult
    func submit(_ keys: Set<String>, publish: Bool, work: @escaping () -> Void) -> Operation {
        var lanes = keys
        if publish { lanes.insert("@git") }
        let op = BlockOperation { work() }
        let previous = Set(lanes.compactMap { tails[$0] })
        for prior in previous where !prior.isFinished { op.addDependency(prior) }
        for lane in lanes { tails[lane] = op }
        let used = lanes
        op.completionBlock = { [weak self, weak op] in
            DispatchQueue.main.async { [weak self, weak op] in
                guard let self = self, let op = op else { return }
                for lane in used where self.tails[lane] === op { self.tails[lane] = nil }
            }
        }
        workers.addOperation(op)
        return op
    }
}
