---
{"title": "Applied Linear Algebra", "date": "2026-06-02", "tag": "MATH203", "subject": "Math", "summary": "", "created": "2026-06-02 03:26:17", "originalId": 26}
---
![그림 1](./media/p26-01.webp)

*2026. 6. 1.*

> **Motivation of this post**

*과제를 하며, 책상 앞에 앉아있던 시간은 적지 않았는데 앉아만 있었는지 아는 게 아무것도 없다는 걸 깨달았다.*

그래서 아는 게 많아 보이는 친구들을 유심히 관찰해 보니 블로그를 적극적으로 활용하는 것 같길래 바로 따라해 봄.

---

---

## Geometric Meaning

오늘처럼 문제가 visualizing 되지 않는 건 정말 큰 사고다..  
한번 짚고 넘어가자.  
   
I. Linear Transformation  
II. Column space & Null Space & Rank  
III. Inverse  
IV. Transpose

V. Eigenvector & Eigenvalue  
 VI. Diagonalization

VII. Normal Matrix  
VIII. Spectral Decomposition

IX. Quadratic Form  
X. Positive Definite / Positive Semi-Definite

XI. Singular Value Decomposition

---

---

## I. Linear Transformation

**Definition:** 행렬 $A$는 다음 두 조건 아래 벡터 공간을 변형시킨다.

1. 원점 고정.
2. 격자선은 평행하고 고른 간격을 유지.

이것을 선형 변환(Linear Transformation)이라고 한다.

#### Linear Transformation의 두 가지 관점:

- Column 관점: $A$의 각 column을 새로운 축(Basis vector)로 취급한다.
- Row 관점: $A$의 각 row 방향의 성분을 분석한다.

---

## II. Column Space & Null Space & Rank

Column Space ($Col(A)$): 행렬 $A$를 통해 만들어낼 수 있는 공간.  
Null Space ($Null(A)$): 행렬 $A$를 거치면 붕괴하고 소멸하는 vector들의 공간.  
Rank: $Col(A)$의 차원.

---

## III. Inverse

역행렬 $A^{-1}$는 $A$가 왜곡시켜 놓은 공간을 역산하여 되돌려 놓는다. ($A^{-1} A=I$)  
공간을 **되돌릴 수 없는(역행렬이 존재하지 않는) 유일한 경우**는 **차원이 붕괴되었을 때**뿐이다.

- $Rank(A) < n$, $Null(A)≠\{0\}$,  $det(A)=0$,  $\lambda_i=0$ for some $i$,...

---

## IV. Transpose

Transpose ($A^T$)는 관점의 전환이다.  
$$\langle Ax, y \rangle = \langle x, A^Ty \rangle$$

- $A$를 거친 $x$를 관찰자 $y$가 관찰한 값 = $A^T$를 거친 $y$를 관찰자 $x$가 관찰한 값

또한 $\langle x, y \rangle = \langle Ax, (A^T)^{-1} y \rangle$다.  
여기서 $A^T=A^{-1}$, 즉 $A$가 Orthogonal matrix라면 Scaling 없이 Rotation/Reflection만 한다.  
   
SVD의 관점을 빌려오면 $A^T=V\Sigma U^T$이므로, 회전 행렬이 바뀌었다는 점이 Inverse랑 비슷하지만 $A$만큼 동일하게 Scaling 한다는 차이점이 있다.

---

## V. Eigenvector & Eigenvalue

Eigenvector: 행렬 $A$를 거칠 때 크기만 바뀌고 원래 (혹은 정반대) 방향을 유지하는 vector들이 있다.  
Eigenvalue($\lambda$): 행렬 $A$의 eigenvector 방향으로 공간이 변형된 정도.

- $\lambda=0$이면 해당 방향의 차원이 붕괴된다. (not invertible)

$$\lambda = a+bi$$  
(이산 변환에서) 실수부($a$)와 허수부($b$)가 scaling과 rotation을 나눠서 담당하는 건 아니다. (다만, 연속 시스템($e^{At}$)에서는 나눠서 담당하는 것이 맞다.)  
Scaling은 $r=\sqrt {a^2+b^2}$이, rotation은 $\theta = arctan(b/a)$가 담당한다.

---

## VI. Diagonalization ($A=PDP^{-1}$)

