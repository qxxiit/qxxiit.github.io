---
{"title": "Subtypes and Generics", "date": "2026-06-03", "tag": "CSED232", "subject": "Software", "summary": "", "created": "2026-06-03 17:35:09", "originalId": 28}
---
#### 주요 개념들

1. Subtypes & Liskov Substitution Principle
2. Contravariance & Invariance & Covariance
3. Subtyping vs. Subclassing
4. Generics
5. Wildcard(?) & PECS

---

## 1. Subtypes & Liskov Substitution Principle

"B가 A의 subtype이다." $\Leftrightarrow$ "B는 A의 모든 Specification을 만족하며, A를 완벽히 대체할 수 있다."

- **Liskov Substitution Principle (LSP):** Supertype의 객체 A 자리에 Subclass의 객체 B를 넣어도 프로그램이 완벽하게 동작해야 한다.
- Strengthening / Weakening Specifications: 다음 한 줄로 요약할 수 있다.

"*Require no more, Promise no less"*

---

## 2. Contravariance & Invariance & Covariance

메서드 오버라이딩 시, 타입이 어떻게 변할 수 있는가.

- **Contravariance:** 매개변수의 타입은 원래 타입의 Supertype으로 교체될 수 있다.

  - Java에서는 method overloading 충돌 문제로, 매개변수 타입이 정확히 일치해야 하는 **Invariance**를 따른다.
- **Covariance:** 반환 타입은 원래 타입의 Subtype으로 교체될 수 있다.

  - 마찬가지로, Exceptions은 원래 타입의 Subtype으로 교체될 수 있다. 새로운 exception을 선언하면 안된다.

---

## 3. Subtyping vs. Subclassing

이 둘은 비슷해 보이지만, 관점이 다르다.

- **Subtyping**: 객체의 행동(Behavior)과 Specification의 관점. LSP를 만족하는 완벽한 대체제를 의미한다.
- **Subclassing**: 코드 재사용성을 위한 구현(Implementation)의 관점.

**Square/Rectangle dilemma**: 기하학적으로 정사각형은 직사각형이지만, *프로그래밍에서는 일반적으로 Square가 Rectangle의 Subtype이 아니다.*

직사각형은 너비와 높이를 독립적으로 바꿀 수 있어야 하는데, 정사각형은 항상 같아야 하므로 직사각형의 Specification을 위반한다. 이는 둘 다 Immutable하게 만들거나 공통 추상 클래스를 상속받는 등의 방법으로 해결할 수 있다.

---

## 4. Generics

클래스나 메서드를 정의할 때, 다룰 데이터의 타입을 파라미터처럼 지정할 수 있게 해준다.

- 장점: 컴파일 타임에 강력한 타입 체크를 해서 에러를 미리 잡고, 번거로운 Casting을 저리 치워버린다.
- Bounded Type Parameters: <T extends Number> 처럼 작성하여, 타입 매개변수로 들어올 수 있는 타입을 특정 클래스의 Subtype으로 제한할 수 있다. 여러 제약을 걸 때는 &를 사용한다. <T extends ClassT & InterfaceT1>

---

## 5. Wildcard & PECS

Integer는 Number의 Subtype이다.

그렇다면 Box<Integer>는 Box<Number>의 Subtype인가? → 아니다.

#### Wildcard

![그림 1](./media/p28-01.webp)

#### PECS: Producer Extends, Consumer Super

- ? extends T (Upper Bounded): 객체가 데이터를 생산할 때 사용한다.
- ? super T (Lower Bounded): 객체가 데이터를 소비할 때 사용한다.
- 입출력을 동시에 수행하는 변수라면 wildcard를 쓰지 않고 명확한 T를 써야한다.

![그림 2](./media/p28-02.webp)

*상속 관계*

---
