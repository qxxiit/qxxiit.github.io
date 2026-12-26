---
{"title": "블로그 스킨 가이드", "date": "2026-09-20", "tag": "Life", "subject": "Random", "summary": "", "created": "2026-09-20 03:08:20", "originalId": 38}
---
---

Claude Fable 5.1 Max에게 블로그 스킨 만들기를 시켜보았다.

---

**qxxiit 스킨 가이드**

Book Club 스킨의 치환자 구조는 그대로 두고, 화면(style.css)과 동작(skin.html 안의 스크립트)을 새로 썼습니다.  
붙여넣기 두 번이면 적용됩니다. `images/script.js` 는 더 이상 쓰지 않습니다.  
논문 정리 글을 쓴다면 `paper-note.css` 와 서식 북마클릿(6·7번)도 함께 쓰세요.

## 1. 적용하기

1. **백업** — 관리 → 꾸미기 → 스킨 편집 → `html 편집`에서 지금의 HTML 탭과 CSS 탭 내용을 각각 메모장에 복사해 둡니다. (스킨 목록의 "보관"도 좋습니다.)
2. **HTML 탭** 전체를 지우고 `skin.html` 내용을 붙여넣습니다.
3. **CSS 탭** 전체를 지우고 `style.css` 내용을 붙여넣은 뒤, 그 **맨 아래에 `paper-note.css`**(22 논문 노트)를 이어 붙이고 `적용`을 누릅니다. 논문 서식을 쓰지 않는다면 `paper-note.css` 는 빼도 됩니다.
4. 같은 화면 오른쪽 **스킨 설정**

   - 사이드바 위치: **좌측** 권장 (카테고리 왼쪽 · 본문 가운데 · 목차 오른쪽). 우측으로 두면 좌우가 뒤집힌 배치로 나옵니다.
   - 리스트 타입: 기본(북리뷰) 권장. "뉴스레터"는 썸네일 없는 목록, "베스트셀러/뉴북"은 카드형 목록입니다.
   - 포인트 컬러: Book Club 기본 청록(`#04beb8`)이면 무시하고 스킨의 파란색을 씁니다. 다른 색을 직접 고르면 그 색이 링크·잔디·강조에 반영되고, 라이트/다크에서 읽기 좋은 명도로 자동 보정됩니다.
5. **꾸미기 → 사이드바** — HTML 을 바꾸면 모듈 배치가 초기화될 수 있습니다. 카테고리·방문자·소셜 채널 등 원하는 것만 다시 배치하세요. (어떤 조합이든 모양이 맞도록 만들었습니다.)
6. **꾸미기 → 모바일** — "모바일웹 자동 연결"을 **사용하지 않음**으로 바꿔야 휴대폰에서도 이 스킨(반응형)이 보입니다. 켜져 있으면 티스토리 기본 모바일 화면(`/m`)으로 넘어갑니다.
7. 플러그인 — "코드 문법 강조"는 켜져 있어도, 꺼져 있어도 됩니다(꺼져 있으면 스킨이 highlight.js 를 직접 불러옵니다). MathJax 는 스킨에 들어 있고, **수식이 있는 글에서만** 불러옵니다.

## 2. 글 쓸 때 자동으로 되는 것

