const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());

// Link API gốc của bạn
const TARGET_API = "http://tools.c17tools.com/?api_proxy=1&page=sexy_baccarat_prediction&t=1795670140420";

// Giao diện HTML (Đã rút gọn để không bị lỗi cú pháp)
const HTML_CONTENT = `
<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>JOYBOY BCR</title>
<style>
  body { font-family: sans-serif; background: #f4f0ea; text-align: center; padding: 50px; }
  h1 { color: #111; text-transform: uppercase; }
  .btn { padding: 10px 20px; background: #ffde00; border: 3px solid #111; font-weight: bold; cursor: pointer; box-shadow: 4px 4px 0 #111; margin-top: 20px; }
  .btn:active { transform: translate(4px, 4px); box-shadow: none; }
</style>
</head>
<body>
  <h1>HỆ THỐNG BCR ĐANG CHẠY</h1>
  <p>API Proxy đã hoạt động. Hãy bấm nút bên dưới để xem dữ liệu.</p>
  <button class="btn" onclick="window.location.href='/api/dudoan'">Xem API JSON</button>
</body>
</html>
`;

app.get('/', (req, res) => {
    res.send(HTML_CONTENT);
});

// Endpoint API (Đã thêm Headers chống chặn)
app.get('/api/dudoan', async (req, res) => {
    try {
        const response = await fetch(TARGET_API, {
            method: 'GET',
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'application/json, text/plain, */*',
                'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
                'Origin': 'http://tools.c17tools.com',
                'Referer': 'http://tools.c17tools.com/'
            },
            timeout: 10000 // Giới hạn thời gian chờ 10s
        });
        
        if (!response.ok) {
            throw new Error("Máy chủ gốc trả về lỗi: " + response.status);
        }
        
        const data = await response.json();
        res.json(data); 
    } catch (error) {
        console.error("Lỗi Proxy:", error);
        // Trả về lỗi rõ ràng hơn để dễ debug
        res.status(500).json({ 
            error: "Không thể lấy dữ liệu", 
            detail: error.message 
        });
    }
});

app.listen(PORT, () => {
    console.log(`Server chạy tại port ${PORT}`);
});
