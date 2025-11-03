let targetCurrency = "TRY";
chrome.storage.sync.get("targetCurrency", (data) => {
  if (data.targetCurrency) targetCurrency = data.targetCurrency;
});

const symbols = { "$": "USD", "€": "EUR", "£": "GBP", "₺": "TRY", "¥": "JPY" };
const flags = { "USD": "🇺🇸", "EUR": "🇪🇺", "GBP": "🇬🇧", "TRY": "🇹🇷", "JPY": "🇯🇵" };

let lastSelection = "";
let lastSelectionRect = null; // 💾 Atlas için son geçerli konum
let suppressNextMouseup = false; // Dış tık sonrası yeniden açılmayı engelle

document.addEventListener("mousedown", (e) => {
  // Başka bir yere tıklandığında tooltip'i kapat
  const existingTooltip = document.getElementById("atlas-currency-tooltip");
  if (existingTooltip && !existingTooltip.contains(e.target)) {
    fadeOut(existingTooltip);
    // Bu tıklamayı takiben gelecek mouseup'ta yeniden açılmayı engelle
    suppressNextMouseup = true;
  }

  const sel = window.getSelection();
  if (sel && sel.rangeCount) {
    lastSelection = sel.toString().trim();
    lastSelectionRect = sel.getRangeAt(0).getBoundingClientRect();
  }
});

document.addEventListener("mouseup", async (e) => {
  // Az önce dışarı tıklayıp kapattıysak, yeniden açmayı atla
  if (suppressNextMouseup) {
    suppressNextMouseup = false;
    return;
  }
  // Tooltip üzerinde tıklandıysa yeniden oluşturmayı atla (ilk tıklamada feedback'in silinmesini önle)
  const tooltipElOnUp = document.getElementById("atlas-currency-tooltip");
  if (tooltipElOnUp && e && tooltipElOnUp.contains(e.target)) {
    return;
  }
  const sel = window.getSelection();
  const selection = sel.toString().trim() || lastSelection.trim();
  if (!selection) return;

  const match = selection.match(/([$€£¥₺])?\s*([\d.,]+)\s*([A-Za-z]{3}|[$€£¥₺])?/);
  if (!match) return;

  const symbol1 = match[1];
  const amountRaw = match[2];
  const symbol2 = match[3];
  if (!amountRaw) return;

  const hasCurrency =
    (symbol1 && symbols[symbol1]) ||
    (symbol2 && symbols[symbol2]) ||
    selection.match(/\b(USD|EUR|GBP|TRY|JPY)\b/i);
  if (!hasCurrency) return;

  // 🧠 sayı çözümleme
  let normalized = amountRaw;
  if (normalized.includes(",") && normalized.includes(".")) {
    if (normalized.match(/,\d{1,2}$/)) normalized = normalized.replace(/\./g, "").replace(",", ".");
    else if (normalized.match(/\.\d{1,2}$/)) normalized = normalized.replace(/,/g, "");
    else normalized = normalized.replace(/[.,]/g, "");
  } else if (normalized.includes(",") || normalized.includes(".")) {
    const sep = normalized.includes(",") ? "," : ".";
    const parts = normalized.split(sep);
    if (parts[1] && parts[1].length > 2) normalized = normalized.replace(/[.,]/g, "");
    else normalized = normalized.replace(sep, ".");
  }
  const amount = parseFloat(normalized);
  if (isNaN(amount)) return;

  let from = "USD";
  if (symbol1 && symbols[symbol1]) from = symbols[symbol1];
  else if (symbol2 && symbols[symbol2]) from = symbols[symbol2];
  else {
    const codeMatch = selection.match(/[A-Za-z]{3}/);
    if (codeMatch) from = codeMatch[0].toUpperCase();
  }
  if (!from || from === targetCurrency) return;

  try {
    const api = `https://open.er-api.com/v6/latest/${from}`;
    const res = await fetch(api);
    const data = await res.json();
    if (!data || data.result === "error" || !data.rates[targetCurrency]) return;

    const rate = data.rates[targetCurrency];
    const convertedValue = (amount * rate).toLocaleString("tr-TR", {
      style: "currency",
      currency: targetCurrency,
      maximumFractionDigits: 2
    });
    const toFlag = flags[targetCurrency] || "";
    showTooltip(`≈ ${convertedValue} ${toFlag}`, convertedValue);
  } catch (err) {
    console.error("[AtlasCurrency] Döviz çeviri hatası:", err);
  }
});

