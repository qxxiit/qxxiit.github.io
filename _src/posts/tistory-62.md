---
{"title": "10/13 SMP", "date": "2026-10-13", "tag": "CSED211", "subject": "Systems", "summary": "", "created": "2026-10-13 22:49:28", "originalId": 62}
---
## 1. Condition Codes

![그림 1](./media/p62-01.webp)

이전 연산의 결과를 1-bit register 4개에 기억해 두고, 그 값을 보고 jump → if, loop, switch.

| Flag | 1이 되는 조건 | 용도 |
| --- | --- | --- |
| CF (Carry) | MSB에서 carry/borrow 발생 | unsigned |
| ZF (Zero) | 결과 == 0 |  |
| SF (Sign) | 결과 < 0 (signed로 볼 때) | signed |
| OF (Overflow) | two's complement overflow | signed |

Implicit setting: arithmetic instruction이 결과를 저장하면서 side effect로 set. 예) `addq`로 t = a + b면 OF = `(a>0 && b>0 && t<0) || (a<0 && b<0 && t>=0)`

`leaq`는 set하지 않음. Logical 연산 (xor, and, or)은 CF = OF = 0 (예: `xorq %rax, %rax` → ZF = 1).

### 결과를 저장하지 않는 instruction 두 개

| Instruction | 계산 (결과는 버림) | Flags |
| --- | --- | --- |
| `cmpq b, a` | a − b | CF: borrow (unsigned a < b), ZF: a == b, SF: a − b < 0, OF: signed overflow |
| `testq b, a` | a & b | ZF: a & b == 0, SF: a & b < 0, CF = OF = 0 |

> [주의] `cmpq b, a`는 a − b (subq와 같은 순서). `cmpq %rsi, %rdi`는 x − y, 즉 x:y 비교.

`testq %rax, %rax`: %rax가 0인지 (ZF), 음수인지 (SF) 보는 관용구. operand 하나를 mask로 쓰기도 함.

### Reading: setX

`setX dst`: 조건에 따라 dst의 **하위 1 byte**를 0 또는 1로 (나머지 7 bytes는 그대로). jX도 같은 조건을 씀.

| X | Condition | 의미 (cmpq b, a 직후) |
| --- | --- | --- |
| `e` / `ne` | ZF / ~ZF | a == b / a != b |
| `s` / `ns` | SF / ~SF | a − b < 0 / a − b ≥ 0 |
| `g` | ~(SF^OF) & ~ZF | a > b (signed) |
| `ge` | ~(SF^OF) | a ≥ b (signed) |
| `l` | SF^OF | a < b (signed) |
| `le` | (SF^OF) \| ZF | a ≤ b (signed) |
| `a` | ~CF & ~ZF | a > b (unsigned) |
| `b` | CF | a < b (unsigned) |

외우는 법: l = SF^OF → le = l | ZF → ge = ~l → g = ~le = ~(SF^OF) & ~ZF (De Morgan). Unsigned는 b = CF → a = ~(CF | ZF).

l이 SF^OF인 이유: a − b에 overflow가 없으면 a < b ⇔ SF = 1. Overflow가 나면 부호가 뒤집혀서 SF = 0일 때가 a < b. Unsigned는 a < b ⇔ borrow ⇔ CF = 1.

```plaintext
# int gt(long x, long y) { return x > y; }
cmpq    %rsi, %rdi    # x:y
setg    %al           # x > y면 %al = 1
movzbl  %al, %eax     # 나머지를 0으로
ret
```

`movzbl`: byte → long zero-extend (`movsbl`은 sign-extend, `movsbq`는 byte → quad). 32-bit 쓰기라 상위 32 bit도 0이 됨. 이전 상위 bit와 합칠 필요가 없어서 앞 값에 대한 의존이 생기지 않음 (16·8-bit 쓰기는 호환성 때문에 나머지 유지).

### 예: Trace

![그림 2](./media/p62-02.webp)

`cmpq $2, %rax`: %rax는 그대로. −1 − 2 = −3이라 SF = 1, unsigned로는 0xFF…F − 2라 borrow가 없어 CF = 0. setX와 movzbl은 flag를 바꾸지 않음.

