import express from 'express';
import { loadProxies, saveAliveProxies, appendProxiesToSource, getServerIp } from './utils.js';
import { checkProxies, quickTestWithUrl } from './proxyChecker.js';
import pLimit from 'p-limit';

const app = express();
const PORT = 3000;

let aliveProxies = [];
let isChecking = false;
let lastCheckTime = null;
const startTime = Date.now();
let serverIp = null;

// ====================== KHỞI TẠO ======================
async function init() {
  console.log('🚀 Đang kiểm tra proxy ban đầu...');
  isChecking = true;

  // Lấy IP server một lần
  serverIp = await getServerIp();

  const proxies = await loadProxies();
  const secondaryUrl = process.env.SECONDARY_TEST_URL || null;

  if (proxies.length > 0) {
    aliveProxies = await checkProxies(proxies, aliveProxies, serverIp, secondaryUrl);
    await saveAliveProxies(aliveProxies);
    lastCheckTime = new Date();
  }

  isChecking = false;
  console.log(`✅ Khởi tạo xong! Proxy sống: ${aliveProxies.length}`);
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

app.get('/alive_proxy', async (req, res) => {
  const amount = parseInt(req.query.amount) || 20;
  const testUrl = req.query.testUrl; // tùy chọn

  // Nếu có testUrl, thực hiện kiểm tra nhanh trước khi trả về
  let candidates = [...aliveProxies].sort(() => Math.random() - 0.5);
  let resultProxies = [];

  if (testUrl) {
    console.log(`🔍 Kiểm tra nhanh với URL: ${testUrl}`);
    const limit = pLimit(10); // 10 luồng song song cho quick test
    const tests = candidates.slice(0, Math.min(amount * 3, candidates.length)).map(proxy =>
      limit(async () => {
        const ok = await quickTestWithUrl(proxy, testUrl);
        return ok ? proxy : null;
      })
    );
    const outcomes = await Promise.allSettled(tests);
    resultProxies = outcomes
      .filter(p => p.status === 'fulfilled' && p.value)
      .map(p => p.value);
    // Nếu chưa đủ amount, bổ sung thêm từ danh sách còn lại (chưa test)
    if (resultProxies.length < amount) {
      const remaining = candidates.filter(p => !resultProxies.includes(p));
      for (const p of remaining) {
        if (resultProxies.length >= amount) break;
        const ok = await quickTestWithUrl(p, testUrl);
        if (ok) resultProxies.push(p);
      }
    }
    resultProxies = resultProxies.slice(0, amount);
  } else {
    resultProxies = candidates.slice(0, amount);
  }

  res.json({
    success: true,
    isChecking,
    proxies: resultProxies,
    total: aliveProxies.length,
    uptime: Math.floor((Date.now() - startTime) / 1000),
    lastCheck: lastCheckTime ? lastCheckTime.toISOString() : null
  });
});

app.post('/add-proxy', express.json(), async (req, res) => {
  const { proxies } = req.body;
  if (!Array.isArray(proxies)) return res.status(400).json({ error: 'proxies phải là array' });

  // Thêm vào file nguồn (giữ lại để kiểm tra định kỳ)
  await appendProxiesToSource(proxies);

  // Kiểm tra nhanh các proxy mới và thêm vào aliveProxies nếu sống
  const secondaryUrl = process.env.SECONDARY_TEST_URL || null;
  const newAlive = await checkProxies(proxies, [], serverIp, secondaryUrl);
  aliveProxies = [...new Set([...aliveProxies, ...newAlive])];
  await saveAliveProxies(aliveProxies);

  res.json({ success: true, total: aliveProxies.length });
});

// ====================== ĐỊNH KỲ ======================
setInterval(async () => {
  isChecking = true;
  console.log('🔄 Kiểm tra proxy định kỳ...');
  const currentProxies = await loadProxies(); // đọc lại toàn bộ nguồn
  const secondaryUrl = process.env.SECONDARY_TEST_URL || null;
  aliveProxies = await checkProxies(currentProxies, aliveProxies, serverIp, secondaryUrl);
  await saveAliveProxies(aliveProxies);
  lastCheckTime = new Date();
  isChecking = false;
}, 5 * 60 * 1000); // 5 phút

app.listen(PORT, () => {
  console.log(`✅ Server chạy tại http://localhost:${PORT}`);
  init();
});