---
{"title": "Fitting Models", "date": "2026-10-07", "tag": "CSED490M", "subject": "AI", "summary": "", "created": "2026-10-07 22:48:25", "originalId": 50}
---
## 1. Momentum

$$m_{t+1} \gets \beta \, \cdot \, m_t + (1 - \beta) \sum_{i \in \mathcal{B}_t} \frac{\partial l_i[\phi_t]}{\partial \phi}$$

$$\phi_{t+1} \gets \phi_t - \alpha \, \cdot \, m_{t+1}$$

$\beta \in [0,1)$ controls how much the gradient is smoothed. ($\beta = 0$ is SGD.)

Unrolled, $m_{t+1}$ is an exponentially weighted average of all past gradients, covering roughly the last $1/(1-\beta)$ steps (about 10 for $\beta = 0.9$). Components that point the same way step after step survive the averaging, while components that flip sign cancel, so the trajectory zig-zags less across narrow valleys.

#### Nesterov accelerated momentum

The momentum term alone would take the parameters to $\phi_t - \alpha\beta \, m_t$. Nesterov momentum evaluates the gradient at this look-ahead point instead of at $\phi_t$:

$$m_{t+1} \gets \beta \, \cdot \, m_t + (1 - \beta) \sum_{i \in \mathcal{B}_t} \frac{\partial l_i[\phi_t - \alpha\beta \, m_t]}{\partial \phi}$$

$$\phi_{t+1} \gets \phi_t - \alpha \, \cdot \, m_{t+1}$$

If the momentum is about to overshoot, the gradient at the look-ahead point already points back, so it starts braking before the overshoot rather than after.

## 

## 2. RMSProp

In SGD and momentum, the step along each coordinate is proportional to its gradient. When the loss is much steeper in one direction than another, no single $\alpha$ works: one that is stable in the steep direction crawls in the shallow one, and one that is fast in the shallow direction oscillates in the steep one.

RMSProp (Tieleman & Hinton, 2012) divides each coordinate by the root-mean-square of its recent gradients. Below, $g_t = \sum_{i \in \mathcal{B}_t} \partial l_i[\phi_t] / \partial \phi$ is the batch gradient, and squares, roots, and division are elementwise.

$$v_{t+1} \gets \gamma \, \cdot \, v_t + (1 - \gamma) \, g_t^2$$

$$\phi_{t+1} \gets \phi_t - \alpha \, \cdot \, \frac{g_t}{\sqrt{v_{t+1}} + \epsilon}$$

Each parameter effectively gets its own learning rate $\alpha / (\sqrt{v_{t+1}} + \epsilon)$, where $\epsilon$ only prevents division by zero. ($\gamma = 0$ gives roughly $\alpha \cdot \mathrm{sign}(g_t)$: a fixed-size step on every coordinate, which makes progress in all directions but bounces around the minimum instead of settling.)

## 

## 3. Adam

Adam (adaptive moment estimation; Kingma & Ba, 2015) combines the two: momentum on the gradient, and an RMSProp-style average of the squared gradient.

$$m_{t+1} \gets \beta \, \cdot \, m_t + (1 - \beta) \, g_t$$

$$v_{t+1} \gets \gamma \, \cdot \, v_t + (1 - \gamma) \, g_t^2$$

Both averages start at zero, so early estimates are biased toward zero (the averaging weights sum to only $1 - \beta^{t+1}$). Adam corrects for this, and the correction fades as $t$ grows:

$$\bar{m}_{t+1} \gets \frac{m_{t+1}}{1 - \beta^{t+1}}, \qquad \bar{v}_{t+1} \gets \frac{v_{t+1}}{1 - \gamma^{t+1}}$$

$$\phi_{t+1} \gets \phi_t - \alpha \, \cdot \, \frac{\bar{m}_{t+1}}{\sqrt{\bar{v}_{t+1}} + \epsilon}$$

Near a minimum the gradient keeps flipping sign, which averages out in $\bar{m}$ but not in $\bar{v}$, so the step shrinks and Adam settles where the sign step would bounce. Per-parameter scaling also evens out gradient magnitudes that differ across layers. Typical values are $\beta = 0.9$, $\gamma = 0.999$, $\epsilon = 10^{-8}$.

### AdamW

Adding $\frac{\lambda}{2}\|\phi\|^2$ to the loss adds $\lambda \phi_t$ to the gradient. In SGD this is exactly weight decay, but in Adam the term is divided by $\sqrt{\bar{v}_{t+1}} + \epsilon$ along with the rest of the gradient, so weights with large gradients are barely regularized. AdamW (Loshchilov & Hutter, 2019) decouples the decay from the adaptive step:

$$\phi_{t+1} \gets \phi_t - \alpha \, \cdot \, \frac{\bar{m}_{t+1}}{\sqrt{\bar{v}_{t+1}} + \epsilon} - \alpha\lambda \, \cdot \, \phi_t$$

Every weight now shrinks by the same fraction $\alpha\lambda$ per step, whatever its gradient history. AdamW is the default optimizer for training transformers and LLMs.

## 

## 4. Muon

Adam is a diagonal method: it scales each parameter separately, as if a weight matrix were a flat vector. But the momentum of a weight matrix is typically close to low-rank, so a few singular directions carry most of the step while the rest barely move.

Muon (MomentUm Orthogonalized by Newton–Schulz; Jordan et al., 2024) orthogonalizes the momentum of each 2D weight matrix $\Omega$ before stepping, with $G_t$ the batch gradient with respect to $\Omega$:

$$M_{t+1} \gets \beta \, \cdot \, M_t + (1 - \beta) \, G_t$$

$$\Omega_{t+1} \gets \Omega_t - \alpha \, \cdot \, U V^\top, \qquad \text{where } M_{t+1} = U \Sigma V^\top$$

Setting every singular value to 1 gives every direction a step of the same size. It is the matrix version of the sign step: $\mathrm{sign}(g)$ equalizes coordinates, $UV^\top$ equalizes singular directions.

An exact SVD at every step would be too slow, so $UV^\top$ is approximated with five Newton–Schulz iterations starting from $X_0 = M_{t+1} / \|M_{t+1}\|_F$:

$$X_{k+1} \gets a X_k + b \, (X_k X_k^\top) X_k + c \, (X_k X_k^\top)^2 X_k$$

with $(a, b, c) = (3.4445, -4.7750, 2.0315)$. Each iteration applies $\sigma \mapsto a\sigma + b\sigma^3 + c\sigma^5$ to every singular value while keeping the singular vectors, pushing them all roughly to 1 with nothing but matrix multiplications. (Not exactly orthogonal, but good enough in practice.)

Muon is applied only to hidden-layer weight matrices; embeddings, the output layer, and biases/gains are still trained with AdamW. With weight decay added, it has been scaled up to LLM pretraining (e.g., Kimi K2), and it is one of the few optimizers shown to beat a well-tuned AdamW at scale.
