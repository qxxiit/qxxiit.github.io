// Labels for secondary editor panels. The UI layer handles language changes,
// including toggling back to Korean without rebuilding an open form.
Object.assign(window.editorTranslations ||= {}, {
 // Pages
 '추천 학습 순서':'Reading order','＋ 묶음 추가':'＋ Add group','자동으로 복원':'Use automatic order',
 '묶음 제목':'Group title','묶음 삭제':'Remove group','되돌리기':'Undo','학습 묶음 순서':'Reading groups',
 '묶음에 담을 글':'Posts in this group','묶음 안의 글 순서':'Post order within group',
 '비워 두면 첫 글의 제목을 사용합니다.':'Leave blank to use the first post title.',
 '글을 추가하면 이 묶음이 사이트에 표시됩니다.':'Add a post to show this group on the site.',
 'Notes 글 목록을 켜야 학습 순서가 사이트에 표시됩니다.':'Enable the Notes list to display reading groups.',
 '페이지 · 추천 학습 순서 항목을 확인하세요.':'Check the reading groups on Notes.',
 '편집 항목':'Page settings','페이지 내용':'Content','링크 카드':'Link cards','글 목록':'Posts',
 '페이지 제목':'Page title','소개 문장':'Introduction','제목 아래에 표시할 문장':'Text below the title',
 '표시 이름':'Display name','홈의 이름 옆 문구':'Byline on the home page','CV 소속':'CV affiliation',
 '＋ 그림 업로드':'＋ Upload art','그림 제목 수정':'Rename artwork',
 '오른쪽 그림을 눌러 제목과 이미지를 바꿀 수 있어요. 소개와 다른 작품은 작품 관리에서 수정하세요.':'Click an image on the right to rename or replace it. Edit the introduction and other work in Studio.',
 '본문':'Body','본문 서식':'Body formatting','굵게':'Bold','기울임':'Italic',
 '목록':'List','본문 링크 주소':'Link URL',
 '삽입':'Insert','여기에 본문을 입력하세요. 빈 줄로 문단을 나눌 수 있어요.':'Write here. Leave a blank line between paragraphs.',
 '글자를 선택한 뒤 위 서식 버튼을 누르세요. 오른쪽에서 결과를 확인할 수 있어요.':'Select text and use the formatting buttons above. Preview the result on the right.',
 '＋ 추가':'＋ Add','카드 선택':'Select a card','삭제 취소':'Undo delete','↑ 위로':'↑ Up','↓ 아래로':'↓ Down',
 '제목':'Title','프로젝트 또는 데모 제목':'Project or demo title','설명':'Description','과목, 연도 등':'Course, year, etc.',
 '표지':'Cover','없음':'None','이 페이지에 글 목록 표시':'Show posts on this page',
 '목록에서 글을 제외해도 공개 상태는 유지돼요. 사이트 전체 검색과 RSS에도 계속 포함됩니다.':'Excluded posts stay public and remain in search and RSS.',
 '목록 제목':'List title','선택 사항':'Optional','자동으로 모을 주제·분류':'Include by topic or category',
 '공개 글 검색':'Search public posts','공개 글 제목, 과목, 주제 검색':'Search public titles, courses and topics',
 '순서와 제외 초기화':'Reset order and exclusions',
 '문구를 누르면 Playground 제목과 설명을 바꿀 수 있어요. 제목은 홈의 최근 글에도 표시됩니다. 원문은 그대로 유지돼요.':'Click Caption to edit the Playground title and description. The title also appears in recent posts on Home. The original post stays unchanged.',
 'Playground 문구 편집':'Edit Playground caption','원문 사용':'Use original','완료':'Done',
 'Playground 제목':'Playground title','Playground 설명':'Playground description',
 '비워 둔 칸에는 공개 글의 원래 문구가 표시됩니다. 원문은 그대로 유지돼요.':'Blank fields use the published text. The original post stays unchanged.',
 '페이지에 표시할 글 선택':'Choose posts for this page','페이지 미리보기':'Page preview',
 '모든 공개 글':'All public posts','자동 추가 안 함':'Manual only',
 '주제를 비우면 모든 공개 글이 표시돼요. 고정한 글은 맨 위에 표시됩니다.':'Leave the topic blank to show all public posts. Pinned posts appear first.',
 '주제를 비우면 직접 고른 글만 표시돼요. 고정한 글은 맨 위에 표시됩니다.':'Leave the topic blank to show only handpicked posts. Pinned posts appear first.',
 '본문은 20,000자까지 입력할 수 있어요.':'The body can contain up to 20,000 characters.',
 'https://로 시작하는 링크를 입력하세요.':'Enter a link starting with https://.',
 '추가를 눌러 프로젝트나 데모 링크를 등록하세요.':'Click Add to link a project or demo.',
 '설명 입력':'Enter a description','초기화 확인':'Confirm reset','제외됨':'Excluded','자동':'Automatic','다른 공개 글':'Other public post',
 '문구':'Caption','위로':'Move up','아래로':'Move down','고정 해제':'Unpin','빼기':'Remove','복원':'Restore','고정':'Pin','추가':'Add','제외':'Exclude',
 '일치하는 공개 글이 없어요.':'No matching public posts.','아직 공개한 글이 없어요.':'No public posts yet.',
 '한 번 더 누르면 고정과 제외를 모두 취소합니다.':'Click again to clear all pins and exclusions.',
 '페이지 제목을 입력하세요.':'Enter a page title.','카드 제목을 입력하세요.':'Enter a card title.',
 'https://로 시작하는 카드 링크를 입력하세요.':'Enter a card link starting with https://.',

 // Home and CV
 '편집할 페이지':'Choose a page','변경 취소':'Revert',
 '홈 큰 제목':'Home headline','첫 문장':'Opening line','비우면 첫 문장을 숨겨요':'Leave blank to hide this line',
 '소개':'Bio','대표 그림':'Featured artwork','최근 글 수':'Recent posts','고정할 공개 글':'Pin a public post',
 '홈에 발행 기록 표시':'Show publishing history on Home','프로필 링크':'Profile links',
 'Home과 About에서 함께 사용합니다. GitHub는 CV 상단, YouTube와 그림 계정은 Studio에도 표시돼요. 비우면 해당 링크를 숨깁니다.':'Links appear on Home and About. GitHub also appears on your CV, and YouTube and art links on Studio. Leave a field blank to hide the link.',
 'Art · 그림 계정':'Art profile','홈 섹션 제목과 표시 설정':'Home sections and visibility','최근 글 제목':'Recent posts heading',
 'Research 프로젝트 표시':'Show research projects','프로젝트 제목':'Projects heading','표시 개수':'Number to show',
 'Studio 작품 표시':'Show Studio works','작품 제목':'Work title','발행 기록 제목':'Publishing history heading',
 'CV 공개 이메일 (선택)':'Public CV email (optional)','비워 두면 표시하지 않아요':'Leave blank to hide',
 '발행하면 CV 상단에 주소가 공개되고 Git 기록에 남습니다.':'Publishing makes this address public on your CV and saves it in Git history.',
 'Studio에서 대표 그림 편집':'Edit featured artwork in Studio','변경 사항 발행':'Publish changes',
 'CV의 Markdown 형식을 확인하세요.':'Check the Markdown in your CV.','변경 취소 확인':'Confirm revert',
 '편집 중 · 자동 저장 대기':'Editing · Autosave pending','이 Mac에 자동 저장 중…':'Autosaving on this Mac…',
 '이 Mac에 자동 저장했어요. 공개 사이트는 그대로입니다.':'Autosaved on this Mac. The public site is unchanged.',
 '고정하지 않음':'No pinned post','열려 있는 창을 닫은 뒤 페이지 편집을 다시 열어 주세요.':'Close the open dialog and reopen Edit Pages.',
 '이 Mac에 보관한 초안입니다.':'This draft is saved on this Mac.',
 '창을 열거나 직접 저장한 이후의 변경을 자동 저장분까지 되돌립니다. 한 번 더 누르세요.':'Click again to undo all changes since opening or saving manually, including autosaves.',
 '변경 사항을 되돌리는 중…':'Reverting changes…','페이지와 작품을 되돌렸어요.':'Pages and works reverted.',
 '다른 창에서도 같은 항목을 수정했어요. 입력한 내용을 복사한 뒤 다시 읽기를 누르세요.':'The same setting changed in another window. Copy your edits before choosing Reload.',
 '다른 창의 변경을 반영했어요. 내용을 확인한 뒤 다시 발행하세요.':'Changes from another window are included. Review them before publishing again.',
 '다시 읽기 확인':'Confirm reload','최신 설정을 다시 읽었어요.':'Loaded the latest settings.',
 '한 번 더 누르면 이 창의 미저장 변경을 버리고 최신 설정을 다시 읽습니다.':'Click again to discard unsaved changes in this window and load the latest settings.',
 '이 Mac에 저장했어요. 공개 사이트는 그대로입니다.':'Saved on this Mac. The public site is unchanged.',
 '빈 항목을 채워 주세요.':'Fill in the empty field.',
 'CV에 공개할 이메일 주소를 확인하거나 비워 두세요.':'Check the public CV email or leave it blank.',
 'https://로 시작하는 프로필 링크를 입력하거나 비워 두세요.':'Enter a profile URL starting with https:// or leave it blank.',
 '최신 글과 설정을 확인하고 발행하는 중…':'Checking the latest posts and settings before publishing…',
 'Mac에 저장하는 중…':'Saving on this Mac…',
 'GitHub에 반영했어요. 사이트 갱신까지 잠시 걸립니다.':'Published to GitHub. The site may take a moment to update.',
 'Mac에 저장했어요. 공개 사이트는 그대로입니다.':'Saved on this Mac. The public site is unchanged.',

 // Studio
 'Studio 편집':'Edit Studio','Studio 소개 · MuseScore 프로필':'Studio intro · MuseScore profile',
 'MuseScore 프로필 주소':'MuseScore profile URL','작품 종류':'Type of work','악보':'Scores','피아노 커버':'Covers','그림':'Art',
 '섹션 제목':'Section heading','기본값':'Default','곡명 또는 아티스트 검색':'Search by song or artist','작품 검색':'Search works',
 '＋ 악보':'＋ Score','＋ 피아노 커버':'＋ Cover','Studio 작품 목록':'Studio works','작품 상세':'Work details',
 '표시할 작품이 없어요.':'No works to show.','한 칸 위로 이동':'Move up one place','한 칸 아래로 이동':'Move down one place',
 '작품 미리보기':'Work preview','제목 수정':'Edit title','사진 선택':'Choose image','사진 빼기':'Remove image',
 '홈 대표 그림으로':'Feature on Home','끌어놓기 또는 ⌘V':'Drop or ⌘V','아티스트':'Artist','아티스트 또는 작곡가':'Artist or composer',
 '편곡':'Arrangement','밴드':'Band','피아노':'Piano','키보드':'Keyboard','재생 시간':'Duration','악보 링크':'Score URL',
 '연주 영상 연결':'Link a performance','영상 주소':'Video URL','작업 중으로 표시':'Mark as work in progress',
 '연주 영상 링크':'Performance URL','작품 링크':'Artwork URL','작업 중':'In progress','표지로 쓸 수 있는 그림이 없어요':'No artwork available for the cover',
 '작업 중 · 홈 표지에서 제외':'Work in progress · Exclude from Home cover',
 '작업 중인 그림은 Studio에만 표시돼요.':'Artwork in progress appears only in Studio.',
 '그림 편집':'Edit artwork','홈 대표 그림을 바꿨어요.':'Featured artwork updated.','홈 대표':'Featured',
 '일치하는 작품이 없어요.':'No matching works.','첫 작품을 추가해 보세요.':'Add your first work.',
 '링크 추가':'Add link','그림 제목 검색':'Search by title','이미지 바꾸기':'Replace image','이미지 선택':'Choose image',
 '작품 링크 (선택)':'Artwork URL (optional)','✓ 홈 대표 그림':'✓ Featured on Home','홈에 처음 표시될 그림':'The first artwork shown on Home',
 '먼저 사진을 선택하세요.':'Choose an image first.','검색어를 바꿔 보세요.':'Try a different search.',
 '그림 업로드를 누르거나 여기에 이미지를 놓으세요.':'Click Upload art or drop an image here.',
 '왼쪽에서 ＋ 악보 버튼을 눌러 추가하세요.':'Click ＋ Score on the left to add one.',
 '왼쪽에서 ＋ 피아노 커버 버튼을 눌러 추가하세요.':'Click ＋ Cover on the left to add one.',
 '악보 제목':'Score title','피아노 커버 제목':'Cover title','그림 제목':'Artwork title',
 '연결하지 않음':'No linked video','영상 주소 직접 입력':'Enter a video URL',
 '공개할 악보 링크를 넣으세요. 연주 영상은 기존 커버를 선택하거나 직접 연결할 수 있어요.':'Enter the public score URL. Choose an existing cover or link a performance directly.',
 '새 그림은 왼쪽 목록에 끌어다 놓으세요. 이곳에 놓으면 선택한 이미지를 교체합니다. 링크를 비우면 발행한 이미지가 열려요.':'Drop new artwork on the list at left. Drop here to replace the selected image. Leave the URL blank to link to the published image.',
 '영상 주소를 넣고 썸네일을 선택하세요. 재생 시간은 3:45 또는 1:23:45처럼 입력하세요.':'Enter a video URL and choose a thumbnail. Use 3:45 or 1:23:45 for the duration.',
 '악보 섹션 제목':'Scores heading','피아노 커버 섹션 제목':'Covers heading','그림 섹션 제목':'Art heading',
 '새 악보의 제목과 링크를 입력하세요.':'Enter a title and link for the new score.',
 '새 피아노 커버의 제목과 링크를 입력하세요.':'Enter a title and link for the new cover.',
 '새 그림의 제목과 링크를 입력하세요.':'Enter a title and link for the new artwork.',
 '사이트에 표시할 순서를 변경했어요.':'Display order updated.',
 '목록에서 뺐어요. 다른 원고와 원본 파일은 그대로입니다.':'Removed from the list. Other drafts and original files are unchanged.',
 '작품이 100개예요. 한 개를 뺀 뒤 복구하세요.':'The list has 100 works. Remove one before restoring.',
 '목록으로 복구했어요.':'Restored to the list.',
 '24MB 이하의 JPEG, PNG, WebP 사진을 선택하세요.':'Choose a JPEG, PNG or WebP image up to 24 MB.',
 '사진을 읽을 수 없어요. 다른 파일을 선택하세요.':'Unable to read this image. Choose another file.',
 '썸네일을 만들지 못했어요.':'Unable to create a thumbnail.','사진이 너무 커요. 작은 사진을 선택하세요.':'Choose a smaller image.',
 '그림은 100개까지 등록할 수 있어요.':'You can add up to 100 artworks.','사진을 줄이고 있어요…':'Resizing the image…',
 'Studio 썸네일 용량 한도에 도달했어요. 작은 사진을 선택하세요.':'Studio thumbnail storage is full. Choose a smaller image.',
 '그림을 추가했어요. 제목을 입력한 뒤 변경 사항을 발행하세요.':'Artwork added. Enter a title, then publish your changes.',
 '이미지는 한 장씩 선택하세요.':'Select one image at a time.',
 'MuseScore 프로필 주소를 https://로 입력하세요.':'Enter a MuseScore profile URL starting with https://.',
 '이미지를 선택하거나 작품 링크를 입력하세요.':'Choose an image or enter an artwork URL.',
 '링크를 https://로 입력하세요.':'Enter a URL starting with https://.','연주 영상 주소를 확인하세요.':'Check the performance URL.',
 '재생 시간을 3:45 또는 1:23:45처럼 입력하세요.':'Use a duration such as 3:45 or 1:23:45.',

 // Rich text and font picker
 '중첩된 서식이 너무 많아요. 텍스트만 붙여넣어 주세요.':'Too many nested styles. Paste as plain text.',
 '외부 이미지가 있어요. 이미지 파일을 직접 첨부한 뒤 저장하세요.':'Attach external images as files before saving.',
 '이미지를 직접 첨부하세요.':'Attach the image as a file.','두 번 클릭하여 수정':'Double-click to edit',
 '이 위치에는 넣을 수 없어요.':'Cannot insert here.',
 '같은 문단 안에서 링크를 걸 글자만 선택하세요.':'Select the link text within a single paragraph.',
 '수식으로 바꿀 한 줄의 텍스트만 선택하세요.':'Select one line to convert to an equation.',
 '수식으로 바꿀 텍스트를 2,048자 이내로 선택하세요.':'Select up to 2,048 characters to convert to an equation.',
 '데모':'Demo','그래프':'Chart','수식':'Equation','수정':'Edit','링크 해제':'Remove link',
 '표 편집':'Edit table','＋ 행':'＋ Row','＋ 열':'＋ Column','행 삭제':'Delete row','열 삭제':'Delete column',
 '머리글 전환':'Toggle header','표 삭제':'Delete table','그래프 만들기':'Create chart',
 '머리글과 데이터가 있는 2~9열 표를 선택하세요.':'Select a table with a header, data and 2–9 columns.',
 '첫 행은 계열 이름, 첫 열은 가로축, 나머지 칸은 숫자로 채워 주세요.':'Use series names in the first row, x values in the first column and numbers in other cells.',
 '병합된 셀이 있는 표는 셀 내용을 직접 수정해 주세요.':'Edit cell contents directly in tables with merged cells.',
 '한 표에 200행까지 넣을 수 있어요.':'Tables support up to 200 rows.','한 표에 32열까지 넣을 수 있어요.':'Tables support up to 32 columns.',
 '붙여넣기 분량이 너무 커요. 나눠서 붙여넣으세요.':'Too much to paste at once. Paste in smaller sections.',
 '병합된 셀이 있는 표는 한 칸씩 편집해 주세요.':'Edit one cell at a time in tables with merged cells.',
 '한 표에 200행까지 붙여넣을 수 있어요.':'Paste up to 200 rows per table.',
 '한 표에는 최대 200행, 32열을 붙여넣을 수 있어요.':'Paste up to 200 rows and 32 columns per table.',
 '텍스트를 붙여넣었어요. 외부 사진은 이미지 파일로 따로 추가하세요.':'Text pasted. Add external images as separate files.',
 '이 형식은 붙여넣을 수 없어요. 텍스트만 붙여넣어 주세요.':'Unsupported format. Paste as plain text.',
 '바꿀 내용을 확인하세요.':'Check the text to replace.','글자와 문단 서식':'Text and paragraph formatting',
 '애플 고딕':'Apple SD Gothic Neo','애플 명조':'AppleMyungjo','맑은 고딕':'Malgun Gothic','본고딕':'Noto Sans KR',
 '본명조':'Noto Serif KR','나눔고딕':'Nanum Gothic','나눔명조':'Nanum Myeongjo','고딕':'Sans serif','명조':'Serif',
 '고정폭':'Monospace','기본 글꼴':'Default font','실행 취소  ⌘Z':'Undo  ⌘Z','다시 실행  ⇧⌘Z':'Redo  ⇧⌘Z','실행 취소':'Undo','다시 실행':'Redo',
 '문단 스타일':'Paragraph style','코드':'Code','글꼴':'Font','글꼴 선택':'Choose font','글꼴 이름 검색':'Search fonts',
 '일치하는 글꼴이 없어요.':'No matching fonts.','↑↓ 이동　↵ 적용　esc 닫기':'↑↓ Move　↵ Apply　esc Close',
 '미설치 · 대체 글꼴로 미리보기':'Not installed · Preview uses a fallback font','미설치':'Missing',
 '글자 크기 (px)':'Font size (px)','밑줄  ⌘U':'Underline  ⌘U','취소선  ⇧⌘X':'Strikethrough  ⇧⌘X','밑줄':'Underline',
 '취소선':'Strikethrough','위 첨자':'Superscript','아래 첨자':'Subscript','글자색':'Text color','형광펜':'Highlight',
 '서식 지우기':'Clear formatting','왼쪽 정렬':'Align left','가운데 정렬':'Center','오른쪽 정렬':'Align right','양쪽 정렬':'Justify',
 '번호 목록':'Numbered list','내어쓰기':'Decrease indent','들여쓰기':'Increase indent','줄 간격':'Spacing',
 '사진 삽입':'Insert image','링크 삽입':'Insert link','링크 삽입  ⌘K':'Insert link  ⌘K','표 삽입':'Insert table',
 '수식 삽입':'Insert equation','수식 삽입  ⇧⌘M · 선택한 텍스트도 수식으로 변환':'Insert equation  ⇧⌘M · Also converts selected text',
 '그래프 삽입':'Insert chart','데모 삽입':'Insert demo','코드 삽입':'Insert code','코드 삽입  ⇧⌘C':'Insert code  ⇧⌘C','구분선 삽입':'Insert divider',

 // Equation, table and chart dialogs
 '인터랙티브 데모':'Interactive demo','수식으로 변환':'Convert to equation','적용':'Apply',
 '직접 입력':'Type','식':'Expression','분수':'Fraction','분자':'Numerator','분모':'Denominator','거듭제곱':'Power',
 '밑':'Base','지수':'Exponent','기호':'Symbol','첨자':'Index','제곱근':'Square root','루트 안의 식':'Radicand',
 '합':'Sum','시작':'Start','끝':'End','항':'Term','적분':'Integral','하한':'Lower limit','상한':'Upper limit',
 '함수':'Function','변수':'Variable','극한':'Limit','극한값':'Approaches','행렬':'Matrix','LaTeX 식':'LaTeX expression',
 '수식은 최대 32개 요소로 만들 수 있어요.':'Use up to 32 parts per equation.','비어 있는 수식 칸을 채워 주세요.':'Complete the empty equation fields.',
 '문장 안에':'Inline','수식 위치':'Equation placement','수식 미리보기':'Equation preview',
 '아래에서 원하는 모양을 고르거나 식을 입력하세요.':'Choose a template below or type an expression.',
 '수식은 4,096자까지 지원합니다.':'Equations can contain up to 4,096 characters.',
 '식을 완성하면 미리보기가 나타납니다. 괄호와 입력값을 확인하세요.':'Complete the equation to preview it. Check the parentheses and values.',
 '예) y = 2x + 1':'e.g. y = 2x + 1','예) \\frac{1}{2}':'e.g. \\frac{1}{2}',
 '수식 요소는 32개까지 넣을 수 있어요.':'Use up to 32 equation parts.','비우기':'Clear',
 '줄바꿈은 Enter, 적용은 ⌘Enter. \\frac, \\sqrt, \\sum 뒤에서 Tab을 누르면 괄호가 생겨요. 다시 누르면 다음 칸으로 이동합니다.':'Enter adds a line. ⌘Enter applies the equation. Press Tab after \\frac, \\sqrt or \\sum to add braces. Press it again to move to the next field.',
 '한 칸에는 2,048자까지 넣을 수 있어요.':'Each cell can contain up to 2,048 characters.',
 '값':'Value','이름':'Name','데이터 행':'Data rows','행':'Rows','계열':'Series','열':'Columns',
 '내용 비우기':'Clear cells','모두 지우기':'Clear all','첫 줄을 제목으로':'Use first row as header',
 '빈 표를 넣고 본문에서 내용을 쓰거나, 여기에 스프레드시트 데이터를 붙여넣으세요.':'Insert a blank table to fill in later, or paste spreadsheet data here.',
 '원그래프에는 계열을 한 개만 사용하세요.':'Use a single series for a pie chart.','데이터를 입력하세요.':'Enter data.',
 '산점도는 첫 열에 가로축 숫자를 입력하세요.':'Use numeric x values in the first column of a scatter plot.',
 '원그래프 값은 0 이상이어야 하며 합계가 0보다 커야 해요.':'Pie values must be nonnegative and total more than zero.',
 '그래프 이름이나 숫자의 범위를 확인하세요.':'Check the chart labels and numeric range.',
 '꺾은선':'Line','막대':'Bar','원형':'Pie','산점도':'Scatter','그래프 제목 (선택)':'Chart title (optional)',
 '데이터를 채우면 그래프가 나타납니다.':'Enter data to preview the chart.','종류':'Type',
 '첫 행은 계열 이름, 첫 열은 가로축이에요. 표를 복사해 첫 칸에 붙여넣을 수도 있어요.':'Put series names in the first row and x values in the first column. You can paste a table into the first cell.',

 // Interactive demos. The sample values and reader preview are author content.
 '함수식과 슬라이더':'Function and sliders','객관식 퀴즈':'Multiple-choice quiz','단계별 설명':'Step-by-step explanation',
 '여러 함수 비교 실험':'Compare functions','곡선 이름':'Curve name','＋ 곡선 추가':'＋ Add curve',
 '함수와 접선':'Function and tangent','파동 합성':'Wave superposition','시그모이드와 미분':'Sigmoid and derivative',
 '최대 네 곡선이 슬라이더를 공유해요. x를 움직이면 각 함수값과 두 곡선일 때의 차이를 볼 수 있어요.':'Up to four curves share sliders. Move x to compare the values. With two curves, you also see their difference.',
 '곡선은 2개에서 4개까지 입력하세요.':'Add two to four curves.',
 '각 곡선 이름을 60자 이내로 입력하세요.':'Give each curve a name of up to 60 characters.',
 '곡선마다 다른 이름을 입력하세요.':'Give each curve a different name.',
 '슬라이더 설명은 60자 이내로 입력하세요.':'Use up to 60 characters for each slider label.',
 '기본 함수 변형':'Function transformations','확산 모델의 예측':'Diffusion model prediction','가치 반복과 주사위':'Value iteration and dice',
 '데모 아래에 표시할 설명 (선택)':'Caption below the demo (optional)','독자 화면':'Reader preview','데모 종류':'Demo type',
 '질문':'Question','정답을 고르면 나타나는 해설':'Explanation shown after a correct answer','＋ 보기 추가':'＋ Add choice',
 '정답 왼쪽에 표시해 주세요. 보기는 최대 8개예요.':'Mark the correct answer on the left. Add up to eight choices.',
 '해설 (선택)':'Explanation (optional)','보기를 눌러 오답 안내와 정답 해설을 확인해 보세요.':'Try the choices to check the feedback and explanation.',
 '단계 제목':'Step title','이 단계에서 보여 줄 설명':'What to show in this step','＋ 단계 추가':'＋ Add step',
 '독자가 한 단계씩 넘기며 읽을 수 있어요. 최대 20단계까지 추가할 수 있어요.':'Readers advance one step at a time. Add up to 20 steps.',
 '시그모이드':'Sigmoid','파동':'Wave','가우스':'Gaussian','예) a*x^2+b*x+c':'e.g. a*x^2+b*x+c',
 '최소':'Min','최대':'Max','간격':'Step','시작값':'Initial','함수식  y =':'Function  y =',
 'x와 a, b, c를 조합하면 슬라이더가 생겨요. 곱셈은 2*x, 제곱은 x^2로 써 주세요.':'Use a, b or c with x to add sliders. Write 2*x for multiplication and x^2 for powers.',
 'x 최솟값':'Min x','x 최댓값':'Max x','쓸 수 있는 함수와 상수':'Available functions and constants',
 'a, b, c 슬라이더로 시작값을 정하세요. x를 움직이면 그 지점의 함수값이 보여요.':'Set starting values with the a, b and c sliders. Move x to see the function value.',
 '사인 함수':'Sine','이차함수':'Quadratic','일차함수':'Linear','가우스 함수':'Gaussian',
 '슬라이더로 그래프의 시작 모양을 정하세요.':'Use the sliders to set the initial graph.',
 '할인율 γ를 바꾸고 단계별 결과를 확인하세요. 지금 보이는 할인율로 시작해요.':'Adjust γ to check each step. The demo starts with the displayed discount factor.',
 '예측을 선택하면 두 점의 확률과 모델의 예측값을 볼 수 있어요.':'Make a prediction to see both probabilities and the model prediction.',
 '내용을 채우면 여기서 시험해 볼 수 있어요.':'Complete the fields to try the demo here.',
 '이 Mac에만 저장해요. 불러온 뒤 수정해도 원본은 유지돼요.':'Stored on this Mac only. Editing a loaded demo leaves the saved copy intact.',
 '저장한 데모 선택':'Select a saved demo','선택한 데모를 불러오거나 삭제할 수 있어요.':'Load or delete the selected demo.',
 '저장한 데모':'Saved demos','새 이름 (최대 50자)':'New name (up to 50 characters)','내 데모 이름':'Demo name',
 '불러오기':'Load','불러왔어요. 현재 글에는 삽입 또는 적용을 눌러야 반영돼요.':'Loaded. Click Insert or Apply to update the current post.',
 '불러오기 취소':'Undo load','불러오기 전으로 돌아왔어요.':'Restored the previous demo.','삭제 확인':'Confirm delete',
 '목록에서 삭제했어요.':'Removed from the list.','새로 저장':'Save as new','데모 이름을 입력하세요.':'Enter a demo name.',
 '이 Mac에 저장했어요.':'Saved on this Mac.','저장한 데모 없음':'No saved demos','내 데모 · 불러오기 및 저장':'My demos · Load and save',
 '함수식을 입력하세요.':'Enter a function.','함수식은 256자까지 쓸 수 있어요.':'Use up to 256 characters for the function.',
 '숫자, 변수, 함수와 사칙연산, 거듭제곱(^), 괄호만 사용하세요.':'Use only numbers, variables, functions, arithmetic operators, powers (^) and parentheses.',
 '함수식이 너무 복잡해요. 기호와 항의 수를 줄여 주세요.':'Simplify the expression by using fewer symbols and terms.',
 '함수 이름과 연산 순서를 확인하세요. 변수는 x, a, b, c를 쓸 수 있어요.':'Check the functions and order of operations. Valid variables are x, a, b and c.',
 '괄호와 연산자를 확인하세요. 곱셈은 2*x처럼 *를 넣어 주세요.':'Check parentheses and operators. Use * for multiplication, as in 2*x.',
 '데모 종류를 확인하세요.':'Check the demo type.','데모 설명은 500자까지 쓸 수 있어요.':'Use up to 500 characters for the caption.',
 '퀴즈 항목을 확인하세요.':'Check the quiz fields.','질문을 2,000자 이내로 입력하세요.':'Enter a question up to 2,000 characters long.',
 '보기를 2개에서 8개까지 입력하세요.':'Enter 2–8 choices.','각 보기의 내용을 500자 이내로 입력하세요.':'Use up to 500 characters per choice.',
 '정답으로 쓸 보기를 선택하세요.':'Choose the correct answer.','해설은 4,000자까지 쓸 수 있어요.':'Use up to 4,000 characters for the explanation.',
 '단계를 1개에서 20개까지 입력하세요.':'Enter 1–20 steps.','함수 그래프 항목을 확인하세요.':'Check the graph fields.',
 'x 범위를 −1,000,000에서 1,000,000 사이로 입력하고 최댓값을 최솟값보다 크게 설정하세요.':'Choose an increasing x range between −1,000,000 and 1,000,000.',
 '슬라이더는 3개까지 쓸 수 있어요.':'Add up to three sliders.',
 '슬라이더 이름은 a, b, c를 한 번씩만 쓸 수 있어요.':'Use a, b and c at most once each as slider names.',

 // Code, links and images
 '코드를 입력하거나 붙여넣으세요.':'Type or paste code.','Tab으로 네 칸 들여씁니다.':'Tab indents by four spaces.','코드를 입력하세요.':'Enter code.',
 '선택한 글자 또는 링크 이름':'Selected text or link label','주소':'URL','표시할 글자':'Display text',
 '웹 주소 또는 이메일 링크를 확인하세요.':'Check the URL or email link.','링크 주소를 확인하세요.':'Check the URL.',
 '계정 정보가 포함되지 않은 주소를 입력하세요.':'Enter a URL without account credentials.',
 '사진을 설명하는 짧은 문구':'Brief description of the image','이미지를 선택하면 여기에 표시됩니다.':'Choose an image to preview it here.',
 '12MB 이하의 PNG, JPEG, GIF, WebP 또는 AVIF 이미지를 선택하세요.':'Choose a PNG, JPEG, GIF, WebP or AVIF image up to 12 MB.',
 '이미지를 읽지 못했습니다.':'Unable to read the image.','파일 선택':'Choose file','너비':'Width','대체 텍스트':'Alt text','이미지를 선택하세요.':'Choose an image.',

 // Migration
 '발행할 글을 골라 글마다 비밀번호를 정하세요. 편집한 글은 Mac에 저장한 최신 원고로 발행합니다.':'Select posts and set a password for each. Edited posts use the latest draft saved on this Mac.',
 '보호글 전체':'All protected posts','비공개글 전체':'All private posts','선택한 비공개글에 내 전용 비밀번호 사용':'Use my password for selected private posts',
 '제목, 날짜, 본문과 이미지를 이 Mac에서 암호화합니다. 글 번호와 파일 크기는 GitHub에서 볼 수 있어요. 이전 버전은 Git 기록에 남아 발행 당시 비밀번호로 열 수 있습니다.':'Titles, dates, text and images are encrypted on this Mac. GitHub shows post IDs and file sizes. Previous versions remain in Git history and can be opened with the passwords used when they were published.',
 '앱은 비밀번호를 저장하지 않아요. 입력한 비밀번호를 따로 보관하세요.':'This app does not store passwords. Keep a separate copy.',
 '다시 선택':'Back to selection','선택 확인':'Review selection','비밀번호':'Password','한 번 더':'Repeat password',
 '내 전용 한 번 더':'Repeat my private password',
 '발행할 글 선택':'Select posts to publish','12자 이상의 비밀번호를 권장해요.':'We recommend at least 12 characters.',
 '먼저 GitHub에 연결하세요. 연결 시 입력란은 초기화됩니다.':'Connect GitHub first. Connecting will clear the fields.',
 '이전할 잠긴 글이 남아 있지 않아요.':'No locked posts left to migrate.',
 '12자 미만의 비밀번호가 있어요. 긴 비밀번호를 권장해요.':'Some passwords are under 12 characters. Consider using longer passwords.',
 '선택한 원고를 확인하고 있어요…':'Checking selected drafts…','글별 비밀번호':'Individual password','편집한 초안':'Edited draft'
})

