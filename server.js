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
                // Nếu API yêu cầu Cookie xác thực, bạn sẽ phải thêm dòng 'Cookie': '...' vào đây
            },
            timeout: 15000 
        });
        
        if (!response.ok) {
            throw new Error("Máy chủ gốc từ chối (Mã: " + response.status + ")");
        }
        
        // Nhận dữ liệu dạng text (phòng trường hợp nó trả về HTML thay vì JSON)
        const textData = await response.text();
        
        // Thử parse sang JSON
        let jsonData;
        try {
            jsonData = JSON.parse(textData);
        } catch (e) {
            return res.status(500).json({ 
                error: "Dữ liệu trả về không phải JSON", 
                html: textData.substring(0, 200) // In ra 200 ký tự đầu để xem nó trả về cái gì
            });
        }

        res.json(jsonData); 
    } catch (error) {
        console.error("Lỗi Proxy:", error.message);
        res.status(500).json({ error: "Bị chặn (401)", detail: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server chạy tại port ${PORT}`);
});
