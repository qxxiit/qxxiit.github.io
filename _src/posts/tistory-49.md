---
{"title": "10/6 SMP", "date": "2026-10-06", "tag": "CSED211", "subject": "Systems", "summary": "", "created": "2026-10-06 21:38:58", "originalId": 49}
---
## 1. History of Intel Processors

x86 = **CISC**: instruction 종류와 format이 많음 (실제 Linux 프로그램은 그중 일부만 사용). 속도는 RISC를 따라잡았지만 전력 효율은 RISC (ARM 등)가 우세.

8086 (1978, 16-bit) → 386 (1985, 32-bit = IA32) → Pentium 4E (2004, 64-bit = x86-64) → Core 2 (2006, multi-core). 8086까지 backward compatible이라 quirk가 많음.

x86-64는 AMD가 먼저 만듦 (AMD64). Intel은 IA64 (Itanium) 실패 후 거의 같은 EM64T를 채택. 수업은 x86-64만 다룸.

## 2. C, Assembly, and Machine Code

### ISA vs. Microarchitecture

|  | ISA | Microarchitecture |
| --- | --- | --- |
| 정의 | 올바른 assembly/machine code를 쓰려면 알아야 하는 부분 ("무엇을 하나") | ISA의 구현 ("어떻게, 얼마나 빠르게") |
| 예 | instruction format과 addressing mode, register 개수·크기, condition flag의 의미, binary encoding | instruction당 cycle 수, cache 구성·크기, cycle당 fetch 수, core frequency·개수 |

ISA 예: x86, IA32, Itanium, x86-64 / ARM (휴대폰) / RISC-V (open-source). ISA가 같으면 Intel이든 AMD든 같은 program이 돎.

### Programmer-Visible State

![그림 1](./media/p49-01.webp)

- PC (`%rip`): 다음 instruction의 address
- Register file: 자주 쓰는 program data
- Condition codes: 가장 최근 arithmetic 결과의 status → conditional branch에 사용
- Memory: byte-addressable array (code, user data, OS data, stack)

### C → Object Code

`gcc -Og p1.c p2.c -o p` (`-Og`: debugging용 기본 optimization만)

![그림 2](./media/p49-02.webp)

Assembler: instruction마다 binary로 encoding. 거의 완성된 image지만 다른 파일과의 linkage는 빠져 있음.

Linker: 파일 사이 reference를 resolve하고 static run-time library (`malloc`, `printf`)를 합침. 일부 library는 실행 시작 때 dynamic link.

### Assembly의 특징

Data: integer 1/2/4/8 bytes (data와 address(untyped pointer) 모두), floating point 4/8/10 bytes. Array·struct 같은 aggregate type은 없음 → memory에 연속으로 놓인 byte일 뿐.

Operation: register·memory data에 arithmetic / register ↔ memory 이동 (load, store) / control 이동 (jump, conditional branch)

### Object Code와 Disassembly

`sumstore` (`long t = plus(x, y); *dest = t;`)를 `objdump -d sum`으로 보면:

```plaintext
0000000000400595 <sumstore>:
  400595: 53                 push   %rbx
  400596: 48 89 d3           mov    %rdx,%rbx
  400599: e8 f2 ff ff ff     callq  400590 <plus>
  40059e: 48 89 03           mov    %rax,(%rbx)
  4005a1: 5b                 pop    %rbx
  4005a2: c3                 retq
```

총 14 bytes, instruction 길이는 1·3·5 bytes (x86은 가변 길이).

`*dest = t;` → `movq %rax, (%rbx)`: 8-byte 값 (quad word)을 memory로. t는 `%rax`, dest는 `%rbx`, *dest는 `M[%rbx]`. Object code는 `48 89 03` (3 bytes).

gdb에서는 `disassemble sumstore`, `x/14xb sumstore` (sumstore부터 14 bytes를 hex로).

## 3. Registers, Operands, and Move

### x86-64 Integer Registers

![그림 3](./media/p49-03.webp)

64-bit register 16개, 하위 4 byte 이름은 그림대로. 하위 2·1 byte는 `%ax`·`%al`, `%si`·`%sil`, `%sp`·`%spl`, `%r8w`·`%r8b` 꼴.

Return value는 `%rax`, argument는 `%rdi` → `%rsi` → `%rdx` → `%rcx` → `%r8` → `%r9` 순서 (Procedure에서 자세히). `%rsp`는 stack pointer라 특수 용도.

> [주의] 32-bit register에 쓰면 (예: `%eax`) 64-bit register의 상위 32 bit가 0이 됨. 16·8-bit에 쓰면 나머지 bit는 그대로.

