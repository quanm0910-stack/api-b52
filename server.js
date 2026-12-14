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
                du_doan: item.du_doan || "", 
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

// Chỉ trả về chữ để test
app.get('/', (req, res) => {
    res.send('API Proxy BCR đang chạy hoàn hảo!');
});

app.listen(PORT, () => {
    console.log('Server chạy tại port ' + PORT);
});
