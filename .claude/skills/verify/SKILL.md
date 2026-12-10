---
name: verify
description: 할 일 앱(index.html)을 headless Chrome으로 띄워 실제로 클릭·입력하며 변경을 검증하는 방법. 앱 실행, 동작 확인, /verify 때 사용.
---

# 할 일 앱 검증 방법

빌드, 서버, 설치할 것이 없습니다. `index.html`을 `file://`로 열면 됩니다.
`chromium-cli`와 Playwright는 없으므로, 설치된 Chrome을 headless로 띄우고 Node(v22 이상, 기본 `WebSocket` 사용)로 DevTools Protocol에 직접 연결합니다. 추가 설치는 필요 없습니다.

## 실행

```powershell
node .claude\skills\verify\drive-example.mjs "C:\Program Files\Google\Chrome\Application\chrome.exe" index.html "<scratchpad>\verify\out"
```

저장소 루트에서 실행합니다. `index.html`은 상대 경로로 줘도 됩니다.

- `drive-example.mjs`는 2026-12-10에 "완료 항목 지우기" 기능을 검증한 시나리오입니다. 새 변경을 검증할 때는 이 파일을 scratchpad로 복사하고 아래쪽 시나리오 부분만 바꿉니다. 위쪽의 `connect()` 헬퍼(click, add, key, state, shot, load)는 그대로 씁니다.
- 매번 `mkdtemp`로 만든 새 Chrome 프로필을 써서 사용자의 실제 브라우저 `localStorage`를 건드리지 않습니다.
- 끝난 뒤 남은 프로세스 정리: 명령줄에 `out\profile-`가 들어간 `chrome.exe`만 종료합니다.

## 꼭 지킬 것

- 클릭과 입력은 `Input.dispatchMouseEvent`, `Input.insertText`, `Input.dispatchKeyEvent`로 넣습니다. `el.click()`이나 `value` 직접 대입은 쓰지 않습니다. 직접 대입으로는 `pointer-events: none` 같은 CSS 효과가 드러나지 않습니다.
- 시작할 때 `localStorage.clear()`를 하고 새로고침합니다.
- 상태는 화면(`#todo-list li`, `#remaining`, 버튼 `disabled`)과 `localStorage`의 `todos`를 함께 읽습니다.
- 스크린샷은 `Page.captureScreenshot`으로 찍고 직접 열어서 확인합니다.
- 클립보드를 확인하려면 `Browser.grantPermissions`에 `clipboardReadWrite`를 줍니다. Windows에서 줄바꿈은 `\r\n`으로 읽힙니다.
- 탭 두 개가 필요하면 `PUT /json/new?<url>`로 새 탭을 열고 `connect()`를 한 번 더 부릅니다.

## 확인해 볼 만한 흐름

- 추가 → 체크 → 완료 항목 지우기 → 새로고침 후 유지
- 비활성 버튼 hover, 클릭 (색이 바뀌지 않고, 눌러도 아무 일도 없어야 함)
- 탭 두 개: 한 탭에서 바꾼 뒤, 오래된 상태의 다른 탭에서 조작하기. 이 앱은 저장할 때 `localStorage` 전체를 덮어씁니다.
