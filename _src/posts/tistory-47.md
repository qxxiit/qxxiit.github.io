---
{"title": "A* Search", "date": "2026-10-04", "tag": "CSED342", "subject": "AI", "summary": "", "created": "2026-10-04 01:39:02", "originalId": 47}
---
> TL;DR UCS의 edge cost를 heuristic $h$로 고쳐서 탐색을 end state 쪽으로 몰아 주는 것이 A*. $h$가 consistent하면 minimal cost path가 그대로 보장되고, consistent한 $h$는 relaxation으로 만든다.

## 1. UCS에서 A*로

UCS(Uniform Cost Search)는 past cost가 작은 state부터 탐색한다. end state가 어느 쪽에 있는지는 보지 않으니, 목표와 반대 방향으로도 똑같이 탐색하는 삽질 가능성이 있다.

**Idea:** solution이 바뀌지 않는 범위에서 edge cost를 바꿔, end state에서 멀어지는 action을 비싸게 만든다.

$$\mathrm{Cost}'(s,a) = \mathrm{Cost}(s,a) + h(\mathrm{Succ}(s,a)) - h(s) \tag{1}$$

$h(s)$는 $s$에서 end state까지 남은 비용의 추정치(heuristic)다. 뒤의 두 항 $h(\mathrm{Succ}(s,a)) - h(s)$가 action $a$로 인해 end state와 얼마나 멀어지는지를 나타낸다. 멀어지면 비용이 늘고, 가까워지면 줄어든다. A*는 이렇게 바꾼 비용 위에서 UCS를 돌리는 것.

당연히 아무 heuristic이나 다 되는 건 아니다.

## 2. Consistency

> [정의] Consistency: 모든 $s, a$에 대해 $\mathrm{Cost}'(s,a) \ge 0$이고 $h(s_\text{end}) = 0$이면 $h$는 consistent하다.

1. $\mathrm{Cost}'(s,a) \ge 0$: UCS가 제대로 동작하기 위한 조건. 식 (1)을 풀어 쓰면 $h(s) \le \mathrm{Cost}(s,a) + h(\mathrm{Succ}(s,a))$.
2. $h(s_\text{end}) = 0$: end state의 $\mathrm{FutureCost}$가 0인 것과 맞춘다.

### Correctness (Prop.)

$h$가 consistent하면 A*는 최소 비용 경로를 찾는다.

경로 $s_0 \to s_1 \to \cdots \to s_n = s_\text{end}$를 따라 식 (1)을 더하면 $h$ 항이 telescoping으로 지워진다.

$$\sum_{i=1}^{n} \mathrm{Cost}'(s_{i-1},a_i) = \sum_{i=1}^{n} \mathrm{Cost}(s_{i-1},a_i) + h(s_\text{end}) - h(s_0) = \sum_{i=1}^{n} \mathrm{Cost}(s_{i-1},a_i) - h(s_0)$$

모든 경로의 비용이 같은 상수 $h(s_0)$만큼 줄어들 뿐이라 최소 비용 경로는 그대로다.

### Efficiency (Thm.)

A*는 $\mathrm{PastCost}(s) \le \mathrm{PastCost}(s_\text{end}) - h(s)$인 모든 state $s$를 탐색한다.

UCS는 past cost 순서로 state를 탐색하므로, 바뀐 비용으로 잰 past cost가 $s_\text{end}$의 것보다 작거나 같은 state는 모두 탐색된다. 바뀐 비용의 past cost는 위와 같은 telescoping으로 $\mathrm{PastCost}(s) + h(s) - h(s_0)$이다.

$$\mathrm{PastCost}(s) + h(s) - h(s_0) \le \mathrm{PastCost}(s_\text{end}) + h(s_\text{end}) - h(s_0)$$

$h(s_\text{end}) = 0$을 넣고 정리하면 위 조건이 나온다.

$h(s)$가 클수록 조건을 만족하는 state가 줄어 탐색이 적어진다. 즉 $h$는 클수록 좋다. 양 끝을 보면 다음과 같다.

| $h$ | A*가 탐색하는 범위 |
| --- | --- |
| $h(s) = 0$ | UCS와 같다 |
| $h(s) = \mathrm{FutureCost}(s)$ | 최소 비용 경로 위의 state만 |

## 3. Admissibility

> [정의] Admissibility: 모든 $s$에 대해 $h(s) \le \mathrm{FutureCost}(s)$이면 $h$는 admissible하다.

### Consistency와의 관계

Consistency는 admissibility를 함의한다(Thm.). 역은 성립하지 않는다. admissible하기만 한 $h$로 무엇이 보장되는지는 탐색 방식에 따라 다르다.

| $h$의 조건 | Tree search | Graph search |
| --- | --- | --- |
| Consistent | minimal cost path 보장 | minimal cost path 보장 |
| Admissible만 | minimal cost path 보장 | **보장 안 됨** |

Tree search에서는 각 state에 도달하는 경로가 유일하기 때문에 admissible만으로도 충분하다.

## 4. Relaxation

> [주의] 중간고사: 증명 문제는 나오지 않지만, heuristic $h$를 직접 설계하는 문제가 나온다. Relaxation이 그 도구다.

**Idea:** 문제를 어렵게 만드는 constraint를 그냥 무시한다.

1. Relax and chill out: constraint를 지운다.
2. Relaxed search problem을 푼다.

> [정의] Relaxed search problem: search problem $P$의 relaxation $P_\text{rel}$은 모든 $s, a$에 대해 $\mathrm{Cost}_\text{rel}(s,a) \le \mathrm{Cost}(s,a)$를 만족한다.

> [정의] Relaxed heuristic: $h(s) = \mathrm{FutureCost}_\text{rel}(s)$, 즉 $P_\text{rel}$에서 $s$부터 end state까지의 최소 비용.

### Relaxed heuristic의 consistency (Thm.)

Relaxed heuristic은 항상 consistent하다. 그래서 constraint를 지워 만든 $h$는 consistency를 따로 확인할 필요가 없다.

$$h(s) \le \mathrm{Cost}_\text{rel}(s,a) + h(\mathrm{Succ}(s,a)) \le \mathrm{Cost}(s,a) + h(\mathrm{Succ}(s,a))$$

첫 번째 부등식은 $\mathrm{FutureCost}_\text{rel}$이 최소 비용이라서(action $a$를 먼저 하는 경로도 후보 중 하나), 두 번째는 $\mathrm{Cost}_\text{rel} \le \mathrm{Cost}$라서 성립한다. 정리하면 $\mathrm{Cost}'(s,a) \ge 0$이고, end state에서는 당연히 $h(s_\text{end}) = 0$.

## 5. 좋은 heuristic 고르기

**유효한가:** edge cost를 낮추면 consistent한 $h$가 나온다. 예) constraint 제거.

**쓸모 있는가:** $h(s) = \mathrm{FutureCost}_\text{rel}(s)$를 쉽게 계산할 수 있어야 한다. 예) closed form, 더 쉬운 search, independent subproblems.

### 여러 heuristic 합치기

$$h(s) = \max\{h_1(s), h_2(s), \dots, h_k(s)\}$$

$h_i$가 모두 consistent하면 max도 consistent하고, 각 $h_i$보다 크거나 같으니 Efficiency 정리에 따라 탐색이 줄어든다.
