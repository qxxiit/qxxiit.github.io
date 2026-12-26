---
{"title": "Object Oriented Contracts", "date": "2026-06-03", "tag": "CSED232", "subject": "Software", "summary": "", "created": "2026-06-03 16:12:49", "originalId": 27}
---
#### 주요 개념들

1. Specification & Data Abstraction
2. Abstraction Function
3. Invariant & Representation Exposure
4. Records & Pattern Matching

---

## 1. Specification & Data Abstraction

소프트웨어를 작성할 때, 무엇(What)을 할 것인지와 어떻게(How) 구현할 것인지 분리하는 것이 중요함. (Separate what from how)

- **Specification:** 클래스(Class)의 생산자(Constructor)와 사용자 간의 계약(Contract)이다. 메서드가 작동하기 위한 preconditions/requires와 ensures/postcondition을 명시한다.
- **Data Abstraction:** 사용자에게 내부 구조를 숨기고 Operation(method)만 제공한다. → 객체를 추상적으로 바라볼 수 있다.

**Operation의 3가지 종류:**

1. Observers (getters): 상태를 변경하지 않고 정보만 반환
2. Mutators (setters): 객체의 내부 상태를 변경
3. Producers: 기존 객체를 건드리지 않고 새로운 객체를 생성

---

## 2. Abstraction Function

사용자는 객체를 추상적인 값(Abstract View)으로 이해하고, 실제 컴퓨터 메모리에는 구체적인 값(Concrete View)으로 저장된다.

- **Abstraction Function:** Concrete View를 Abstract View로 매핑하는 함수.

  - Onto (Surjective): 모든 Abstract View에 대응하는 Concrete View가 존재한다.
  - Not One-to-one (Not Injective): 하나의 Abstract View에 대응하는 Concrete View가 여러 개일 수 있다.

---

## 3. Invariants & Representation Exposure

프로그램이 실행되는 내내 절대로 깨져서는 안 되는 규칙을 Invariant라고 한다.

- **Class Invariant:** 추상적 값(Abstract View)에 대한 제약. *(e.g., Set의 Invaraint: 중복 불가, 요소의 불변성, 불변식의 캡슐화)*
- **Representation Invariant:** 실제 내부 구현(Concrete View)에 대한 제약 *(e.g., Charset을 list로 구현했을 때, list 안에 null이나 중복된 원소가 있으면 안 된다.)*

**Representation Exposure:** 클래스를 잘 짜도, 내부 데이터를 가리키는 참조(Reference)가 외부로 새어나가면 사용자가 내부를 직접 조작해 버려서 Invariant가 깨진다.

#### Representation Exposure 방어 전략:

1. `private` 선언: getter를 통해 참조를 반환하면 무용지물.
2. `final` 키워드: 객체 내부 상태가 바뀌는 건 막지 못한다. *(e.g., `list.add()`)*
3. **Immutable Objects 사용:** `String`, `Integer` 처럼 한번 생성되면 상태가 절대 변하지 않도록 설계한다.
4. **Immutable Container/Wrapper 반환:** 내부 리스트를 반환할 때 `List.of(array)`나 `Collections.unmodifiableList()` 감싸서 수정 불가능하게 만들어 반환한다.

---

## 4. Records & Pattern Matching

Immutable Object들을 매번 길게 작성하기 번거롭기 때문에 Java에서 Record라는 기능을 제공한다.

### 4-1. Records

Immutable 데이터를 표현하기 위한 클래스를 아주 짧게 만들어 준다.

```
record Point(double x, double y) {}
```

이 한 줄만으로 `private final` 필드 두 개, 생성자 getter(`x()`, `y()`), `toString()`, `equals()`, `hashCode()`가 모두 **자동으로** 생성된다.

### 4-2. Pattern Matching

Type 검사와 변수 선언을 동시에 처리해주는 기능이다.

- `instanceof` 패턴 매칭: 아래 예시에서 바로 r 을 사용할 수 있다.

```
if (s instanceof Rectangle r)
```

- `switch` 패턴 매칭과 Record Patterns: Record의 내부 구조까지 한번에 분해(Destructuring)하여 매칭할 수 있다.

```
if (obj instanceof Point(double x, double y)) {
    System.out.println(x + ", " + y);
}
```

```
    Record 안에 Record가 있는 Nested Pattern도 가능하다.
```

- Exhaustiveness: `switch` 패턴 매칭의 경우, **반드시 모든 가능성을 cover 해야 한다.** 2가지 방법이 있다:

  - `default` 구문을 넣는다.
  - `sealed` interface/class**를 사용한다. *(e.g., `sealed interface I permits C, D {}`)*

---
