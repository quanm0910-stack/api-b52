const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const TARGET_API = "http://tools.c17tools.com/?api_proxy=1&page=sexy_baccarat_prediction&t=1795670140420";
const SERVER_START_TIME = Date.now();

function getUptimeText() {
    const mins = Math.max(1, Math.floor((Date.now() - SERVER_START_TIME) / 60000));
    if (mins < 60) return `${mins}M`;
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hours}H ${remMins}M`;
}

// Chuẩn hóa nhiều dạng JSON trả về từ API gốc về cấu trúc thống nhất cho giao diện
function normalizeApiPayload(raw) {
    let list = [];
    if (Array.isArray(raw)) {
        list = raw;
    } else if (raw && typeof raw === 'object') {
        if (Array.isArray(raw.tables)) list = raw.tables;
        else if (Array.isArray(raw.data)) list = raw.data;
        else if (Array.isArray(raw.rooms)) list = raw.rooms;
        else if (Array.isArray(raw.list)) list = raw.list;
        else if (raw.data && typeof raw.data === 'object') {
            if (Array.isArray(raw.data.tables)) list = raw.data.tables;
            else if (Array.isArray(raw.data.list)) list = raw.data.list;
            else list = Object.values(raw.data).filter(v => v && typeof v === 'object');
        } else {
            list = Object.values(raw).filter(v => v && typeof v === 'object' && (v.name || v.table || v.table_name || v.id || v.road || v.history));
        }
    }

    const tables = list.map((item, idx) => {
        const rawName = String(
            item.table_name || item.table || item.name || item.room_name || item.title || item.id || `BÀN ${idx + 1}`
        ).trim();

        const upperName = rawName.toUpperCase();
        const codeMatch = upperName.match(/\b(C\d{1,3}|\d{1,3})\b/);
        const code = codeMatch ? codeMatch[1] : String(idx + 1).padStart(2, '0');
        const displayTitle = upperName.includes('SEXY')
            ? upperName.replace(/\s*-\s*/g, ' · ')
            : `SEXY · BÀN ${code}`;

        // Lấy chuỗi / mảng lịch sử cầu P / B / H
        let roadRaw = item.road || item.roadmap || item.history || item.bead_road || item.results || item.cards || [];
        let tokens = [];
        if (Array.isArray(roadRaw)) {
            tokens = roadRaw.map(x => {
                if (typeof x === 'string') return x;
                if (x && typeof x === 'object') return x.result || x.value || x.type || x.outcome || '';
                return '';
            });
        } else if (typeof roadRaw === 'string') {
            tokens = roadRaw.split(/[^PBHTpbht012]+/).filter(Boolean).length > 1
                ? roadRaw.split(/[^PBHTpbht]+/)
                : roadRaw.split('');
        }

        const road = tokens
            .map(t => String(t).trim().toUpperCase())
            .map(t => {
                if (t === 'P' || t === 'PLAYER' || t === '1') return 'P';
                if (t === 'B' || t === 'BANKER' || t === '2') return 'B';
                if (t === 'H' || t === 'T' || t === 'TIE' || t === 'DRAW' || t === '0') return 'H';
                return null;
            })
            .filter(Boolean);

        const pCount = Number(item.player_count ?? item.p_count ?? item.player ?? road.filter(x => x === 'P').length) || 0;
        const bCount = Number(item.banker_count ?? item.b_count ?? item.banker ?? road.filter(x => x === 'B').length) || 0;
        const hCount = Number(item.tie_count ?? item.h_count ?? item.draw_count ?? item.tie ?? road.filter(x => x === 'H').length) || 0;

        const wins = Number(item.wins ?? item.win ?? item.thang ?? 0) || 0;
        const losses = Number(item.losses ?? item.loss ?? item.lose ?? item.thua ?? 0) || 0;
        const ties = Number(item.ties ?? item.tie_signals ?? item.hoa ?? 0) || 0;

        let winRateRaw = item.win_rate ?? item.accuracy ?? item.rate ?? item.ty_le_dung;
        let winRate = 0;
        if (typeof winRateRaw === 'string') {
            winRate = parseFloat(winRateRaw.replace('%', '').replace(',', '.')) || 0;
        } else if (typeof winRateRaw === 'number') {
            winRate = winRateRaw <= 1 && winRateRaw > 0 ? +(winRateRaw * 100).toFixed(1) : +winRateRaw.toFixed(1);
        } else if (wins + losses > 0) {
            winRate = +((wins / (wins + losses)) * 100).toFixed(1);
        }

        const checkedSignals = Number(
            item.checked_signals ?? item.total_signals ?? item.signals ?? (wins + losses + ties)
        ) || 0;

        const predictionText = String(
            item.prediction || item.predict || item.next_bet || item.suggestion || item.tay_toi || 'BANKER 100%'
        ).trim();

        const shoe = String(item.shoe || item.shoe_id || item.shoe_no || (8700 + idx * 1000)).replace(/^#/, '');
        const round = String(item.round || item.hand || item.van || (road.length || idx + 1)).replace(/^#/, '');
        const statusText = String(item.status_text || item.status || 'Đang cập nhật');
        const joinUrl = String(item.url || item.join_url || item.link || '');

        return {
            id: String(item.id || code || idx),
            code,
            displayTitle,
            statusText,
            road,
            pCount,
            bCount,
            hCount,
            shoe,
            round,
            winRate,
            wins,
            losses,
            ties,
            checkedSignals,
            predictionText,
            joinUrl
        };
    });

    return {
        tables,
        uptime: getUptimeText(),
        cache: '1S',
        updatedAt: new Date().toISOString()
    };
}

app.get('/api/dudoan', async (req, res) => {
    try {
        const dynamicUrl = `${TARGET_API.split('&t=')[0]}&t=${Date.now()}`;
        const response = await fetch(dynamicUrl, {
            method: 'GET',
            headers: {
                'Host': 'tools.c17tools.com',
                'Connection': 'keep-alive',
                'Pragma': 'no-cache',
                'Cache-Control': 'no-cache',
                'Upgrade-Insecure-Requests': '1',
                'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
                'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
                'Referer': 'http://tools.c17tools.com/',
                'Origin': 'http://tools.c17tools.com'
            },
            timeout: 15000
        });

        if (!response.ok) {
            return res.status(response.status).json({
                error: `Máy chủ gốc từ chối (Mã: ${response.status})`,
                uptime: getUptimeText(),
                cache: '1S'
            });
        }

        const textData = await response.text();
        let jsonData;
        try {
            jsonData = JSON.parse(textData);
        } catch (e) {
            return res.status(500).json({
                error: "Dữ liệu trả về không phải JSON",
                html: textData.substring(0, 200),
                uptime: getUptimeText(),
                cache: '1S'
            });
        }

        const normalized = normalizeApiPayload(jsonData);
        res.json({
            ...normalized,
            raw: jsonData
        });
    } catch (error) {
        console.error("Lỗi Proxy:", error.message);
        res.status(500).json({
            error: "Bị chặn (401)",
            detail: error.message,
            uptime: getUptimeText(),
            cache: '1S'
        });
    }
});

app.get('/', (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Sexy Baccarat Prediction</title>
<style>
  :root {
    --bg-dot: #d6d9df;
    --bg-page: #f7f7f5;
    --card-bg: #ffffff;
    --ink: #111111;
    --muted: #555555;
    --grid-line: #e4e6eb;
    --blue: #1d63ed;
    --blue-dark: #154cc0;
    --red: #e02424;
    --green: #16a34a;
    --green-badge-bg: #dcfce7;
    --green-badge-ink: #15803d;
    --yellow: #eab308;
    --yellow-btn: #facc15;
    --shadow: 3px 3px 0px #111111;
  }

  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: var(--ink);
    background-color: var(--bg-page);
    background-image: radial-gradient(var(--bg-dot) 1.25px, transparent 1.25px);
    background-size: 16px 16px;
    min-height: 100vh;
    padding: 14px 12px 36px;
  }

  .app-shell {
    max-width: 520px;
    margin: 0 auto;
  }

  /* Thanh filter */
  .filter-bar {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding-bottom: 6px;
    margin-bottom: 10px;
    scrollbar-width: none;
  }
  .filter-bar::-webkit-scrollbar { display: none; }

  .filter-btn {
    border: 2px solid var(--ink);
    background: #ffffff;
    color: var(--ink);
    font-weight: 800;
    font-size: 13px;
    padding: 8px 14px;
    cursor: pointer;
    white-space: nowrap;
    box-shadow: 2px 2px 0 var(--ink);
    transition: transform 0.08s ease, background 0.12s ease;
  }
  .filter-btn:active {
    transform: translate(1px, 1px);
    box-shadow: 1px 1px 0 var(--ink);
  }
  .filter-btn.active {
    background: var(--ink);
    color: #ffffff;
  }

  /* Ô tìm kiếm */
  .search-wrap {
    margin-bottom: 10px;
  }
  .search-input {
    width: 100%;
    border: 2px solid var(--ink);
    background: #ffffff;
    color: var(--ink);
    font-size: 14px;
    font-weight: 600;
    padding: 9px 12px;
    box-shadow: 2px 2px 0 var(--ink);
    outline: none;
  }
  .search-input::placeholder {
    color: #8a8f98;
    font-weight: 500;
  }

  /* Thanh thông tin tổng quan */
  .meta-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    color: #222;
    padding: 4px 2px 10px;
  }
  .meta-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .notice-banner {
    background: #fef9c3;
    border: 2px solid var(--ink);
    box-shadow: 2px 2px 0 var(--ink);
    padding: 8px 10px;
    font-size: 12px;
    font-weight: 700;
    margin-bottom: 12px;
    display: none;
  }
  .notice-banner.show {
    display: block;
  }

  /* Card bàn */
  .table-card {
    background: var(--card-bg);
    border: 2.5px solid var(--ink);
    box-shadow: var(--shadow);
    margin-bottom: 16px;
    overflow: hidden;
  }

  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    border-bottom: 2px solid var(--ink);
    background: #ffffff;
  }

  .card-title {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 15px;
    font-weight: 900;
    letter-spacing: 0.2px;
  }

  .diamond {
    color: var(--blue);
    font-size: 13px;
  }

  .status-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    font-weight: 800;
    color: var(--green-badge-ink);
    background: var(--green-badge-bg);
    border: 1.5px solid var(--green);
    padding: 3px 8px;
    border-radius: 3px;
  }

  .dot-live {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--green);
  }

  /* Bảng cầu lưới */
  .road-section {
    padding: 10px 12px 8px;
    border-bottom: 2px solid var(--ink);
  }

  .road-scroll {
    overflow-x: auto;
    padding-bottom: 4px;
  }

  .road-grid {
    display: grid;
    grid-auto-flow: column;
    grid-template-rows: repeat(6, 22px);
    grid-auto-columns: 22px;
    border-top: 1px solid var(--grid-line);
    border-left: 1px solid var(--grid-line);
    width: max-content;
    min-width: 100%;
  }

  .road-cell {
    border-right: 1px solid var(--grid-line);
    border-bottom: 1px solid var(--grid-line);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .bead {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    font-size: 9px;
    font-weight: 900;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #ffffff;
  }

  .bead-P {
    border: 2px solid var(--blue);
    color: var(--blue);
  }
  .bead-B {
    border: 2px solid var(--red);
    color: var(--red);
  }
  .bead-H {
    border: 2px solid var(--green);
    color: var(--green);
  }

  .road-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 8px;
    font-size: 11px;
    gap: 8px;
    flex-wrap: wrap;
  }

  .legend {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    color: #222;
  }
  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .legend-dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    display: inline-block;
  }
  .legend-dot.p { border: 2px solid var(--blue); }
  .legend-dot.b { border: 2px solid var(--red); }
  .legend-dot.h { border: 2px solid var(--green); }

  .shoe-info {
    font-weight: 700;
    color: #444;
  }

  /* Khối thống kê & dự đoán */
  .stats-row {
    display: grid;
    grid-template-columns: 116px 1fr;
    gap: 10px;
    padding: 12px;
    align-items: center;
  }

  .rate-box {
    border-right: 1.5px solid #e5e7eb;
    padding-right: 8px;
    text-align: center;
  }

  .rate-value {
    font-size: 24px;
    font-weight: 900;
    line-height: 1.1;
    color: var(--ink);
  }

  .rate-label {
    font-size: 11px;
    font-weight: 700;
    color: var(--muted);
    margin-top: 2px;
  }

  .bars-box {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .bar-line {
    display: grid;
    grid-template-columns: 44px 1fr 24px;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    font-weight: 800;
  }

  .track {
    height: 7px;
    background: #eceef2;
    border-radius: 4px;
    overflow: hidden;
  }

  .fill-win {
    height: 100%;
    background: var(--green);
  }
  .fill-lose {
    height: 100%;
    background: var(--red);
  }
  .fill-tie {
    height: 100%;
    background: var(--yellow);
  }

  .bar-count {
    text-align: right;
    color: var(--ink);
  }

  .signal-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 4px;
    flex-wrap: wrap;
  }

  .signal-sub {
    font-size: 11px;
    font-weight: 700;
    color: var(--muted);
  }

  .predict-badge {
    background: #ef4444;
    color: #ffffff;
    border: 1.5px solid var(--ink);
    font-size: 11px;
    font-weight: 900;
    padding: 3px 8px;
    border-radius: 3px;
    letter-spacing: 0.2px;
  }

  /* Hàng nút hành động */
  .actions-row {
    display: grid;
    grid-template-columns: 1fr 86px;
    border-top: 2px solid var(--ink);
  }

  .btn-join {
    background: var(--blue);
    color: #ffffff;
    border: none;
    border-right: 2px solid var(--ink);
    padding: 11px 12px;
    font-size: 13px;
    font-weight: 800;
    cursor: pointer;
    transition: background 0.12s ease;
  }
  .btn-join:hover {
    background: var(--blue-dark);
  }

  .btn-pip {
    background: var(--yellow-btn);
    color: var(--ink);
    border: none;
    padding: 11px 10px;
    font-size: 12px;
    font-weight: 900;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }
  .btn-pip:hover {
    background: #eab308;
  }

  .empty-state {
    background: #ffffff;
    border: 2px solid var(--ink);
    box-shadow: var(--shadow);
    padding: 20px;
    text-align: center;
    font-weight: 700;
  }
</style>
</head>
<body>
<div class="app-shell" id="appRoot">
  <div class="filter-bar" id="filterBar">
    <button class="filter-btn active" data-range="ALL">Tất cả</button>
    <button class="filter-btn" data-range="01-15">01–15</button>
    <button class="filter-btn" data-range="C01-C10">C01–C10</button>
    <button class="filter-btn" data-range="C11-C22">C11–C22</button>
  </div>

  <div class="search-wrap">
    <input
      type="text"
      id="searchInput"
      class="search-input"
      placeholder="Tìm theo số bàn (vd: c09, 11, 05)..."
      autocomplete="off"
    />
  </div>

  <div class="meta-bar">
    <span id="activeCountText">0 BÀN HOẠT ĐỘNG</span>
    <div class="meta-right">
      <span id="uptimeText">UPTIME: 1M</span>
      <span>·</span>
      <span id="cacheText">CACHE: 1S</span>
    </div>
  </div>

  <div class="notice-banner" id="noticeBanner"></div>

  <div id="tablesContainer"></div>
</div>

<script>
  const SAMPLE_TABLES = [
    {
      id: "11",
      code: "11",
      displayTitle: "SEXY · BÀN 11",
      statusText: "Đang cập nhật",
      road: ["B", "B", "B", "P", "B", "B", "H"],
      pCount: 1,
      bCount: 6,
      hCount: 1,
      shoe: "8700",
      round: "8",
      winRate: 83.3,
      wins: 5,
      losses: 1,
      ties: 1,
      checkedSignals: 7,
      predictionText: "Tay tới: BANKER 100%",
      joinUrl: ""
    },
    {
      id: "C05",
      code: "C05",
      displayTitle: "SEXY · BÀN C05",
      statusText: "Đang cập nhật",
      road: ["P", "H", "B", "P", "B", "P", "B", "B", "B", "B", "B", "H", "P", "B", "P", "B", "P", "B", "P", "P", "H", "B", "B", "B"],
      pCount: 13,
      bCount: 24,
      hCount: 3,
      shoe: "28743",
      round: "40",
      winRate: 67.9,
      wins: 19,
      losses: 9,
      ties: 3,
      checkedSignals: 31,
      predictionText: "Tay tới: BANKER 100%",
      joinUrl: ""
    },
    {
      id: "C03",
      code: "C03",
      displayTitle: "SEXY · BÀN C03",
      statusText: "Đang cập nhật",
      road: ["P", "B", "P", "B", "P", "B", "P", "B", "P", "B", "P", "P", "B", "P", "P", "B", "P", "B"],
      pCount: 10,
      bCount: 8,
      hCount: 1,
      shoe: "14210",
      round: "19",
      winRate: 75.0,
      wins: 12,
      losses: 4,
      ties: 1,
      checkedSignals: 17,
      predictionText: "Tay tới: PLAYER 100%",
      joinUrl: ""
    }
  ];

  let allTables = [];
  let currentRange = "ALL";
  let searchQuery = "";
  let pipWindow = null;

  function matchRange(code, range) {
    if (range === "ALL") return true;
    const upper = String(code || "").toUpperCase();
    const numMatch = upper.match(/(\d+)/);
    const num = numMatch ? parseInt(numMatch[1], 10) : NaN;
    const isC = upper.startsWith("C");

    if (range === "01-15") {
      return !isC && !Number.isNaN(num) && num >= 1 && num <= 15;
    }
    if (range === "C01-C10") {
      return isC && !Number.isNaN(num) && num >= 1 && num <= 10;
    }
    if (range === "C11-C22") {
      return isC && !Number.isNaN(num) && num >= 11 && num <= 22;
    }
    return true;
  }

  function renderRoadGrid(road = []) {
    const rows = 6;
    const cols = Math.max(22, Math.ceil(road.length / rows) + 2);
    const totalCells = rows * cols;
    const cells = new Array(totalCells).fill("");

    // Điền dạng cột dọc giống bảng cầu baccarat
    road.forEach((item, idx) => {
      const col = Math.floor(idx / rows);
      const row = idx % rows;
      const cellIndex = col * rows + row;
      if (cellIndex < totalCells) {
        cells[cellIndex] = \`<span class="bead bead-\${item}">\${item}</span>\`;
      }
    });

    return \`
      <div class="road-scroll">
        <div class="road-grid" style="grid-auto-columns: 22px;">
          \${cells.map(html => \`<div class="road-cell">\${html}</div>\`).join("")}
        </div>
      </div>
    \`;
  }

  function renderCards(list) {
    const container = document.getElementById("tablesContainer");
    if (!list.length) {
      container.innerHTML = \`<div class="empty-state">Không tìm thấy bàn phù hợp với bộ lọc.</div>\`;
      return;
    }

    container.innerHTML = list.map((t, idx) => {
      const maxBar = Math.max(t.wins, t.losses, t.ties, 1);
      const winPct = Math.min(100, Math.round((t.wins / maxBar) * 100));
      const losePct = Math.min(100, Math.round((t.losses / maxBar) * 100));
      const tiePct = Math.min(100, Math.round((t.ties / maxBar) * 100));
      const rateFormatted = Number(t.winRate || 0).toFixed(1).replace(".", ",");

      return \`
        <article class="table-card" data-table-id="\${encodeURIComponent(t.id)}">
          <div class="card-header">
            <div class="card-title">
              <span class="diamond">◆</span>
              <span>\${escapeHtml(t.displayTitle)}</span>
            </div>
            <span class="status-pill">
              <span class="dot-live"></span>
              <span>\${escapeHtml(t.statusText)}</span>
            </span>
          </div>

          <div class="road-section">
            \${renderRoadGrid(t.road)}
            <div class="road-footer">
              <div class="legend">
                <span class="legend-item"><span class="legend-dot p"></span>Player (\${t.pCount})</span>
                <span class="legend-item"><span class="legend-dot b"></span>Banker (\${t.bCount})</span>
                <span class="legend-item"><span class="legend-dot h"></span>Hòa (\${t.hCount})</span>
              </div>
              <div class="shoe-info">Shoe #\${escapeHtml(t.shoe)} · Ván #\${escapeHtml(t.round)}</div>
            </div>
          </div>

          <div class="stats-row">
            <div class="rate-box">
              <div class="rate-value">\${rateFormatted}%</div>
              <div class="rate-label">Tỷ lệ đúng</div>
            </div>
            <div class="bars-box">
              <div class="bar-line">
                <span>Thắng</span>
                <div class="track"><div class="fill-win" style="width:\${winPct}%"></div></div>
                <span class="bar-count">\${t.wins}</span>
              </div>
              <div class="bar-line">
                <span>Thua</span>
                <div class="track"><div class="fill-lose" style="width:\${losePct}%"></div></div>
                <span class="bar-count">\${t.losses}</span>
              </div>
              <div class="bar-line">
                <span>Hòa</span>
                <div class="track"><div class="fill-tie" style="width:\${tiePct}%"></div></div>
                <span class="bar-count">\${t.ties}</span>
              </div>
              <div class="signal-row">
                <span class="signal-sub">\${t.checkedSignals} tín hiệu đã đối soát</span>
                <span class="predict-badge">\${escapeHtml(t.predictionText)}</span>
              </div>
            </div>
          </div>

          <div class="actions-row">
            <button class="btn-join" onclick="joinTable('\${escapeJs(t.id)}', '\${escapeJs(t.code)}', '\${escapeJs(t.joinUrl)}')">
              Vào bàn \${escapeHtml(t.code.toLowerCase())}
            </button>
            <button class="btn-pip" onclick="openPip('\${escapeJs(t.id)}')">
              ▣ PiP
            </button>
          </div>
        </article>
      \`;
    }).join("");
  }

  function applyFilters() {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allTables.filter(t => {
      const okRange = matchRange(t.code, currentRange);
      if (!okRange) return false;
      if (!q) return true;
      return (
        String(t.code).toLowerCase().includes(q) ||
        String(t.displayTitle).toLowerCase().includes(q) ||
        String(t.id).toLowerCase().includes(q)
      );
    });

    document.getElementById("activeCountText").textContent = \`\${filtered.length} BÀN HOẠT ĐỘNG\`;
    renderCards(filtered);
  }

  function joinTable(id, code, url) {
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    const target = allTables.find(x => x.id === id);
    alert(\`Đã chọn \${target ? target.displayTitle : "Bàn " + code}\\nDự đoán hiện tại: \${target ? target.predictionText : "BANKER 100%"}\`);
  }

  async function openPip(id) {
    const table = allTables.find(x => x.id === id) || allTables[0];
    if (!table) return;

    const rateFormatted = Number(table.winRate || 0).toFixed(1).replace(".", ",");
    const pipHtml = \`
      <!DOCTYPE html>
      <html lang="vi">
      <head>
        <meta charset="UTF-8" />
        <style>
          body {
            margin: 0;
            padding: 10px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: #f7f7f5;
            color: #111;
          }
          .pip-box {
            background: #fff;
            border: 2.5px solid #111;
            box-shadow: 3px 3px 0 #111;
            padding: 10px;
          }
          .top {
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-weight: 900;
            font-size: 14px;
            margin-bottom: 8px;
          }
          .badge {
            background: #ef4444;
            color: #fff;
            border: 1.5px solid #111;
            padding: 2px 7px;
            font-size: 11px;
            font-weight: 900;
          }
          .sub {
            font-size: 12px;
            font-weight: 700;
            color: #444;
          }
        </style>
      </head>
      <body>
        <div class="pip-box">
          <div class="top">
            <span>◆ \${escapeHtml(table.displayTitle)}</span>
            <span class="badge">\${escapeHtml(table.predictionText)}</span>
          </div>
          <div class="sub">Tỷ lệ đúng: \${rateFormatted}% · Shoe #\${escapeHtml(table.shoe)} · Ván #\${escapeHtml(table.round)}</div>
        </div>
      </body>
      </html>
    \`;

    if ("documentPictureInPicture" in window) {
      try {
        if (pipWindow && !pipWindow.closed) {
          pipWindow.document.body.innerHTML = pipHtml;
          return;
        }
        pipWindow = await window.documentPictureInPicture.requestWindow({
          width: 340,
          height: 120
        });
        pipWindow.document.open();
        pipWindow.document.write(pipHtml);
        pipWindow.document.close();
        return;
      } catch (err) {
        // Fallback nếu trình duyệt từ chối PiP
      }
    }

    window.open(
      "data:text/html;charset=utf-8," + encodeURIComponent(pipHtml),
      "pip_table",
      "width=350,height=130,resizable=yes,scrollbars=no"
    );
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeJs(str) {
    return String(str ?? "")
      .replace(/\\\\/g, "\\\\\\\\")
      .replace(/'/g, "\\\\'");
  }

  async function fetchPredictionData() {
    const banner = document.getElementById("noticeBanner");
    try {
      const res = await fetch("/api/dudoan", { cache: "no-store" });
      const data = await res.json();

      if (data.uptime) {
        document.getElementById("uptimeText").textContent = \`UPTIME: \${data.uptime}\`;
      }
      if (data.cache) {
        document.getElementById("cacheText").textContent = \`CACHE: \${data.cache}\`;
      }

      if (Array.isArray(data.tables) && data.tables.length > 0) {
        allTables = data.tables;
        banner.classList.remove("show");
        banner.textContent = "";
      } else {
        if (!allTables.length) allTables = SAMPLE_TABLES;
        banner.textContent = \`Đang dùng dữ liệu mẫu hiển thị (\${data.error || "API chưa trả về danh sách bàn"})\`;
        banner.classList.add("show");
      }
    } catch (err) {
      if (!allTables.length) allTables = SAMPLE_TABLES;
      banner.textContent = \`Không kết nối được /api/dudoan — đang hiển thị dữ liệu mẫu.\`;
      banner.classList.add("show");
    }
    applyFilters();
  }

  document.querySelectorAll(".filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentRange = btn.dataset.range;
      applyFilters();
    });
  });

  document.getElementById("searchInput").addEventListener("input", e => {
    searchQuery = e.target.value;
    applyFilters();
  });

  fetchPredictionData();
  setInterval(fetchPredictionData, 3000);
</script>
</body>
</html>`);
});

app.listen(PORT, () => {
    console.log(\`Server chạy tại port \${PORT}\`);
});
