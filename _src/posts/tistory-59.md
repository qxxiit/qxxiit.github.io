---
{"title": "RL 직접 돌려보기", "date": "2026-10-14", "tag": "CSED342", "subject": "AI", "summary": "", "created": "2026-10-14 17:02:44", "originalId": 59}
---
> TL;DR 강의 슬라이드의 데이터로 MC, SARSA, Q-learning의 update를 손으로 따라가 본다. 그다음 $T$와 Reward를 모르는 상태에서 dice game을 학습시켜, on-policy와 off-policy가 서로 다른 값으로 수렴하는 걸 확인한다.

## 1. 강의 데이터로 손 계산

데이터는 S1; A, 3, S1; B, 0, S1; A, 5, S1; A, 7, S2이고, S2는 end state, $\gamma = 1$이다.

### Model-free Monte Carlo

각 시점의 utility $u$는 그 시점부터 끝까지 받은 reward의 합이다. 뒤에서부터 더하면 쉽다.

| 시점 | $(s, a)$ | $r$ | $u$ |
| --- | --- | --- | --- |
| 1 | (S1, A) | 3 | 3 + 12 = 15 |
| 2 | (S1, B) | 0 | 0 + 12 = 12 |
| 3 | (S1, A) | 5 | 5 + 7 = 12 |
| 4 | (S1, A) | 7 | 7 |

따라서 $\hat Q_\pi(\text{S1},\text{A}) = \frac{15 + 12 + 7}{3} \approx 11.33$, $\hat Q_\pi(\text{S1},\text{B}) = 12$다. 강의 슬라이드의 값과 같다.

### SARSA vs Q-learning

$\eta = 0.5$, $\hat Q = 0$에서 시작해 같은 episode를 두 번 본다. 두 알고리즘의 차이는 target뿐이다. SARSA는 $r + \hat Q(s', a')$를 쓰는데, 여기서 $a'$는 데이터에서 실제로 한 다음 action이다. Q-learning은 $r + \max_{a'} \hat Q(s', a')$를 쓴다. 다음 state가 end면 둘 다 target은 $r$이다.

| # | $(s, a, r, s')$, 다음 $a'$ | SARSA target | SARSA $\hat Q$(A), $\hat Q$(B) | Q-learning target | Q-learning $\hat Q$(A), $\hat Q$(B) |
| --- | --- | --- | --- | --- | --- |
| 1 | (S1, A, 3, S1), B | 3 + 0 = 3 | 1.5, 0 | 3 + 0 = 3 | 1.5, 0 |
| 2 | (S1, B, 0, S1), A | 0 + 1.5 | 1.5, 0.75 | 0 + 1.5 | 1.5, 0.75 |
| 3 | (S1, A, 5, S1), A | 5 + 1.5 | 4, 0.75 | 5 + 1.5 | 4, 0.75 |
| 4 | (S1, A, 7, S2), end | 7 | 5.5, 0.75 | 7 | 5.5, 0.75 |
| 5 | (S1, A, 3, S1), B | **3 + 0.75** | 4.625, 0.75 | **3 + 5.5** | 7, 0.75 |
| 6 | (S1, B, 0, S1), A | 0 + 4.625 | 4.625, 2.688 | 0 + 7 | 7, 3.875 |
| 7 | (S1, A, 5, S1), A | 5 + 4.625 | 7.125, 2.688 | 5 + 7 | 9.5, 3.875 |
| 8 | (S1, A, 7, S2), end | 7 | 7.063, 2.688 | 7 | 8.25, 3.875 |

첫 번째 pass에서는 데이터의 다음 action이 마침 $\hat Q$가 가장 큰 action과 같아서, 두 알고리즘이 똑같이 움직인다. 5번에서 처음 갈라진다. 실제로 한 다음 action은 B($\hat Q = 0.75$)인데, max는 A($\hat Q = 5.5$)를 고르기 때문이다. SARSA는 "실제로 한 일"의 값을, Q-learning은 "최선이었을 일"의 값을 배운다.

