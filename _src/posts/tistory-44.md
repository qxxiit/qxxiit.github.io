---
{"title": "Chebyshev Inequality (& Hoeffding), ideas about RL", "date": "2026-09-24", "tag": "MATH230", "subject": "Math", "summary": "", "created": "2026-09-24 18:39:55", "originalId": 44}
---
## I. Chebyshev Inequality

> [정리] 분산이 유한하고 0이 아닌 확률변수 $X$(평균 $\mu$, 표준편차 $\sigma$)와 임의의 $k>0$에 대해  
> $$ P(|X - \mu| \ge k\sigma) \le \frac{1}{k^2} $$  
> 혹은  
> $$ P(|X - \mu| < k\sigma) \ge 1-\frac{1}{k^2} $$  
> 즉 평균과 분산만 존재하면 분포 모양과 무관하게 성립함.

> [증명] discrete 기준. continuous form은 $\sum$를 $\int$로 바꾸면 똑같음.  
> $$ \sigma^2=\sum_x (x-\mu)^2f(x) \;\ge \sum_{|x-\mu| \ge k\sigma} (x-\mu)^2f(x) \;\ge\; k^2\sigma^2 \sum_{|x-\mu| \ge k\sigma} f(x) = k^2\sigma^2\, P(|X-\mu| \ge k\sigma) $$

참고로 Markov 부등식을 $(X-\mu)^2$에 적용하면 이산/연속 구분 없이 한 줄 컷.

$$ P(|X-\mu| \ge k\sigma) = P\big((X-\mu)^2 \ge k^2\sigma^2\big) \le \frac{E[(X-\mu)^2]}{k^2\sigma^2} = \frac{1}{k^2} $$

**얼마나 느슨한가.** 정규분포의 경우 $2\sigma$ 밖은 약 4.55%, $3\sigma$ 밖은 약 0.27%인데, Chebyshev는 각각 25%, 11.1% 이하라고만 말해줌. 하지만 평균과 분산만 아는 한 $1/k^2$가 최선임. ($k \ge 1$일 때 $X$가 $\mu - k\sigma$와 $\mu + k\sigma$를 각각 확률 $\frac{1}{2k^2}$로, $\mu$를 확률 $1-\frac{1}{k^2}$로 갖는 분포에서 등호 성립 )

## II. Idea

Chebyshev를 거리 $\varepsilon = k\sigma$로 다시 쓰면 $P(|X-\mu| \ge \varepsilon) \le \sigma^2/\varepsilon^2$이다. i.i.d. 샘플 $n$개의 표본평균 $\bar{X}_n$은 분산이 $\sigma^2/n$이니

$$ P(|\bar{X}_n - \mu| \ge \varepsilon) \le \frac{\sigma^2}{n\varepsilon^2} $$

$n\to\infty$면 우변이 0으로 간다 (약한 큰 수의 법칙).  오차를 $\varepsilon$ 이내로, 확률 $1-\delta$ 이상으로 보장하려면

$$ n \ge \frac{\sigma^2}{\varepsilon^2\,\delta} $$

샘플 수($n$)가 곧 연산량이니, 이 식은 연산량과 정확도($\varepsilon$), 신뢰도($1-\delta$) 사이의 교환비인 셈임.

예시로 느릿느릿 신뢰도 99%와 빠른 95%의 연산량을 정량적으로 비교할 수 있다. $\delta$를 0.05에서 0.01로 줄이려면 위 식으로는 샘플이 5배나 든다.

근데 데이터가 구간 $[a,b]$ 안에 있다는 정보를 더 쓰는 Hoeffding 부등식에서는 필요한 샘플 수가 이렇게 바뀐다.

$$ n \ge \frac{(b-a)^2}{2\varepsilon^2}\ln\frac{2}{\delta} $$

이 경우 같은 4%p를 올리는 데 약 1.4배면 된다. bound가 좁을수록 신뢰도를 올리는 비용이 확 줄어든다. $[a,b]$ 는 적절히 normalization 해서 얻을 수 있을 듯 ㅇ

무튼 RL에서 중요할 것 같음. action에 대한 보상 기댓값을 추정할 때, hoeffding inequality 같은 도구로 bound를 구하고, 안좋은 path는 빨리 pruning 하면서도 미탐색 path도 한번씩 찔러볼 수 있을듯.

마리오카트를 예시로 생각해보면, 취할 수 있는 action이 다양할 때 보상의 기댓값이 낮은 선택지를 빨리 pruning 하면서도 어려운 지름길같은 winning condition을 놓치지 않는 것이 중요할 것 같다.

따라서 RL의 최적화는 bound를 최대한 좁히기 위해 주어진 정보를 잘 파악하고 그 정보를 통해 가정을 잘 세우는 것부터 시작할 것 같다.

DL은 이제 뉴비정도 된 것 같은데 RL은 정말 아는 게 없네. 내년에 수업도 듣고 기회가 된다면 ai 선수단 해보면서 배워보고 싶다. 우선은 눈앞에 놓인 UGRP 에 집중해야겠다. 이거 UGRP에도 써먹을 수 있으려나?

나중에 찾아볼 키워드(Claude가 추천해줌): Empirical Bernstein Stopping, UCB(Sutton & Barto ch.2) → MCTS/UCT, TRPO의 trust region
