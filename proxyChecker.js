import axios from 'axios';
import { SocksProxyAgent } from 'socks-proxy-agent';
import { HttpProxyAgent } from 'http-proxy-agent';
import pLimit from 'p-limit';
import { parseProxy, getConcurrency } from './utils.js';

const TEST_URL_HTTPBIN = 'https://httpbin.org/ip';
const TIMEOUT = 8000;
const SECONDARY_TIMEOUT = 7000;

// Hàm kiểm tra 1 proxy với httpbin, trả về IP bên ngoài (nếu thành công)
async function checkWithHttpbin(proxyStr, agent) {
  try {
    const res = await axios.get(TEST_URL_HTTPBIN, {
      httpAgent: agent,
      httpsAgent: agent,
      timeout: TIMEOUT,
    });
    if (res.status === 200 && res.data?.origin) {
      return res.data.origin.trim();
    }
  } catch {}
  return null;
}

// Hàm kiểm tra 1 proxy với URL phụ (nếu có)
async function checkWithSecondaryUrl(proxyStr, agent, url) {
  try {
    const res = await axios.get(url, {
      httpAgent: agent,
      httpsAgent: agent,
      timeout: SECONDARY_TIMEOUT,
    });
    return res.status === 200;
  } catch {}
  return false;
}

export async function checkSingleProxy(proxyStr, aliveProxies, serverIp, secondaryTestUrl = null) {
  const proxyInfo = parseProxy(proxyStr);
  if (!proxyInfo) return false;

  const { protocol, host, port, username, password } = proxyInfo;
  const auth = username && password ? `${username}:${password}@` : '';
  const proxyUrl = `${protocol}://${auth}${host}:${port}`;

  let agent;
  try {
    if (protocol === 'socks5') {
      agent = new SocksProxyAgent(proxyUrl);
    } else {
      agent = new HttpProxyAgent(proxyUrl);
    }
  } catch {
    return false;
  }

  // 1. Kiểm tra httpbin & lấy external IP
  const externalIp = await checkWithHttpbin(proxyStr, agent);
  if (!externalIp) return false;

  // 2. So sánh IP (nếu có serverIp) -> loại nếu trùng
  if (serverIp && externalIp === serverIp) {
    console.log(`🔁 IP trùng server, bỏ qua: ${proxyStr}`);
    return false;
  }

  // 3. Kiểm tra URL phụ nếu được yêu cầu
  if (secondaryTestUrl) {
    const ok = await checkWithSecondaryUrl(proxyStr, agent, secondaryTestUrl);
    if (!ok) {
      console.log(`❌ Không truy cập được secondary URL: ${proxyStr}`);
      return false;
    }
  }

  // Pass tất cả
  if (!aliveProxies.includes(proxyStr)) {
    aliveProxies.push(proxyStr);
  }
  console.log(`✅ LIVE: ${proxyStr}`);
  return true;
}

export async function checkProxies(proxies, aliveProxies = [], serverIp = null, secondaryTestUrl = null) {
  const concurrency = getConcurrency();
  const limit = pLimit(concurrency);
  console.log(`🔧 Check với ${concurrency} luồng song song`);

  const tasks = proxies.map(proxy =>
    limit(() => checkSingleProxy(proxy, aliveProxies, serverIp, secondaryTestUrl))
  );

  await Promise.allSettled(tasks);

  const uniqueAlive = [...new Set(aliveProxies)];
  console.log(`✅ Hoàn thành. Còn sống: ${uniqueAlive.length}/${proxies.length}`);
  return uniqueAlive;
}

// Hàm kiểm tra nhanh với một URL cụ thể (dùng cho endpoint /alive_proxy?testUrl=...)
export async function quickTestWithUrl(proxyStr, testUrl) {
  const proxyInfo = parseProxy(proxyStr);
  if (!proxyInfo) return false;

  const { protocol, host, port, username, password } = proxyInfo;
  const auth = username && password ? `${username}:${password}@` : '';
  const proxyUrl = `${protocol}://${auth}${host}:${port}`;

  let agent;
  try {
    if (protocol === 'socks5') {
      agent = new SocksProxyAgent(proxyUrl);
    } else {
      agent = new HttpProxyAgent(proxyUrl);
    }
  } catch {
    return false;
  }

  try {
    const res = await axios.get(testUrl, {
      httpAgent: agent,
      httpsAgent: agent,
      timeout: 5000,
    });
    return res.status === 200;
  } catch {
    return false;
  }
}