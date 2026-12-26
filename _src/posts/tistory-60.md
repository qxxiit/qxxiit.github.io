---
{"title": "Games: Minimax, Evaluation, Alpha-beta", "date": "2026-11-06", "tag": "CSED342", "subject": "AI", "summary": "", "created": "2026-11-06 21:27:20", "originalId": 60}
---
> TL;DR 상대가 있는 게임은 노드를 max, min, chance로 나눠 recurrence를 쓰면 된다. 문제는 트리가 너무 크다는 것이고, evaluation function(근사)과 alpha-beta pruning(정확한 답 유지)으로 탐색을 줄인다.

## 1. Two-player zero-sum game

> [정의] Two-player zero-sum game: Players = {agent, opp}. $s_\text{start}$, $\text{Actions}(s)$, $\text{Succ}(s,a)$, $\text{IsEnd}(s)$에 다음 두 가지가 더해진다. $\text{Utility}(s)$는 end state에서 agent가 받는 utility이고, $\text{Player}(s)$는 state $s$에서 action을 고르는 player다. $T$와 Reward는 없다.

MDP와의 차이점 두 가지:

1. utility는 end state에만 있고,
2. state마다 action을 고르는 player가 다르다.

예를 들어 chess에서 state는 (모든 말의 위치, 누구 차례)이고, Utility는 백이 이기면 $+\infty$, 비기면 0, 흑이 이기면 $-\infty$다.

game tree의 각 노드는 한 player의 decision point고, root에서 leaf까지의 path 하나가 가능한 게임 결과 하나다. policy는 deterministic $\pi_p(s) \in \text{Actions}(s)$일 수도, stochastic $\pi_p(s,a) \in [0,1]$일 수도 있다. MDP도 agent와 nature($T$에 따라 움직이는 chance node)의 게임으로 볼 수 있다.

## 2. Recurrence 네 가지

**예) Game 1:** bin A = {−50, 50}, B = {1, 3}, C = {−5, 15}가 있다. 내가 bin 하나를 고르면, 상대가 그 안에서 숫자 하나를 고른다. 나는 고른 숫자를 최대로 하고 싶다. 내가 어떻게 해야 하는지는 상대를 어떻게 모델링하느냐에 달려 있다.

모든 recurrence에서 end state는 $V(s) = \text{Utility}(s)$다. 나머지 노드는 다음과 같다.

