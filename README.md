# 데이터 실습실

브라우저 안에서만 돌아가는 Python · SQL · R 데이터 분석 실습 환경입니다. 서버·로그인·외부 연동이 없습니다.

**실행 주소:** https://ogwany-crypto.github.io/data-playground/index.html

![데이터 실습실 화면: 왼쪽 SQL 에디터와 쿼리 결과, 오른쪽 titanic.csv 미리보기 패널](docs/screenshot.png)

## 기능

| 언어 | 실행 엔진 | 내용 |
|---|---|---|
| Python | [Pyodide](https://pyodide.org) | pandas · numpy · scikit-learn · matplotlib 등은 코드에서 import하면 자동 설치. matplotlib 그래프 출력 |
| SQL | [DuckDB-WASM](https://duckdb.org/docs/api/wasm/overview) | 업로드한 CSV는 `tb_파일명` 테이블로 자동 생성, 예제 테이블은 `titanic`. 여러 문장을 실행하면 문장마다 결과 표시 |
| R | [webR](https://docs.r-wasm.org/webr/latest/) | `read.csv("파일명.csv")`로 업로드 파일 읽기. 그래프 출력 |

- **CSV 업로드:** [파일 업로드] 버튼 또는 에디터 위로 드래그 앤 드롭. 여러 파일 가능, 세 언어에서 동시 사용. 한글 EUC-KR 파일 자동 인식
- **데이터 미리보기:** 오른쪽 패널에서 행·열 수, 컬럼 종류(숫자/문자), 앞 5행 확인
- **코드 삽입:** 패널의 [Python에 삽입] [SQL에 삽입] [R에 삽입] 버튼, 또는 하단 파일 배지 클릭으로 불러오기 코드 자동 생성
- **저장:** [저장] 버튼으로 세 언어의 코드를 이 브라우저(localStorage)에 보관
- **단축키:** Ctrl + Enter (Mac: ⌘ + Enter)로 실행
- **기타:** 사용 가이드 창, 구분선 드래그로 에디터·터미널·패널 크기 조절, 패널 닫기/열기, 터미널 지우기

## 처음 실행할 때

언어별 실행 환경을 처음 한 번 내려받기 때문에 Python·SQL은 10~20초, R은 그보다 오래 걸립니다. 이후에는 바로 실행됩니다.

## 로컬에서 실행

```bash
git clone https://github.com/ogwany-crypto/data-playground.git
cd data-playground
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000/index.html
```

`index.html`을 파일로 직접 열면 예제 데이터를 불러오지 못하므로 로컬 서버로 엽니다.

## 파일 구성

```
index.html          화면 구조
style.css           디자인
app.js              에디터 · 업로드 · 실행 엔진 연결
data/titanic.csv    예제 데이터
docs/screenshot.png README 화면 캡처
```

빌드 과정이 없습니다. 라이브러리(Pyodide 0.27.7, DuckDB-WASM 1.29.0, webR 0.5.4, CodeMirror 5)는 CDN에서 불러옵니다.

## 만든 과정

1. **참고 화면 확인:** 기존 온라인 실습실의 공개 체험 페이지를 보고 화면 구성과 동작(언어 탭, 업로드 줄, 에디터, 터미널, 상태 표시줄, 사용 가이드)을 맞춤
2. **도구 준비:** 웹앱 제작용 스킬 `frontend-design`, `webapp-testing` 설치
3. **제작:** 정적 파일 3개로 구현, 모든 코드는 브라우저 안에서만 실행
4. **검증:** Python 실행, SQL(업로드 테이블 포함), R(그래프 포함), matplotlib 그래프, Python 오류 표시, EUC-KR 업로드 확인. 이 과정에서 SQL 여러 문장 실행 시 첫 결과만 보이던 문제를 수정
5. **배포:** 이 저장소의 GitHub Pages로 공개

## 참고 화면과 다른 점

- AI 튜터 패널을 빼고 그 자리에 데이터 미리보기 패널을 둠
- 로그인 · 회원가입 · 랜딩 페이지 링크 없음
- 원래 서비스의 이름과 로고 대신 "데이터 실습실"이라는 이름 사용

## 알아둘 점

- matplotlib 그래프에 한글을 넣으면 글자가 네모로 깨짐 (한글 글꼴 미포함)
- 저장한 코드는 지금 쓰는 브라우저에만 남음
- 데이터 패널의 행 수는 줄 수로 센 근사값. 정확한 값은 `SELECT COUNT(*)`로 확인
- 예제 데이터는 Kaggle Titanic 학습 데이터 사본([datasciencedojo/datasets](https://github.com/datasciencedojo/datasets))이라 생존자 평균 연령이 28.3세로 나옴
- 참고한 원본 실습실은 로그인 뒤 화면을 보지 못했으므로, 공개 체험 페이지에 없는 기능은 반영되지 않음
