---
{"title": "MDP 직접 돌려보기", "date": "2026-10-13", "tag": "CSED342", "subject": "AI", "summary": "", "created": "2026-10-13 02:38:58", "originalId": 57}
---
> TL;DR 강의의 dice game과 tram 문제에 value iteration과 policy iteration을 직접 돌려 본다. 값이 어떻게 수렴하는지, policy가 라운드마다 어떻게 바뀌는지를 숫자로 확인한다.

## 1. Dice game: value iteration

quit의 Q는 항상 10이고, stay의 Q는 $\frac{1}{3}(4 + 0) + \frac{2}{3}(4 + V) = 4 + \frac{2}{3}V$다. 따라서 update 식은 다음과 같다.

$$V^{(t)}(\text{in}) = \max\left\{10,\ 4 + \tfrac{2}{3} V^{(t-1)}(\text{in})\right\}$$

| $t$ | $Q(\text{in},\text{quit})$ | $Q(\text{in},\text{stay})$ | $V^{(t)}(\text{in})$ | greedy action |
| --- | --- | --- | --- | --- |
| 0 |  |  | 0 |  |
| 1 | 10 | 4 | 10 | quit |
| 2 | 10 | 10.67 | 10.67 | stay |
| 3 | 10 | 11.11 | 11.11 | stay |
| 4 | 10 | 11.41 | 11.41 | stay |
| 5 | 10 | 11.60 | 11.60 | stay |
| $\infty$ | 10 | 12 | 12 | stay |

$t \ge 1$이면 $V^{(t)}(\text{in}) = 12 - 2\left(\tfrac{2}{3}\right)^{t-1}$이다. 12와의 차이가 매번 $\frac{2}{3}$배로 줄어든다. 반면 greedy action은 $t = 2$부터 이미 정답인 stay다. 이 예시에서는 값보다 policy가 훨씬 먼저 정해진다.

## 2. Dice game: policy iteration

quit policy에서 시작한다. 강의 슬라이드의 policy improvement 예제를 끝까지 돌린 것이다.

| 라운드 | $\pi(\text{in})$ | $V_\pi(\text{in})$ | $Q_\pi(\text{in},\text{quit})$ | $Q_\pi(\text{in},\text{stay})$ | $\pi_\text{new}(\text{in})$ |
| --- | --- | --- | --- | --- | --- |
| 1 | quit | 10 | 10 | $4 + \frac{2}{3} \cdot 10 \approx 10.67$ | stay |
| 2 | stay | 12 | 10 | $4 + \frac{2}{3} \cdot 12 = 12$ | stay (종료) |

두 라운드 만에 policy가 더 바뀌지 않으므로 끝난다. value iteration은 값을 조금씩 늘려 가지만, policy iteration은 policy 단위로 건너뛴다.

## 3. Tram 문제: policy iteration

강의의 transportation 예제다. 블록 1에서 블록 20까지 간다.

- walk: $s \to s+1$, 1분
- tram: $s \to 2s$, 2분. 확률 0.5로 실패해 제자리에 남지만 2분은 그대로 든다. $2s \le 20$일 때만 탈 수 있다.
- Reward = −(걸린 시간), $\gamma = 1$

**라운드 1:** 전부 walk로 시작하면 $V_\pi(s) = -(20 - s)$다. 이걸로 policy improvement를 손으로 계산하면 다음과 같다.

$$Q_\pi(s,\text{tram}) = \tfrac{1}{2}\left(-2 + V_\pi(2s)\right) + \tfrac{1}{2}\left(-2 + V_\pi(s)\right) = -22 + 1.5s, \qquad Q_\pi(s,\text{walk}) = -20 + s$$

$-22 + 1.5s \gt -20 + s$, 즉 $s \gt 4$이면 tram이 낫다. 그래서 새 policy는 5–10에서 tram을 탄다. $s = 4$는 동점이라 기존 action인 walk를 유지한다.

| 라운드 | tram을 타는 state | $V_\pi(1)$ | $V_\pi(5)$ | $V_\pi(6)$ | $V_\pi(10)$ |
| --- | --- | --- | --- | --- | --- |
| 1 | 없음 | −19 | −15 | −14 | −10 |
| 2 | 5–10 | −12 | −8 | −12 | −4 |
| 3 | 5, 10 | −12 | −8 | −8 | −4 |

