// ========== GỬI LOG LÊN UI ==========
function sendLog(msg) {
  console.log("[BG]", msg);
  chrome.runtime.sendMessage({ type: "LOG", data: msg });
}

// ========== MỞ SIDE PANEL ==========
chrome.action.onClicked.addListener(async (tab) => {
  sendLog("Mở sidepanel...");
  await chrome.sidePanel.open({ windowId: tab.windowId });
});

// ========== RESET UI KHI TRANG ĐƯỢC REFRESH ==========
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    // Gửi lệnh reset UI về sidepanel
    chrome.runtime.sendMessage({ type: "RESET_UI" });
  }
});

// ========== NHẬN LOG TỪ SCRIPT TRONG TRANG ==========
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "AUTO_DL_LOG") {
    sendLog(msg.data);
  }
});

// ========== NHẬN LỆNH TỪ PANEL ==========
chrome.runtime.onMessage.addListener(async (msg, sender, sendResponse) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    sendLog("Không tìm thấy tab hoạt động!");
    return;
  }

  // ---- BẮT ĐẦU TẢI ----
  if (msg.type === "RUN_AUTO_DL") {
    sendLog("Inject script Auto Download 1080p...");
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        // Gửi log từ trang về UI
        const origLog = console.log;
        console.log = (...args) => {
          origLog(...args);
          chrome.runtime.sendMessage({ type: "AUTO_DL_LOG", data: args.join(" ") });
        };

        // Nếu script đã chạy, reset trạng thái stop = false
        if (!window.__AUTO_DL__) {
          window.__AUTO_DL__ = { stop: false, seenBtns: new WeakSet() };
        } else {
          window.__AUTO_DL__.stop = false;
        }

        // --- SCRIPT AUTO DOWNLOAD 1080p ---
        (() => {
          const clickDelay = 1200;
          const betweenScans = 2000;
          const scrollStep = Math.round(window.innerHeight * 0.8);
          const waitAfterScroll = 4000;
          const PAIRS_PER_SCROLL = 10;
          const MAX_WAIT_MS = 300000;
          const ctx = window.__AUTO_DL__;

          async function sleep(ms) {
            let elapsed = 0;
            while (elapsed < ms) {
              if (ctx.stop) return;
              const step = Math.min(500, ms - elapsed);
              await new Promise(r => setTimeout(r, step));
              elapsed += step;
            }
          }

          async function waitFor(xpath, timeout = MAX_WAIT_MS) {
            const interval = 1000;
            const maxTries = Math.ceil(timeout / interval);
            for (let i = 0; i < maxTries; i++) {
              if (ctx.stop) return null;
              const el = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
              if (el) return el;
            //   console.log(`⏳ Chờ phần tử: ${xpath} (${i + 1}/${maxTries})`);
              await sleep(interval);
            }
            console.log(`⚠️ Hết thời gian chờ cho ${xpath}`);
            return null;
          }

          async function scanOnce() {
            const downloadXpath = `//button[@type='button' and @aria-haspopup='menu' and .//i[normalize-space(.)='download'] and .//span[normalize-space(.)='Tải xuống']]`;
            const nodes = document.evaluate(downloadXpath, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
            let count = 0;

            for (let i = 0; i < nodes.snapshotLength; i++) {
              if (ctx.stop) return count;
              const btn = nodes.snapshotItem(i);
              if (!btn || ctx.seenBtns.has(btn)) continue;

              ctx.seenBtns.add(btn);
              btn.scrollIntoView({ block: "center" });
              btn.click();
              console.log(`📥 Đã nhấn nút tải #${count + 1}`);
              await sleep(clickDelay);

              const optionEl = await waitFor(`//div[contains(normalize-space(text()), "(1080p)")]`, 8000);
              if (optionEl) {
                optionEl.click();
                console.log("➡️ Đã chọn (1080p)");
                const linkEl = await waitFor(`//a[contains(normalize-space(.), 'Tải xuống')]`, MAX_WAIT_MS);
                if (linkEl) {
                  linkEl.click();
                  console.log("🎬 Đã click 'Tải xuống'");
                  const closeEl = await waitFor(`//button[normalize-space(.)='Đóng']`, 60000);
                  if (closeEl) closeEl.click();
                  console.log("✅ Đã đóng hộp thoại.");
                }
              }

              count++;
              await sleep(clickDelay);
              if (count >= PAIRS_PER_SCROLL) break;
            }
            return count;
          }

          async function loop() {
            console.log("🚀 Auto Download bắt đầu.");
            let noNewButtonsCount = 0;
            const MAX_NO_NEW_BUTTONS = 5;
            
            while (!ctx.stop) {
              const n = await scanOnce();
              if (n === 0) {
                noNewButtonsCount++;
                console.log(`⚠️ Không thấy nút mới (${noNewButtonsCount}/${MAX_NO_NEW_BUTTONS}). Cuộn xuống...`);
                
                if (noNewButtonsCount >= MAX_NO_NEW_BUTTONS) {
                  console.log("🛑 Đã chạy 5 lần không có nút mới. Tự động dừng.");
                  ctx.stop = true;
                  // Chỉ reset nút, không xóa log
                  chrome.runtime.sendMessage({ type: "RESET_BUTTONS" });
                  break;
                }
                
                window.scrollBy(0, scrollStep);
                await sleep(waitAfterScroll);
              } else {
                noNewButtonsCount = 0; // Reset counter khi tìm thấy nút mới
                console.log(`✅ Đã xử lý ${n} video. Chờ lượt quét tiếp...`);
                await sleep(betweenScans);
              }
            }
            console.log("🟢 Đã dừng hoàn toàn.");
          }

          loop();
        })();
      }
    });
  }

  // ---- DỪNG SCRIPT ----
  if (msg.type === "STOP_AUTO_DL") {
    sendLog("Dừng script Auto Download...");
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        if (window.__AUTO_DL__) window.__AUTO_DL__.stop = true;
        console.log("🛑 Đã dừng script Auto Download 1080p.");
      }
    });
  }
});
