const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());

const TARGET_API = "http://tools.c17tools.com/?api_proxy=1&page=sexy_baccarat_prediction&t=1795670140420";

app.get('/api/dudoan', async (req, res) => {
    try {
        const response = await fetch(TARGET_API, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            }
        });
        
        if (!response.ok) throw new Error("Lỗi API gốc");
        
        const rawJson = await response.json();
        const rawData = rawJson.data || [];
        
        // MAP DỮ LIỆU SANG CHUẨN JSON BẠN YÊU CẦU
        const mappedData = rawData.map(item => {
            return {
                table: item.table_name || item.table_id,
                result: item.lich_su_gan_nhat || "",
                shoeId: item.table_id || "0",
                round: String(item.phien_hien_tai || 0),
                history_length: (item.lich_su_gan_nhat || "").length,
                du_doan: item.du_doan || "", // "BANKER" hoặc "PLAYER"
                confidence: item.ty_le_tin_cay || 0,
                probB: item.diem_so?.banker ? item.diem_so.banker * 100 : 50,
                probP: item.diem_so?.player ? item.diem_so.player * 100 : 50
            };
        });

        res.json({
            success: true,
            source: "fresh",
            count: mappedData.length,
            data: mappedData
        });
        
    } catch (error) {
        console.error("Lỗi Proxy:", error);
        res.status(500).json({ error: "Không thể lấy dữ liệu", detail: error.message });
    }
});