![그림 1](./media/p60-01.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

| Recurrence | agent 노드 | opp 노드 | MDP에서 대응 | Game 1 값 |
| --- | --- | --- | --- | --- |
| Game evaluation | $\sum_a \pi_\text{agent}(s,a) V(\text{Succ}(s,a))$ | $\sum_a \pi_\text{opp}(s,a) V(\text{Succ}(s,a))$ | policy evaluation | 0 (항상 A, 상대 random) |
| Expectimax | $\max_a V(\text{Succ}(s,a))$ | $\sum_a \pi_\text{opp}(s,a) V(\text{Succ}(s,a))$ | value iteration | 5 (C) |
| Minimax | $\max_a V(\text{Succ}(s,a))$ | $\min_a V(\text{Succ}(s,a))$ | 없음 | 1 (B) |

상대의 policy는 모르니 최악을 가정한다. 그게 minimax다.

$$V_\text{minimax}(s) = \begin{cases} \text{Utility}(s) & \text{IsEnd}(s) \\ \max_{a \in \text{Actions}(s)} V(\text{Succ}(s,a)) & \text{Player}(s) = \text{agent} \\ \min_{a \in \text{Actions}(s)} V(\text{Succ}(s,a)) & \text{Player}(s) = \text{opp} \end{cases}$$

policy는 $\pi_\text{max}(s) = \arg\max_a V(\text{Succ}(s,a))$, $\pi_\text{min}(s) = \arg\min_a V(\text{Succ}(s,a))$로 읽는다.

### Minimax의 성질

Game 1에서 agent 두 명(minimax의 $\pi_\text{max}$는 B, expectimax는 C)과 상대 두 명($\pi_\text{min}$, 반반 random)을 맞붙인 값 $V(\pi_\text{agent}, \pi_\text{opp})$이다.

|  | 상대 $\pi_\text{min}$ | 상대 random |
| --- | --- | --- |
| $\pi_\text{max}$ (B) | 1 | 2 |
| expectimax (C) | −5 | 5 |

1. **Minimax 상대로는 최선:** 모든 $\pi_\text{agent}$에 대해 $V(\pi_\text{max}, \pi_\text{min}) \ge V(\pi_\text{agent}, \pi_\text{min})$. 표에서 $1 \ge -5$.
2. **어떤 상대에게도 하한:** 모든 $\pi_\text{opp}$에 대해 $V(\pi_\text{max}, \pi_\text{min}) \le V(\pi_\text{max}, \pi_\text{opp})$. 표에서 $1 \le 2$.
3. **모든 상대에게 최적은 아님:** 상대가 random이면 C(5)가 B(2)보다 낫다.

### Expectiminimax

Players = {agent, opp, coin}. coin 노드에서는 $V(s) = \sum_a \pi_\text{coin}(s,a) V(\text{Succ}(s,a))$이고, 나머지는 minimax와 같다.

![그림 2](./media/p60-02.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

**예) Game 2:** bin을 고른 뒤 동전을 던져, 앞면이면 옆 bin으로 바뀐다. 그다음 상대가 숫자를 고른다. A는 $\frac{1}{2}(-50) + \frac{1}{2}(-5) = -27.5$, B는 $\frac{1}{2}(1) + \frac{1}{2}(-50) = -24.5$, C는 $\frac{1}{2}(-5) + \frac{1}{2}(1) = -2$다. 따라서 $V(s_\text{start}) = -2$이고 C를 고른다.

정리하면 재료는 max, min, chance 노드 세 가지이고, 게임 모델에 맞게 이 노드들을 번갈아 쌓으면 된다.

## 3. Evaluation functions

branching factor를 $b$, depth를 $d$라 하자. depth 하나는 agent와 opp가 한 번씩 두는 것, 즉 2 ply다. 그러면 tree search는 $O(d)$ space, $O(b^{2d})$ time이 든다. chess는 $b \approx 35$, $d \approx 50$이라 $35^{100} \approx 10^{154}$이다. 해결책은 두 가지다.

- Evaluation function: domain 지식을 써서 근사값을 구한다.
- Alpha-beta pruning: 범용이고, 정확한 답을 구한다.

### Depth-limited search

$$V(s, d) = \begin{cases} \text{Utility}(s) & \text{IsEnd}(s) \\ \text{Eval}(s) & d = 0 \\ \max_a V(\text{Succ}(s,a), d) & \text{Player}(s) = \text{agent} \\ \min_a V(\text{Succ}(s,a), d - 1) & \text{Player}(s) = \text{opp} \end{cases}$$

state $s$에서 $V(s, d_\text{max})$를 부른다. depth는 마지막 player(opp)의 차례에 줄인다.

> [정의] Evaluation function: $\text{Eval}(s)$는 $V(s)$의 (아주 약할 수도 있는) 추정값이다. search problem의 FutureCost(heuristic)에 대응한다.

예) chess: Eval = material + mobility + king-safety + center-control. 이때 material $= 10^{100}(K - K') + 9(Q - Q') + 5(R - R') + 3(B - B' + N - N') + (P - P')$이고, mobility = 0.1 × (내 legal move 수 − 상대 legal move 수)다.

**Function approximation:** $\text{Eval}(s;\mathbf{w}) = \mathbf{w} \cdot \phi(s)$로 두고 weight를 학습한다. 예를 들어 $\phi_1(s) = K - K'$, $\phi_2(s) = Q - Q'$.

### 참값 V를 근사하기