| 이렇게 쓰면 | 이렇게 보입니다 |
| --- | --- |
| 제목을 `[CSED341] Final Exam Note` 처럼 대괄호로 시작 | 과목 코드가 색 칩으로 분리됩니다. 같은 코드는 항상 같은 색이라 목록에서 과목별로 눈에 들어옵니다. |
| 카테고리 이름을 `CSED341: Automata…` 형식으로 | 사이드바에서 코드와 과목명이 두 줄로 정리됩니다. |
| 본문에 제목1·2·3 (h2·h3·h4) 사용 | 목차가 생깁니다(넓은 화면은 옆, 좁은 화면은 오른쪽 아래 버튼). 제목 옆 `#` 을 누르면 그 위치의 링크가 복사됩니다. |
| 문단을 굵은 `Definition:` `Idea:` `Objective:` 같은 라벨로 시작 | 라벨에 형광펜이 그어집니다. (굵게 + 콜론으로 끝나면 됩니다. 한글도 가능) |
| **인용구**를 `[정의]` `[정리 2.1]` `[핵심]` `[주의]` `TL;DR` 등으로 시작 | 라벨이 붙은 콜아웃 상자로 바뀝니다. 아래 표 참고 |
| 논문 서식 맨 위의 정보 카드 (`<div class="paper-card">`) | 저자·발표·링크·키워드가 왼쪽 라벨에 맞춰 정렬되고, 링크는 알약 모양 버튼이 됩니다. 마지막 "읽은 날" 줄은 점선 아래에 따로 표시됩니다. (`paper-note.css` 필요) |
| 코드블럭에서 언어 선택 | 언어 이름 + 복사 버튼이 붙고, 라이트/다크에 맞는 색으로 강조됩니다. 긴 줄은 상자 안에서만 가로 스크롤 |
| `$…$`, `$$…$$`, `\begin{equation}…\end{equation}` | 수식. `\label{eq:ls}` 와 `\eqref{eq:ls}` 로 번호 참조 가능. 긴 식은 식 안에서만 스크롤 |
| 이미지에 캡션 입력 | 본문과 "크게 보기" 양쪽에 표시됩니다. 크게 보기: 휠/핀치 확대, 드래그 이동, 더블클릭 확대, ←/→ 이전·다음, Esc 닫기 |
| 표 삽입 | 좁은 화면에서는 표만 가로로 스크롤됩니다. |

**콜아웃 키워드** — `[키워드]` 또는 `키워드:` 로 인용구를 시작하세요. 번호를 붙여도 됩니다(`[정리 2.1]`).

| 색 | 키워드 |
| --- | --- |
| 파랑 | 정의, 정리, 보조정리, 명제, 따름정리, 공리, 성질 / Definition, Theorem, Lemma, Proposition, Corollary … |
| 노랑 | 핵심, 요약, 결론, 아이디어, 직관, TL;DR / Key, Idea, Intuition, Summary, Takeaway |
| 주황 | 주의, 함정, 경고, 오해 / Warning, Caution, Pitfall |
| 회색 | 메모, 참고, 질문, 예시, 예제, 증명, 풀이, 느낀 점, 회고 / Note, Remark, Question, Example, Proof |

**미리 넣어 둔 수식 매크로** — `\R \N \Z \C \E`, `\Var \KL \softmax \diag \tr`, `\argmin \argmax`, `\bm{x}`, `\norm{x}`, `\abs{x}`, `A^\T`.  
더 필요하면 `skin.html` 위쪽 `window.MathJax` 의 `macros` 에 한 줄씩 추가하면 됩니다.

**그 밖의 편의 기능** — `/` 키로 검색, 읽는 시간 표시, 읽기 진행 막대, 맨 위로 버튼, 바깥 링크 새 탭, 다크 모드(시스템 설정을 따르고 직접 바꾸면 기억), 다크 모드에서 에디터가 넣은 검은 글자색·밝은 형광 배경 자동 보정, 제목·코드·표 옆에 습관적으로 넣은 빈 줄 자동 정리.

## 3. 홈 화면

- 큰 문장은 **블로그 설명**(관리 → 블로그 → 설명)입니다. 세션당 한 번, 마스크된 토큰이 풀리듯 나타납니다(모션 줄이기 설정이면 생략).
- **기록 잔디**는 블로그의 `sitemap.xml` 과 `rss` 를 읽어 만듭니다. 공개 글만 집계되고(보호·비공개 글 제외), RSS 에 없는 오래된 글은 "마지막 수정일" 기준으로 찍힙니다. 읽기에 실패하면 조용히 숨습니다.
- 로그인한 **블로그 주인에게만** 헤더의 `글쓰기` 버튼과 잔디 아래의 "마지막 기록 N일 전 + 글쓰기"가 보입니다. 빈 카테고리에도 글쓰기 버튼이 나옵니다.

## 4. 고치고 싶을 때 (style.css 맨 위 `01 토큰`)

- 색: `--accent-raw` 한 줄. 형광펜은 `--hl`.
- 본문 한 줄 길이: `--measure: 760px`, 본문 글자 크기: `09 본문 타이포`의 `#article-view { font-size }`.
- 사이드바·목차 폭: `--rail-w`, `--toc-w`.
- 논문 정보 카드: `22 논문 노트`. 라벨 칸 폭은 `.paper-row` 의 `grid-template-columns` 첫 값(`4.2em`, 모바일 `3.9em`). 색은 위 토큰(`--line`, `--ink-3`, `--accent`)을 그대로 따릅니다.

