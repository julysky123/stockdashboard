# 실시간 주식 대시보드 프로젝트

## 프로젝트 개요
Yahoo Finance API를 활용한 실시간 주식 대시보드 웹 애플리케이션.
미국, 한국, 암호화폐 시장의 주가 정보를 표시한다.

## 파일 구조
```
service1/
├── index.html    # 메인 HTML (대시보드 레이아웃)
├── app.js        # 핵심 로직 (StockDashboard 클래스)
├── styles.css    # 스타일시트
└── CLAUDE.md     # 이 파일
```

## 핵심 기술 사항

### Yahoo Finance API
- **엔드포인트**: `https://query1.finance.yahoo.com/v8/finance/chart/{symbol}`
- **파라미터**: `interval=1d&range=1d`
- **중요**: `range=1d`를 사용해야 `chartPreviousClose`가 정확히 어제 종가를 반환함

### CORS 프록시
브라우저에서 직접 Yahoo Finance API 호출 시 CORS 문제 발생. 프록시 사용 필수.
```javascript
this.CORS_PROXIES = [
    'https://api.allorigins.win/raw?url=',
    'https://corsproxy.io/?'
];
```
- 첫 번째 프록시 실패 시 자동으로 두 번째 프록시로 재시도
- 프록시가 불안정할 수 있으므로 fallback 로직 필수

### Google News RSS (뉴스 기능)
- **URL 형식**: `https://news.google.com/rss/search?q={검색어}&hl={언어}&gl={국가}&ceid={국가}:{언어}`
- 한국 주식: `hl=ko`, `gl=KR`, `ceid=KR:ko`
- 미국/암호화폐: `hl=en`, `gl=US`, `ceid=US:en`
- XML 파싱: `DOMParser`로 RSS XML 파싱 후 `<item>` 추출

### 변동률(%) 계산
**우선순위**:
1. `meta.regularMarketChangePercent` - API가 직접 제공하면 이 값 사용 (가장 정확)
2. 직접 계산: `(현재가 - 전일종가) / 전일종가 * 100`

**전일 종가 필드**:
- `meta.chartPreviousClose` - 차트 range 시작 전 종가 (range=1d면 어제 종가)
- `meta.previousClose` - 전일 종가
- `chartPreviousClose`를 우선 사용

**NaN 방지**: 항상 `isNaN()` 체크 필요
```javascript
const changePercent = isNaN(stock.regularMarketChangePercent) ? 0 : stock.regularMarketChangePercent;
```

### 심볼 형식
| 시장 | 형식 | 예시 |
|------|------|------|
| 미국 | 티커 | AAPL, NVDA, TSLA |
| 한국 | 종목코드.KS | 005930.KS (삼성전자) |
| 암호화폐 | 심볼-USD | BTC-USD, ETH-USD |
| 지수 | ^심볼 | ^GSPC (S&P500), ^KS11 (KOSPI) |

### 주요 지수 심볼
- `^GSPC`: S&P 500
- `^IXIC`: NASDAQ
- `^DJI`: DOW
- `^KS11`: KOSPI
- `^KQ11`: KOSDAQ

## 주요 함수

### `fetchWithProxy(url, retryCount)`
- CORS 프록시를 통해 API 호출
- 실패 시 다른 프록시로 자동 재시도

### `getQuote(symbol)`
- 개별 종목 데이터 조회
- 반환: symbol, regularMarketPrice, regularMarketChangePercent, previousClose 등

### `loadGainers()` / `loadLosers()` / `loadMostActive()`
- 급등주/급락주/거래량 상위 종목 로드
- 데이터 없을 시 fallback 로직 있음

### `renderStockList(container, stocks, type)`
- 종목 리스트 렌더링
- NaN 체크 후 표시

### `getStockNews(symbol, stockName)`
- Google News RSS를 통해 종목 관련 뉴스 조회
- 한국 주식은 한글명으로 검색, 미국/암호화폐는 영문명으로 검색
- 최대 5개 뉴스 반환

### `showStockDetail(symbol)`
- 종목 상세 모달 표시
- 주가 데이터와 뉴스를 병렬로 로드 (`Promise.all`)
- 뉴스 섹션에 주가 영향 요인 표시

## 알려진 이슈 및 해결책

1. **% NaN 표시**: `previousClose`가 없거나 0일 때 발생
   - 해결: `isNaN()` 체크 및 fallback 값 사용

2. **데이터 로딩 실패**: CORS 프록시 불안정
   - 해결: 복수 프록시 및 재시도 로직

3. **잘못된 변동률**: `chartPreviousClose` vs `previousClose` 혼동
   - 해결: `range=1d` 사용 시 `chartPreviousClose`가 정확한 어제 종가

## 개발 시 주의사항

- API 응답 구조가 변경될 수 있으므로 optional chaining(`?.`) 사용
- 한국 시장은 시차로 인해 미국 시간대에서 데이터가 다르게 보일 수 있음
- 무료 CORS 프록시는 rate limit이 있을 수 있음
- console.log로 디버깅 시 `meta` 객체 전체를 확인하면 사용 가능한 필드 파악 가능