최적 policy를 알면 game tree evaluation의 $V(s)$가 최고의 Eval이다. 하지만 계산할 수 없다(intractable). 그래서 두 가지로 근사한다.

![그림 3](./media/p60-03.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

1. **Stochastic policy로 대체:** 최적 policy 대신 heuristic policy를 쓴다. 예를 들어 game 1에서 둘 다 random이면 $V = \frac{0 + 2 + 5}{3} \approx 2.3$이다. 하지만 이것도 트리 전체를 봐야 해서 여전히 어렵다.
2. **Monte Carlo:** 그 policy로 random path $n$개를 simulate해서 utility를 평균한다. 예) $n = 10$: $\frac{1}{10}(1 + 3 + 50 + 50 + 50 - 50 - 50 + 50 + 15 - 5) = 11.4$. 참값 2.3과 차이가 큰 건 $n$이 작아 분산이 크기 때문이다.

Go는 $b = 361$, depth도 361 정도라 Monte Carlo가 성공의 열쇠였다. AlphaGo(2016)는 Monte Carlo Tree Search로 트리를 탐색하고, policy network를 stochastic policy로, value network를 Eval로 썼다.

## 4. Alpha-beta pruning

![그림 4](./media/p60-04.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

![그림 5](./media/p60-05.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

![그림 6](./media/p60-06.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

**Idea:** branch and bound. 값의 하한과 상한을 들고 다니다가, 구간이 겹치지 않으면 더 볼 필요 없이 고를 수 있다. 예) A가 [3, 5], B가 [5, 100]이면 B를 고른다.

예) root(max)의 왼쪽 min 노드가 min(3, 5) = 3이다. 오른쪽 min 노드에서 첫 leaf 2를 보는 순간 그 노드 값은 ≤ 2가 된다. root는 max(3, ≤ 2) = 3이므로, 오른쪽의 남은 leaf 10은 볼 필요가 없다.

- Optimal path(minimax policy가 따라가는 path) 위의 노드는 모두 값이 같다.
- DFS를 하면서 max 노드는 하한 $a_s$를, min 노드는 상한 $b_s$를 유지한다.
- 노드의 구간이 조상 모두와 non-trivial하게 겹치지 않으면 prune한다. 구현에서는 $\alpha_s = \max_{s' \preceq s} a_{s'}$, $\beta_s = \min_{s' \preceq s} b_{s'}$를 저장하고 $\beta \le \alpha$이면 남은 자식을 자른다.

```plaintext
function alphabeta(node, depth, α, β, maximizingPlayer)
    if depth = 0 or node is a terminal node
        return the heuristic value of node
    if maximizingPlayer
        v := -∞
        for each child of node
            v := max(v, alphabeta(child, depth - 1, α, β, FALSE))
            α := max(α, v)
            if β ≤ α          (* 하한이 상한보다 크면 *)
                break
        return v
    else
        v := +∞
        for each child of node
            v := min(v, alphabeta(child, depth - 1, α, β, TRUE))
            β := min(β, v)
            if β ≤ α
                break
        return v

alphabeta(origin, depth, -∞, +∞, TRUE)
```

### Move ordering

얼마나 자를 수 있는지는 자식을 보는 순서에 달려 있다. 예) root(max) 아래 min 노드가 (2, 10), (3, 5) 순서면 5를 자를 수 없다. 반대 순서로 보면 10을 자를 수 있다.

| 순서 | 시간 |
| --- | --- |
| 최악 | $O(b^{2 \cdot d})$ (= $b \cdot b \cdot b \cdots$, pruning 없음) |
| 최선 | $O(b^{2 \cdot 0.5d})$ (= $b \cdot 1 \cdot b \cdot 1 \cdots$) |
| Random | $O(b^{2 \cdot 0.75d})$ |

실전에서는 Eval로 정렬한다. max 노드는 Eval이 큰 자식부터, min 노드는 작은 자식부터 본다. 다만 Eval 계산과 정렬에도 시간이 든다.