### Moving Data: movq Src, Dest

AT&T syntax는 **source가 앞, destination이 뒤**.

Operand: Immediate (상수, `$0x400`, `$-533`, 1/2/4 bytes로 encoding) / Register (16개 중 하나) / Memory (address부터 연속 8 bytes, `(%rax)`)

![그림 4](./media/p49-04.webp)

> [주의] Mem → Mem은 instruction 하나로 불가. register로 load한 뒤 store해야 함 (2개).

### Suffix

| Suffix | 크기 | C type | Register |
| --- | --- | --- | --- |
| `b` | 1 byte | char | `%al` |
| `w` | 2 bytes (word) | short | `%ax` |
| `l` | 4 bytes (long word) | int | `%eax` |
| `q` | 8 bytes (quad word) | long, pointer | `%rax` |

Register로 크기를 알 수 있으면 suffix 생략 가능 (`imul %rcx, %rax` = `imulq %rcx, %rax`). 붙이면 register 크기와 맞아야 함: `movq %eax, (%rbx)` → error.

### Memory Addressing Modes

$$D(R_b, R_i, S) \;\rightarrow\; \mathrm{Mem}[\mathrm{Reg}[R_b] + S \times \mathrm{Reg}[R_i] + D]$$

D: 상수 (1/2/4 bytes) · Rb: 아무 register · Ri: `%rsp` 빼고 아무거나 · S: 1, 2, 4, 8

S가 1·2·4·8인 이유: char, short, int/float, long/double/pointer의 크기. Rb에 배열 시작, Ri에 index를 넣으면 `a[i]`의 address가 한 번에 나옴.

생략형: `(R)` = Mem[Reg[R]] (pointer dereference), `D(R)` = Mem[Reg[R] + D], `(Rb,Ri)`, `D(Rb,Ri)`, `(Rb,Ri,S)`. Rb를 비우면 0.

예) `%rdx = 0xf000`, `%rcx = 0x0100`

| Expression | 계산 | Address |
| --- | --- | --- |
| `0x8(%rdx)` | 0xf000 + 0x8 | 0xf008 |
| `(%rdx,%rcx)` | 0xf000 + 0x100 | 0xf100 |
| `(%rdx,%rcx,4)` | 0xf000 + 4 × 0x100 | 0xf400 |
| `0x80(,%rdx,2)` | 2 × 0xf000 + 0x80 | 0x1e080 |
| `0x10(%rcx,%rcx,8)` | 0x100 + 8 × 0x100 + 0x10 | 0x910 |
| `-0x8(%rdx,%rcx,2)` | 0xf000 + 2 × 0x100 − 0x8 | 0xf1f8 |

### 예: swap()

```plaintext
# void swap(long *xp, long *yp)    xp: %rdi, yp: %rsi
swap:
    movq  (%rdi), %rax    # t0 = *xp   (load)
    movq  (%rsi), %rdx    # t1 = *yp   (load)
    movq  %rdx, (%rdi)    # *xp = t1   (store)
    movq  %rax, (%rsi)    # *yp = t0   (store)
    ret
```

![그림 5](./media/p49-05.webp)

`%rdi` = xp = 0x120, `%rsi` = yp = 0x100일 때. register에 든 address는 그대로이고, 그 address의 memory 값만 바뀜.

## 4. Arithmetic & Logical Operations

### leaq Src, Dst

Load Effective Address: Src의 address 식을 계산해 **그 address 값**을 Dst에 저장. **Memory에 접근하지 않음.**

| Assembly | C | Memory |
| --- | --- | --- |
| `mov 6(%rbx,%rdi,8), %ax` | `ax = *(rbx + rdi*8 + 6)` | load |
| `xor %ax, 6(%rbx,%rdi,8)` | `*(rbx + rdi*8 + 6) ^= ax` | load + store |
| `lea 6(%rbx,%rdi,8), %rax` | `rax = rbx + rdi*8 + 6` | 없음 |

용도: ① memory 참조 없이 address 계산 (`p = &x[i];`) ② `x + k*y` (k = 1, 2, 4, 8) 꼴의 산술

Compiler가 산술에 즐겨 쓰는 이유: 복잡한 계산을 instruction 하나로 / 몇 안 되는 three-operand instruction (source를 보존한 채 다른 register에 결과) / condition code를 안 건드림

