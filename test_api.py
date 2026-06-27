import requests
import time

BASE_URL = "http://localhost:3000"

def get_alive_proxies(amount=20):
    resp = requests.get(f"{BASE_URL}/alive_proxy?amount={amount}")
    print(resp.json())

def add_proxies(new_proxies):
    resp = requests.post(f"{BASE_URL}/add-proxy", json={"proxies": new_proxies})
    print(resp.json())

if __name__ == "__main__":
    print("Test API...")
    get_alive_proxies(10)
    
    # Ví dụ add proxy mới
    # add_proxies(["http://1.2.3.4:8080", "socks5://5.6.7.8:1080"])
    
    time.sleep(2)
    get_alive_proxies(5)