---
{"title": "9/29 SMP", "date": "2026-09-30", "tag": "CSED211", "subject": "Systems", "summary": "", "created": "2026-09-30 03:35:51", "originalId": 46}
---
## 1. Fractional Binary Number

![그림 1](./media/p46-01.webp)

Limitation #1: $x/2^k$ 꼴의 수만 정확히 표현 가능. 나머지는 bit가 무한 반복 (1/3, 1/5, 1/10 …) → `0.1f`는 실제로 0.10000000149…

Limitation #2: binary point가 고정 → 아주 큰 수와 아주 작은 수를 함께 표현 못 함

## 2. IEEE Floating Point

### Floating Point Representation

$$V = (-1)^s \times M \times 2^E$$

$s$: sign bit / $exp$: encodes $E$ / $frac$: encodes $M$ (Significand, Mantissa)

**exp와 E, frac과 M이 정확히 같지는 않다.**

### Precision

|  | s | exp | frac | Bias |
| --- | --- | --- | --- | --- |
| **Single (float, 32-bit)** | 1 | 8 | 23 | 127 |
| Double (double, 64-bit) | 1 | 11 | 52 | 1023 |
| Extended (Intel, 80-bit) | 1 | 15 | 63 or 64 |  |

![그림 2](./media/p46-02.webp)

### Case 1: Normalized (exp ≠ 00…0, 11…1)

$$E = exp - bias \quad \quad bias = 2^{k-1} - 1$$

$k$ = exp bit 수, $exp$는 unsigned로 읽음 → E의 범위는 −126 ~ 127 (single), −1022 ~ 1023 (double)

Significand M은 implied leading 1을 가지도록 encoding (bit 하나 공짜) → $1.0 \le M \lt 2.0$ (최대 $2.0 - \epsilon$)

ex) $15213_{10} = 1.1101101101101_2 \times 2^{13}$ → exp = 13 + 127 = 140 = $10001100_2$, frac = 1101101101101 뒤를 0으로 채움

`0 10001100 11011011011010000000000` (0x466DB400)

### Case 2: Denormalized (exp = 00…0)

E = 1 − bias, M = 0.xxxx (implied leading 0)

용도: ① 0 표현 (frac = 00…0, +0과 −0이 따로 있음) ② 0에 아주 가까운 수 (gradual underflow)

E = 0 − bias로 정하면 아래 두 값 사이에 큰 gap이 생김. 1 − bias면 간격이 그대로 이어짐.

smallest positive normalized: `0 00000001 00…0` = $2^{-126}$

largest positive denormalized: `0 00000000 11…1` = $(1 - 2^{-23}) \times 2^{-126}$

### Case 3: Special (exp = 11…1)

frac = 00…0: ±∞ (overflow. 1.0/0.0 = +∞, 1.0/−0.0 = −∞)

frac ≠ 00…0: NaN (sqrt(−1), ∞ − ∞, ∞ × 0)

## 3. Examples and Properties

![그림 3](./media/p46-03.webp)

Tiny FP (s 1 / exp 4 / frac 3, bias = 7): denorm의 간격 1/512 = E = −6인 normalized 구간의 간격 → E = 1 − bias인 이유. 그 뒤로는 exp가 1 늘 때마다 간격 2배 (0 근처일수록 촘촘).

FP의 0은 integer 0과 같음 (모든 bit 0).

(거의) unsigned integer 비교로 대소 비교 가능. 단 sign bit 먼저, 0 = −0 처리, NaN 주의.

NaN과의 비교는 항상 false다. NaN == NaN도 false (`!=`만 true).

## 4. Rounding, Addition, Multiplication

정확한 값을 구한 뒤 precision에 맞게 round: $x +_f y = \mathrm{Round}(x + y)$, $x \times_f y = \mathrm{Round}(x \times y)$

### Rounding

Nearest even (default): **".5 갈림길에서만 가까운 짝수로 간다"**

ex) 1.4 → 1,    1.5 → 2,    2.5 → 2

default인 이유: 다른 mode (toward 0, −∞, +∞)는 statistically biased (합이 한쪽으로 쏠림).

2진수는 버려지는 부분이 10…0일 때 round 후 LSB가 0이 되는 방향으로!

G = 결과의 LSB, R = 버리는 첫 bit, S = 나머지 bit의 OR → R = 0: 버림 / R = 1, S = 1: 올림 / R = 1, S = 0: G = 1이면 올림 (짝수로)

### Multiplication

$$(-1)^{s_1 \oplus s_2} \times (M_1 \times M_2) \times 2^{E_1 + E_2}$$

Adjustment: M ≥ 2면 M을 오른쪽 shift, E + 1 / E 범위 초과 → overflow / M을 round

### Addition

$E_1 \gt E_2$면 $M_2$를 $E_1 - E_2$만큼 오른쪽 shift해 binary point를 맞춘 뒤 더함. $E = E_1$.

Adjustment: M ≥ 2면 오른쪽 shift, E + 1 / M < 1이면 왼쪽 shift, E − 1 / overflow / round. 크기 차이가 크면 작은 수가 사라질 수 있음.

### Properties

Add, Mul 둘 다 commutative O, **associative X** (overflow, rounding): `(3.14 + 1e10) - 1e10` = 0, `3.14 + (1e10 - 1e10)` = 3.14 (float)

Distributive X: `1e20 * (1e20 - 1e20)` = 0.0, `1e20 * 1e20 - 1e20 * 1e20` = NaN (float). Monotonicity는 O (∞, NaN 제외).

### Creating Floating Point Numbers

1. normalize (leading 1)

2. round (G, R, S)

3. post normalization (rounding으로 M ≥ 2가 될 수 있음 → shift, E + 1)

ex) tiny FP에서 63 = $1.11111_2 \times 2^5$ → round → $10.000_2 \times 2^5$ → $1.000_2 \times 2^6$ = 64

## 5. Floating Point in C

float/double → int: frac을 버림 (round toward 0). 범위 밖이나 NaN은 undefined (보통 TMin)

int → double: exact (significand 53 bit ≥ 32-bit int)

int → float: rounding될 수 있음 (significand 24 bit. 예: $2^{24} + 1$ → $2^{24}$)

Puzzle (int x, float f, double d, NaN 제외)

- False: `x == (int)(float)x`, `d == (float)d`, `2/3 == 2/3.0`, `(d+f)-d == f`
- True: `x == (int)(double)x`, `f == (float)(double)f`, `f == -(-f)`, `d < 0.0 ⇒ d*2 < 0.0`, `d > f ⇒ -f > -d`, `d*d >= 0.0`