Q. setl 대신 setb면? CF = 0이라 %al = 0. setb는 unsigned 비교 (0xFF…F < 2는 거짓), setl은 signed 비교 (−1 < 2는 참).

## 2. Conditional Branches

### Jumping: jX

`jX Label`: 조건이 참이면 Label로 jump, 거짓이면 다음 instruction. 조건은 setX와 같고 `jmp`는 무조건 jump.

```plaintext
# long absdiff(long x, long y)    gcc -Og -fno-if-conversion
absdiff:
    cmpq  %rsi, %rdi    # x:y
    jle   .L4           # x <= y면 else로
    movq  %rdi, %rax
    subq  %rsi, %rax    # result = x - y
    ret
.L4:                    # x <= y
    movq  %rsi, %rax
    subq  %rdi, %rax    # result = y - x
    ret
```

C 조건은 x > y인데 assembly는 `jle`: 조건을 뒤집어서 else로 jump.

Goto로 쓰면: `if (!test) goto Else; val = then; goto Done; Else: val = else; Done:`

### Conditional Moves: cmovX Src, Dest

`if (test) Dest = Src`. then과 else를 **둘 다 계산**해 두고 조건에 맞는 값을 고름. Control transfer가 없어서 branch misprediction (예측이 틀려 pipeline을 비우는 비용)이 없음.

```plaintext
absdiff:
    movq    %rdi, %rax
    subq    %rsi, %rax    # result = x - y
    movq    %rsi, %rdx
    subq    %rdi, %rdx    # eval = y - x
    cmpq    %rsi, %rdi    # x:y
    cmovle  %rdx, %rax    # x <= y면 result = eval
    ret
```

Bad cases (빈출): 둘 다 계산해서 생기는 문제. 그래서 compiler는 안전하고 값쌀 때만 cmov를 씀.

| Case | 예 | 문제 |
| --- | --- | --- |
| Bad performance | `val = Test(x) ? Hard1(x) : Hard2(x);` | 비싼 계산 하나는 결국 버려짐 |
| Unsafe | `val = p ? *p : 0;` | p가 NULL이어도 *p를 계산 → null pointer dereference |
| Illegal | `val = x > 0 ? x*=7 : x+=3;` | side effect가 둘 다 일어나서 의미가 바뀜 |

## 3. Loops

Loop 전용 instruction은 없음: condition code + conditional jump로 만듦.

| Loop | Goto 형태 | 비고 |
| --- | --- | --- |
| do-while | `Loop: body; if (test) goto Loop;` | 기본 형태 |
| while ① | `goto Test; Loop: body; Test: if (test) goto Loop;` | jump-to-middle (`-Og`) |
| while ② | `if (!test) goto Done; Loop: body; if (test) goto Loop; Done:` | do-while conversion (`-O1`). loop 안은 do-while과 같고 guard는 처음 한 번 |
| for | `init; while (test) { body; update; }` | while로 바꾼 뒤 위와 같이. 첫 test가 항상 참이면 지움 |

예: popcount (x에서 1인 bit 수)를 do-while로

```plaintext
# do { result += x & 0x1; x >>= 1; } while (x);    x: %rdi, result: %rax
    movl  $0, %eax      # result = 0
.L2:                    # loop:
    movq  %rdi, %rdx
    andl  $1, %edx      # t = x & 0x1
    addq  %rdx, %rax    # result += t
    shrq  %rdi          # x >>= 1
    jne   .L2           # if (x) goto loop
    ret
```

`shrq`가 set한 ZF를 그대로 써서 `if (x)`용 test가 따로 없음.

for 예: `for (i = 0; i < WSIZE; i++)`는 i = 0이라 처음 test가 항상 참 → compiler가 initial test를 지울 수 있음.

## 4. Switch Statements

Case 값이 촘촘하면 **jump table** (case별 code address 배열)을 만들고 `goto *JTab[x]` 한 번으로 jump. 듬성듬성하면 if-else (decision tree).

![그림 3](./media/p62-03.webp)

### 예: switch_eg()

fall through (case 2), multiple labels (case 5, 6), missing case (case 4)가 다 들어 있음.

![그림 4](./media/p62-04.webp)