## 2. Dice game을 모르는 채로 학습하기

agent는 $T$와 Reward를 모르고, in에서 stay나 quit을 해 보면서 reward와 다음 state만 관찰한다. 설정은 다음과 같다.

- 행동은 ε-greedy, $\epsilon = 0.2$
- $\eta = 1 / (\#\text{updates to }(s,a))$, $\gamma = 1$

수렴해야 할 값부터 계산해 두자. 최적값은 $Q_\text{opt}(\text{in},\text{stay}) = 12$, $Q_\text{opt}(\text{in},\text{quit}) = 10$이다. 한편 데이터를 만드는 ε-greedy policy는 in에서 0.9 확률로 stay(greedy), 0.1 확률로 quit(random으로 뽑혔을 때)을 한다. 이 policy 자신의 값은 다음과 같다.

$$V_\pi(\text{in}) = 0.9\, Q_\pi(\text{in},\text{stay}) + 0.1 \cdot 10, \qquad Q_\pi(\text{in},\text{stay}) = 4 + \tfrac{2}{3} V_\pi(\text{in})$$

이 둘을 풀면 $V_\pi(\text{in}) = 11.5$, $Q_\pi(\text{in},\text{stay}) = 35/3 \approx 11.67$이다.

![그림 1](./media/p59-01.webp)

| episode 수 | Model-free MC | SARSA | Q-learning |
| --- | --- | --- | --- |
| 10 | 9.76 | 8.61 | 9.05 |
| 100 | 12.72 | 9.94 | 10.21 |
| 1,000 | 11.62 | 11.24 | 11.50 |
| 10,000 | 11.76 | 11.48 | 11.75 |
| 100,000 | 11.70 | 11.59 | 11.88 |
| 수렴할 값 | $Q_\pi$ = 11.67 | $Q_\pi$ = 11.67 | $Q_\text{opt}$ = 12 |

표의 값은 $\hat Q(\text{in},\text{stay})$이고, $\hat Q(\text{in},\text{quit})$은 처음부터 끝까지 10이다(quit은 결과가 정해져 있다).

- **On-policy (MC, SARSA):** 가끔 탐험하다 quit해서 손해 보는 것까지 포함한, ε-greedy policy 자신의 값 11.67로 간다.
- **Off-policy (Q-learning):** 같은 데이터로 최적값 12로 간다.
- **분산:** MC는 100 episode에서 12.72까지 튀는 등 크게 흔들린다. SARSA는 추정값을 target으로 써서 덜 흔들리는 대신 천천히 따라간다.

**Model-based MC:** 같은 ε-greedy로 10,000 episode를 세면 $\hat T(\text{in},\text{stay},\text{in}) = 0.6665$다(참값 2/3). 이걸로 value iteration을 돌리면 $\hat V_\text{opt}(\text{in}) = 11.99$로, model-based도 off-policy라 12에 가깝다.

> [주의] 시뮬레이션은 random이라 seed를 바꾸면 소수 첫째 자리 정도는 달라진다. 100,000 episode에서도 12나 11.67에 딱 맞지 않는 이유는, $\eta = 1/n$이고 target 자체가 추정값이라 수렴이 느리기 때문이다.

## 코드

위 표의 숫자는 모두 아래 코드를 실행해서 나온 것이다.

```python
import random
from collections import defaultdict

# 1. 강의 데이터로 손 계산: S1; A,3,S1; B,0,S1; A,5,S1; A,7,S2 (S2는 end)
episode = ['S1', ('A', 3), 'S1', ('B', 0), 'S1', ('A', 5), 'S1', ('A', 7), 'S2']
steps = [(episode[i], *episode[i + 1], episode[i + 2]) for i in range(0, len(episode) - 1, 2)]
ACTIONS, END, eta, gamma = ['A', 'B'], {'S2'}, 0.5, 1

def show(Q): return {k: round(v, 3) for k, v in sorted(Q.items())}

Q, n, u = defaultdict(float), defaultdict(int), 0  # model-free Monte Carlo
for s, a, r, s2 in reversed(steps):                # u는 뒤에서부터 더하면 쉽다
    u = r + gamma * u
    n[(s, a)] += 1
    Q[(s, a)] += (u - Q[(s, a)]) / n[(s, a)]       # = (1 - eta) Q + eta u, eta = 1/n
print('MC', show(Q))

twice = steps * 2       # SARSA와 Q-learning은 같은 episode를 두 번 본다
Q = defaultdict(float)  # SARSA: 다음 action a'는 데이터에서 읽는다
for i, (s, a, r, s2) in enumerate(twice):
    nxt = 0 if s2 in END else Q[(s2, twice[i + 1][1])]
    Q[(s, a)] = (1 - eta) * Q[(s, a)] + eta * (r + gamma * nxt)
    print('SARSA', (s, a, r, s2), show(Q))

Q = defaultdict(float)  # Q-learning: 다음 state에서 max
for s, a, r, s2 in twice:
    nxt = 0 if s2 in END else max(Q[(s2, b)] for b in ACTIONS)
    Q[(s, a)] = (1 - eta) * Q[(s, a)] + eta * (r + gamma * nxt)
    print('Q-learn', (s, a, r, s2), show(Q))

# 2. Dice game 학습: T와 Reward는 모르고, 직접 해 보면서 배운다
def step(s, a):  # environment (agent는 이 안을 못 본다)
    if a == 'quit': return 10, 'end'
    return 4, ('end' if random.random() < 1 / 3 else 'in')

def eps_greedy(Q, s, eps):
    if random.random() < eps: return random.choice(['stay', 'quit'])
    return max(['stay', 'quit'], key=lambda a: Q[(s, a)])

def run(algo, episodes, eps=0.2, seed=0):
    random.seed(seed)
    Q, n = defaultdict(float), defaultdict(int)
    log = {}
    for ep in range(1, episodes + 1):
        s, a = 'in', eps_greedy(Q, 'in', eps)
        traj = []
        while s != 'end':
            r, s2 = step(s, a)
            a2 = eps_greedy(Q, s2, eps) if s2 != 'end' else None
            traj.append((s, a, r))
            if algo != 'MC':
                if s2 == 'end': target = r
                elif algo == 'SARSA': target = r + Q[(s2, a2)]
                else: target = r + max(Q[(s2, b)] for b in ['stay', 'quit'])
                n[(s, a)] += 1; eta = 1 / n[(s, a)]          # eta = 1/(#updates)
                Q[(s, a)] = (1 - eta) * Q[(s, a)] + eta * target
            s, a = s2, a2
        if algo == 'MC':  # episode가 끝나야 utility u를 안다
            u = 0
            for s, a, r in reversed(traj):
                u = r + u
                n[(s, a)] += 1; eta = 1 / n[(s, a)]
                Q[(s, a)] = (1 - eta) * Q[(s, a)] + eta * u
        if ep in (10, 100, 1000, 10000, 100000):
            log[ep] = (round(Q[('in', 'stay')], 2), round(Q[('in', 'quit')], 2))
    return log

for algo in ['MC', 'SARSA', 'Q-learning']:
    print(algo, run(algo, 100000))

def model_based(episodes, eps=0.2, seed=0):  # T, Reward를 세서 추정한 뒤 value iteration
    random.seed(seed)
    cnt, rsum = defaultdict(int), defaultdict(float)
    for _ in range(episodes):
        s = 'in'
        while s != 'end':
            a = random.choice(['stay', 'quit']) if random.random() < eps else 'stay'
            r, s2 = step(s, a)
            cnt[(s, a)] += 1; cnt[(s, a, s2)] += 1; rsum[(s, a, s2)] += r
            s = s2
    T = cnt[('in', 'stay', 'in')] / cnt[('in', 'stay')]
    V = 0
    for _ in range(1000):
        V = max(10, 4 + T * V)
    return round(T, 4), round(V, 2)

print('model-based', model_based(10000))
```
