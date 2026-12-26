---
{"title": "SOLID & Design Patterns", "date": "2026-06-03", "tag": "CSED232", "subject": "Software", "summary": "", "created": "2026-06-03 19:56:57", "originalId": 29}
---
#### 주요 개념들

1. Single Responsibility Principle & High Cohesion
2. Open-Closed Principle & Strategy Pattern
3. Dependency Inversion Principle & Observer Pattern
4. Interface Segregation Principle

---

## 1. SRP (Single Responsibility Principle) & High Cohesion

- **클래스는 반드시 한 가지 일만.**
- 모든 것을 다 처리하는 'God Object' → 유지보수와 재사용성이 불가능.
- 클래스가 작고, 비슷한 역할을 하는 내부 변수와 메서드가 논리적으로 강하게 결합되어 있을 때 (high cohesion) → SRP가 지켜짐.

## 2. OCP (Open-Closed Principle) & Strategy Pattern

- **Open for 확장(Extension), Closed for 수정(Modification).**
- 새 기능 필요 → **Interface나 Abstract class를 구현하는 새 클래스 추가**
- **Strategy Pattern:** 알고리즘은 냅두고, 구체적인 방식만 갈아끼울 수 있도록 인터페이스를 뺴냄. → OCP 달성.

## 3. DIP (Dependency Inversion Principle) & Observer Pattern

- **상위 모듈이 하위 모듈에 직접 의존하면 안됨. → 둘 다 추상화(Interface)에 의존해야 함.**
- 객체 생성의 책임을 외부로 넘기는 **Inversion of Control → Low Coupling & Easy Test**
- **Observer Pattern:** 상태가 변하는 객체가 구체적인 관찰자들을 알 필요 없이, 공통 인터페이스만 호출하게 만듦. → DIP + OCP

## 4. ISP (Interface Segregation Principle)

- **클라이언트가 자신이 사용하지 않는 메서드에 억지로 의존하게 만들면 안됨. 뚱뚱한 인터페이스를 작고 목적에 맞는 여러 개의 인터페이스로 쪼개기.**
- **vs. SRP:** SRP는 class에 초점을, ISP는 interface에 초점을 둠.
- **A****dapte****r Pattern:** 내가 필요한 얇은 인터페이스(Target)을 만들고, 기존의 무거운 클래스(Adaptee)를 감싸서(Composition) 연결해주면 ISP와 DIP를 모두 만족하는 깔끔한 설계가 나옴.