// Match complete UI messages. Never run a global replacement inside names,
// titles, examples or other author-supplied portions of a message.
window.secondaryText = text => {
 const labels = window.editorTranslations
 const label = key => Object.hasOwn(labels,key) ? labels[key] : key
 const postCount = n => n+(n==='1'?' post':' posts')
 let match
 if((match=text.match(/^(악보|그림|피아노 커버) (\d+)( \/ \d+)?$/)))return label(match[1])+' '+match[2]+(match[3]||'')
 if((match=text.match(/^(악보|그림|피아노 커버) (\d+)번의 (.+)$/)))return label(match[1])+' '+match[2]+' · '+label(match[3])
 if((match=text.match(/^모든 페이지의 저장된 변경 사항과 작품을 함께 발행합니다\. 악보 (\d+)개 · 피아노 커버 (\d+)개 · 그림 (\d+)개\. 내용을 확인하세요\.$/)))
  return 'Publish saved changes to all pages and works? Scores '+match[1]+' · Covers '+match[2]+' · Art '+match[3]
 if((match=text.match(/^표시할 개수를 (\d+)~12 사이의 정수로 입력하세요\.$/)))return 'Enter a whole number from '+match[1]+' to 12.'
 if((match=text.match(/^자동 저장 보류 · (.+)$/)))return 'Autosave paused · '+label(match[1])
 if((match=text.match(/^표시 (\d+)편 · 고정 (\d+)편$/)))return match[1]+' shown · '+match[2]+' pinned'
 if((match=text.match(/^(카드|고정|계열|제목|보기) (\d+)$/)))return ({카드:'Card',고정:'Pinned',계열:'Series',제목:'Heading',보기:'Choice'})[match[1]]+' '+match[2]
 if((match=text.match(/^(그림 제목 수정|제목 수정|대표 그림 편집|카드 수정|고정) · (.+)$/)))return ({'그림 제목 수정':'Rename artwork','제목 수정':'Edit title','대표 그림 편집':'Edit featured artwork','카드 수정':'Edit card','고정':'Pinned'})[match[1]]+' · '+match[2]
 if(text==='·  연주 영상 연결됨')return '·  Performance linked'
 if((match=text.match(/^(.+) 삭제됨$/)))return 'Removed '+match[1]
 if((match=text.match(/^(.+) 문구 수정$/)))return 'Edit caption · '+match[1]
 if((match=text.match(/^(.+) · (위로|아래로|고정 해제|빼기|복원|고정|추가|제외)$/)))return match[1]+' · '+label(match[2])
 if((match=text.match(/^글꼴 · (.+?)(  ⌥⌘T)?$/)))return 'Font · '+label(match[1])+(match[2]||'')
 if((match=text.match(/^(.+) · 이 Mac에 없어 대체 글꼴로 표시합니다\.$/)))return match[1]+' · Not installed on this Mac. Preview uses a fallback font.'
 if((match=text.match(/^(직접 입력|분수|거듭제곱|아래 첨자|제곱근|합|적분|극한|행렬|LaTeX) 지우기$/)))return 'Remove '+label(match[1]).toLowerCase()
 if((match=text.match(/^붙여넣은 범위가 너무 커요\. 최대 (\d+)행, (\d+)열까지 가능합니다\.$/)))return 'Paste up to '+match[1]+' rows and '+match[2]+' columns here.'
 if((match=text.match(/^(\d+)행 (\d+)열(에 숫자를 입력하세요\.)?$/)))return (match[3]?'Enter a number in row ':'Row ')+match[1]+', column '+match[2]+(match[3]?'.':'')
 if((match=text.match(/^(행|열|데이터 행|계열) (줄이기|늘리기|개수)$/)))return ({줄이기:'Decrease ',늘리기:'Increase ',개수:'Number of '})[match[2]]+label(match[1]).toLowerCase()
 if((match=text.match(/^(\d+)번을 정답으로 선택$/)))return 'Mark choice '+match[1]+' as correct'
 if((match=text.match(/^(\d+)번 곡선 삭제$/)))return 'Remove curve '+match[1]
 if((match=text.match(/^([abc]) 슬라이더 설명 \(선택\)$/)))return match[1]+' slider label (optional)'
 if((match=text.match(/^보기 (\d+) 삭제$/)))return 'Delete choice '+match[1]
 if((match=text.match(/^(\d+)단계(?: (제목|설명|위로|아래로|삭제))?$/)))return 'Step '+match[1]+(match[2]?' · '+label(match[2]):'')
 if((match=text.match(/^([abc]) (최소|최대|간격|시작값)$/)))return match[1]+' · '+label(match[2])
 if((match=text.match(/^‘(.+)’을 이 Mac의 데모 목록에서 지울까요\? 이미 글에 넣은 데모는 유지돼요\.$/)))return 'Delete “'+match[1]+'” from this Mac? Demos already in posts will be kept.'
 if((match=text.match(/^데모 설정을 확인하세요\. (.+)$/)))return 'Check the demo settings. '+label(match[1])
 if((match=text.match(/^함수식에서 (.) 기호의 위치를 확인하세요\.$/)))return 'Check the position of '+match[1]+' in the expression.'
 if((match=text.match(/^(\d+)단계의 제목\(200자 이내\)과 본문\(4,000자 이내\)을 입력하세요\.$/)))return 'Step '+match[1]+' needs a title (up to 200 characters) and text (up to 4,000).'
 if((match=text.match(/^([abc])의 범위와 시작값을 확인하세요\. 시작값은 최솟값과 최댓값 사이에 있어야 해요\.$/)))return 'Check the range for '+match[1]+'. Its initial value must be within that range.'
 if((match=text.match(/^([abc])의 간격을 양수로 정하고, 전체 범위를 1~10,000칸으로 나누세요\.$/)))return 'Choose a positive step for '+match[1]+' that divides the range into 1–10,000 intervals.'
 if((match=text.match(/^([abc])의 시작값을 최솟값부터 지정한 간격에 맞춰 입력하세요\.$/)))return 'Align the initial value of '+match[1]+' with the steps from the minimum.'
 if((match=text.match(/^함수식에 ([abc])을 넣거나 해당 슬라이더를 빼세요\.$/)))return 'Include '+match[1]+' in the expression or remove its slider.'
 if((match=text.match(/^([abc]) 슬라이더의 범위와 시작값을 설정하세요\.$/)))return 'Set the range and initial value of the '+match[1]+' slider.'
 if((match=text.match(/^(\d+)편 (잠그고 발행|확인)$/)))return (match[2]==='확인'?'Review ':'Lock and publish ')+postCount(match[1])
 if((match=text.match(/^잠긴 글 (\d+)편 중 (\d+)편 발행 · (\d+)편 남음$/)))return match[2]+' of '+match[1]+' locked posts published · '+match[3]+' left'
 if((match=text.match(/^([ps]\d\d) (비밀번호|한 번 더)$/)))return match[1]+' · '+label(match[2])
 if((match=text.match(/^([ps]\d\d) · 같은 비밀번호를 두 번 입력하세요\.$/)))return match[1]+' · Enter the same password twice.'
 if((match=text.match(/^([ps]\d\d) · (공개|보호|비공개) · (.+)$/)))return [match[1],label(match[2]),...match[3].split(' · ').map(label)].join(' · ')
 if((match=text.match(/^다음 (\d+)편을 발행할까요\?$/)))return 'Publish the following '+postCount(match[1])+'?'
 if((match=text.match(/^(\d+)편을 암호화해 GitHub에 발행했어요\. 사이트 반영까지 잠시 걸려요\.$/)))return 'Encrypted and published '+postCount(match[1])+' to GitHub. The site may take a moment to update.'
 if((match=text.match(/^(.+) 비밀번호를 다시 입력해 주세요\.$/)))return label(match[1])+' Re-enter your passwords.'
 return text
}