**라운드 2→3:** $V(10)$이 −4로 좋아지자 6–9에서는 걸어서 10으로 가는 편이 낫다. 예를 들어 6에서 $Q(6,\text{walk}) = -1 + V(7) = -11$이고, $Q(6,\text{tram}) = \frac{1}{2}(-2 - 8) + \frac{1}{2}(-2 - 12) = -12$다. 라운드 3에서는 policy가 바뀌지 않아 종료한다.

**결과:** 5까지 걷고(4분), 5→10과 10→20은 tram을 탄다. tram 한 번은 시도당 2분이고 성공 확률이 0.5라 기대 4분이다. 따라서 $V_\text{opt}(1) = -(4 + 4 + 4) = -12$. value iteration으로 돌려도 같은 $V_\text{opt}$와 $\pi_\text{opt}$가 나온다.

> [주의] 이 문제는 tram 실패 때문에 cycle(제자리 self-loop)이 있고 $\gamma = 1$이라 수렴 정리의 조건 밖이다. 그래도 어떤 policy든 결국 end에 도달하기 때문에(walk는 항상 전진하고, tram은 확률 0.5로 전진) 여기서는 수렴한다.

## 코드

위 표의 숫자는 모두 아래 코드를 실행해서 나온 것이다.

코드 보기

```python
# MDP = (states, actions(s), succ(s, a) -> [(s', T, Reward)], is_end(s), gamma)
def dice():
    states = ['in', 'end']
    actions = lambda s: ['stay', 'quit']
    def succ(s, a):
        if a == 'quit':
            return [('end', 1, 10)]
        return [('in', 2/3, 4), ('end', 1/3, 4)]
    return states, actions, succ, lambda s: s == 'end', 1

def tram(n):  # 걷기 s -> s+1 (1분), tram s -> 2s (2분, 확률 0.5로 실패해 제자리)
    states = list(range(1, n + 1))
    actions = lambda s: ['walk'] + (['tram'] if 2 * s <= n else [])
    def succ(s, a):
        if a == 'walk':
            return [(s + 1, 1, -1)]
        return [(2 * s, 0.5, -2), (s, 0.5, -2)]
    return states, actions, succ, lambda s: s == n, 1

def Q(mdp, V, s, a):
    _, _, succ, _, gamma = mdp
    return sum(T * (r + gamma * V[s2]) for s2, T, r in succ(s, a))

def value_iteration(mdp, eps=1e-10):
    states, actions, _, is_end, _ = mdp
    V, t = {s: 0 for s in states}, 0
    while True:
        t += 1
        newV = {s: 0 if is_end(s) else max(Q(mdp, V, s, a) for a in actions(s))
                for s in states}
        if max(abs(newV[s] - V[s]) for s in states) <= eps:
            break
        V = newV
    pi = {s: max(actions(s), key=lambda a: Q(mdp, newV, s, a))
          for s in states if not is_end(s)}
    return newV, pi, t

def policy_evaluation(mdp, pi, V, eps=1e-10):
    states, _, _, is_end, _ = mdp
    while True:
        newV = {s: 0 if is_end(s) else Q(mdp, V, s, pi[s]) for s in states}
        if max(abs(newV[s] - V[s]) for s in states) <= eps:
            return newV
        V = newV

def policy_iteration(mdp, pi):
    states, actions, _, is_end, _ = mdp
    V = {s: 0 for s in states}
    while True:
        V = policy_evaluation(mdp, pi, V)          # warm start: 이전 V에서 시작
        yield dict(pi), V
        # policy improvement (동점이면 지금 action 유지)
        new = {s: max(actions(s), key=lambda a: (Q(mdp, V, s, a), a == pi[s]))
               for s in states if not is_end(s)}
        if new == pi:
            return
        pi = new

V, pi, t = value_iteration(dice())
print('dice VI:', round(V['in'], 4), pi, t, '회')
for p, V in policy_iteration(dice(), {'in': 'quit'}):
    print('dice PI:', p, round(V['in'], 4))
for p, V in policy_iteration(tram(20), {s: 'walk' for s in range(1, 20)}):
    print('tram PI: tram at', [s for s in p if p[s] == 'tram'],
          {s: round(V[s], 2) for s in (1, 5, 6, 10)})
V, pi, t = value_iteration(tram(20))
print('tram VI: tram at', [s for s in pi if pi[s] == 'tram'], round(V[1], 4), t, '회')
```
