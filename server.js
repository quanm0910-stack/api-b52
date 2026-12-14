const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Bật CORS để HTML gọi được API
app.use(cors());

// Link API gốc của bạn
const TARGET_API = "http://tools.c17tools.com/?api_proxy=1&page=sexy_baccarat_prediction&t=1795670140420";

app.get('/api/dudoan', async (req, res) => {
    try {
        const response = await fetch(TARGET_API, {
            headers: {
                // Giả lập User-Agent để API gốc không chặn
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            }
        });
        
        if (!response.ok) throw new Error("Lỗi gọi API gốc");
        
        const data = await response.json();
        res.json(data); // Trả nguyên cục JSON về cho file HTML

    } catch (error) {
        console.error("Lỗi Proxy:", error);
        res.status(500).json({ error: "Không thể lấy dữ liệu" });
    }
});

app.listen(PORT, () => {
    console.log(`Proxy Server chạy tại port ${PORT}`);
});