## 5. 제가 확인하지 못한 것

실제 티스토리 서버에서는 테스트할 수 없어서, 치환자를 샘플 데이터로 채운 미리보기로 360~1500px · 라이트/다크를 확인했습니다. 아래는 적용 후 한 번 봐 주세요.

- **댓글·방명록의 다크 모드, 공감/구독 버튼** — 티스토리가 넣는 마크업의 클래스 이름을 기준으로 색을 덮었습니다. 어긋난 곳이 있으면 화면을 캡처해 알려 주세요.
- **우상단 티스토리 메뉴바(구독·T 버튼)** — 헤더 버튼과 겹치면 스킨이 자리를 비키도록 했지만, 어색하면 꾸미기 → 메뉴바/구독 설정에서 위치를 바꾸거나 숨기는 편이 깔끔합니다.
- **기존 style.css** 는 제가 보지 못했습니다. 그 안에 직접 추가해 둔 규칙이 있었다면 새 CSS 에는 없습니다.
- 기존 HTML 의 추가 스크립트 3개(읽기 시간, 이미지 확대, 자동 목차)와 떠 있는 다크 모드 버튼은 새 스크립트·헤더 버튼으로 대체했습니다.
- **논문 정보 카드의 class** — 에디터가 저장할 때 `class="paper-card"` 같은 속성을 지우면 카드가 평범한 문단으로 보입니다. 서식을 저장한 뒤 HTML 모드로 다시 열어 남아 있는지 한 번 확인해 주세요.
- **서식 북마클릿** — 티스토리 관리 화면이 내부적으로 쓰는 주소(`/manage/post/templates-v1.json`, `/manage/template/번호`)를 읽습니다. 티스토리가 이 주소나 형식을 바꾸면 "서식 내용을 읽지 못했습니다"가 뜰 수 있는데, 그때는 에디터의 서식 기능으로 넣으면 됩니다.

## 6. 글 서식 (관리 → 콘텐츠 → 서식 관리)

서식 관리에서 새 서식을 만들고, 에디터를 **HTML 모드**로 바꿔 아래 코드를 붙여넣은 뒤 기본 모드로 돌아와 저장하세요. 글을 쓸 때는 7번의 북마클릿으로 커서 위치에 바로 넣을 수 있습니다.

### 논문 정리 — 제목 예: `[Paper] Structured Denoising Diffusion Models in Discrete State-Spaces`

1. CSS 탭 맨 아래에 `paper-note.css` 가 붙어 있어야 맨 위 정보 카드가 제 모양으로 나옵니다(1번 3단계).
2. 서식 이름에 **`Paper Template`** 을 넣어 저장하세요. 북마클릿이 이 이름의 서식을 기본값으로 골라 둡니다.
3. 쓸 때는 카드부터 채웁니다. 링크 버튼은 있는 것만 남기고 지우면 되고, 다시 읽을 때마다 "읽은 날" 줄에 날짜와 회차를 덧붙이면 기록이 됩니다(예: `2026.10.10, 정독 1회차 / 2026.10.17, 2회차`).
4. 참고 논문의 BibTeX 은 맨 아래 "BibTeX 보기" 접기 상자 안에 넣습니다.

