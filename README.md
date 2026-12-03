# Dynamic Panel Copy

SillyTavern 메시지 액션에서 동적 패널의 HTML/CSS 원문만 복사하는 가벼운 로컬 확장입니다.

## 현재 프로토타입

- 일반 RP 서술과 Markdown을 제외하고 동적 패널 코드만 복사
- 외부 `<style>`+`<div>` 구조 지원
- `<div>` 안쪽의 `<style>` 구조 지원
- 여러 최상위 `<div>`로 구성된 패널 지원
- 인라인 `style` 기반 구형 패널 지원
- 코드블록 속 HTML 예시는 제외
- 외부 API, 모델 호출, 서버 전송 없음

## 설치

SillyTavern의 `Extensions` 패널에서 `Install extension`을 누르고 아래 주소를 붙여넣습니다.

```text
https://github.com/intothelightcmd/SillyTavern-Dynamic-Panel-Copy
```

설치 후 SillyTavern을 새로고침하고, 확장 설정에서 `Dynamic Panel Copy`를 켭니다.

### 수동 설치

1. 압축파일 안의 `dynamic-panel-copy` 폴더를 SillyTavern의 사용자 확장 폴더에 복사합니다.
   - 기본 사용자 설치: `SillyTavern/data/default-user/extensions/`
   - 모든 사용자용 개발 설치: `SillyTavern/public/scripts/extensions/third-party/`
2. SillyTavern을 새로고침합니다.
3. 확장 설정에서 `Dynamic Panel Copy`를 켭니다.
4. 동적 패널이 포함된 메시지의 액션 메뉴에서 코드 아이콘을 누릅니다.

배포용 이름과 아이콘은 기능 검증 뒤 변경할 수 있습니다.

## 테스트

Node.js가 설치된 환경에서 다음 명령으로 추출기 테스트를 실행합니다.

```sh
npm test
```
