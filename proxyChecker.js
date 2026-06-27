import axios from 'axios';
import { SocksProxyAgent } from 'socks-proxy-agent';
import { HttpProxyAgent } from 'http-proxy-agent';
import pLimit from 'p-limit';
import { parseProxy, getConcurrency } from './utils.js';

const TEST_URL = 'https://httpbin.org/ip';
const TIMEOUT = 10000;

async function checkSingleProxy(proxyStr, aliveProxies) {
  const proxyInfo = parseProxy(proxyStr);
  if (!proxyInfo) return false;

  try {
    let agent;
    const { protocol, host, port, username, password } = proxyInfo;
    const proxyUrl = `${protocol}://${username && password ? `${username}:${password}@` : ''}${host}:${port}`;

    if (protocol === 'socks5') {
      agent = new SocksProxyAgent(proxyUrl);
    } else {
      agent = new HttpProxyAgent(proxyUrl);
    }

    const response = await axios.get(TEST_URL, {
      httpAgent: agent,
      httpsAgent: agent,
      timeout: TIMEOUT,
    });

    if (response.status === 200) {
      console.log(`✅ LIVE: ${proxyStr}`);
      if (!aliveProxies.includes(proxyStr)) {
        aliveProxies.push(proxyStr);
      }
      return true;
    }
  } catch (err) {
    // DIE - im lặng
  }
  return false;
}

export async function checkProxies(proxies, aliveProxies = []) {
  const concurrency = getConcurrency();   // ← Tự động theo CPU/RAM, max 5
  const limit = pLimit(concurrency);
  
  console.log(`🔧 Sử dụng ${concurrency} luồng song song (tùy theo CPU/RAM)`);

  const tasks = proxies.map(proxyStr => 
    limit(() => checkSingleProxy(proxyStr, aliveProxies))
  );

  await Promise.all(tasks);

  const uniqueAlive = [...new Set(aliveProxies)];
  console.log(`✅ Hoàn thành check. Proxy sống: ${uniqueAlive.length}/${proxies.length}`);
  
  return uniqueAlive;
}