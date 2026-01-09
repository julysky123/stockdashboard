// 실시간 주식 대시보드 앱
class StockDashboard {
    constructor() {
        this.currentMarket = 'US';
        this.refreshInterval = null;
        this.API_BASE = 'https://query1.finance.yahoo.com/v1/finance';
        this.CORS_PROXIES = [
            'https://api.allorigins.win/raw?url=',
            'https://corsproxy.io/?'
        ];
        this.currentProxyIndex = 0;

        this.init();
    }

    init() {
        this.bindEvents();
        this.loadData();
        this.startAutoRefresh();
    }

    bindEvents() {
        // 시장 선택 버튼
        document.querySelectorAll('.market-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.market-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                this.currentMarket = e.target.dataset.market;
                this.loadData();
            });
        });

        // 새로고침 버튼
        document.getElementById('refreshBtn').addEventListener('click', () => {
            this.loadData();
        });

        // 검색 기능
        document.getElementById('searchBtn').addEventListener('click', () => {
            this.searchStock();
        });

        document.getElementById('searchInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.searchStock();
            }
        });

        // 모달 닫기
        document.querySelector('.close-btn').addEventListener('click', () => {
            this.closeModal();
        });

        document.getElementById('stockModal').addEventListener('click', (e) => {
            if (e.target.id === 'stockModal') {
                this.closeModal();
            }
        });
    }

    async loadData() {
        this.updateLastTime();

        // 시장 지수 로드
        this.loadMarketIndices();

        // 급등주, 급락주, 거래량 상위 로드
        await Promise.all([
            this.loadGainers(),
            this.loadLosers(),
            this.loadMostActive(),
            this.loadTrending()
        ]);
    }

    async fetchWithProxy(url, retryCount = 0) {
        const proxy = this.CORS_PROXIES[this.currentProxyIndex];
        try {
            const proxyUrl = proxy + encodeURIComponent(url);
            const response = await fetch(proxyUrl);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const text = await response.text();
            try {
                return JSON.parse(text);
            } catch (parseError) {
                console.error('JSON parse error:', text.substring(0, 100));
                return null;
            }
        } catch (error) {
            console.error(`Proxy ${this.currentProxyIndex} failed:`, error.message);
            // 다른 프록시로 재시도
            if (retryCount < this.CORS_PROXIES.length - 1) {
                this.currentProxyIndex = (this.currentProxyIndex + 1) % this.CORS_PROXIES.length;
                console.log(`Switching to proxy ${this.currentProxyIndex}`);
                return this.fetchWithProxy(url, retryCount + 1);
            }
            return null;
        }
    }

    getMarketSymbols() {
        const markets = {
            US: {
                gainers: ['NVDA', 'TSLA', 'AMD', 'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'META', 'NFLX', 'PLTR'],
                indices: ['^GSPC', '^IXIC', '^DJI'],
                trending: ['NVDA', 'TSLA', 'AAPL', 'MSFT', 'AMD', 'META', 'GOOGL', 'AMZN']
            },
            KR: {
                gainers: ['005930.KS', '000660.KS', '035720.KS', '005380.KS', '035420.KS', '051910.KS', '006400.KS', '003670.KS', '034730.KS', '028260.KS'],
                indices: ['^KS11', '^KQ11'],
                trending: ['005930.KS', '000660.KS', '035720.KS', '005380.KS', '035420.KS', '051910.KS']
            },
            CRYPTO: {
                gainers: ['BTC-USD', 'ETH-USD', 'BNB-USD', 'XRP-USD', 'SOL-USD', 'ADA-USD', 'DOGE-USD', 'DOT-USD', 'AVAX-USD', 'MATIC-USD'],
                indices: ['BTC-USD', 'ETH-USD'],
                trending: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', 'DOGE-USD', 'ADA-USD']
            }
        };
        return markets[this.currentMarket];
    }

    async loadMarketIndices() {
        const symbols = this.currentMarket === 'US' ? ['^GSPC', '^IXIC', '^DJI', '^KS11'] :
                        this.currentMarket === 'KR' ? ['^KS11', '^KQ11', '^GSPC', '^IXIC'] :
                        ['BTC-USD', 'ETH-USD', '^GSPC', '^IXIC'];

        const ids = ['sp500', 'nasdaq', 'dow', 'kospi'];
        const names = this.currentMarket === 'US' ? ['S&P 500', 'NASDAQ', 'DOW', 'KOSPI'] :
                      this.currentMarket === 'KR' ? ['KOSPI', 'KOSDAQ', 'S&P 500', 'NASDAQ'] :
                      ['Bitcoin', 'Ethereum', 'S&P 500', 'NASDAQ'];

        for (let i = 0; i < symbols.length; i++) {
            const data = await this.getQuote(symbols[i]);
            const card = document.getElementById(ids[i]);

            if (data && card) {
                card.querySelector('.index-name').textContent = names[i];
                card.querySelector('.index-value').textContent = this.formatPrice(data.regularMarketPrice);
                const change = data.regularMarketChangePercent || 0;
                const changeEl = card.querySelector('.index-change');
                const displayChange = isNaN(change) ? 0 : change;
                changeEl.textContent = `${displayChange >= 0 ? '+' : ''}${displayChange.toFixed(2)}%`;
                changeEl.className = `index-change ${displayChange >= 0 ? 'positive' : 'negative'}`;
            }
        }
    }

    async getQuote(symbol) {
        try {
            const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`;
            const data = await this.fetchWithProxy(url);

            if (data && data.chart && data.chart.result && data.chart.result[0]) {
                const result = data.chart.result[0];
                const meta = result.meta;
                const quote = result.indicators?.quote?.[0];

                const currentPrice = meta.regularMarketPrice;
                const previousClose = meta.chartPreviousClose || meta.previousClose;

                // 디버그: 전체 meta 객체 확인
                console.log(`${symbol} meta:`, JSON.stringify(meta, null, 2));

                let change, changePercent;

                // API에서 직접 제공하는 변동 값 사용 (가장 정확)
                if (meta.regularMarketChangePercent !== undefined) {
                    changePercent = meta.regularMarketChangePercent;
                    change = currentPrice - previousClose;
                    console.log(`${symbol}: API 제공 변동률 사용 = ${changePercent}%`);
                } else if (previousClose && previousClose > 0) {
                    change = currentPrice - previousClose;
                    changePercent = (change / previousClose) * 100;
                    console.log(`${symbol}: 계산된 변동률 = ${changePercent.toFixed(2)}%`);
                } else {
                    change = 0;
                    changePercent = 0;
                    console.log(`${symbol}: 변동률 계산 불가`);
                }

                return {
                    symbol: meta.symbol,
                    shortName: meta.shortName || meta.symbol,
                    regularMarketPrice: currentPrice || 0,
                    regularMarketChange: change || 0,
                    regularMarketChangePercent: isNaN(changePercent) ? 0 : changePercent,
                    regularMarketVolume: quote?.volume?.[quote.volume.length - 1] || 0,
                    previousClose: previousClose || currentPrice,
                    regularMarketOpen: quote?.open?.[0] || previousClose || currentPrice,
                    regularMarketDayHigh: meta.regularMarketDayHigh || currentPrice,
                    regularMarketDayLow: meta.regularMarketDayLow || currentPrice,
                    fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh,
                    fiftyTwoWeekLow: meta.fiftyTwoWeekLow,
                    marketCap: meta.marketCap
                };
            }
            return null;
        } catch (error) {
            console.error('Quote error:', error);
            return null;
        }
    }

    async loadGainers() {
        const container = document.getElementById('gainersList');
        container.innerHTML = '<div class="loading">데이터 로딩 중...</div>';

        const symbols = this.getMarketSymbols().gainers;
        const stocks = await this.getMultipleQuotes(symbols);

        // 유효한 데이터만 필터링
        const validStocks = stocks.filter(s => s);

        if (validStocks.length === 0) {
            container.innerHTML = '<div class="error">데이터를 불러올 수 없습니다. 잠시 후 다시 시도해주세요.</div>';
            console.error('loadGainers: API에서 데이터를 가져오지 못했습니다.');
            return;
        }

        // 상승률 기준 정렬
        const gainers = validStocks
            .filter(s => s.regularMarketChangePercent > 0)
            .sort((a, b) => b.regularMarketChangePercent - a.regularMarketChangePercent)
            .slice(0, 5);

        if (gainers.length === 0) {
            // 상승 종목이 없으면 가장 높은 종목들 표시
            const topStocks = validStocks
                .sort((a, b) => b.regularMarketChangePercent - a.regularMarketChangePercent)
                .slice(0, 5);
            this.renderStockList(container, topStocks, 'gainer');
        } else {
            this.renderStockList(container, gainers, 'gainer');
        }
    }

    async loadLosers() {
        const container = document.getElementById('losersList');
        container.innerHTML = '<div class="loading">데이터 로딩 중...</div>';

        const symbols = this.getMarketSymbols().gainers;
        const stocks = await this.getMultipleQuotes(symbols);

        // 하락률 기준 정렬
        const losers = stocks
            .filter(s => s && s.regularMarketChangePercent < 0)
            .sort((a, b) => a.regularMarketChangePercent - b.regularMarketChangePercent)
            .slice(0, 5);

        if (losers.length === 0) {
            // 하락 종목이 없으면 가장 적게 오른 종목들 표시
            const leastGainers = stocks
                .filter(s => s)
                .sort((a, b) => a.regularMarketChangePercent - b.regularMarketChangePercent)
                .slice(0, 5);
            this.renderStockList(container, leastGainers, 'loser');
        } else {
            this.renderStockList(container, losers, 'loser');
        }
    }

    async loadMostActive() {
        const container = document.getElementById('activeList');
        container.innerHTML = '<div class="loading">데이터 로딩 중...</div>';

        const symbols = this.getMarketSymbols().gainers;
        const stocks = await this.getMultipleQuotes(symbols);

        // 거래량 기준 정렬
        const active = stocks
            .filter(s => s)
            .sort((a, b) => (b.regularMarketVolume || 0) - (a.regularMarketVolume || 0))
            .slice(0, 5);

        this.renderStockList(container, active, 'active');
    }

    async loadTrending() {
        const container = document.getElementById('trendingList');
        container.innerHTML = '<div class="loading">데이터 로딩 중...</div>';

        const symbols = this.getMarketSymbols().trending;
        const stocks = await this.getMultipleQuotes(symbols);

        const trending = stocks.filter(s => s).slice(0, 8);
        this.renderTrendingList(container, trending);
    }

    async getMultipleQuotes(symbols) {
        const promises = symbols.map(symbol => this.getQuote(symbol));
        return await Promise.all(promises);
    }

    renderStockList(container, stocks, type) {
        if (!stocks || stocks.length === 0) {
            container.innerHTML = '<div class="error">데이터를 불러올 수 없습니다.</div>';
            return;
        }

        container.innerHTML = stocks.map(stock => {
            const changePercent = isNaN(stock.regularMarketChangePercent) ? 0 : stock.regularMarketChangePercent;
            return `
            <div class="stock-item" onclick="dashboard.showStockDetail('${stock.symbol}')">
                <div class="stock-info">
                    <span class="stock-symbol">${stock.symbol.replace('.KS', '').replace('-USD', '')}</span>
                    <span class="stock-name">${this.getKoreanName(stock.symbol) || stock.shortName}</span>
                </div>
                <div class="stock-data">
                    <span class="stock-price">${this.formatPrice(stock.regularMarketPrice)}</span>
                    <span class="stock-change ${changePercent >= 0 ? 'positive' : 'negative'}">
                        ${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%
                    </span>
                    ${type === 'active' ? `<span class="stock-volume">거래량: ${this.formatVolume(stock.regularMarketVolume)}</span>` : ''}
                </div>
            </div>
        `;
        }).join('');
    }

    renderTrendingList(container, stocks) {
        if (!stocks || stocks.length === 0) {
            container.innerHTML = '<div class="error">데이터를 불러올 수 없습니다.</div>';
            return;
        }

        container.innerHTML = stocks.map((stock, index) => {
            const changePercent = isNaN(stock.regularMarketChangePercent) ? 0 : stock.regularMarketChangePercent;
            return `
            <div class="trending-item" onclick="dashboard.showStockDetail('${stock.symbol}')">
                <span class="trending-rank">${index + 1}</span>
                <div class="trending-info">
                    <span class="trending-symbol">${stock.symbol.replace('.KS', '').replace('-USD', '')}</span>
                    <span class="trending-name">${this.getKoreanName(stock.symbol) || stock.shortName}</span>
                </div>
                <div class="trending-price">
                    <span class="trending-current">${this.formatPrice(stock.regularMarketPrice)}</span>
                    <span class="trending-change ${changePercent >= 0 ? 'positive' : 'negative'}">
                        ${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%
                    </span>
                </div>
            </div>
        `;
        }).join('');
    }

    async searchStock() {
        const query = document.getElementById('searchInput').value.trim();
        if (!query) return;

        const container = document.getElementById('searchResults');
        container.innerHTML = '<div class="loading">검색 중...</div>';

        // 다양한 심볼 형식 시도
        const symbols = [
            query.toUpperCase(),
            `${query.toUpperCase()}.KS`,
            `${query.toUpperCase()}-USD`
        ];

        const results = await this.getMultipleQuotes(symbols);
        const validResults = results.filter(r => r);

        if (validResults.length === 0) {
            container.innerHTML = '<div class="error">검색 결과가 없습니다. 정확한 티커를 입력해주세요.</div>';
            return;
        }

        container.innerHTML = validResults.map(stock => {
            const changePercent = isNaN(stock.regularMarketChangePercent) ? 0 : stock.regularMarketChangePercent;
            return `
            <div class="search-result-item" onclick="dashboard.showStockDetail('${stock.symbol}')">
                <div class="stock-info">
                    <span class="stock-symbol">${stock.symbol}</span>
                    <span class="stock-name">${stock.shortName}</span>
                </div>
                <div class="stock-data">
                    <span class="stock-price">${this.formatPrice(stock.regularMarketPrice)}</span>
                    <span class="stock-change ${changePercent >= 0 ? 'positive' : 'negative'}">
                        ${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%
                    </span>
                </div>
            </div>
        `;
        }).join('');
    }

    async showStockDetail(symbol) {
        const modal = document.getElementById('stockModal');
        const modalBody = document.getElementById('modalBody');

        modal.classList.add('show');
        modalBody.innerHTML = '<div class="loading">데이터 로딩 중...</div>';

        // 주가 데이터와 뉴스를 병렬로 가져오기
        const [stock, news] = await Promise.all([
            this.getQuote(symbol),
            this.getStockNews(symbol)
        ]);

        if (!stock) {
            modalBody.innerHTML = '<div class="error">데이터를 불러올 수 없습니다.</div>';
            return;
        }

        const googleFinanceUrl = `https://www.google.com/finance/quote/${symbol.replace('.KS', ':KRX').replace('-USD', '-USD')}`;
        const changePercent = isNaN(stock.regularMarketChangePercent) ? 0 : stock.regularMarketChangePercent;
        const change = isNaN(stock.regularMarketChange) ? 0 : stock.regularMarketChange;

        modalBody.innerHTML = `
            <div class="modal-header">
                <div class="modal-symbol">${stock.symbol}</div>
                <div class="modal-name">${this.getKoreanName(stock.symbol) || stock.shortName}</div>
            </div>
            <div class="modal-price-section">
                <span class="modal-price">${this.formatPrice(stock.regularMarketPrice)}</span>
                <span class="modal-change ${changePercent >= 0 ? 'positive' : 'negative'}">
                    ${changePercent >= 0 ? '▲' : '▼'}
                    ${Math.abs(change).toFixed(2)}
                    (${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%)
                </span>
            </div>
            <div class="modal-details">
                <div class="detail-item">
                    <div class="detail-label">전일 종가</div>
                    <div class="detail-value">${this.formatPrice(stock.previousClose)}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">시가</div>
                    <div class="detail-value">${this.formatPrice(stock.regularMarketOpen)}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">고가</div>
                    <div class="detail-value">${this.formatPrice(stock.regularMarketDayHigh)}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">저가</div>
                    <div class="detail-value">${this.formatPrice(stock.regularMarketDayLow)}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">거래량</div>
                    <div class="detail-value">${this.formatVolume(stock.regularMarketVolume)}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">52주 최고</div>
                    <div class="detail-value">${this.formatPrice(stock.fiftyTwoWeekHigh)}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">52주 최저</div>
                    <div class="detail-value">${this.formatPrice(stock.fiftyTwoWeekLow)}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">시가총액</div>
                    <div class="detail-value">${this.formatMarketCap(stock.marketCap)}</div>
                </div>
            </div>
            ${this.renderNewsSection(news)}
            <a href="${googleFinanceUrl}" target="_blank" class="google-link">
                📊 Google Finance에서 더 보기
            </a>
        `;
    }

    closeModal() {
        document.getElementById('stockModal').classList.remove('show');
    }

    async getStockNews(symbol, stockName) {
        try {
            // 검색어 설정: 한국 주식은 한글명, 미국/암호화폐는 영문명
            const isKorean = symbol.includes('.KS');
            const koreanName = this.getKoreanName(symbol);
            const searchQuery = isKorean && koreanName ? koreanName : (stockName || symbol.replace('.KS', '').replace('-USD', ''));

            const lang = isKorean ? 'ko' : 'en';
            const country = isKorean ? 'KR' : 'US';

            // Google News RSS 피드
            const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(searchQuery + ' 주식')}&hl=${lang}&gl=${country}&ceid=${country}:${lang}`;

            const response = await fetch(this.CORS_PROXIES[this.currentProxyIndex] + encodeURIComponent(rssUrl));
            if (!response.ok) throw new Error('News fetch failed');

            const text = await response.text();
            const parser = new DOMParser();
            const xml = parser.parseFromString(text, 'text/xml');
            const items = xml.querySelectorAll('item');

            const news = [];
            for (let i = 0; i < Math.min(items.length, 5); i++) {
                const item = items[i];
                const title = item.querySelector('title')?.textContent || '';
                const link = item.querySelector('link')?.textContent || '';
                const pubDate = item.querySelector('pubDate')?.textContent || '';
                const source = item.querySelector('source')?.textContent || '';

                news.push({
                    title: title,
                    link: link,
                    date: this.formatNewsDate(pubDate),
                    source: source
                });
            }

            return news;
        } catch (error) {
            console.error('News fetch error:', error);
            return [];
        }
    }

    formatNewsDate(dateStr) {
        if (!dateStr) return '';
        try {
            const date = new Date(dateStr);
            const now = new Date();
            const diffMs = now - date;
            const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
            const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

            if (diffHours < 1) return '방금 전';
            if (diffHours < 24) return `${diffHours}시간 전`;
            if (diffDays < 7) return `${diffDays}일 전`;
            return date.toLocaleDateString('ko-KR');
        } catch {
            return '';
        }
    }

    renderNewsSection(news) {
        if (!news || news.length === 0) {
            return `
                <div class="news-section">
                    <h3>📰 관련 뉴스</h3>
                    <div class="news-empty">관련 뉴스를 찾을 수 없습니다.</div>
                </div>
            `;
        }

        return `
            <div class="news-section">
                <h3>📰 주가 영향 요인</h3>
                <div class="news-list">
                    ${news.map(item => `
                        <a href="${item.link}" target="_blank" class="news-item">
                            <div class="news-title">${item.title}</div>
                            <div class="news-meta">
                                <span class="news-source">${item.source}</span>
                                <span class="news-date">${item.date}</span>
                            </div>
                        </a>
                    `).join('')}
                </div>
            </div>
        `;
    }

    formatPrice(price) {
        if (!price) return '-';

        if (this.currentMarket === 'KR') {
            return new Intl.NumberFormat('ko-KR', {
                style: 'currency',
                currency: 'KRW'
            }).format(price);
        } else if (this.currentMarket === 'CRYPTO') {
            return new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: 'USD',
                minimumFractionDigits: 2,
                maximumFractionDigits: price < 1 ? 6 : 2
            }).format(price);
        } else {
            return new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: 'USD'
            }).format(price);
        }
    }

    formatVolume(volume) {
        if (!volume) return '-';

        if (volume >= 1e9) {
            return (volume / 1e9).toFixed(2) + 'B';
        } else if (volume >= 1e6) {
            return (volume / 1e6).toFixed(2) + 'M';
        } else if (volume >= 1e3) {
            return (volume / 1e3).toFixed(2) + 'K';
        }
        return volume.toLocaleString();
    }

    formatMarketCap(cap) {
        if (!cap) return '-';

        if (cap >= 1e12) {
            return '$' + (cap / 1e12).toFixed(2) + 'T';
        } else if (cap >= 1e9) {
            return '$' + (cap / 1e9).toFixed(2) + 'B';
        } else if (cap >= 1e6) {
            return '$' + (cap / 1e6).toFixed(2) + 'M';
        }
        return '$' + cap.toLocaleString();
    }

    getKoreanName(symbol) {
        const names = {
            '005930.KS': '삼성전자',
            '000660.KS': 'SK하이닉스',
            '035720.KS': '카카오',
            '005380.KS': '현대차',
            '035420.KS': 'NAVER',
            '051910.KS': 'LG화학',
            '006400.KS': '삼성SDI',
            '003670.KS': '포스코퓨처엠',
            '034730.KS': 'SK',
            '028260.KS': '삼성물산',
            'NVDA': 'NVIDIA',
            'TSLA': 'Tesla',
            'AAPL': 'Apple',
            'MSFT': 'Microsoft',
            'GOOGL': 'Alphabet',
            'AMZN': 'Amazon',
            'META': 'Meta',
            'AMD': 'AMD',
            'NFLX': 'Netflix',
            'PLTR': 'Palantir',
            'BTC-USD': '비트코인',
            'ETH-USD': '이더리움',
            'BNB-USD': '바이낸스코인',
            'XRP-USD': '리플',
            'SOL-USD': '솔라나',
            'ADA-USD': '카르다노',
            'DOGE-USD': '도지코인',
            'DOT-USD': '폴카닷',
            'AVAX-USD': '아발란체',
            'MATIC-USD': '폴리곤'
        };
        return names[symbol] || null;
    }

    updateLastTime() {
        const now = new Date();
        const timeStr = now.toLocaleString('ko-KR', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
        document.getElementById('lastUpdateTime').textContent = timeStr;
    }

    startAutoRefresh() {
        // 60초마다 자동 새로고침
        this.refreshInterval = setInterval(() => {
            this.loadData();
        }, 60000);
    }

    stopAutoRefresh() {
        if (this.refreshInterval) {
            clearInterval(this.refreshInterval);
        }
    }
}

// 대시보드 인스턴스 생성
const dashboard = new StockDashboard();
