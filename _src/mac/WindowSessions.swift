import Foundation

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
