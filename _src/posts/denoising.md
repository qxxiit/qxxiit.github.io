---
{"title":"Denoiser가 두 점 사이를 가리키는 이유","date":"2026-12-27","tag":"CSED490M","subject":"Playground","summary":"두 학습점의 posterior와 clean prediction을 비교한다."}
---
학습 데이터가 $-1$과 $+1$ 두 점뿐이라고 하자. 조금 흐려진 관측값을 받았을 때 원래 점이 왼쪽일 확률은 80%다. 제곱 오차로 학습한 완벽한 모델은 어떤 값을 출력할까?

## 먼저 예측해 보기

관측값을 바꾸면 두 점의 확률이 달라진다. 예측을 고른 뒤에는 관측값을 0으로 옮겨 보자.

<DenoiseDemo />

## 왜 평균인가?

왼쪽 점의 확률을 $p$라고 쓰면 예측값 $a$의 조건부 손실은

$$L(a)=p(a+1)^2+(1-p)(a-1)^2$$

이다. 미분해 0으로 놓으면 $a=1-2p$를 얻는다. 따라서 $p=0.8$이면 답은 $-0.6$이다.

:::definition[Posterior mean]
제곱 오차를 최소화하는 clean prediction은 관측값이 주어졌을 때의 조건부 평균 $\mathbb E[X_0\mid X_t]$이다.
:::

## 한 단계의 예측과 최종 샘플

이 실험에서는 두 점의 사전확률을 같게 놓고 표준편차가 1인 가우시안 잡음을 더했다. 슬라이더의 관측값이 $y$일 때 왼쪽 확률은 $1/(1+e^{2y})$이다.

한 번의 예측이 두 점 사이에 있더라도 역확산 과정에서 잡음이 줄어들면 한쪽 점에 확률이 집중될 수 있다. 이 차이는 [Where Diffusion Generalizes?](https://qxxiit.github.io/where-diffusion-generalizes/)에서 더 살펴볼 수 있다.
