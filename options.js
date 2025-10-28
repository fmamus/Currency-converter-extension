document.addEventListener("DOMContentLoaded", () => {
  const select = document.getElementById("currency");

  // Kayıtlı hedef para birimini getir
  chrome.storage.sync.get("targetCurrency", (data) => {
    if (data.targetCurrency) select.value = data.targetCurrency;
  });

  // Değiştiğinde kaydet
  select.addEventListener("change", () => {
    chrome.storage.sync.set({ targetCurrency: select.value });
  });
});
