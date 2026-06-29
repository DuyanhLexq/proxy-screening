import fs from 'fs-extra';
import os from 'os';
import axios from 'axios';

// ====================== PARSE PROXY ======================
export function parseProxy(proxyStr) {
  proxyStr = proxyStr.trim();
  if (!proxyStr) return null;

  let protocol = 'http';
  let url = proxyStr;

  if (proxyStr.startsWith('socks5://')) {
    protocol = 'socks5';
    url = proxyStr.replace('socks5://', '');
  } else if (proxyStr.startsWith('http://')) {
    url = proxyStr.replace('http://', '');
  }

  const [authHost, port] = url.split(':');
  let username, password, host;

  if (authHost.includes('@')) {
    [username, password] = authHost.split('@')[0].split(':');
    host = authHost.split('@')[1];
  } else {
    host = authHost;
  }

  return { protocol, host, port: parseInt(port), username, password };
}

// ====================== CONCURRENCY ======================
export function getConcurrency() {
  const cpus = os.cpus().length;
  const freeMemGB = os.freemem() / (1024 * 1024 * 1024);
  let concurrency = Math.floor(cpus * 8); // base on CPU

  if (freeMemGB < 2) concurrency = Math.min(concurrency, 30);
  else if (freeMemGB < 4) concurrency = Math.min(concurrency, 50);
  else concurrency = Math.min(concurrency, 80);

  // Giới hạn cứng: tối thiểu 5, tối đa 50 để tránh quá tải
  return Math.max(5, Math.min(concurrency, 50));
}

// ====================== FILE OPERATIONS ======================
const SOURCE_FILE = 'proxy.txt';
const ALIVE_FILE = 'aliveProxies.json';

export async function loadProxies() {
  try {
    const data = await fs.readFile(SOURCE_FILE, 'utf8');
    return data.split(/\s+/).filter(Boolean);
  } catch {
    console.log('Không tìm thấy proxy.txt, tạo file rỗng');
    await fs.writeFile(SOURCE_FILE, '');
    return [];
  }
}

export async function saveAliveProxies(proxies) {
  await fs.writeFile(ALIVE_FILE, JSON.stringify(proxies, null, 2));
}

export async function appendProxiesToSource(newProxies) {
  // Đọc toàn bộ proxy hiện có, thêm mới (unique), ghi đè
  const current = await loadProxies();
  const combined = [...new Set([...current, ...newProxies])];
  await fs.writeFile(SOURCE_FILE, combined.join('\n'));
}

// ====================== SERVER IP ======================
let cachedServerIp = null;

export async function getServerIp() {
  if (cachedServerIp) return cachedServerIp;
  try {
    const res = await axios.get('https://httpbin.org/ip', { timeout: 5000 });
    cachedServerIp = res.data?.origin?.trim();
    console.log(`🌐 IP máy chủ: ${cachedServerIp}`);
  } catch {
    console.warn('⚠️ Không lấy được IP máy chủ, bỏ qua kiểm tra IP');
    cachedServerIp = null;
  }
  return cachedServerIp;
}