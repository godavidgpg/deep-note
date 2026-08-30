# Google Play 내부 테스트 준비

## 현재 준비된 것

- Android 패키지 ID: `com.godavidgpg.deepnote`
- Galaxy S21 Ultra를 포함하는 Android 7.0 이상 지원
- 한국어 네이티브 음성 인식 및 마이크 권한 요청
- 앱 내부에 UI를 포함하는 로컬 번들
- GitHub Actions의 테스트 AAB 자동 빌드
- Play 업로드 키가 연결되면 서명된 Release AAB를 만드는 수동 빌드

## 비용 원칙

- 앱에는 개발자 공용 OpenAI·Claude API 키를 포함하지 않는다.
- 각 사용자가 자신의 AI 제공자 키와 비용을 책임진다.
- API 키가 없는 사용자는 로컬 기록과 내보내기 기능만 사용한다.
- 사용자 기록은 기본적으로 기기에 저장한다.

## Play Console 직전 사용자 작업

1. Google Play 개발자 계정을 준비한다.
2. 앱을 만들 때 패키지 ID `com.godavidgpg.deepnote`를 사용한다.
3. Play App Signing을 활성화하고 업로드 키를 만든다.
4. 업로드 키와 암호를 GitHub Actions Secrets에 등록한다.
5. `Android AAB` 작업을 `release=true`로 수동 실행한다.
6. 생성된 Release AAB를 내부 테스트 트랙에 업로드한다.
7. 최대 100명의 테스터 이메일을 등록하고 참여 링크를 공유한다.

업로드 키와 암호는 저장소 파일, 채팅, Obsidian에 기록하지 않는다.
