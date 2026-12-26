// Travel Hub — Floating Gemini 3.5 Flash Lite Travel Assistant

(function () {
  const API_BASE = window.location.origin;
  const chatHistory = [];
  let isOpen = false;
  let isSending = false;

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderMarkdownLite(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");
  }

  function mountChatWidget() {
    if (document.getElementById("th-chat-fab")) return;

    const fab = document.createElement("button");
    fab.type = "button";
    fab.id = "th-chat-fab";
    fab.className = "th-chat-fab";
    fab.setAttribute("aria-label", "Ask Travel Hub AI");
    fab.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"></path></svg><span>Ask AI</span>`;

    const drawer = document.createElement("aside");
    drawer.id = "th-chat-drawer";
    drawer.className = "th-chat-drawer";
    drawer.setAttribute("aria-label", "Travel Hub AI Assistant");
    drawer.style.display = "none";
    drawer.innerHTML = `
      <div class="th-chat-head">
        <div>
          <strong>Travel Hub AI</strong>
          <span id="th-chat-engine">Powered by Gemini 3.5 Flash Lite</span>
        </div>
        <button type="button" class="th-chat-close" id="th-chat-close" aria-label="Close chat">&times;</button>
      </div>
      <div class="th-chat-body" id="th-chat-body">
        <div class="th-chat-msg is-bot">Namaste! I'm your <strong>Travel Hub AI</strong> assistant. Ask me about India trip routes, ₹ budgets, best seasons, packing lists, hotels, or cancellation policy.</div>
        <div class="th-chat-chips" id="th-chat-chips">
          <button type="button" data-q="Best 3-day Tamil Nadu trip under ₹18,000?">Tamil Nadu 3-day trip</button>
          <button type="button" data-q="Best month to visit Manali for snow?">Manali snow season</button>
          <button type="button" data-q="What is your cancellation and refund policy?">Cancellation policy</button>
        </div>
      </div>
      <form class="th-chat-form" id="th-chat-form">
        <input type="text" id="th-chat-input" placeholder="Ask about routes, budgets, weather..." autocomplete="off" maxlength="600" required>
        <button type="submit" id="th-chat-send" aria-label="Send">Send</button>
      </form>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(drawer);

    const toggle = (force) => {
      isOpen = typeof force === "boolean" ? force : !isOpen;
      drawer.style.display = isOpen ? "flex" : "none";
      fab.classList.toggle("is-open", isOpen);
      if (isOpen) {
        setTimeout(() => document.getElementById("th-chat-input")?.focus(), 80);
      }
    };

    fab.addEventListener("click", () => toggle());
    document.getElementById("th-chat-close").addEventListener("click", () => toggle(false));

    drawer.querySelectorAll("[data-q]").forEach(btn => {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-q") || "";
        document.getElementById("th-chat-chips")?.remove();
        sendMessage(q);
      });
    });

    document.getElementById("th-chat-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("th-chat-input");
      const text = (input.value || "").trim();
      if (!text) return;
      input.value = "";
      document.getElementById("th-chat-chips")?.remove();
      sendMessage(text);
    });
  }

  function appendMsg(role, htmlText) {
    const body = document.getElementById("th-chat-body");
    if (!body) return null;
    const div = document.createElement("div");
    div.className = `th-chat-msg ${role === "user" ? "is-user" : "is-bot"}`;
    div.innerHTML = htmlText;
    body.appendChild(div);
    body.scrollTop = body.scrollHeight;
    return div;
  }

  async function sendMessage(text) {
    if (isSending || !text) return;
    isSending = true;
    const sendBtn = document.getElementById("th-chat-send");
    if (sendBtn) sendBtn.disabled = true;

    appendMsg("user", esc(text));
    const thinkingEl = appendMsg("bot", `<span class="th-chat-typing">Thinking...</span>`);
    chatHistory.push({ role: "user", text });

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history: chatHistory.slice(-6) })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not reach Travel Hub AI.");
      if (thinkingEl) thinkingEl.innerHTML = renderMarkdownLite(data.reply || "Happy to help plan your India trip!");
      const engEl = document.getElementById("th-chat-engine");
      if (engEl && data.engine) engEl.textContent = `Powered by ${data.engine}`;
      chatHistory.push({ role: "assistant", text: data.reply || "" });
    } catch (err) {
      if (thinkingEl) thinkingEl.textContent = "Sorry, I'm temporarily offline. Please try again in a moment.";
    } finally {
      isSending = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountChatWidget);
  } else {
    mountChatWidget();
  }
})();
