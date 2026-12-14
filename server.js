const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Bật CORS để Tool HTML (chạy ở bất kỳ đâu) đều có thể lấy dữ liệu
app.use(cors());

// Link API gốc của bạn (lấy từ ảnh)
const TARGET_API = "https://segaykhongche.onrender.com/api/dudoan";

// Tạo endpoint /api/dudoan cho Tool HTML gọi vào
app.get('/api/dudoan', async (req, res) => {
    try {
        const response = await fetch(TARGET_API, {
            headers: {
                // Giả lập User-Agent của trình duyệt để tránh bị API gốc chặn
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            }
        });
        
        if (!response.ok) {
            throw new Error(`Lỗi từ API gốc: ${response.status}`);
        }

        const data = await response.json();
        
        // Trả nguyên vẹn cấu trúc JSON (bao gồm success, source, count, data)
        // về cho Tool HTML
        res.json(data);
        
    } catch (error) {
        console.error("Lỗi Proxy:", error);
        res.status(500).json({ error: "Không thể lấy dữ liệu từ máy chủ gốc" });
    }
});

// Route mặc định để kiểm tra server sống hay chết
app.get('/', (req, res) => {
    res.send('Proxy API BCR đang chạy ổn định!');
});

app.listen(PORT, () => {
    console.log(`Server đang chạy tại port ${PORT}`);
});
