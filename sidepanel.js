const logBox = document.getElementById("log");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");

function addLog(msg) {
  const t = new Date().toLocaleTimeString();
  logBox.textContent += `[${t}] ${msg}\n`;
  logBox.scrollTop = logBox.scrollHeight;
}

function resetUI() {
  // Reset về trạng thái ban đầu
  startBtn.style.display = "block";
  stopBtn.style.display = "none";
  logBox.textContent = "";
  addLog("🔄 Trang đã được refresh - UI đã reset");
}

function resetButtons() {
  // Chỉ reset nút, giữ nguyên log
  startBtn.style.display = "block";
  stopBtn.style.display = "none";
}

// --- nhận log từ background ---
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "LOG") addLog(msg.data);
  if (msg.type === "RESET_UI") resetUI();
  if (msg.type === "RESET_BUTTONS") resetButtons();
});

// --- nhận log từ script trong trang (qua background script) ---
// Log từ script trong trang sẽ được gửi qua background script

// --- khi bấm START ---
startBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "RUN_AUTO_DL" });
  addLog("🚀 Bắt đầu tải video 1080p...");
  startBtn.style.display = "none";
  stopBtn.style.display = "block";
});

// --- khi bấm STOP ---
stopBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "STOP_AUTO_DL" });
  addLog("🛑 Đã dừng tải.");
  stopBtn.style.display = "none";
  startBtn.style.display = "block";
});
