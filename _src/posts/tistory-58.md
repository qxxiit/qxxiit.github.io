---
{"title": "Reinforcement Learning", "date": "2026-10-14", "tag": "CSED342", "subject": "AI", "summary": "", "created": "2026-10-14 17:01:15", "originalId": 58}
---
> TL;DR MDP인데 $T$와 Reward를 모르면 RL이다. 직접 행동해서 얻은 $(s, a, r, s')$로 Q를 추정한다. 무엇을 추정하는지($Q_\pi$ 또는 $Q_\text{opt}$)와 무엇을 target으로 쓰는지(실제 utility 또는 추정값)에 따라 Monte Carlo, SARSA, Q-learning으로 나뉜다.

## 1. MDP에서 RL로

MDP 정의에서 $T(s,a,s')$와 $\text{Reward}(s,a,s')$가 빈칸인 상황이다.

|  | MDP (offline) | RL (online) |
| --- | --- | --- |
| 세상이 돌아가는 방식 | 안다 ($T$, Reward) | 모른다 |
| 하는 일 | 보상을 최대로 하는 policy를 계산 | 직접 행동해 보면서 알아내고, 보상도 모은다 |

**RL template:** $t = 1, 2, \dots$마다 action $a_t = \pi_\text{act}(s_{t-1})$를 고르고, reward $r_t$와 새 state $s_t$를 관찰한 뒤 parameter를 update한다. 남는 질문은 두 가지다. update를 어떻게 하나(2–3절), action을 어떻게 고르나(4절). 데이터는 $s_0; a_1, r_1, s_1; a_2, r_2, s_2; \dots; a_n, r_n, s_n$ 꼴이다.

![그림 1](./media/p58-01.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

## 2. Monte Carlo

### Model-based

**Idea:** 데이터로 MDP를 추정한 다음 value iteration을 돌린다.

$$\hat T(s,a,s') = \frac{\#(s,a,s')}{\#(s,a)}, \qquad \widehat{\text{Reward}}(s,a,s') = (s,a,r,s')\text{에서 나온 } r\text{의 평균}$$

예) 데이터가 S1; A, 3, S1; B, 0, S1; A, 5, S1; A, 7, S2이면 $\hat T(\text{S1},\text{A},\text{S1}) = \frac{2}{3}$, $\hat T(\text{S1},\text{A},\text{S2}) = \frac{1}{3}$, $\widehat{\text{Reward}}(\text{S1},\text{A},\text{S1}) = \frac{3+5}{2} = 4$, $\widehat{\text{Reward}}(\text{S1},\text{A},\text{S2}) = 7$이다. 조건이 맞으면 추정값은 참값으로 수렴한다.

> [주의] $\pi$가 deterministic이면 $a \ne \pi(s)$인 $(s,a)$는 데이터에 아예 나오지 않는다. 그래서 RL에는 exploration이 필요하다.

### Model-free

![그림 2](./media/p58-02.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

**Idea:** 행동을 고를 때 필요한 건 결국 $Q_\text{opt}(s,a)$뿐이다. $T$와 Reward를 거치지 말고 Q를 바로 추정한다.

utility를 $u_t = r_t + \gamma r_{t+1} + \gamma^2 r_{t+2} + \cdots$라 하면, $\hat Q_\pi(s,a)$는 $s_{t-1} = s,\ a_t = a$인 모든 $t$에 대한 $u_t$의 평균이다.

예) 같은 데이터, $\gamma = 1$: S1에서 A를 한 시점이 세 번이고 각각의 $u$는 15, 12, 7이다. 따라서 $\hat Q_\pi(\text{S1},\text{A}) = \frac{15 + 12 + 7}{3} \approx 11.33$.

> [주의] 이 방법이 추정하는 건 $Q_\text{opt}$가 아니라, 데이터를 만든 policy의 $Q_\pi$다(on-policy). 더 나은 policy는 policy improvement로 얻는다.

평균을 내는 방식은 다음 두 가지 update 식과 같다.

- Convex combination: $\eta = \frac{1}{1 + \#\text{updates to }(s,a)}$로 두고 $\hat Q_\pi(s,a) \leftarrow (1-\eta)\hat Q_\pi(s,a) + \eta u$
- Stochastic gradient: $\hat Q_\pi(s,a) \leftarrow \hat Q_\pi(s,a) - \eta[\underbrace{\hat Q_\pi(s,a)}_\text{prediction} - \underbrace{u}_\text{target}]$. 목적함수는 least squares $\min \sum_{(s,a,u)} (\hat Q_\pi(s,a) - u)^2$다.

## 3. SARSA, Q-learning

### SARSA

target을 실제 utility $u$ 대신 "reward 한 번 + 다음 칸의 추정값"으로 바꾼다. $(s, a, r, s', a')$를 받을 때마다

$$\hat Q_\pi(s,a) \leftarrow (1-\eta)\hat Q_\pi(s,a) + \eta\left[\underbrace{r}_\text{data} + \gamma \underbrace{\hat Q_\pi(s',a')}_\text{estimate}\right]$$

|  | Target | 분산 | Update 시점 |
| --- | --- | --- | --- |
| Model-free MC | $u$ (path 하나 전체) | 크다 | episode가 끝나야 |
| SARSA | $r + \gamma \hat Q_\pi(s',a')$ | 작다 (추정값이 더 안정적) | 바로 |

### Q-learning

MC와 SARSA는 $Q_\pi$만 추정한다. 하지만 최적으로 행동하려면 $Q_\text{opt}$가 필요하다.

| Output | MDP | RL |
| --- | --- | --- |
| $Q_\pi$ | policy evaluation | model-free MC, SARSA |
| $Q_\text{opt}$ | value iteration | Q-learning |

Bellman optimality equation $Q_\text{opt}(s,a) = \sum_{s'} T(s,a,s')[\text{Reward}(s,a,s') + \gamma V_\text{opt}(s')]$을 표본 하나로 근사한다. $(s, a, r, s')$를 받을 때마다 (Watkins/Dayan, 1992)

$$\hat Q_\text{opt}(s,a) \leftarrow (1-\eta)\hat Q_\text{opt}(s,a) + \eta\left[r + \gamma \hat V_\text{opt}(s')\right], \qquad \hat V_\text{opt}(s') = \max_{a' \in \text{Actions}(s')} \hat Q_\text{opt}(s',a')$$

SARSA와 다른 점은 하나다. 실제로 한 다음 action $a'$ 대신 $\max_{a'}$을 쓴다.

### On-policy vs off-policy

on-policy는 데이터를 만든 policy 자체를 평가·개선하고, off-policy는 다른 policy가 만든 데이터로 평가·학습한다.

| Algorithm | 추정하는 것 | 근거 (target) |  |
| --- | --- | --- | --- |
| Model-based MC | $\hat T, \hat R$ | $s_0, a_1, r_1, s_1, \dots$ | off-policy |
| Model-free MC | $\hat Q_\pi$ | $u$ | on-policy |
| SARSA | $\hat Q_\pi$ | $r + \hat Q_\pi$ | on-policy |
| Q-learning | $\hat Q_\text{opt}$ | $r + \hat Q_\text{opt}$ | off-policy |

> [질문] model-based MC, model-free MC, SARSA 중 $Q_\text{opt}(s,a)$를 추정할 수 있는 것을 모두 고르면?

model-based MC 하나다. $\hat T$와 $\hat R$로 MDP를 추정한 뒤 value iteration을 돌리면 $Q_\text{opt}$가 나온다. model-free MC와 SARSA는 데이터를 만든 policy의 $Q_\pi$를 추정한다.

## 4. Exploration vs exploitation

![그림 3](./media/p58-03.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

template에서 action을 고르는 policy $\pi_\text{act}$를 어떻게 정할지의 문제다.

- 전부 exploitation: $\pi_\text{act}(s) = \arg\max_a \hat Q_\text{opt}(s,a)$. 추정이 부정확한데 너무 greedy해서, 처음에 운 나쁘게 낮게 나온 action은 다시 시도하지 않는다.
- 전부 exploration: $\pi_\text{act}(s) = $ Actions($s$)에서 random. 배우긴 하지만 방향 없이 탐험하니 평균 utility가 낮다.

ε-greedy는 둘을 섞는다.

$$\pi_\text{act}(s) = \begin{cases} \arg\max_{a \in \text{Actions}(s)} \hat Q_\text{opt}(s,a) & \text{확률 } 1 - \epsilon \\ \text{Actions}(s)\text{에서 random} & \text{확률 } \epsilon \end{cases}$$

## 5. Function approximation

Q-learning을 SGD 꼴로 쓰면 $\hat Q_\text{opt}(s,a) \leftarrow \hat Q_\text{opt}(s,a) - \eta[\hat Q_\text{opt}(s,a) - (r + \gamma \hat V_\text{opt}(s'))]$다. $(s,a)$마다 값을 따로 외우는 rote learning이라, 본 적 없는 state에는 일반화되지 않는다. state space가 크면 다 탐험할 수도 없다.

![그림 4](./media/p58-04.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

**Idea:** feature $\phi(s,a)$와 weight $\mathbf{w}$로 선형 모델 $\hat Q_\text{opt}(s,a;\mathbf{w}) = \mathbf{w} \cdot \phi(s,a)$를 쓴다. 예를 들어 volcano crossing에서는 $\mathbf{1}[a = \text{W}]$, $\mathbf{1}[a = \text{E}]$, $\mathbf{1}[s = (5,*)]$, $\mathbf{1}[s = (*,6)]$ 같은 feature를 쓸 수 있다.

$$\mathbf{w} \leftarrow \mathbf{w} - \eta\left[\hat Q_\text{opt}(s,a;\mathbf{w}) - (r + \gamma \hat V_\text{opt}(s'))\right]\phi(s,a)$$

목적함수는 $\min_\mathbf{w} \sum_{(s,a,r,s')} \left(\hat Q_\text{opt}(s,a;\mathbf{w}) - (r + \gamma \hat V_\text{opt}(s'))\right)^2$다.

정리하면 ε-greedy는 exploration과 exploitation의 균형을 맞추고, function approximation은 본 적 없는 state로 일반화한다.

## 6. 정리

![그림 5](./media/p58-05.webp)

*출처: CSED342 강의자료 (Hwanjo Yu)*

- **RL이 어려운 이유:** 분류(SVM 등)는 stateless하고 정답을 다 알려준다(full feedback). RL은 stateful하고 reward만 줄 뿐 정답은 주지 않는다(partial feedback). 게다가 reward가 이전 action들에 달려 있어서 늦게 온다(delayed reward).
- **Deep RL:** Atari(DeepMind, 2013)는 $\hat Q_\text{opt}$를 신경망으로 표현했다. 최근 4 frame을 입력으로 받고, ε-greedy와 replay memory를 썼다. policy gradient는 policy $\pi(a \mid s)$를 신경망으로 두고 기대 reward를 직접 최대화한다. AlphaGo(2016)도 이 계열이다.
- **State-based model 비교:** search problem은 내가 모든 것을 제어한다. MDP와 RL은 nature를 상대한다(예: Blackjack). 다음 강의의 game은 상대(opponent)를 상대한다(예: chess).

## 7. 외부 자료

[https://cs.stanford.edu/people/karpathy/reinforcejs/gridworld_td.html](https://cs.stanford.edu/people/karpathy/reinforcejs/gridworld_td.html)
