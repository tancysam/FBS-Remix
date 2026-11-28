// Kept in chrome.storage.local and read by content.ts. Missing means on.
const AUTO_OPEN = "autoOpen";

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

// The build writes package.json's version into the manifest.
const version = chrome.runtime.getManifest().version;
if (version) {
  const line = document.getElementById("version");
  line.textContent = `Version ${version}`;
  line.hidden = false;
}

const autoOpen = document.getElementById("auto-open");
const hint = document.getElementById("auto-open-hint");
const HINT = hint.textContent;

// Off until the saved value is in, so a quick click cannot be undone by the read arriving after it.
chrome.storage.local.get(AUTO_OPEN).then(
  (saved) => {
    autoOpen.checked = saved[AUTO_OPEN] !== false;
    autoOpen.disabled = false;
  },
  () => {
    hint.textContent = "Could not load this setting. Close this menu and try again.";
  },
);

autoOpen.addEventListener("change", async () => {
  try {
    await chrome.storage.local.set({ [AUTO_OPEN]: autoOpen.checked });
    hint.textContent = HINT;
  } catch {
    autoOpen.checked = !autoOpen.checked;
    hint.textContent = "Could not save. Close this menu and try again.";
  }
});
