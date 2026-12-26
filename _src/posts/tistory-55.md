---
{"title": "Markov Decision Process", "date": "2026-10-10", "tag": "CSED342", "subject": "AI", "summary": "", "created": "2026-10-10 22:26:02", "originalId": 55}
---
> TL;DR action의 결과가 확률적인 search problem이 MDP. 해는 path가 아니라 policy이고, 목표는 expected utility 최대화. 방법은 하나다: recurrence를 쓰고, $=$를 $\leftarrow$로 바꿔 반복한다.

## 1. MDP modeling

현실에는 불확실성이 있다. 로봇의 actuator는 고장 나고, 고객 수요는 모르고, 날씨는 예측이 안 된다. 같은 action을 해도 어디로 갈지가 확률로만 정해진다.

> [정의] MDP: search problem에서 Succ와 Cost를 아래처럼 바꾸고, discount factor $0 \le \gamma \le 1$ (default 1)을 더한 것. States, $s_\text{start}$, $\text{Actions}(s)$, $\text{IsEnd}(s)$는 그대로.

|  | Search problem | MDP |
| --- | --- | --- |
| 전이 | $\text{Succ}(s,a)$ | $T(s,a,s')$: $s$에서 $a$를 하면 $s'$로 갈 확률 |
| 비용/보상 | $\text{Cost}(s,a)$ | $\text{Reward}(s,a,s')$ |
| 해 | path (action의 sequence) | policy $\pi$ |
| 목표 | 최소 cost | 최대 expected utility |

모든 $s, a$에 대해 $\sum_{s'} T(s,a,s') = 1$이고, $T(s,a,s') > 0$인 $s'$를 successor라 한다.

> [정의] Policy: 각 state $s$를 action $a \in \text{Actions}(s)$로 보내는 함수 $\pi$. 어디로 떨어질지 모르니 path 대신 "어느 state에서든 뭘 할지"를 정해 둔다.

![그림 1](./media/p55-01.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

**예) Dice game:** 매 라운드 quit하면 보상 10을 받고 끝. stay하면 보상 4를 받고 주사위를 굴려 1, 2가 나오면 끝, 아니면 다음 라운드. 즉 $T(\text{in},\text{stay},\text{in}) = 2/3$, $T(\text{in},\text{stay},\text{end}) = 1/3$. 항상 quit하면 기댓값 10, 항상 stay하면 $4 + \frac{2}{3}\cdot 4 + (\frac{2}{3})^2 \cdot 4 + \cdots = 12$.

## 2. Policy evaluation

> [정의] Utility (return): policy를 따르면 random path $s_0, a_1, r_1, s_1, a_2, r_2, s_2, \dots$가 나온다. 그 utility는 $u_1 = r_1 + \gamma r_2 + \gamma^2 r_3 + \cdots$이고, 확률변수다.

> [정의] Value $V_\pi(s)$: $s$에서 $\pi$를 따를 때 utility의 기댓값. Q-value $Q_\pi(s,a)$: $s$에서 $a$를 먼저 하고, 그 뒤로 $\pi$를 따를 때 utility의 기댓값.

![그림 2](./media/p55-02.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

![그림 3](./media/p55-03.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

utility는 한 번 돌린 결과, value는 그 평균이다. Volcano crossing에서 같은 policy의 value가 3.7이어도 운이 나쁜 한 판의 utility는 -50.4일 수 있다.

$\gamma$는 미래 보상을 얼마나 쳐줄지 정한다. stay 4번의 utility는 $\gamma = 1$이면 16 (save for the future), $\gamma = 0$이면 4 (live in the moment), $\gamma = 0.5$이면 7.5.

![그림 4](./media/p55-04.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

### Recurrence

$$V_\pi(s) = \begin{cases} 0 & \text{IsEnd}(s) \\ Q_\pi(s, \pi(s)) & \text{otherwise} \end{cases}$$

$$Q_\pi(s,a) = \sum_{s'} T(s,a,s') \left[ \text{Reward}(s,a,s') + \gamma V_\pi(s') \right] \tag{1}$$

예) Dice game, $\pi = $ stay: $V_\pi(\text{in}) = \frac{1}{3}(4 + 0) + \frac{2}{3}(4 + V_\pi(\text{in}))$을 풀면 $V_\pi(\text{in}) = 12$. 이렇게 closed form으로 풀리는 건 특수한 경우다.

### Algorithm

**Idea:** 아무 값에서 시작해 recurrence를 반복 적용하면 참값으로 수렴한다.

$V_\pi^{(0)}(s) \leftarrow 0$으로 초기화하고, $t = 1, \dots, t_\text{PE}$ 동안 모든 $s$에 대해

$$V_\pi^{(t)}(s) \leftarrow \underbrace{\sum_{s'} T(s,\pi(s),s') \left[ \text{Reward}(s,\pi(s),s') + \gamma V_\pi^{(t-1)}(s') \right]}_{Q_\pi^{(t-1)}(s,\pi(s))}$$

- 종료 조건: $\max_{s} |V_\pi^{(t)}(s) - V_\pi^{(t-1)}(s)| \le \epsilon$
- 메모리: $V_\pi^{(t)}$와 $V_\pi^{(t-1)}$, 마지막 두 개만 저장하면 된다.
- 시간: $O(t_\text{PE} S S')$. $S$는 state 수, $A$는 state당 action 수, $S'$는 successor 수.

![그림 5](./media/p55-05.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

## 3. Policy iteration

### Policy improvement

$V_\pi$가 있으면 식 (1)로 모든 $a$의 $Q_\pi(s,a)$를 구하고, 그중 가장 좋은 action을 고른다.

$$\pi_\text{new}(s) = \arg\max_{a \in \text{Actions}(s)} Q_\pi(s,a)$$

시간은 $O(SAS')$. 예) Dice game, $\pi = $ quit: $Q_\pi(\text{in},\text{quit}) = 10$, $Q_\pi(\text{in},\text{stay}) = \frac{2}{3}(4 + 10) + \frac{1}{3}(4 + 0) \approx 10.67$이므로 $\pi_\text{new}(\text{in}) = $ stay.

### Algorithm

**Idea:** rinse and repeat. $\pi$를 아무렇게나 잡고, $\pi$가 바뀌지 않을 때까지 evaluation과 improvement를 번갈아 한다.

- 시간: $O(t_\text{PI}(t_\text{PE} S S' + S A S'))$
- Warm start: 다음 evaluation을 0 대신 이전 $V_\pi$에서 시작하면 빨리 수렴한다.

## 4. Value iteration

> [정의] Optimal value $V_\text{opt}(s)$: 모든 policy가 얻을 수 있는 value 중 최댓값.

![그림 6](./media/p55-06.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

policy를 거치지 않고 최댓값을 바로 구한다. Recurrence는 policy evaluation과 같고, $\pi(s)$ 자리에 $\max$가 들어간다.

$$Q_\text{opt}(s,a) = \sum_{s'} T(s,a,s') \left[ \text{Reward}(s,a,s') + \gamma V_\text{opt}(s') \right]$$

$$V_\text{opt}(s) = \begin{cases} 0 & \text{IsEnd}(s) \\ \max_{a \in \text{Actions}(s)} Q_\text{opt}(s,a) & \text{otherwise} \end{cases}$$

$Q_\text{opt}$를 알면 optimal policy는 바로 읽힌다: $\pi_\text{opt}(s) = \arg\max_{a \in \text{Actions}(s)} Q_\text{opt}(s,a)$.

### Algorithm (Bellman, 1957)

$V_\text{opt}^{(0)}(s) \leftarrow 0$으로 초기화하고, $t = 1, \dots, t_\text{VI}$ 동안 모든 $s$에 대해

$$V_\text{opt}^{(t)}(s) \leftarrow \max_{a \in \text{Actions}(s)} \underbrace{\sum_{s'} T(s,a,s') \left[ \text{Reward}(s,a,s') + \gamma V_\text{opt}^{(t-1)}(s') \right]}_{Q_\text{opt}^{(t-1)}(s,a)}$$

시간은 $O(t_\text{VI} S A S')$. 예) Dice game: $V_\text{opt}(\text{in}) = 12$, $\pi_\text{opt}(\text{in}) = $ stay.

### Convergence (Thm.)

$\gamma < 1$이거나 MDP graph가 acyclic이면, value iteration과 policy iteration 모두 정답으로 수렴한다.

> [주의] 두 조건이 다 깨지면 보장이 없다. 예) $\gamma = 1$, reward가 모두 0이고 두 state가 서로를 가리키는 cycle.

## 5. 정리

| 알고리즘 | 입력 → 출력 | 시간 |
| --- | --- | --- |
| Policy evaluation | (MDP, $\pi$) → $V_\pi$ | $O(t_\text{PE} S S')$ |
| Policy improvement | (MDP, $V_\pi$) → $\pi_\text{new}$ | $O(SAS')$ |
| Policy iteration | MDP → ($V_\text{opt}$, $\pi_\text{opt}$) | $O(t_\text{PI}(t_\text{PE} S S' + S A S'))$ |
| Value iteration | MDP → ($V_\text{opt}$, $\pi_\text{opt}$) | $O(t_\text{VI} S A S')$ |

**Unifying idea:** search의 DP는 FutureCost, policy evaluation은 $V_\pi$, value iteration은 $V_\text{opt}$를 구한다. 셋 다 recurrence($V(s) = \cdots V(s') \cdots$)를 쓰고, 수학적 등호를 대입 연산자로 바꿔 반복 알고리즘으로 만든 것이다.

**다음:** reinforcement learning. $T$와 Reward를 모를 때 어떻게 하나.

## 6. 외부 자료

[https://cs.stanford.edu/people/karpathy/reinforcejs/gridworld_dp.html](https://cs.stanford.edu/people/karpathy/reinforcejs/gridworld_dp.html)
