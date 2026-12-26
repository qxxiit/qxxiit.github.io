---
{"title": "Backpropagation by hand", "date": "2026-09-27", "tag": "CSED342", "subject": "AI", "summary": "", "created": "2026-09-27 19:45:33", "originalId": 45}
---
## I. Intro

Backpropagation에서 최종 출력은 scalar L 이다.

따라서 어떤 matrix 혹은 vector에 대한 gradient는 그 변수와 같은 shape을 가짐.

> [Definition] 함수 $\mathbf{y}=f(\mathbf{x})$, $\mathbf{x} \in \mathbb{R}^n$, $\mathbf{y} \in \mathbb{R}^m$ 의 Jacobian:  
> $$J = \frac{\partial \mathbf{y}}{\partial \mathbf{x}} \in \mathbb{R}^{m \times n}, \quad J_{ij} = \frac{\partial y_i}{\partial x_j}$$  
> Gradient $\boldsymbol{\delta} = \frac{\partial L}{\partial \mathbf{y}} \in \mathbb{R}^m$ 이 있으면 chain rule은 다음과 같다.  
> $$\frac{\partial L}{\partial \mathbf{x}} = J^\top \boldsymbol{\delta}$$  
> 이것을 VJP(Vector Jacobian Product)라고 부른다.

## II. Method

#### 3단계

1. 계산 그래프 그려서 복잡한 함수를 단순한 연산 블록으로 쪼갠다.
2. 각 블록의 backward는 index 직접 써보면서 유도. (직접 풀어서 미분해 보는 게 가장 안전한 듯)
3. Shape 보고 검증.

**주의:** 한 변수가 여러 곳에서 쓰일 때 모든 경로의 gradient를 다 더하기 (일부만 구하고 넘기는 실수 하지 말자)

## III. Exercise + @

시험기간에