$$A=PDP^{-1}$$

- $P^{-1}$: 기존의 Vector space를 eigenvector들이 축(basis)인 공간으로 왜곡시킨다.
- $D$: 각 축을 따라 eigenvalue만큼 크기를 조정한다.
- $P$: $P^{-1}$가 왜곡시킨 공간을 다시 원래대로 되돌려 놓는다.

**언제 Diagonalizable 한가?**

- Diagonalizable $\Leftrightarrow$ minimal polynomial $m_A$가 square-free
- Diagonalizable $\Leftrightarrow$ Eigenvector로 이루어진 $P$의 역행렬이 존재
- Diagonalizable $\Leftrightarrow$ **어떤** square-free 다항식 $p$가 $p(A)=0$
- Diagonalizable $\Leftrightarrow$ $F_n = E_{\lambda_1} \oplus \dots \oplus E_{\lambda_k}$
- 충분조건: $n$ distinct eigenvalues

#### Diagonalization vs. Spectral Decomposition

Diagonalization: 고유공간들이 n차원을 span하기만 하면 되지, 굳이 서로 직교할 필요는 없다.

Spectral Decomposition: 고유공간들이 직교해야한다.

고유공간끼리 직교하는 행렬:

- 실수공간: Symmetric
- 복소공간: Normal

---

## VII. Normal Matrix ($A^HA=AA^H$)

Normal matrix의 정의인 $$A^HA=AA^H$$을 Norm 관점에서 해석해 보면 재밌는 결과가 나온다.  
임의의 vector $x$에 대해 변환 후의 길이를 재보면, 다음이 성립한다.  
$$\lVert Ax \rVert^2 = \lVert A^Hx \rVert^2$$

즉, $A$와 $A^H$의 scaling이 모든 vector $x$에 대해 일치한다.

이를 통해 아래 성질도 증명할 수 있다.

$$Ax=\lambda x \quad \Rightarrow \quad A^Hx=\overline{\lambda} x$$

(증명 과정에서 자주 사용하는 성질들인 것 같다.)

또한, 앞서 언급한 $\lambda = a+bi$를 극좌표계로 표현하면

$$\lambda = re^{i\theta} \quad \overline{\lambda} = a-bi = re^{-i\theta}$$

따라서 **$A^H$의 선형 변환은 복소평면 상에서 $A$의 선형 변환과 실수축을 기준으로 대칭**이다.

---

#### Normal과 동치인 것들

- Normal $\Leftrightarrow$ $\sigma_i = | \lambda_i|$ for all $i$
- Normal $\Leftrightarrow$ **Unitarily Diagonalizable**($A=U\Lambda U^H$)

Eigenvector basis끼리는 수직성(orthogonality)을 유지한다. (Scaling을 직교 방향으로 한다.)

(다만, 임의의 직교쌍이 가지는 직교성까지 보존하진 않는다. 보존한다면 Unitary Matrix임.)

| Normal Matrix의 종류 |  |
| --- | --- |
| Real | Complex |
| Symmetric($A^T=A$): **↵ Pure Real** $\lambda$ ↵ Scaling + No rotation | Hermitian Symmetric($A^H=A$): **↵** **Pure Real** $\lambda$ ↵ Scaling + No rotation |
| Real Skew-Symmetric($A^T=-A$): ↵ **Pure Imaginary** $\lambda$, $a_{ii}=0$ ↵ Scaling + *90° rotation* ($x^TAx=-x^TAx=0$) | Skew-Hermitian ($A^H=-A$): ↵ **Pure Imaginary** $\lambda$ ↵ Scaling + *90° rotation* |
| Orthogonal($A^T=A^{-1}$): **↵** $\|\lambda \|=1$ ↵ No scaling + Pure rotation/reflection | Unitary($A^HA=I$): ↵ $\|\lambda \|=1 \quad \langle Ax,Ay \rangle_H=\langle x,y \rangle_H$ ↵ No scaling + Pure rotation |

**선형변환의 본질은 고윳값 $\lambda = r e^{i\theta}$에 담겨 있다. Scaling: $r=\sqrt {a^2+b^2}$, Rotation: $\theta = arctan(b/a)$가 담당한다.**

---

## VIII. Spectral Decomposition

$$A = \lambda_1 P_1 + \dots + \lambda_k P_k$$