function showTooltip(text, copyValue) {
  let tooltip = document.getElementById("atlas-currency-tooltip");
  const isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const lang = navigator.language.startsWith("tr") ? "tr" : "en";
  const copyMsg = lang === "tr" ? "Kopyalandı" : "Copied";

  if (!tooltip) {
    tooltip = document.createElement("div");
    tooltip.id = "atlas-currency-tooltip";
    tooltip.innerHTML = `
      <span id="atlas-tooltip-text">${text}</span>
      <span id="atlas-tooltip-feedback"></span>
    `;
    document.body.appendChild(tooltip);
  } else {
    const existingText = tooltip.querySelector("#atlas-tooltip-text");
    if (existingText) existingText.textContent = text;
  }

  // Öğeleri garanti altına al (eski tooltip varsa ekle)
  let textEl = tooltip.querySelector("#atlas-tooltip-text");
  if (!textEl) {
    textEl = document.createElement("span");
    textEl.id = "atlas-tooltip-text";
    textEl.textContent = text;
    tooltip.appendChild(textEl);
  }

  let feedbackEl = tooltip.querySelector("#atlas-tooltip-feedback");
  if (!feedbackEl) {
    feedbackEl = document.createElement("span");
    feedbackEl.id = "atlas-tooltip-feedback";
    tooltip.appendChild(feedbackEl);
  }
  Object.assign(tooltip.style, {
    position: "absolute",
    color: isDark ? "#fff" : "#000",
    background: isDark
      ? "linear-gradient(135deg, rgba(40,40,40,0.85), rgba(0,0,0,0.7))"
      : "linear-gradient(135deg, rgba(255,255,255,0.95), rgba(240,240,240,0.9))",
    padding: "10px 16px",
    borderRadius: "14px",
    fontSize: "15px",
    fontWeight: "500",
    zIndex: 999999,
    pointerEvents: "auto",
    boxShadow: isDark ? "0 8px 20px rgba(0,0,0,0.3)" : "0 6px 16px rgba(0,0,0,0.15)",
    backdropFilter: "blur(12px)",
    border: isDark ? "1px solid rgba(255,255,255,0.1)" : "1px solid rgba(0,0,0,0.08)",
    transition: "opacity 0.25s ease",
    whiteSpace: "nowrap",
    cursor: "pointer",
    opacity: "0"
  });

  // Stil: normal metin
  Object.assign(textEl.style, {
    display: "inline-block",
    transition: "opacity 0.25s ease",
    opacity: "1"
  });

  // Stil: kopyalandı/feedback katmanı (boyutu etkilemez, merkezde)
  Object.assign(feedbackEl.style, {
    position: "absolute",
    inset: "0",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    pointerEvents: "none",
    color: isDark ? "#fff" : "#000",
    fontWeight: "600",
    transition: "opacity 0.25s ease",
    opacity: "0"
  });
  // Eski durumdan kalma genişlik kilidi varsa sıfırla
  tooltip.style.width = "";
  feedbackEl.textContent = "";
  feedbackEl.style.opacity = "0";

  // 🧩 Konum: selection boşsa son geçerli rect’i kullan
  const sel = window.getSelection();
  let rect = null;
  if (sel && sel.rangeCount) {
    const r = sel.getRangeAt(0).getBoundingClientRect();
    if (r && r.width > 0 && r.height > 0) rect = r;
  }
  if (!rect && lastSelectionRect) rect = lastSelectionRect;

  if (rect) {
    const margin = 10; // boşluk
    const tooltipWidth = tooltip.offsetWidth;
    const tooltipHeight = tooltip.offsetHeight;

    // Seçimin merkezine göre hizala
    const centerX = rect.left + rect.width / 2 + window.scrollX;

    // Tercihen üstte göster, sığmazsa altta
    let top = rect.top + window.scrollY - tooltipHeight - margin;
    const viewportTop = window.scrollY + 8;
    if (top < viewportTop) {
      top = rect.bottom + window.scrollY + margin;
    }

    // Yatayda tam ortala ve ekrandan taşmayı engelle
    let left = centerX - tooltipWidth / 2;
    const viewportLeft = window.scrollX + 8;
    const viewportRight = window.scrollX + (document.documentElement.clientWidth || window.innerWidth) - 8;
    const maxLeft = viewportRight - tooltipWidth;
    if (left < viewportLeft) left = viewportLeft;
    if (left > maxLeft) left = Math.max(viewportLeft, maxLeft);

    tooltip.style.top = `${top}px`;
    tooltip.style.left = `${left}px`;
  }

  requestAnimationFrame(() => {
    tooltip.style.opacity = "1";
  });

  let hideTimeout;
  const startHideTimer = () => (hideTimeout = setTimeout(() => fadeOut(tooltip), 4000));
  const stopHideTimer = () => clearTimeout(hideTimeout);
  tooltip.addEventListener("mouseenter", stopHideTimer);
  tooltip.addEventListener("mouseleave", startHideTimer);
  startHideTimer();

  tooltip.onclick = async (e) => {
    e.stopPropagation();
    stopHideTimer();
    // Genişliği kilitle ki "Kopyalandı" boyutu etkilemesin
    const fixedWidth = tooltip.offsetWidth;
    tooltip.style.width = `${fixedWidth}px`;

    // Ana metni söndür, feedback'i merkezde hemen göster
    textEl.style.opacity = "0";
    feedbackEl.textContent = copyMsg;
    // Reflow ile ilk tıklamada görünmeme ihtimalini azalt
    void feedbackEl.getBoundingClientRect();
    feedbackEl.style.opacity = "1";

    // Panoya yazmayı dene ama UI'yı bekletme
    try {
      await navigator.clipboard.writeText(copyValue);
    } catch (err) {
      console.error("Panoya kopyalanamadı:", err);
    }

    // Bir süre sonra eski haline dön ve kilidi kaldır
    setTimeout(() => {
      feedbackEl.style.opacity = "0";
      setTimeout(() => {
        textEl.textContent = text;
        textEl.style.opacity = "1";
        // Genişlik kilidini kaldır, normal akışa dön
        tooltip.style.width = "";
        startHideTimer();
      }, 200);
    }, 1500);
  };
}

function fadeOut(el) {
  el.style.opacity = "0";
  setTimeout(() => el.remove(), 250);
}
