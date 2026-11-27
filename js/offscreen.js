"use strict";

(function () {
	function handleClipboardWrite(text) {
		var ta = document.getElementById("su_clipboard");
		ta.value = text == null ? "" : String(text);
		ta.focus();
		ta.select();
		var ok = document.execCommand("copy");
		ta.value = "";
		return { ok: ok };
	}

	function handleClipboardRead() {
		var ta = document.getElementById("su_clipboard");
		ta.value = "";
		ta.focus();
		document.execCommand("paste");
		var text = ta.value || "";
		ta.value = "";
		return { ok: true, text: text };
	}

	chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
		if (!message || message.target !== "offscreen") {
			return;
		}
		try {
			switch (message.action) {
				case "clipboardWrite":
					sendResponse(handleClipboardWrite(message.text));
					break;
				case "clipboardRead":
					sendResponse(handleClipboardRead());
					break;
				default:
					sendResponse({ ok: false, error: "Unknown offscreen action: " + message.action });
					break;
			}
		} catch (err) {
			sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
		}
	});
})();
