---
{"title": "Final Exam Note (Lec8-16)", "date": "2026-12-04", "tag": "CSED342", "subject": "AI", "summary": "", "created": "2026-12-04 23:45:53", "originalId": 73}
---
도대체 무슨 생각으로 거의 모든 수업을 손놓고 있었는지 모르겠다. 처음 보는 것들 투성이인데.

그래도 아직까지는 내용이 많지 않아서 다행이다.

---

### **8강. Games: Minimax, Evaluation Function, Alpha-Beta Pruning**

#### **1. Games, Minimax**

**Game tree**의 각 node는 state, 각 branch는 가능한 action이다. 두 플레이어가 번갈아 행동하며 끝에서 reward를 얻는 **two-player zero-sum game**에서는 한쪽의 이득이 다른 쪽의 손해다.

기본 요소: state, $\text{Actions}(s)$, $\text{Succ}(s,a)$, $\text{IsEnd}(s)$, $\text{Utility}(s)$.

- **MAX node:** child node 중 가장 Value가 큰 것을 선택한다.
- **MIN node:** child node 중 가장 Value가 작은 것을 선택한다.
- **Minimax:**  게임 끝까지 탐색해 opponent가 optimal하게 대응해도 보장되는 결과를 찾는다.

$$V(s) = \begin{cases}  
\max_a V(\text{Succ}(s, a)) & \text{if it's my turn} \\  
\min_a V(\text{Succ}(s, a)) & \text{if it's opponent's turn}  
\end{cases}$$

상대가 random하게 행동하거나 게임이 stochastic하면 **chance node**에서 probabilty-weighted average를 계산한다.

MAX, MIN, chance node를 함께 쓰는 것이 **expectiminimax**이다.

#### **2. Depth-limited search & Evaluation Function**

Game tree는 branching factor가 크고 깊어질수록 경우의 수가 기하급수적으로 늘어난다.

따라서 일정 depth까지만 탐색하는 **depth-limited search**를 사용하고, 더 탐색하지 않는 frontier 상태의 value를 **evaluation function** $\text{Eval}(s)$로 추정한다.

예를 들어, 체스 evaluation function은 material, mobility, king safety, center control 을 조합한다. $Eval(s; w)$처럼 weight $w$를 두면 경험한 데이터로 evaluation function을 학습할 수 있다. 또 여러 번 게임을 simulation해서 결과를 평균 내는 **Monte Carlo approximation**도 사용한다. AlphaGo는 **policy network**로 탐색할 수를 안내하고 **value network**로 state를 평가하며 Monte Carlo Tree Search를 활용했다고 한다.

#### **3. Alpha-Beta Pruning**

**Alpha-Beta Pruning**은 Minimax의 해를 바꾸지 않으면서 결과에 영향을 줄 수 없는 가지를 탐색하지 않는 방법이다.

- alpha: MAX가 지금까지 확보한 최소 보장값
- beta: MIN이 지금까지 확보한 최대 허용값
- alpha $\ge$ beta가 되면 해당 가지 아래는 더 볼 필요가 없어 **prune**한다.

좋은 **move ordering**은 유망한 수를 먼저 검사해 pruning을 더 많이 일으킨다. 최악의 경우에도 Minimax와 같은 exponential time일 수 있지만, 운이 좋은 경우 탐색량이 크게 줄어서 깊은 수까지 볼 수 있다.

---

### **9강. TD Learning & Simultaneous games**

#### **1. TD Learning**

모든 경우를 끝까지 탐색하기 어려울 때 state의 value를 함수로 추정하고, 실제 경험으로 추정치를 고친다.

- current state $s$의 prediction value는 $V(s)$
- 한 단계 뒤를 이용한 target value는 $r + \gamma * V(s_\text{next})$
- prediction value와 target value의 차이를 **TD error**라고 하며, 이게 줄어들도록 value function의 parameter를 update한다.
- **Q-learning**은 $V(s)$ 대신 state와 action의 value $Q(s,a)$를 학습한다. target은 $r + \gamma * max_a Q(s_\text{next},a)$. Next state에서 가장 좋은 action을 목표로 삼기 때문에, 실제로 선택한 action과 목표 action이 달라도 학습할 수 있다. Environment의 MDP transition $T(s,a,r,s')$을 미리 알 필요도 없다.

**Self-play**는 agent가 자기 자신과 반복해서 게임하여 경험을 모으는 방법이다. TD-Gammon과 AlphaGo Zero가 대표적인 예시.

#### **2. Simultaneous Games**

두 플레이어가 상대의 선택을 모른 채 행동하는 게임은 **payoff matrix**로 나타낸다. action 하나를 정하면 **pure strategy**(deterministic policy), action마다 확률을 두면 **mixed strategy**(stochastic policy)라고 한다. Mixed strategy의 expected reward는 각 action pair의 reward에 확률을 곱해 모두 더한 값이다.

- **Zero-sum game:** 한쪽의 이득이 다른 쪽의 손해다. 따라서 각자 minimax strategy를 찾는다. finite zero-sum game에는 optimal mixed strategy와 게임값이 존재한다.
- **Non-zero-sum game:** 각자의 reward가 다르다. **Nash equilibrium**은 상대의 strategy가 fixed라면 어느 쪽도 혼자 전략을 바꿔 이득을 얻지 못하는 상태다. 이 equilibrium이 모두에게 최선이라는 보장은 없다. 예시로 죄수의 딜레마가 있다.

---

### **10강. Bayesian Networks: Modeling and Inference**

**Bayesian network**는 random variable을 directed acyclic graph (DAG)로 연결해, 큰 **joint distribution**을 작은 **conditional probability**들로 나눠 표현한다.

$$P(X_1=x_i, \cdots, X_n=x_n)=\prod_{i=1}^n p(x_i \mid x_{\text{Parents}(i)})$$

각 variable $x_i$의 확률은 parent들의 값에 따라 정해진다. 예를 들어, 지진과 절도가 경보를 울리고 경보가 전화로 이어지는 구조라면, 각 node의 conditional probability를 곱해 전체 상황의 probability를 구한다. Edge는 denpendency를 나타낸다.

**Probabilistic inference**는 관찰한 **evidence**가 주어졌을 때 **query** 의 probability를 구하는 것이다.

**Exact inference**에서는 query의 probability를 구할 때, evidence로 관측되지 않은 variable의 가능한 값들을 모두 고려해 probability를 합산(**marginalize**)한다. 한마디로 costly하다.

- **Rejection sampling:** network에서 sample을 만들고 evidence와 맞지 않는 sample은 버린다. evidence가 드물면 대부분 버려져 비효율적이다.
- **Gibbs sampling:** evidence variables는 fix하고, 나머지 variable을 하나씩 다시 sampling한다. 충분히 반복하면 query의 probability를 근사할 수 있다.
- 한 variable의 **Markov blanket**은 그 variable의 parents, children, 그리고 같은 children을 가진 다른 parents이다. 이 값들을 알면 해당 variable은 network의 나머지와 conditionally independent하다.

참고로 parent와 child는 직접 edge로 연결된 직계만 센다.

Graph 구조에 따라 conditional indepence가 달라진다. A -> B -> C에서는 B를 알면 A와 C의 연결이 끊긴다. A <- B -> C에서도 B를 알면 A와 C는 conditionally independent이다. 반면 A -> C <- B에서는 C를 관찰하면 원래 independent였던 A와 B가 dependent가 될 수 있다. 한 원인으로 결과가 설명되면 다른 원인이 덜 필요해지는 현상을 **explaining away**라고 한다.

---

### **11강. Bayesian Networks: Learning**

Network structure가 주어졌을 때 학습의 목표는 각 node의 conditional probability table (CPT)을 data에서 추정하는 것이다.

- **Maximum likelihood estimation (MLE):** 관측된 data가 완전하면 parent configuration별로 결과를 세고 normalize한다. 이것이 count and normalize 방법이다.
- **Laplace smoothing:** 각 결과의 count에 alpha를 더한 뒤 normalize한다. 관측되지 않은 결과에 probability 0을 주는 문제를 줄인다. alpha가 클수록 probability가 uniform distribution에 가까워지고, data가 많아질수록 smoothing의 영향은 작아진다.
- **Parameter sharing:** 여러 CPT가 같은 parameter를 사용하게 한다. 적은 data로도 추정을 안정시킬 수 있지만 표현력은 낮아질 수 있다.
- **Hidden variables**가 있으면 완전한 data처럼 바로 셀 수 없으므로, Expectation-Maximization (EM)을 사용한다. **E-step**에서 evidence를 바탕으로 hidden variables의 probability를 계산하고, **M-step**에서 그 probability를 weight로 삼아 count and normalize한다. 이 과정을 반복한다.

---

### **12강. Propositional Logic**

**Propositional logic**은 참 또는 거짓인 문장들을 propositional symbols와 logical connectives NOT, AND, OR, IF ... THEN으로 표현한다. **Syntax**는 올바른 식을 정하고, **semantics**는 식이 어떤 상황에서 참인지 정한다.

- **Model:** 각 propositional symbol에 참/거짓을 배정한 가능한 world
- **Knowledge base(KB):** 알고 있는 formula들을 모은 것이다. KB의 model은 모든 formula를 만족하는 world이다.
- **Entailment:** KB의 모든 model에서 f가 참이면 KB entails f라고 한다.
- **Satisfiability:** KB를 만족하는 model이 하나라도 있으면 satisfiable이다. 만족하는 model이 하나도 없으면 KB는 inconsistent하다고 한다.

KB AND NOT f가 unsatisfiable이면 KB는 f를 entail한다. KB AND f가 unsatisfiable이면 KB는 NOT f를 entail한다. 둘 다 satisfiable이면 현재 KB만으로는 결론을 내릴 수 없다. 이 문제를 **SAT solver**가 푼다.

대표 **inference rule**인 **Modus Ponens**는 p와 p -> q에서 q를 도출한다. **Soundness**는 잘못된 결론을 도출하지 않는 성질이고, **completeness**는 의미상 따라오는 결론을 모두 도출하는 성질이다. Modus Ponens만 반복하는 방식은 sound하지만 complete하지 않다.

---

### **13강. First-Order Logic**

First-order logic (FOL)은 문장 안의 objects와 relations를 표현한다.

Propositional logic처럼 문장 전체를 참/거짓 symbol 하나로 나타내는 것보다 표현력이 크다.

- **Term:** object를 나타낸다. 종류는 **constant, variable, function.**
- **Predicate:** object의 property나 object 사이의 relation을 나타낸다. 예: Student(alice), Takes(alice, course).
- **Quantifier:** **universal quantification** (FOR ALL)은 모든 object에 대해, **existential quantification** (EXISTS)은 적어도 하나의 object에 대한 것이다. FOR ALL x EXISTS y와 EXISTS y FOR ALL x는 의미가 다르므로 순서와 scope가 중요하다.

FOL의 **model**은 objects의 **domain**과 constants, functions, predicates의 의미를 지정하는 **interpretation**으로 이루어진다.

**Definite** **clause**는 "조건들이 모두 참이면 결론" 형태의 rule이다. **Unification**으로 사실과 rule의 조건을 맞춰 **substitution**을 찾고, 그 substitution을 결론에 적용한다. 예를 들어, 수강 사실과 강의 주제 사실, "수강생은 그 주제를 안다"는 rule을 맞춰 Knows(alice, logic)을 도출할 수 있다. Function symbols가 있으면 점점 더 복잡한 terms가 만들어져 inference가 끝나지 않을 수도 있다.

---

### **14강. Optimization**

NN training은 loss를 최소화하는 parameter를 찾는 optimization 문제다.

Gradient descent는 gradient의 반대 방향으로 이동하고, stochastic gradient descent (SGD)는 일부 data(**mini-batch**)로 gradient를 계산해 parameter를 update한다. **Learning rate**가 너무 작으면 느리고, 너무 크면 최솟값 주변에서 진동하거나 지나칠 수 있다.

- **Exponentially weighted moving average:** 최근 gradient에 더 큰 weight를 두어 방향을 부드럽게 추적한다. 초기에 average가 작게 치우치는 현상은 **bias correction**으로 보정할 수 있다.
- **Momentum:** gradient의 moving average를 이용해 같은 방향으로 계속 움직일 때 속도를 내고, 바얗ㅇ이 자주 바뀔 때 흔들림을 줄인다.
- **AdaGrad:** parameter별로 과거 gradient의 제곱을 누적해 learning rate를 조절한다. 드물게 update되는 parameter에 유리하지만, 누적량이 계속 커져 learning rate가 지나치게 작아질 수 있다.
- **RMSProp:** 전체 과거를 누적하는 대신 최근 gradient 제곱의 moving average로 learning rate를 조정한다.
- **Adam:** gradient 평균 (Momentum)과 gradient 제곱 평균 (RMSProp)을 결합하고 bias correction도 적용한다.
- **LR schedule:** 초반에 learning rate를 천천히 올리는 **warmup**을 쓰고, 이후 **step decay**, **exponential decay**, **cosine annealing** 등으로 낮출 수 있다.

Overfitting을 줄이는 **Dropout**은 training 중 일부 neuron의 output을 무작위로 끈다. Batch normalization (**Batchnorm**)은 mini-batch에서 feature별 평균&분산을 계산하고, inference에서는 training 중 모은 running statistics를 사용한다. Layer normalization (**layernorm**)은 한 sample의 layer 안에서 계산하므로 batch 크기에 덜 의존해 RNN과 Transformer에 잘 맞는다. **RMSnorm**은 평균을 빼지 않고 크기를 정규화해 계산을 단순화한다.

---

### **15강. RNN & Attention**

RNN hidden state variable-length sequence

hidden state = input & prev. hidden state

- one-to-many
- many-to-one
- many-to-many
- Backprop through time
- bidrectional RNN
- LSTM
- GRU

기본 **encoder-decoder**는 input seq 전체를 하나의 vector에 담아 긴 input에서 정보를 잃기 쉽다. **Attention**은 decoder가 output token을 만들 때 encoder의 각 hidden state를 얼마나 참고할지 weight를 정하고, weighted sum인 context vector를 사용한다. 따라서 output을 만들 때마다 필요한 input 부분을 다르게 참고할 수 있다.

---

### **16강. Transformer**

**Transformer**는 RNN처럼 순서대로 hidden state를 넘기는 대신 self-attention으로 각 token이 다른 token을 직접 참고하게 한다. 학습 때 여러 token 위치를 병렬 처리할 수 있다. 다만 token 순서 정보가 필요하므로 input embedding에 **positional encoding**을 더한다.

**Scaled Dot-Product Attention**

각 input을 학습 가능한 matrix로 변환해 Query, Key, Value를 만든다.

$$\text{Attention}(Q, K, V) = \text{softmax}\left(\frac{QK^T}{\sqrt{d_k}}\right)V$$

Query는 "무엇을 찾는가", Key는 "각 token이 어떤 정보를 갖는가", Value는 "실제로 가져올 내용" 정도로 이해하고 있다.

$Q$와 $K$의 곱으로 similarity를 계산하고, softmax로 weight를 만든 뒤 Value의 weighted sum을 구한다. $\sqrt{d}$로 나누면 차원이 클 때 score가 지나치게 커져 softmax가 불안정해지는 것을 줄일 수 있다. **Multi-head attention**은 여러 representation subspace에서 이를 병렬로 계산해 서로 다른 관계를 포착한다.

Transformer block은 attention, token별 **feed-forward network (****FFN)**, **residual connection**, normalization으로 구성된다. **Causal mask**는 decoder가 future token을 참고하지 못하게 뒤쪽 위치의 attention weight를 0으로 만든다. 다음 token을 예측할 때는 decoder input을 한 칸 오른쪽으로 shift해 정답 token을 미리 보지 않게 한다.

- Encoder-only: 양방향 context를 보고, **masked language modeling (MLM)** 등으로 학습한다. (예: BERT)
- Encoder-decoder: input을 읽고 output sequence를 생성한다. 예: original Transformer
- Decoder-only: 앞선 context만 보고 다음 token을 예측한다. (예: GPT 계열)

**Vision Transformer (ViT)**는 image patch를 token처럼 처리한다. **Mixture of Experts (MoE)**는 여러 FFN expert 중 일부를 **router**가 선택한다. Language model 은 **pretraining** 뒤 **instruction tuning**이나 사람의 선호를 반영하는 **preference learning**을 거칠 수 있다.

---

### **+**

이론 훑고

PPT 보면서 예시 돌려보고

(기출)문제 풀고

Assn 코드 읽어보고 <- 이거 언제부터 하지  
그러면 될듯...?