// Giao diện HTML mẫu (Neo Brutalism)
const HTML_CONTENT = `
<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>BCR Neo-Brutalism</title>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css">
<style>
  :root {
    --bg: #0f0f13;
    --card: #1a1a24;
    --ink: #ffffff;
    --banker: #ff3b30;
    --player: #0a84ff;
    --tie: #ffcc00;
    --border: 3px solid #ffffff;
    --shadow: 4px 4px 0px #ffffff;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background-color: var(--bg);
    color: var(--ink);
    font-family: 'Space Grotesk', sans-serif;
    min-height: 100vh;
    padding: 15px;
  }
  .app { max-width: 450px; margin: 0 auto; }
  
  /* Header */
  .header {
    background: var(--card);
    border: var(--border);
    border-radius: 12px;
    padding: 12px;
    margin-bottom: 15px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    box-shadow: var(--shadow);
  }
  .header h1 { font-size: 1.2rem; text-transform: uppercase; font-family: 'Space Mono', monospace; }

  /* Box Dự đoán */
  .pred-box {
    background: var(--card);
    border: var(--border);
    border-radius: 12px;
    padding: 20px;
    text-align: center;
    margin-bottom: 15px;
    box-shadow: var(--shadow);
  }
  .pred-title { font-size: 0.8rem; color: #aaa; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 10px; }
  .pred-value {
    font-size: 3.5rem;
    font-weight: 700;
    text-transform: uppercase;
    font-family: 'Space Mono', monospace;
    line-height: 1;
    margin-bottom: 10px;
  }
  .pred-value.B { color: var(--banker); }
  .pred-value.P { color: var(--player); }
  .pred-conf { font-size: 0.9rem; color: #00e676; font-weight: 700; }

  /* Cầu (Road) */
  .road-box {
    background: var(--card);
    border: var(--border);
    border-radius: 12px;
    padding: 15px;
    margin-bottom: 15px;
    box-shadow: var(--shadow);
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    justify-content: center;
  }
  .bead {
    width: 24px; height: 24px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-size: 0.7rem; font-weight: 700; color: #fff;
    border: 2px solid #fff;
  }
  .bead.B { background: var(--banker); }
  .bead.P { background: var(--player); }
  .bead.T { background: var(--tie); color: #000; border-color: #000; }

  /* Lịch sử dự đoán */
  .history-box {
    background: var(--card);
    border: var(--border);
    border-radius: 12px;
    padding: 15px;
    box-shadow: var(--shadow);
  }
  .history-title {
    font-size: 0.9rem; font-weight: 700; text-transform: uppercase; color: #ffde00;
    margin-bottom: 15px; display: flex; align-items: center; gap: 8px;
    font-family: 'Space Mono', monospace;
  }
  .history-row {
    display: grid; grid-template-columns: 0.5fr 1fr 1fr 1.2fr;
    align-items: center; text-align: center; padding: 10px 0;
    border-bottom: 1px solid #333; font-size: 0.8rem;
  }
  .history-row:last-child { border-bottom: none; }
  .history-header { color: #888; font-size: 0.7rem; text-transform: uppercase; border-bottom: 2px solid #333; padding-bottom: 8px; }
  
  .van { font-weight: 700; color: #ffde00; }
  .pill { padding: 4px 8px; border-radius: 4px; font-weight: 700; font-size: 0.7rem; text-transform: uppercase; }
  .pill.B { background: rgba(255, 59, 48, 0.2); color: var(--banker); border: 1px solid var(--banker); }
  .pill.P { background: rgba(10, 132, 255, 0.2); color: var(--player); border: 1px solid var(--player); }
  .status-win { color: #00e676; font-weight: 700; }
  .status-wait { color: #888; font-weight: 700; }
  
  .selector-container {
    display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;
  }
  .select-table {
    background: var(--card); color: #fff; border: var(--border); padding: 5px 10px;
    border-radius: 6px; font-family: 'Space Mono', monospace; font-weight: 700;
  }
</style>
</head>
<body>
<div class="app">
  <div class="header">
    <h1>BCR NEO VIP</h1>
    <div class="spill" style="font-size:0.7rem; background:#000; border:2px solid #333; padding:4px 8px; border-radius:4px;">🟢 Live</div>
  </div>

  <div class="selector-container">
    <select id="table-select" class="select-table" onchange="selectTable(this.value)"></select>
    <div style="font-size: 0.7rem; color: #aaa;">Cập nhật 3s/lần</div>
  </div>

  <div class="pred-box">
    <div class="pred-title">Dự đoán phiên tới</div>
    <div class="pred-value" id="pred-val">--</div>
    <div class="pred-conf" id="pred-conf">Đang tải...</div>
  </div>

  <div class="road-box" id="road-box">
    <!-- Cầu sẽ được render ở đây -->
  </div>

  <div class="history-box">
    <div class="history-title"><i class="fas fa-history"></i> LỊCH SỬ DỰ ĐOÁN</div>
    
    <div class="history-row history-header">
      <div>Phiên</div>
      <div>Dự đoán</div>
      <div>Kết quả</div>
      <div>Trạng thái</div>
    </div>
    
    <div id="history-list">
      <!-- Lịch sử sẽ được render ở đây -->
    </div>
  </div>
</div>

<script>
  const API = "/api/dudoan";
  let allTables = [];
  let selectedTableId = "";
  let snapshots = JSON.parse(localStorage.getItem("bcr_snap") || "{}");

  async function fetchData() {
    try {
      const res = await fetch(API + "?_=" + Date.now());
      const json = await res.json();
      
      allTables = json.data || [];
      if (!allTables.length) return;

      // Chọn bàn đầu tiên nếu chưa có
      if (!selectedTableId || !allTables.find(t => t.table === selectedTableId)) {
        selectedTableId = allTables[0].table;
      }

      renderTableOptions();
      renderCurrentTable();
      
    } catch (e) {
      console.error("Lỗi:", e);
    }
  }

  function renderTableOptions() {
    const sel = document.getElementById("table-select");
    sel.innerHTML = allTables.map(t => 
      `<option value="${t.table}" ${t.table === selectedTableId ? 'selected' : ''}>Bàn ${t.table}</option>`
    ).join("");
  }

  function selectTable(id) {
    selectedTableId = id;
    renderCurrentTable();
  }

  function renderCurrentTable() {
    const item = allTables.find(t => t.table === selectedTableId);
    if (!item) return;

    // 1. Render Dự đoán
    const predVal = document.getElementById("pred-val");
    const predConf = document.getElementById("pred-conf");
    const isBanker = item.du_doan === "BANKER";
    const isPlayer = item.du_doan === "PLAYER";

    if (isBanker) {
      predVal.textContent = "CÁI";
      predVal.className = "pred-value B";
    } else if (isPlayer) {
      predVal.textContent = "CON";
      predVal.className = "pred-value P";
    } else {
      predVal.textContent = "CHỜ";
      predVal.className = "pred-value";
    }
    predConf.textContent = `Độ tin cậy: ${item.confidence}%`;

    // Lưu snapshot để check thắng thua
    if (item.du_doan) {
      snapshots[`${item.table}:${item.round}`] = { du_doan: item.du_doan };
      localStorage.setItem("bcr_snap", JSON.stringify(snapshots));
    }

    // 2. Render Cầu (Road)
    const roadBox = document.getElementById("road-box");
    const seq = String(item.result || "").split("");
    roadBox.innerHTML = seq.slice(-20).map(c => 
      `<div class="bead ${c}">${c}</div>`
    ).join("");

    // 3. Render Lịch sử (Từ ván hiện tại lùi về trước)
    const historyList = document.getElementById("history-list");
    let html = "";
    const currentRound = parseInt(item.round) || seq.length;

    // Lấy 6 ván gần nhất để hiện lịch sử
    for (let i = 0; i < 6; i++) {
      const round = currentRound - i;
      if (round <= 0) break;
      
      let ketQua = seq[seq.length - 1 - i] || "--";
      
      // Lấy dự đoán từ bộ nhớ (nếu có)
      let duDoan = "--";
      const snap = snapshots[`${item.table}:${round}`];
      if (snap) duDoan = snap.du_doan === "BANKER" ? "CÁI" : "CON";
      else if (i === 0) duDoan = isBanker ? "CÁI" : (isPlayer ? "CON" : "--"); // Ván hiện tại chưa có kết quả

      let status = "";
      let statusClass = "";
      
      if (i === 0 && ketQua === "--") {
        status = "Đang chờ...";
        statusClass = "status-wait";
      } else {
        const isWin = (duDoan === "CÁI" && ketQua === "B") || (duDoan === "CON" && ketQua === "P");
        const isLose = (duDoan === "CÁI" && ketQua === "P") || (duDoan === "CON" && ketQua === "B");
        
        if (isWin) { status = "HỐT BẠC"; statusClass = "status-win"; }
        else if (isLose) { status = "MẤT TIỀN"; statusClass = "status-wait"; } // Màu xám cho thua
        else { status = "HÒA"; statusClass = "status-wait"; }
      }

      // Format viên thuốc kết quả (B/P)
      let ketQuaHtml = "--";
      if (ketQua === "B") ketQuaHtml = `<span class="pill B">CÁI</span>`;
      else if (ketQua === "P") ketQuaHtml = `<span class="pill P">CON</span>`;

      let duDoanHtml = "--";
      if (duDoan === "CÁI") duDoanHtml = `<span class="pill B">CÁI</span>`;
      else if (duDoan === "CON") duDoanHtml = `<span class="pill P">CON</span>`;

      // Nếu là ván hiện tại đang chờ, chữ CÁI/CON sáng lên
      if (i === 0 && duDoan !== "--") {
         duDoanHtml = `<span class="pill ${duDoan === 'CÁI'?'B':'P'}" style="background: rgba(255,255,255,0.1); color: #fff;">${duDoan}</span>`;
      }

      html += `
        <div class="history-row">
          <div class="van">#${round}</div>
          <div>${duDoanHtml}</div>
          <div>${ketQuaHtml}</div>
          <div class="${statusClass}">${status}</div>
        </div>
      `;
    }
    historyList.innerHTML = html;
  }

  // Chạy lần đầu và lặp lại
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
