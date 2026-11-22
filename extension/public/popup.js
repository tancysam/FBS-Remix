// Each choice opens in a new tab, then the popup closes. tabs.create needs no permission.
for (const link of document.querySelectorAll("a")) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    chrome.tabs.create({ url: link.href }).then(() => window.close());
  });
}
