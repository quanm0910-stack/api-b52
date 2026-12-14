const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());

// ✅ ĐÃ SỬA ĐÚNG LINK API GỐC CỦA BẠN
const TARGET_API = "http://tools.c17tools.com/?api_proxy=1&page=sexy_baccarat_prediction&t=1795670140420";

app.get('/api/dudoan', async (req, res) => {
    try {
        const response = await fetch(TARGET_API, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            }
        });
        if (!response.ok) throw new Error("Lỗi API");
        const data = await response.json();
        res.json(data);
    } catch (error) {
        res.status(500).json({ error: "Không thể lấy dữ liệu" });
    }
});

const HTML_CONTENT = `
<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>BCR Dashboard & Tool VIP</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&display=swap');

  :root {
    --bg-color: #f4f4f0;
    --primary: #000;
    --banker: #FF5555;
    --player: #55AAFF;
    --tie: #00FF00;
    --accent: #FFFF00;
  }

  * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Space Mono', monospace; user-select: none; -webkit-user-select: none; }
  body { background-color: var(--bg-color); color: var(--primary); height: 100vh; overflow: hidden; display: flex; flex-direction: column; }

  /* DASHBOARD */
  .dashboard { flex: 1; padding: 20px; overflow-y: auto; padding-bottom: 100px; }
  .dash-header { text-align: center; margin-bottom: 20px; border-bottom: 4px solid var(--primary); padding-bottom: 10px; }
  .dash-title { font-size: 24px; font-weight: 700; text-transform: uppercase; letter-spacing: 2px; }

  .stats-container { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 20px; }
  .table-card { background: #fff; border: 3px solid var(--primary); box-shadow: 6px 6px 0 var(--primary); display: flex; flex-direction: column; }
  .table-card-header { background: var(--primary); color: #fff; padding: 10px; display: flex; justify-content: space-between; align-items: center; font-weight: 700; }
  .table-card-header .pip-badge { background: var(--accent); color: #000; padding: 2px 6px; border: 2px solid #fff; font-size: 12px; }
  .table-card-body { padding: 10px; max-height: 300px; overflow-y: auto; }

  .hand-row { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; align-items: center; text-align: center; padding: 8px 0; border-bottom: 1px dashed #ccc; font-size: 13px; font-weight: 700; }
  .hand-row:last-child { border-bottom: none; }

  .pill { padding: 2px 4px; border: 2px solid var(--primary); font-weight: 700; font-size: 11px; display: inline-block; }
  .pill.B { background: var(--banker); }
  .pill.P { background: var(--player); }
  .pill.T { background: var(--tie); }

  .chk { font-size: 16px; font-weight: 900; }
  .chk.win { color: #00AA00; }
  .chk.lose { color: #CC0000; }
  .chk.tie { color: #AAAA00; }

  /* MENU NỔI */
  #bot-cluster { position: fixed; top: 72px; right: 14px; display: inline-flex; align-items: flex-end; z-index: 9999; cursor: grab; transform-origin: top right; }
  .robot-stage { width: 80px; height: 80px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .robot-avatar { width: 100%; height: 100%; object-fit: contain; animation: botFloat 1.5s steps(2, end) infinite; filter: drop-shadow(3px 3px 0 var(--primary)); }
  @keyframes botFloat { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-5px); } }

  #bot-panel { position: relative; width: 260px; background: #FFFFFF; border: 3px solid var(--primary); box-shadow: 6px 6px 0 var(--primary); padding: 12px; margin-left: -10px; }
  .zoom-controls { position: absolute; top: -14px; right: -14px; display: flex; gap: 4px; z-index: 10; }
  .zoom-btn { width: 26px; height: 26px; background: var(--accent); border: 2px solid var(--primary); font-size: 16px; font-weight: 900; display: grid; place-items: center; cursor: pointer; box-shadow: 2px 2px 0 var(--primary); }
  .zoom-btn:active { transform: translate(2px, 2px); box-shadow: 0 0 0 var(--primary); }

  .panel-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; margin-bottom: 8px; border-bottom: 3px solid var(--primary); }
  .panel-title { font-size: 14px; font-weight: 900; text-transform: uppercase; }
  .info-row { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; font-size: 12px; border-bottom: 1px dashed var(--primary); }
  .table-btn { background: var(--accent); color: var(--primary); border: 2px solid var(--primary); padding: 4px 8px; font-size: 12px; font-weight: 900; cursor: pointer; box-shadow: 2px 2px 0 var(--primary); }
  .pred-box { margin-top: 8px; background: #FF00FF; border: 2px solid var(--primary); padding: 8px; display: flex; justify-content: space-between; align-items: center; box-shadow: 3px 3px 0 var(--primary); }
  .res-banker, .res-player, .res-wait { padding: 4px 8px; border: 2px solid var(--primary); font-size: 12px; font-weight: 900; text-transform: uppercase; box-shadow: 2px 2px 0 var(--primary); }
  .res-banker { background: var(--banker); }
  .res-player { background: var(--player); }
  .res-wait { background: var(--accent); }
  .seq-mini { margin-top: 8px; padding-top: 8px; border-top: 3px solid var(--primary); display: flex; justify-content: space-between; gap: 2px; }
  .bead { width: 16px; height: 16px; font-size: 9px; font-weight: 900; display: inline-grid; place-items: center; border: 2px solid var(--primary); }
  .bead-B { background: var(--banker); }
  .bead-P { background: var(--player); }
  .bead-T { background: var(--tie); }

  /* Modal */
  .modal-overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.7); z-index: 10000; display: none; justify-content: center; align-items: center; padding: 20px; }
  .modal-overlay.active { display: flex; }
  .modal-box { width: 100%; max-width: 400px; background: #fff; border: 4px solid var(--primary); box-shadow: 8px 8px 0 #FF00FF; padding: 16px; display: flex; flex-direction: column; max-height: 80vh; }
  .modal-header { display: flex; justify-content: space-between; font-weight: 900; font-size: 16px; border-bottom: 3px solid var(--primary); padding-bottom: 8px; margin-bottom: 12px; }
  .close-btn { cursor: pointer; font-size: 20px; }
  .table-list { overflow-y: auto; }
  .table-item { padding: 12px; border-bottom: 2px solid #ccc; cursor: pointer; font-weight: 700; display: flex; justify-content: space-between; }
  .table-item:hover { background: var(--accent); }
</style>
</head>
<body>

  <div class="dashboard">
    <div class="dash-header">
      <div class="dash-title">HỆ THỐNG PHÂN TÍCH BCR</div>
      <div style="font-size: 12px; margin-top: 5px;">Dữ liệu cập nhật tự động mỗi 3 giây</div>
    </div>
    <div class="stats-container" id="dashboard-stats">
      <div style="text-align: center; width: 100%; font-weight: 700; padding: 20px;">Đang tải dữ liệu các bàn...</div>
    </div>
  </div>

  <div id="bot-cluster">
    <div class="robot-stage">
      <img class="robot-avatar" src="https://i.ibb.co/VpzXC22c/robot-nen-trong-suot.gif" alt="Bot">
    </div>
    <div id="bot-panel">
      <div class="zoom-controls">
        <button class="zoom-btn" id="zoom-out-btn">−</button>
        <button class="zoom-btn" id="zoom-in-btn">+</button>
      </div>
      <div class="panel-header">
        <span class="panel-title">BCR VIP</span>
      </div>
      <div class="info-row">
        <span class="info-label">Bàn đang chọn</span>
        <button class="table-btn" id="current-table-btn" onclick="openTableModal()">Đang tải...</button>
      </div>
      <div class="info-row">
        <span class="info-label">Ván hiện tại</span>
        <span class="info-value" id="van-val">#---</span>
      </div>
      <div class="pred-box">
        <span class="info-label">Dự Đoán</span>
        <span class="info-value res-wait" id="dudoan-val">Đang tải...</span>
      </div>
      <div class="seq-mini" id="seq-mini"></div>
    </div>
  </div>

  <div class="modal-overlay" id="table-modal">
    <div class="modal-box">
      <div class="modal-header">
        <span>Chọn Bàn</span>
        <span class="close-btn" onclick="closeModal('table-modal')">✕</span>
      </div>
      <div class="table-list" id="table-list-container"></div>
    </div>
  </div>

<script>
  const BCR_API_URL = "/api/dudoan";
  
  let tablesCache = [];
  let selectedTable = localStorage.getItem("bcr_selected_table") || "";
  let panelZoom = parseFloat(localStorage.getItem("bcr_zoom")) || 1;

  let predSnapshots = {};
  try { predSnapshots = JSON.parse(localStorage.getItem("bcr_snapshots") || "{}") || {}; } catch(e){}

  function saveSnapshots() { localStorage.setItem("bcr_snapshots", JSON.stringify(predSnapshots)); }
  function setSnapshot(table, round, rec, conf) {
    if (!rec) return;
    predSnapshots[table + ":" + round] = { rec, conf, ts: Date.now() };
    saveSnapshots();
  }
  function getSnapshot(table, round) { return predSnapshots[table + ":" + round] || null; }

  async function fetchData() {
    try {
      const res = await fetch(BCR_API_URL, { cache: "no-store" });
      const payload = await res.json();
      
      // ĐỌC ĐÚNG CẤU TRÚC JSON MỚI (data -> table_id, table_name, lich_su_gan_nhat...)
      const list = payload.data || [];
      if (!list.length) return;

      tablesCache = list;
      renderDashboard(list);
      updateTableOptions(list);
      
      const currentItem = list.find(t => String(t.table_id) === String(selectedTable)) || list[0];
      renderPanel(currentItem);

    } catch (err) { console.error("Lỗi fetch API:", err); }
  }

  function renderDashboard(list) {
    const container = document.getElementById("dashboard-stats");
    const sortedList = [...list].sort((a, b) => {
      if (String(a.table_id) === String(selectedTable)) return -1;
      if (String(b.table_id) === String(selectedTable)) return 1;
      return 0;
    });

    container.innerHTML = sortedList.map(item => {
      const tableName = item.table_name;
      const seq = String(item.lich_su_gan_nhat || "").toUpperCase().split("");
      const currentRound = item.phien_hien_tai || seq.length;
      
      let handsHtml = "";
      let winCount = 0, totalPlayed = 0;
      
      for (let i = 0; i < seq.length; i++) {
        const actual = seq[i];
        const round = currentRound - (seq.length - 1 - i);
        
        let predRec = null, predConf = 0;
        const snap = getSnapshot(tableName, round);
        
        if (snap) { predRec = snap.rec; predConf = snap.conf; }
        else if (i === seq.length - 1 && item.ma_du_doan) {
           predRec = item.ma_du_doan;
           predConf = item.ty_le_tin_cay;
        }

        let checkIcon = "-";
        if (predRec) {
          totalPlayed++;
          if (actual === "T") checkIcon = "Hòa";
          else if (predRec === actual) { checkIcon = "✓"; winCount++; }
          else checkIcon = "✕";
        }

        let pipStr = predConf > 0 ? (predConf / 10).toFixed(1) : "-";
        const predPill = predRec ? '<span class="pill ' + predRec + '">' + predRec + '</span>' : '-';
        const actPill = actual === 'B' ? '<span class="pill B">B</span>' : actual === 'P' ? '<span class="pill P">P</span>' : '<span class="pill T">T</span>';
        const checkCls = checkIcon === '✓' ? 'win' : (checkIcon === '✕' ? 'lose' : 'tie');

        handsHtml += '<div class="hand-row"><div>#' + round + '</div><div>' + actPill + '</div><div>' + predPill + ' <small>(' + pipStr + ')</small></div><div class="chk ' + checkCls + '">' + checkIcon + '</div></div>';
      }

      const winRate = totalPlayed > 0 ? ((winCount / totalPlayed) * 100).toFixed(1) : "0.0";

      return '<div class="table-card"><div class="table-card-header"><span>BÀN ' + tableName + '</span><span class="pip-badge">PIP: ' + winRate + '%</span></div><div class="table-card-body"><div class="hand-row" style="background:#eee;font-weight:900;"><div>Ván</div><div>Kết Quả</div><div>Dự Đoán</div><div>Đối Chiếu</div></div>' + (handsHtml || '<div style="text-align:center;padding:10px;">Chưa có dữ liệu</div>') + '</div></div>';
    }).join("");
  }

  function updateTableOptions(list) {
    const btn = document.getElementById("current-table-btn");
    if (!list.length) { btn.innerHTML = 'KHÔNG CÓ BÀN'; return; }
    
    // Check table_id thay vì table
    if (!selectedTable || !list.some(t => String(t.table_id) === String(selectedTable))) {
      selectedTable = String(list[0].table_id);
      localStorage.setItem("bcr_selected_table", selectedTable);
    }
    const currentItem = list.find(t => String(t.table_id) === String(selectedTable)) || list[0];
    btn.innerHTML = 'BÀN ' + currentItem.table_name;
  }

  function renderPanel(item) {
    if (!item) return;
    // Dùng phien_hien_tai
    document.getElementById("van-val").textContent = '#' + (item.phien_hien_tai || 0);

    const el = document.getElementById("dudoan-val");
    // Dùng ma_du_doan và ty_le_tin_cay
    const code = item.ma_du_doan;
    const conf = Number(item.ty_le_tin_cay);

    if (code === "B") { el.textContent = 'BANKER (' + conf + '%)'; el.className = "info-value res-banker"; }
    else if (code === "P") { el.textContent = 'PLAYER (' + conf + '%)'; el.className = "info-value res-player"; }
    else { el.textContent = "CHỜ..."; el.className = "info-value res-wait"; }

    // Lưu snapshot với key là table_name
    if (code) setSnapshot(item.table_name, item.phien_hien_tai, code, conf);

    const box = document.getElementById("seq-mini");
    // Dùng lich_su_gan_nhat
    const seqStr = String(item.lich_su_gan_nhat || "").toUpperCase();
    box.innerHTML = seqStr.slice(-14).split("").map(c => {
      const cls = c === "B" ? "bead-B" : (c === "P" ? "bead-P" : "bead-T");
      return '<span class="bead ' + cls + '">' + c + '</span>';
    }).join("");
  }

  function openTableModal() {
    const container = document.getElementById("table-list-container");
    container.innerHTML = tablesCache.map(t => 
      '<div class="table-item" onclick="selectTable(\'' + t.table_id + '\')"><span>BÀN ' + t.table_name + '</span><span>Ván ' + (t.phien_hien_tai||0) + '</span></div>'
    ).join("");
    document.getElementById("table-modal").classList.add("active");
  }

  function selectTable(tableId) {
    selectedTable = tableId;
    localStorage.setItem("bcr_selected_table", selectedTable);
    closeModal('table-modal');
    fetchData();
  }

  function closeModal(id) { document.getElementById(id).classList.remove("active"); }

  const clusterEl = document.getElementById("bot-cluster");
  const zoomInBtn = document.getElementById("zoom-in-btn");
  const zoomOutBtn = document.getElementById("zoom-out-btn");

  function applyZoom() { clusterEl.style.transform = "scale(" + panelZoom + ")"; }

  zoomInBtn.addEventListener("click", () => { panelZoom = Math.min(1.8, panelZoom + 0.1); localStorage.setItem("bcr_zoom", panelZoom); applyZoom(); });
  zoomOutBtn.addEventListener("click", () => { panelZoom = Math.max(0.5, panelZoom - 0.1); localStorage.setItem("bcr_zoom", panelZoom); applyZoom(); });

  let isDragging = false, startX, startY, initialLeft, initialTop;
  clusterEl.addEventListener("mousedown", (e) => {
    if (e.target.tagName === "BUTTON") return;
    isDragging = true; startX = e.clientX; startY = e.clientY;
    const rect = clusterEl.getBoundingClientRect();
    initialLeft = rect.left; initialTop = rect.top;
    clusterEl.style.right = "auto";
  });

  document.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    clusterEl.style.left = (initialLeft + e.clientX - startX) + "px";
    clusterEl.style.top = (initialTop + e.clientY - startY) + "px";
  });
  document.addEventListener("mouseup", () => { isDragging = false; });

  clusterEl.addEventListener("touchstart", (e) => {
    if (e.target.tagName === "BUTTON") return;
    isDragging = true; startX = e.touches[0].clientX; startY = e.touches[0].clientY;
    const rect = clusterEl.getBoundingClientRect();
    initialLeft = rect.left; initialTop = rect.top;
    clusterEl.style.right = "auto";
  }, { passive: false });

  document.addEventListener("touchmove", (e) => {
    if (!isDragging) return;
    e.preventDefault();
    clusterEl.style.left = (initialLeft + e.touches[0].clientX - startX) + "px";
    clusterEl.style.top = (initialTop + e.touches[0].clientY - startY) + "px";
  }, { passive: false });
  document.addEventListener("touchend", () => { isDragging = false; });

  applyZoom();
  fetchData();
  setInterval(fetchData, 3000);
</script>
</body>
</html>
`;

app.get('/', (req, res) => {
    res.send(HTML_CONTENT);
});

app.listen(PORT, () => {
    console.log('Server chạy tại port ' + PORT);
});