```xml
<div class="paper-card">
<p class="paper-row"><span class="paper-key">저자</span> <span class="paper-val">저자 이름, 저자 이름</span></p>
<p class="paper-row"><span class="paper-key">발표</span> <span class="paper-val">학회 연도 (예: ICLR 2014)</span></p>
<p class="paper-row"><span class="paper-key">링크</span> <span class="paper-val paper-links"><a href="https://arxiv.org/">arXiv</a> <a href="https://arxiv.org/">PDF</a> <a href="https://github.com/">Code</a></span></p>
<p class="paper-row"><span class="paper-key">키워드</span> <span class="paper-val">키워드, 키워드</span></p>
<p class="paper-row paper-log"><span class="paper-key">읽은 날</span> <span class="paper-val">2026.10.10, 정독 1회차</span></p>
</div>
<blockquote data-ke-style="style2">TL;DR 한두 문장으로: 무엇을, 어떻게, 그래서 뭐가 좋아졌나.</blockquote>
<h2 data-ke-size="size26">1. 문제와 동기</h2>
<p data-ke-size="size16">이 논문이 풀려는 문제는 무엇인가. 입력, 출력, 목표를 한 문장으로.</p>
<p data-ke-size="size16">기존 방법은 어디에서 막혔나. 구체적인 예를 하나 들면 좋다.</p>
<p data-ke-size="size16">저자들이 내세우는 기여는 다음과 같다.</p>
<ol style="list-style-type: decimal;" data-ke-list-type="decimal">
<li>기여 1</li>
<li>기여 2</li>
</ol>
<h2 data-ke-size="size26">2. 방법</h2>
<p data-ke-size="size16"><b>Idea:</b> 핵심 아이디어를 내 말로 한 문장.</p>
<h3 data-ke-size="size23">핵심 수식</h3>
<p data-ke-size="size16">$$ q(x_t \mid x_{t-1}) = \mathrm{Cat}(x_t;\, p = x_{t-1} Q_t) $$</p>
<p data-ke-size="size16">여기서 $x_t$는 …, $Q_t$는 … . 각 항이 하는 일을 한 줄씩 적어 두면 다시 읽을 때 빠르다.</p>
<h3 data-ke-size="size23">학습과 추론</h3>
<p data-ke-size="size16">손실 함수와 학습 절차, 추론할 때 달라지는 점.</p>
<blockquote data-ke-style="style2">[정의] 용어: 이 논문에서 쓰는 뜻으로 한 줄.</blockquote>
<h2 data-ke-size="size26">3. 실험</h2>
<p data-ke-size="size16">어떤 데이터셋에서, 무엇과 비교해, 어떤 지표로 쟀나.</p>
<table style="border-collapse: collapse; width: 100%;" border="1" data-ke-align="alignLeft" data-ke-style="style1">
<tbody>
<tr>
<td>방법</td>
<td>데이터셋</td>
<td>지표</td>
<td>결과</td>
</tr>
<tr>
<td>Baseline</td>
<td>&nbsp;</td>
<td>&nbsp;</td>
<td>&nbsp;</td>
</tr>
<tr>
<td><b>제안 방법</b></td>
<td>&nbsp;</td>
<td>&nbsp;</td>
<td>&nbsp;</td>
</tr>
</tbody>
</table>
<p data-ke-size="size16"><b>Ablation:</b> 무엇을 빼면 얼마나 떨어지나. 그게 무엇을 뜻하나.</p>
<blockquote data-ke-style="style2">[주의] 비교가 공정한가? 같은 데이터와 연산량에서 잰 결과인지 확인.</blockquote>
<h2 data-ke-size="size26">4. 느낀 점</h2>
<p data-ke-size="size16"><b>좋았던 점:</b> 설득력 있던 부분, 배울 만한 서술이나 실험 설계.</p>
<p data-ke-size="size16"><b>아쉬운 점:</b> 빠진 비교, 약한 근거, 가정이 강한 부분.</p>
<blockquote data-ke-style="style2">[질문] 읽고도 남은 의문.</blockquote>
<blockquote data-ke-style="style2">[아이디어] 내 연구(UGRP)에 가져올 수 있는 것.</blockquote>
<h2 data-ke-size="size26">참고</h2>
<ul style="list-style-type: disc;" data-ke-list-type="disc">
<li><a href="https://arxiv.org/">관련 논문 제목 (학회 연도)</a>: 이 논문과 어떤 관계인지</li>
<li><a href="https://arxiv.org/">관련 논문 제목 (학회 연도)</a>: 이 논문과 어떤 관계인지</li>
</ul>
<div data-ke-type="moreLess" data-text-more="BibTeX 보기" data-text-less="닫기"><a class="btn-toggle-moreless">BibTeX 보기</a>
<div class="moreless-content">
<pre class="plaintext" data-ke-language="plaintext" data-ke-type="codeblock"><code>@inproceedings{key,
  title     = {Paper Title},
  author    = {Last, First and Last, First},
  booktitle = {Conference},
  year      = {2014}
}</code></pre>
</div>
</div>
```

### 개념 정리 — 제목 예: `[CSED341] Pumping Lemma for CFL`

