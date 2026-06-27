import fs from 'fs-extra';
import os from 'os';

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

export function getConcurrency() {
  const cpus = os.cpus().length;
  const freeMem = os.freemem() / (1024 * 1024 * 1024); // GB
  let concurrency = Math.floor(cpus * 8); // base on CPU

  if (freeMem < 2) concurrency = Math.min(concurrency, 50);
  else if (freeMem < 4) concurrency = Math.min(concurrency, 100);

  return Math.min(5, Math.min(concurrency, 300)); // giới hạn hợp lý
}

export async function loadProxies() {
  try {
    const data = await fs.readFile('proxy.txt', 'utf8');
    return data.split(/\s+/).filter(Boolean);
  } catch (e) {
    console.error('Không tìm thấy proxy.txt, tạo file rỗng');
    await fs.writeFile('proxy.txt', '');
    return [];
  }
}

export async function saveAliveProxies(proxies) {
  await fs.writeFile('aliveProxies.json', JSON.stringify(proxies, null, 2));
  // Cũng lưu đè proxy.txt với proxy sống
  const txtContent = proxies.join('\n');
  await fs.writeFile('proxy.txt', txtContent);
}