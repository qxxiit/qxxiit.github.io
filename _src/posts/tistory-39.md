---
{"title": "9/20 SMP", "date": "2026-09-20", "tag": "CSED211", "subject": "Systems", "summary": "", "created": "2026-09-20 21:41:21", "originalId": 39}
---
## 1. Everything is Bits

### Base Conversion

2진수 `0b` (0–1), 10진수 (접두사 없음, 0–9), 16진수 `0x` (0–9, A–F).

1 byte = 8 bit = hex 2자리 (`0x00`–`0xFF`).

> [Note] 외워두면 좋음 (Binary → HEX)  
> **A: 1010**  
> **C: 1100**  
> **F: 1111**  
> ex) $1011\ 1110\ 1110\ 1111_{2} = \mathrm{BEEF}_{16}$

### C Data Type (bytes)

|  | char | short | int | long | float | double | pointer |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 32-bit | 1 | 2 | 4 | 4 | 4 | 8 | 4 |
| 64-bit | 1 | 2 | 4 | **8** | 4 | 8 | **8** |

## 2. Bit-level Manipulations

### Bitwise Operators: & | ^ ~

AND, OR, XOR, NOT을 bit 단위로. De Morgan 성립: `~(a & b) == ~a | ~b`, `~(a | b) == ~a & ~b`

### Logical Operators: && || !

0이면 False, 0이 아니면 True. 결과는 **항상 0 또는 1**: `!0x41` → 0x00, `!!0x41` → 0x01, `0x69 && 0x55` → 0x01 (`&`와 혼동 주의)

### Shift Operators

Left shift (`<< n`): 왼쪽으로 n bit 밀고 빈칸에 0

Logical right shift (`>> n`, unsigned): 빈칸에 0

Arithmetic right shift (`>> n`, signed): 빈칸에 MSB 복제

> [주의] shift 양이 0보다 작거나 word size 이상이면 undefined.

## 3. Integers

### Encoding

$$B2U(x) = \sum_{i=0}^{w-1} x_i 2^i \qquad B2T(x) = -x_{w-1} 2^{w-1} + \sum_{i=0}^{w-2} x_i 2^i$$

MSB의 가중치가 나머지 bit를 다 더한 것보다 커서 MSB가 부호를 결정 (sign bit).

| Unsigned | Two's Complement (signed) |
| --- | --- |
| $UMin = 0$ (0x00000000) | $TMin = -2^{w-1}$ (0x80000000) |
| $UMax = 2^w - 1$ (0xFFFFFFFF) | $TMax = 2^{w-1} - 1$ (0x7FFFFFFF) |

(hex는 w = 32 기준) $|TMin| = TMax + 1$ (비대칭), $UMax = 2 \cdot TMax + 1$, $-1$ = 0xFFFFFFFF

### Signed ↔ Unsigned

![그림 1](./media/p39-01.webp)

T2U, U2T: bit pattern은 그대로, 해석만 바뀜.

$$ux = \begin{cases} x & x \ge 0 \\ x + 2^w & x \lt 0 \end{cases}$$

### Casting

signed와 unsigned가 섞이면 (비교 연산 포함) signed → unsigned로 implicit casting. 예: `-1 < 0U`는 false (−1 → UMax).

```c
int x = 2147483648;      // TMax + 1 → -2147483648로 저장
unsigned ux = x;

printf("x: %d\n", x);    // -2147483648
printf("ux: %u\n", ux);  // 2147483648
printf("ux: %d\n", ux);  // -2147483648 (%d로 찍으면 signed로 해석)

if (x == ux)             // true: x가 unsigned로 implicit casting
    printf("야호!\n");
```

### Expansion / Truncation

Expansion: unsigned는 0 추가, signed는 MSB 복제 (sign extension). 값 유지.

Truncation: 상위 bit를 버림. unsigned는 modulo, signed는 modulo와 비슷 (작은 수만 값 유지).

### Negation, Addition, Multiplication, Shift

`-x == ~x + 1` (∵ `x + ~x` = 11…1 = −1). 8-bit에서 −TMin = TMin = −128 (overflow).

Add, Mul: w bit를 넘는 bit는 버림 (mod $2^w$). signed와 unsigned의 bit-level 동작이 같음.

signed 덧셈 overflow: 양수 + 양수 → 음수 ($-2^w$), 음수 + 음수 → 0 이상 ($+2^w$).

예: 8-bit에서 −128 + −128 = 0.

`u << k` = $u \times 2^k$ (signed, unsigned 공통), unsigned `u >> k` = $\lfloor u / 2^k \rfloor$ (logical shift).

> [주의] signed `x >> k`는 −∞ 쪽으로 내림이라 음수에서는 $x / 2^k$ (0 쪽으로 버림)와 다름: `-1 >> 3` = −1, `-1 / 8` = 0.

아래 코드는 무한 루프에 갇힘.

```c
unsigned i;
for (i = cnt-2; i >= 0; i--)   // unsigned라 i >= 0이 항상 true (0 - 1 = UMax)
    a[i] += a[i+1];
```

고치려면 `i < cnt`로 비교 (0 − 1 = UMax가 되면 종료).

## 4. Memory, Pointers and Strings

프로그램은 virtual address를 사용. memory = 큰 byte array, address = 그 index (address 하나 = byte 하나), pointer = address를 저장하는 변수.

Address 크기는 word size가 결정 (32-bit: 최대 $2^{32}$ B = 4 GiB, 64-bit: $2^{64}$ B ≈ 18 EB).

Big Endian: 최상위 byte를 가장 작은 주소에 저장

Little Endian: 최하위 byte를 가장 작은 주소에 저장 (x86, ARM). byte 순서만 뒤집히고 bit 순서는 그대로.

ex) `0x01234567`을 0x100에 저장 → Big: `01 23 45 67`, Little: `67 45 23 01`

String: char 배열 (ASCII), 끝은 null (`0x00`). 1-byte 단위라 byte ordering과 무관.
