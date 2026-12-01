# 데이터 실습실

브라우저 안에서만 돌아가는 Python · SQL · R 실습 환경. 서버·로그인·외부 연동 없음.

- Python: [Pyodide](https://pyodide.org) (pandas, numpy, scikit-learn, matplotlib 등 import 시 자동 설치)
- SQL: [DuckDB-WASM](https://duckdb.org/docs/api/wasm/overview) — 업로드한 CSV는 `tb_파일명` 테이블, 예제는 `titanic`
- R: [webR](https://docs.r-wasm.org/webr/latest/)
- CSV 업로드(드래그 앤 드롭, EUC-KR 자동 인식), 데이터 미리보기, 코드 삽입, 저장(브라우저 localStorage)

로컬 실행: `python3 -m http.server` 후 http://localhost:8000 (파일을 직접 열면 fetch가 막혀 동작하지 않음)

예제 데이터 `data/titanic.csv`: Kaggle Titanic 학습 데이터 (datasciencedojo/datasets 사본).
