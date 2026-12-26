---
{"title": "UCS vs A* 직접 돌려보기", "date": "2026-10-11", "tag": "CSED342", "subject": "AI", "summary": "", "created": "2026-10-11 03:25:06", "originalId": 56}
---
> TL;DR 같은 문제에 UCS와 A*를 직접 돌려 탐색한 state 수를 비교한다. $h$가 FutureCost에 가까울수록 탐색이 줄고, $h$가 consistent하지 않으면 graph search에서 틀린 답이 나온다.

## 1. Cost' 계산하기

![그림 1](./media/p56-01.webp)

DIrected graph에서 S부터 G까지 간다. 정답은 S→A→D→G (cost: 6)인데, 반대쪽 B→C→E의 edge가 더 싸서 UCS는 그쪽부터 판다. 각 edge의 Cost'를 식 $\mathrm{Cost}'(s,a) = \mathrm{Cost}(s,a) + h(\mathrm{Succ}(s,a)) - h(s)$로 계산하면 다음과 같다.

| Edge | Cost | $h(s) \to h(s')$ | Cost' |
| --- | --- | --- | --- |
| S→A | 2 | 5 → 4 | 1 |
| A→D | 2 | 4 → 2 | 0 |
| D→G | 2 | 2 → 0 | 0 |
| S→B | 1 | 5 → 6 | 2 |
| B→C | 1 | 6 → 7 | 2 |
| C→E | 2 | 7 → 9 | 4 |

모든 Cost'가 0 이상이고 $h(G) = 0$이니 $h$는 consistent하다. G 쪽 edge는 싸지고 반대쪽 edge는 비싸졌다. 이제 원래 Cost로 UCS를, Cost'로 UCS(= A*)를 돌린다. 우선순위가 같으면 frontier에 먼저 들어온 state부터 꺼낸다.

| 순서 | UCS: state (PastCost) | A*: state (PastCost') |
| --- | --- | --- |
| 1 | S (0) | S (0) |
| 2 | B (1) | A (1) |
| 3 | A (2) | D (1) |
| 4 | C (2) | **G (1)** |
| 5 | D (4) |  |
| 6 | E (4) |  |
| 7 | **G (6)** |  |

둘 다 S→A→D→G를 찾지만 UCS는 7개, A*는 4개를 탐색한다. A*의 $\mathrm{PastCost}'(G) = 1$은 $\mathrm{PastCost}(G) + h(G) - h(S)$이므로, 원래 cost는 $1 - 0 + 5 = 6$이다.

Efficiency 정리로도 확인된다. A*는 $\mathrm{PastCost}(s) \le 6 - h(s)$인 state만 탐색하는데, B는 $1 \gt 6 - 6 = 0$이라 탐색되지 않는다.

## 2. Relaxation으로 h 만들기

상하좌우로 한 칸씩 움직이고 비용은 1이며, 벽(#)은 지나갈 수 없다. 벽이라는 constraint를 지우면 relaxed problem의 FutureCost는 Manhattan distance $|r - r_G| + |c - c_G|$다. relaxed heuristic이므로 consistency는 따로 확인할 필요가 없다.

아래 그림에서 S는 시작, G는 목표, *는 찾은 경로, o는 탐색한 칸, .은 탐색하지 않은 칸이다.

![그림 2](./media/p56-02.webp)

### 벽이 없을 때

지운 constraint가 없으니 relaxed problem이 원래 문제와 같고, $h = \mathrm{FutureCost}$다. 정리대로 A*는 minimum cost path 위의 state만 탐색한다(30칸 → 7칸).

### 벽이 있을 때

이번에는 33칸 → 28칸으로 거의 줄지 않는다. 벽을 무시한 $h$는 벽 너머 G까지 남은 거리를 크게 과소평가하기 때문이다. 지운 constraint가 중요할수록 $h$는 FutureCost에서 멀어지고, 그만큼 효과도 줄어든다.

## 3. Consistent하지 않으면

같은 방식으로 이번에는 admissible하지만 consistent하지 않은 $h$를 써 본다.

![그림 3](./media/p56-03.webp)

| Edge | Cost | $h(s) \to h(s')$ | Cost' |
| --- | --- | --- | --- |
| S→A | 1 | 2 → 4 | 3 |
| S→B | 1 | 2 → 1 | 0 |
| A→C | 1 | 4 → 1 | **−2** |
| B→C | 2 | 1 → 1 | 2 |
| C→G | 3 | 1 → 0 | 2 |

FutureCost는 S=5, A=4, B=5, C=3이라 모든 state에서 $h \le \mathrm{FutureCost}$, 즉 admissible이다. 하지만 A→C의 Cost'가 음수라 consistent하지는 않다.

A*의 탐색 순서는 S (0) → B (0) → **C (2)** → A (3) → G (4)다. C가 B를 거친 경로로 먼저 확정된다. 나중에 A를 거치면 $3 + (-2) = 1$로 더 싸지만, C는 이미 explored라 갱신되지 않는다. 결국 S→B→C→G (cost: 6)를 내놓는다. 정답은 S→A→C→G (cost: 5)이고, UCS는 이걸 찾는다.

> [주의] UCS에서 "pop하면 확정"이 성립하려면 edge cost가 0 이상이어야 한다. 이것이 consistency의 조건 $\mathrm{Cost}' \ge 0$이다. explored를 두지 않는 tree search라면 C를 한 번 더 꺼내므로 비용 5 경로를 찾는다.

## 코드

위 세 예제의 숫자와 그림은 모두 아래 코드를 실행해서 나온 것이다.

```python
import heapq

def ucs(start, succ, is_end):
    """succ(s) -> [(s2, cost), ...]. 탐색 순서와 찾은 경로를 돌려준다."""
    frontier = [(0, 0, start)]          # (PastCost, 들어온 순서, state)
    best, parent = {start: 0}, {start: None}
    explored, order, n = set(), [], 1
    while frontier:
        past, _, s = heapq.heappop(frontier)
        if s in explored:
            continue
        explored.add(s)
        order.append((s, past))
        if is_end(s):
            break
        for s2, c in succ(s):
            if s2 not in explored and past + c < best.get(s2, float('inf')):
                best[s2], parent[s2] = past + c, s
                heapq.heappush(frontier, (past + c, n, s2))
                n += 1
    path = [s]
    while parent[path[-1]] is not None:
        path.append(parent[path[-1]])
    return order, path[::-1]

def astar(start, succ, is_end, h):
    # A* = Cost'(s,a) = Cost(s,a) + h(Succ(s,a)) - h(s) 위에서 돌리는 UCS
    return ucs(start, lambda s: [(s2, c + h(s2) - h(s)) for s2, c in succ(s)], is_end)

# 예제 1: 작은 그래프
E = {'S': [('A', 2), ('B', 1)], 'A': [('D', 2)], 'B': [('C', 1)],
     'C': [('E', 2)], 'D': [('G', 2)], 'E': [], 'G': []}
h = {'S': 5, 'A': 4, 'B': 6, 'C': 7, 'D': 2, 'E': 9, 'G': 0}
print(ucs('S', E.get, lambda s: s == 'G'))
print(astar('S', E.get, lambda s: s == 'G', h.get))

# 예제 2: 격자. 벽을 지운 relaxation -> h = Manhattan distance
def grid(rows, cols, walls):
    def succ(s):
        r, c = s
        for t in [(r, c + 1), (r + 1, c), (r, c - 1), (r - 1, c)]:
            if 0 <= t[0] < rows and 0 <= t[1] < cols and t not in walls:
                yield t, 1
    return lambda s: list(succ(s))

start, goal = (2, 1), (2, 7)
manhattan = lambda s: abs(s[0] - goal[0]) + abs(s[1] - goal[1])
for walls in [set(), {(r, 4) for r in range(4)}]:
    succ = grid(5, 9, walls)
    for name, (order, path) in [('UCS', ucs(start, succ, lambda s: s == goal)),
                                ('A*', astar(start, succ, lambda s: s == goal, manhattan))]:
        seen = {s for s, _ in order}
        print(name, '탐색', len(order), '경로 길이', len(path) - 1)
        for r in range(5):
            print(' '.join('#' if (r, c) in walls else 'S' if (r, c) == start else
                           'G' if (r, c) == goal else '*' if (r, c) in path else
                           'o' if (r, c) in seen else '.' for c in range(9)))

# 예제 3: admissible이지만 consistent하지 않은 h
E3 = {'S': [('A', 1), ('B', 1)], 'A': [('C', 1)], 'B': [('C', 2)], 'C': [('G', 3)], 'G': []}
h3 = {'S': 2, 'A': 4, 'B': 1, 'C': 1, 'G': 0}
print(ucs('S', E3.get, lambda s: s == 'G'))
print(astar('S', E3.get, lambda s: s == 'G', h3.get))
```