```plaintext
# long m12(long x) { return x*12; }
leaq  (%rdi,%rdi,2), %rax   # t = x + 2x = 3x
salq  $2, %rax              # t << 2 = 12x  (imulq 없이 곱셈)
ret
```

### Arithmetic Operations

| Format | Computation | 비고 |
| --- | --- | --- |
| `addq Src, Dest` | Dest = Dest + Src |  |
| `subq Src, Dest` | Dest = Dest − Src | 순서 주의 |
| `imulq Src, Dest` | Dest = Dest × Src |  |
| `salq Src, Dest` | Dest = Dest << Src | `shlq`와 같음 |
| `sarq Src, Dest` | Dest = Dest >> Src | arithmetic |
| `shrq Src, Dest` | Dest = Dest >> Src | logical |
| `xorq`, `andq`, `orq` | Dest = Dest ^ Src (&, \| 도 같은 꼴) |  |
| `incq`, `decq`, `negq`, `notq` Dest | Dest + 1, Dest − 1, −Dest, ~Dest | one-operand |

> [주의] Argument 순서: `subq %rax, %rdx`는 rdx = rdx − rax.

Signed/unsigned 구분이 없는 이유: add, sub, (하위 w bit) mul은 bit-level 동작이 같음 (1주차). Right shift만 달라서 `sarq`와 `shrq`가 따로 있음.

### 예: arith()

```plaintext
# long arith(long x, long y, long z)   x: %rdi, y: %rsi, z: %rdx
arith:
    leaq  (%rdi,%rsi), %rax     # t1 = x + y
    addq  %rdx, %rax            # t2 = z + t1
    leaq  (%rsi,%rsi,2), %rdx   # 3y (다 쓴 z 자리 재사용)
    salq  $4, %rdx              # t4 = 3y << 4 = 48y
    leaq  4(%rdi,%rdx), %rcx    # t5 = x + 4 + t4 (t3 생략)
    imulq %rcx, %rax            # rval = t2 * t5
    ret                         # return value: %rax
```

C의 `*`는 두 번인데 `imulq`는 한 번 (y*48 → lea + shift). Compiler는 결과만 같으면 C와 다른 순서·조합을 고름.

## 5. 기출

**(1) [2023, 2024 Midterm]** 초기값 `%rax = 0x32`, `%rbx = 0x73`, `%rcx = 0x10`, `%rdx = 0x04`, `%rbp = 0x00FFFA7300000000`, `%rsp = 0x0FFE001000183690`에서 (a)~(e)를 차례로 실행.

| Instruction | 바뀐 register | Memory access |
| --- | --- | --- |
| (a) `addq %rbx, %rax` | `%rax = 0xa5` | X |
| (b) `sarq $2, %rax` | `%rax = 0x29` | X |
| (c) `leaq (%rsp,%rdx,4), %rbx` | `%rbx = 0x0FFE0010001836A0` | X (lea) |
| (d) `movq %rbp, 0x10(%rbx,%rcx,8)` | 없음 | O (store), `0x0FFE001000183730` |
| (e) `movl %eax, %rbp` | `%rbp = 0x29` | X |

> [주의] (e)는 실제로는 크기가 안 맞아 assembler error (`movl %eax, %ebp`가 맞는 형태). 답안 의도: 32-bit 쓰기라 상위 32 bit가 0 → `%rbp = 0x0000000000000029`.

**(2) [2024 Midterm]** `x * 20`을 leaq, salq, ret로

```plaintext
leaq  (%rdi,%rdi,4), %rax   # 5x
salq  $2, %rax              # 5x << 2 = 20x
ret
```

`leaq (%rdi,%rdi,1), %rdi` 두 번 + `leaq (%rdi,%rdi,4), %rax`도 정답. 이점: `imulq`가 2 cycle보다 오래 걸리면 더 빠름.

**(3) [2025 Midterm]** ISA: (a) instruction format·addressing mode, (c) register 개수·크기, (f) condition flag의 의미, (h) binary encoding. 나머지 (b)(d)(e)(g)(i)(j)는 Microarchitecture (2절 표).

**(4) [2025 Midterm]** `x * 14`를 imul 없이 최소 instruction으로

```plaintext
leaq  (%rdi,%rdi,2), %rax   # 3x
leaq  (%rdi,%rax,4), %rax   # x + 4 * 3x = 13x
addq  %rdi, %rax            # 14x
ret
```

요즘 compiler가 imul을 쓰는 이유: 옛 CPU에서는 imul이 basic instruction 여러 개보다 훨씬 느렸음. 지금은 약 3 cycle이라 성능 손해가 없고, instruction 수는 줄어듦.
