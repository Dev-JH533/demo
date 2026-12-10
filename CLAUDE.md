# CLAUDE.md

이 파일은 이 저장소에서 작업하는 Claude Code(claude.ai/code)에게 주는 안내입니다.

## 개요

순수 HTML/CSS/JavaScript로 만든 할 일 목록 앱입니다. 빌드 과정, 패키지 매니저, 의존성, 테스트가 모두 없습니다. 화면 문구는 한국어입니다(`lang="ko"`).

## 저장소와 작업 방식

- GitHub의 공개 저장소 `Dev-JH533/demo`와 연결되어 있고, 기본 브랜치는 `main`입니다.
- 변경은 `main`에 바로 커밋하지 않습니다. 피쳐 브랜치를 만들고 PR을 올린 뒤 병합합니다. 브랜치 이름은 `feature/`, `fix/`, `refactor/`, `chore/`, `docs/`로 시작합니다.
- 공개 저장소이므로 개인 경로(`C:\Users\...`)나 대화 기록을 커밋하지 않습니다. `.gitignore`가 `.claude/settings.local.json`과 `qa-log.md`를 제외합니다.

## 실행과 검증

- `index.html`을 브라우저에서 바로 열면 됩니다. 빌드, 린트, 설치할 것이 없습니다.
- 동작을 확인할 때는 `.claude/skills/verify/SKILL.md`를 따릅니다. 설치된 Chrome을 headless로 띄우고, `.claude/skills/verify/drive-example.mjs`로 실제 클릭과 입력을 넣어 확인합니다.

## 구조

- `index.html`에는 고정된 마크업만 있습니다. `app.js`는 그 안의 요소 id `todo-form`, `todo-input`, `todo-list`, `remaining`, `copy-btn`, `clear-done-btn`을 찾아서 씁니다.
- `app.js`는 모든 상태를 `{ id, text, done }` 형태 항목의 `todos` 배열 하나에 담습니다. `id`는 `Date.now()` 값입니다.
- 상태는 `localStorage`의 `todos` 키에 저장됩니다. 다른 탭이 저장하면 `storage` 이벤트로 `todos`를 다시 읽고 `render()`합니다.
- 모든 변경은 같은 순서를 따릅니다. `todos`를 바꾸고, `save()`를 부르고, `render()`를 부릅니다. `render()`는 `#todo-list`를 비우고 모든 항목을 처음부터 다시 그리며, 남은 개수와 "완료 항목 지우기" 버튼의 `disabled`도 정합니다.
- 하단 버튼은 "목록 복사"(클립보드에 복사)와 "완료 항목 지우기"입니다.
- `style.css`가 앱의 스타일을 담당합니다. `.done`과 `.delete` 클래스는 `app.js`가 붙입니다. 회색 보조 버튼은 `index.html`에서 `.secondary` 클래스를 씁니다. 비활성 버튼 스타일은 `button:disabled` 한 곳에 있습니다.
- `js-basics.html`은 JavaScript 기본 개념을 한국어로 설명하는 독립 페이지입니다. 앱 파일과 관계가 없습니다.

## 이 폴더의 Claude Code 설정

- `.claude/settings.local.json`에 Stop hook이 등록되어 있습니다. 이 hook은 Claude가 답변을 마칠 때마다 `.claude/hooks/log-qa.js`를 실행해서 마지막 질문과 답변을 `qa-log.md`에 추가합니다. `qa-log.md`는 hook이 만드는 파일이므로 직접 고치지 마세요. 두 파일 모두 git에 올리지 않으므로, 저장소를 새로 받은 곳에서는 이 hook이 동작하지 않습니다.
- `.claude/settings.json`에는 이 프로젝트의 권한 허용 목록이 있습니다.
- `.claude/skills/verify/`는 앱 검증 방법을 담은 프로젝트 skill입니다. 폴더 이름이 기본 명령 `/verify`와 같습니다.
