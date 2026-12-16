# 작업 규칙

- 사이트(https://hayo03111-del.github.io/lol_test/)는 `main` 브랜치에서 서비스된다. 변경은 항상 사이트에 바로 반영돼야 한다:
  작업 브랜치에 푸시하면 `.github/workflows/sync-pages.yml`이 `main`을 자동으로 맞춘다. 워크플로가 실패하면
  `git push origin <작업 브랜치>:main`으로 직접 맞춘다(빨리 감기만, 강제 푸시 금지).
- 소스는 `src/`, 빌드: `python3 tools/build.py && python3 tools/embed_runtime.py && python3 tools/check_build.py`.
  `index.html`에 빌드 결과가 들어가므로 소스를 고친 뒤 반드시 빌드까지 해서 커밋한다.
- 테스트: `node tests/run_all.js`. 브라우저 점검: `tools/e2e_glb/*.js`(THREE_DIR, E2E_HIDE_MAP=1).
- 각 차수의 변경은 README.md 끝에 "## N차: ..." 절로 기록한다.
- 답은 항상 한국어로 한다.
- Render 무료 빌드 시간을 아낀다: 커밋이 `server/`, `Dockerfile`, `render.yaml`을 바꾸지 않으면 커밋 메시지에 `[skip render]`를 넣는다
  (Render 서비스가 Blueprint가 아니라 render.yaml의 buildFilter가 적용되지 않는다. 게임 파일은 서버가 GitHub Pages에서 받으므로 다시 배포할 필요 없다).
  배포 확인: https://lol-test-oy9o.onrender.com/status 의 `game`("pages")과 `up`(켜진 뒤 초).
- 원작 재현 원칙(사용자 요청, 항상 지킨다): 챔피언·이펙트·시스템은 원작 파츠(CommunityDragon의 원작 정의 .bin·텍스처·애니메이션·게임 데이터 값)를
  그대로 써서 원작과 똑같이 만든다. 손으로 지어낸 에미터·값은 쓰지 않는다. 원작 자료가 공개되지 않은 부분(.scb 메시 등)만 근사하고, 그때도
  원작 정의의 크기·회전·텍스처를 따르며 README에 근사한 부분을 밝힌다.