```xml
<h2>I. 개념</h2>
<blockquote data-ke-style="style2">[정의] 용어의 정확한 정의.</blockquote>
<p><b>Intuition:</b> 직관적으로는 무엇인가.</p>
<blockquote data-ke-style="style2">[정리 1.1] 핵심 정리와 조건.</blockquote>
<blockquote data-ke-style="style2">[증명] 증명 스케치.</blockquote>
<h2>II. 예제</h2>
<p>손으로 풀어 본 예제 하나.</p>
<blockquote data-ke-style="style2">[주의] 시험에서 자주 틀리는 부분.</blockquote>
<h2>III. 한 줄 요약</h2>
<blockquote data-ke-style="style2">[핵심] 일주일 뒤의 내가 이 글에서 기억해야 할 한 문장.</blockquote>
```

### 실습 코드 — 제목 예: `[Lab] Masked Discrete Diffusion 을 100줄로`

```xml
<p><b>Objective:</b> 이 실습으로 확인하려는 것.</p>
<h2>1. 환경</h2>
<pre class="bash" data-ke-language="bash" data-ke-type="codeblock"><code>pip install torch numpy</code></pre>
<h2>2. 구현</h2>
<pre class="python" data-ke-language="python" data-ke-type="codeblock"><code># 핵심 부분만. 전체 코드는 저장소 링크로.</code></pre>
<h2>3. 결과</h2>
<p>그래프나 출력 이미지 + 캡션.</p>
<h2>4. 막혔던 곳</h2>
<blockquote data-ke-style="style2">[함정] 에러 메시지, 원인, 해결.</blockquote>
```

## 7. 서식 북마클릿 (글쓰기 화면에서 서식 바로 넣기)

저장해 둔 서식 목록을 불러와 번호로 고르면, 지금 커서가 있는 자리에 그 서식을 넣어 줍니다. 제목에 `paper template` 이 들어간 서식(대소문자 무관)이 있으면 그 번호가 기본값으로 채워져 있어 Enter 만 누르면 됩니다.

**설치**

1. 브라우저 북마크바에 아무 페이지나 북마크로 추가한 뒤 **수정**을 엽니다.
2. 이름은 `서식 넣기` 처럼 알아보기 쉽게, **URL 칸**에는 아래 한 줄을 통째로 붙여넣고 저장합니다.

```javascript
javascript:(async () => { try { var ed = window.tinymce && tinymce.activeEditor; if (!ed || !/\/manage\//.test(location.pathname)) { alert('티스토리 글쓰기 화면에서 눌러 주세요.'); return; } if (ed.isHidden && ed.isHidden()) { alert('기본모드로 바꾼 뒤 다시 눌러 주세요.'); return; } var list = [], page = 1, pages = 1; do { var j = await fetch('/manage/post/templates-v1.json?page=' + page, { credentials: 'same-origin' }).then(function (r) { return r.json(); }); list = list.concat(j.templates || []); pages = j.pages || 1; page++; } while (page <= pages); if (!list.length) { alert('저장된 서식이 없습니다.'); return; } var def = list.findIndex(function (t) { return /paper template/i.test(t.title); }); if (def < 0) def = 0; var menu = list.map(function (t, i) { return (i + 1) + '. ' + t.title; }).join('\n'); var pick = prompt('넣을 서식 번호를 입력하세요.\n\n' + menu, String(def + 1)); if (pick === null) return; var t = list[parseInt(pick, 10) - 1]; if (!t) { alert('번호를 다시 확인해 주세요.'); return; } var html = await fetch('/manage/template/' + t.id, { credentials: 'same-origin' }).then(function (r) { return r.text(); }); var m = html.match(/\bpost:\s*(\{.*\}),?\s*\n/); if (!m) { alert('서식 내용을 읽지 못했습니다.'); return; } ed.focus(); ed.insertContent(JSON.parse(m[1]).content); } catch (e) { alert('서식을 넣지 못했습니다: ' + e.message); } })();
```

**쓰는 법**

1. 글쓰기 화면을 **기본 모드**로 두고, 서식을 넣을 자리에 커서를 둡니다.
2. 북마크바의 `서식 넣기` 를 누르고, 뜨는 목록에서 번호를 입력합니다.

> [참고] "티스토리 글쓰기 화면에서 눌러 주세요"가 뜨면 관리 화면(`/manage/`)의 글쓰기 페이지가 아닌 것이고, "기본모드로 바꾼 뒤 다시 눌러 주세요"가 뜨면 HTML/마크다운 모드인 것입니다. 북마클릿은 내 블로그 관리 화면에서 내 서식만 읽고, 어디에도 보내지 않습니다.