```plaintext
switch_eg:                # x: %rdi, y: %rsi, z: %rdx
    movq  %rdx, %rcx
    cmpq  $6, %rdi        # x:6
    ja    .L8             # default
    jmp   *.L4(,%rdi,8)   # goto *JTab[x]
```

`ja`는 unsigned 비교라 x < 0도 아주 큰 수로 보여서 default로 감 → 비교 한 번으로 x < 0과 x > 6을 모두 처리.

Direct jump `jmp .L8`: label로 바로. Indirect jump `jmp *.L4(,%rdi,8)`: Mem[.L4 + 8x]에 든 address로 (entry가 8-byte address라 scale 8).

Jump table은 read-only data (`.rodata`)에 있음. Missing case 4는 default와 같은 .L8, case 5·6은 같은 .L7.

Fall through: case 2 끝에서 merge 지점 .L6으로 `jmp`하고, case 3은 w = 1을 한 뒤 같은 .L6으로 들어옴.

Binary에서는 gdb로 table을 읽음 (`x/8xg 0x4007f0`):

```plaintext
0x4007f0: 0x0000000000400614  0x00000000004005f0    # x = 0, 1
0x400800: 0x00000000004005f8  0x0000000000400602    # x = 2, 3
0x400810: 0x0000000000400614  0x000000000040060b    # x = 4, 5
0x400820: 0x000000000040060b  ...                   # x = 6 (그 뒤는 table 아님)
```

예: x = 3 → Mem[0x4007f0 + 0x18] = 0x400602 (case 3 block). x = 0, 4는 0x400614 (default).

## 5. 기출

**(1) [2023 Midterm]** 차례로 실행한 뒤의 %rax와 flag (위 trace에서 cmpq 대신 addq)

| Instruction | %rax | CF | SF | ZF | OF |
| --- | --- | --- | --- | --- | --- |
| (a) `xorq %rax, %rax` | `0x0000000000000000` | 0 | 0 | 1 | 0 |
| (b) `subq $1, %rax` | `0xFFFFFFFFFFFFFFFF` | 1 | 1 | 0 | 0 |
| (c) `addq $2, %rax` | `0x0000000000000001` | 1 | 0 | 0 | 0 |
| (d) `setl %al` | `0x0000000000000000` | 1 | 0 | 0 | 0 |
| (e) `movzbl %al, %eax` | `0x0000000000000000` | 1 | 0 | 0 | 0 |

(c) unsigned로 0xFF…F + 2는 carry → CF = 1, signed로 −1 + 2 = 1은 overflow 아님. (d) SF^OF = 0이라 %al = 0, flag는 그대로.

**(2) [2024, 2025 Midterm]** (a) jump 없이 순서대로 실행되므로 branch misprediction 비용이 없음. (b) 2절 표의 세 경우 (bad performance, unsafe, illegal).

**(3) [2024, 2025 Midterm]** table entry: s = 0, 2, 4 → 0x400480 / 1 → 0x400491 / 3, 7 → 0x400496 / 5 → 0x400489 / 6 → 0x400485. 0x400485의 imul 뒤에 ret이 없어서 0x400489로 이어짐 (fall through).

```c
switch (s) {          // a: %rdi, b: %rsi, s: %rdx
case 3:
case 7:
    result = b - 1;   // 400496: lea -1(%rsi)
    break;
case 6:
    b = a * b;        // 400485: imul %rdi,%rsi  /* Fall through */
case 5:
    result = a & b;   // 400489: mov, and
    break;
case 1:
    result = a + b;   // 400491: lea (%rdi,%rsi,1)
    break;
default:
    result = 2 * a;   // 400480: lea (%rdi,%rdi,1)  (s = 0, 2, 4)
}
```

**(4) [2023 Midterm]** `addq $5`라 index = x + 5, `ja .L15`라 .L15 = default.

> [주의] `cmpq $13`이면 entry가 14개 (x = −5 ~ 8)여야 하는데 자료에는 8개뿐. 아래는 주어진 8개 (x = −5 ~ 2) 기준. 표가 잘린 것이라면 bound가 최대 label이므로 8도 case label.

(a) case label: −5, −4, −3, −2, 0, 2 (entry 위치 − 5). (b) multiple labels: .L5 (−5, 0), .L8 (−3, −2). (c) 빠진 label: −1, 1 (.L15 = default로 감).
