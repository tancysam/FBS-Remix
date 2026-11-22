async function returnToOriginal() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id != null) {
    try {
      if (await chrome.tabs.sendMessage(tab.id, "show-original", { frameId: 0 })) return;
    } catch {
      // Tabs outside FBS have no content script to receive the message.
    }
  }
  await chrome.tabs.create({ url: document.getElementById("original").href });
}

for (const link of document.querySelectorAll("a")) {
  link.addEventListener("click", async (event) => {
    event.preventDefault();
    if (link.id === "original") await returnToOriginal();
    else await chrome.tabs.create({ url: link.href });
    window.close();
  });
}
