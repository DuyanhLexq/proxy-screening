import express from 'express';
import fs from 'fs-extra';
import { checkProxies } from './proxyChecker.js';
import { loadProxies, saveAliveProxies } from './utils.js';

const app = express();
const PORT = 3000;

let aliveProxies = [];
let isChecking = false;
let lastCheckTime = null;
const startTime = Date.now();

async function init() {
  console.log('🚀 Đang kiểm tra proxy ban đầu...');
  isChecking = true;
  
  const proxies = await loadProxies();
  if (proxies.length > 0) {
    aliveProxies = await checkProxies(proxies, aliveProxies); // Truyền aliveProxies để update realtime
    await saveAliveProxies(aliveProxies);
    lastCheckTime = new Date();
  }
  
  isChecking = false;
  console.log(`✅ Hoàn thành khởi tạo! Proxy sống: ${aliveProxies.length}`);
}

// ====================== ROUTES ======================
app.get('/', (req, res) => {
  const uptimeMs = Date.now() - startTime;
  const hours = Math.floor(uptimeMs / 3600000);
  const minutes = Math.floor((uptimeMs % 3600000) / 60000);
  const seconds = Math.floor((uptimeMs % 60000) / 1000);

  const status = isChecking 
    ? '<span style="color: orange;">🔄 Đang kiểm tra proxy...</span>' 
    : '<span style="color: green;">● Đang hoạt động</span>';

  res.send(`
    <!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="UTF-8">
      <title>Proxy Screener</title>
      <style>
        body { font-family: Arial; text-align: center; padding: 40px; background: #f0f8f0; }
        h1 { color: #2e8b57; }
        .info { font-size: 1.2em; margin: 15px; }
      </style>
    </head>
    <body>
      <h1>✅ Proxy Screener Server</h1>
      <p>${status}</p>
      <div class="info">
        <strong>Thời gian sống:</strong> ${hours} giờ ${minutes} phút ${seconds} giây<br>
        <strong>Proxy sống hiện tại:</strong> ${aliveProxies.length}<br>
        ${lastCheckTime ? `<strong>Check lần cuối:</strong> ${lastCheckTime.toLocaleString('vi-VN')}` : ''}
      </div>
      <p><a href="/alive_proxy?amount=30" target="_blank">👉 Lấy 30 Proxy Sống</a></p>
    </body>
    </html>
  `);
});

app.get('/alive_proxy', (req, res) => {
  const amount = parseInt(req.query.amount) || 20;
  const shuffled = [...aliveProxies].sort(() => Math.random() - 0.5);

  res.json({
    success: true,
    isChecking: isChecking,
    proxies: shuffled.slice(0, amount),
    total: aliveProxies.length,
    uptime: Math.floor((Date.now() - startTime) / 1000),
    lastCheck: lastCheckTime ? lastCheckTime.toISOString() : null
  });
});

app.post('/add-proxy', express.json(), async (req, res) => {
  const { proxies } = req.body;
  if (!Array.isArray(proxies)) return res.status(400).json({ error: 'proxies phải là array' });

  aliveProxies = [...new Set([...aliveProxies, ...proxies])];
  await saveAliveProxies(aliveProxies);
  
  res.json({ success: true, total: aliveProxies.length });
});

// Check định kỳ
setInterval(async () => {
  isChecking = true;
  console.log('🔄 Check proxy định kỳ...');
  const currentProxies = await loadProxies();
  aliveProxies = await checkProxies(currentProxies, aliveProxies);
  await saveAliveProxies(aliveProxies);
  lastCheckTime = new Date();
  isChecking = false;
},5 * 60 * 1000);

app.listen(PORT, () => {
  console.log(`✅ Server chạy tại http://localhost:${PORT}`);
  init();
});