$$A= \lambda_1 u_1 u_1^H + \dots + \lambda_n u_n u_n^H$$

(단, $u_i$는 서로 직교하는 크기가 1인 단위 고유벡터)

**Objective:** $A=PDP^{-1}$ 대신 $A=UDU^T$로 계산하고 싶다. (역행렬 계산은 끔찍하므로)

**Idea:**

1. 임의의 벡터 $x$를 고유공간(eigenspace) $E_{\lambda_i}$에 정사영(Orthogonal Projection) $P_i$으로 갖다 박는다.
2. 각 $E_{\lambda_i}$에 박힌 $x$의 일부분을 고윳값(eigenvalue) $\lambda_i$만큼 늘리거나 줄인다.

**Conditions:**  
각 고윳값(Eigenvalue) $\lambda_i$에 대응하는 고유공간(Eigenspace)끼리 서로 직교(Mutually Orthogonal)하면서 전체 공간을 꽉 채워야 한다.

이 조건이 만족되면 전체 공간을 각 고유공간에 갖다 박는 정사영(Orthogonal Projection) $P_i$들의 합으로 항등행렬 $I$를 분해할 수 있고 ($I = P_1 + \dots + P_k$), 이를 통해 행렬 $A$ 역시 고윳값과 정사영의 결합으로 완벽하게 분해할 수 있다.

따라서 복소행렬(Complex Matrix) 공간에서 다음은 모두 동치다.

**Spectral decomposable $\Leftrightarrow$ Unitary Diagonalizable $\Leftrightarrow$ Normal**

#### (Recap) Diagonalization vs. Spectral Decomposition

Diagonalization: 고유공간들이 n차원을 span하기만 하면 되지, 굳이 서로 직교할 필요는 없다.

Spectral Decomposition: 고유공간들이 직교해야한다.

고유공간끼리 직교하는 행렬:

- 실수공간: Symmetric
- 복소공간: Normal

---

## IX. Quadratic Form ($\langle x, x \rangle_A$)

$$\langle x,x \rangle_A = x^T Ax$$  
벡터 $x$가 선형 변환 $A$를 거친 후의 자신과 얼마나 닮았는가?

---

## X. Positive Definite & Positive Semi-Definite

Positive Definite / Positive Semi-Definite를 논할 땐 보통 **eigenvalue가 실수인 Symmetric/Hermitian Symmetric을 전제**로 한다.

**Positive Definite**: $x^T Ax>0 \ (x≠0)$ $\Leftrightarrow$ All $\lambda_i > 0$ $\Leftrightarrow$  $A=M^TM$ for some full-column rank $M$  
   
**Positive Semi-Definite**: $x^T Ax≥0$ $\Leftrightarrow$ All $\lambda_i ≥ 0$ $\Leftrightarrow$  $A=M^TM$ for some real $M$

### Positive/Negative (Semi-) Definiteness 판별법

- Eigenvalue Test
- **Diagonal Cross-filling Test**

|  | Diagonal Cross-Filling |
| --- | --- |
| Positive Definite | All $n$ pivots > 0 |
| Positive Semi-Definite | All $n$ pivots ≥ 0 + Diagonal Cross-Filling proceeds (row&col of 0 pivot = 0) |
| Negative Definite | All $n$ pivots < 0 |
| Negative Semi-Definite | All $n$ pivots ≤ 0 + Diagonal Cross-Filling proceeds (row&col of 0 pivot = 0) |
| Indefinite | Pivot signs are not the same. (or) Diagonal Cross-Filling gets stuck |

- **Sylvester's Criterion**

  - **PD:** 모든 Leading Principal Minor > 0
  - **PSD:** 모든 **Principal Minor(Leading만 봐도 되는 것이 아님)** ≥ 0

---

## XI. Singular Value Decomposition

$$A=U\Sigma V^T$$  
**Idea:**   
**모든 선형변환 $A$**는 다음 세 가지 단계로 분해할 수 있다.

1. $V^T$: 기존 V 축 방향을 Standard Basis(x,y,z,...-axis) 방향으로 회전
2. $\Sigma$: Standard Basis 방향으로 Scaling
3. $U$: Standard Basis 방향을 U 축 방향으로 회전

$U$와$V^T$는 Orthogonal matrix다.

---

## 요약
