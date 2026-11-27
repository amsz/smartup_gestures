"use strict";

(function () {
	function replaceCdata(str) {
		var newstr = str.indexOf("<![CDATA[") === 0 ? str.replace("<![CDATA[", "") : str;
		if (newstr.length >= 3 && newstr.indexOf("]]>") === newstr.length - 3) {
			newstr = newstr.replace("]]>", "");
		}
		return newstr;
	}

	function sanitizeText(str) {
		return DOMPurify.sanitize(str).toString();
	}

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

	function handleParseRss(xmlStr, defaultImg) {
		var xmlData = (new DOMParser()).parseFromString(xmlStr, "text/xml");
		var titleEl = xmlData.querySelector("channel>title");
		var linkEl = xmlData.querySelector("channel>image>link");
		var urlEl = xmlData.querySelector("channel>image>url");
		var data = {
			title: replaceCdata(titleEl ? sanitizeText(titleEl.textContent) : "noname"),
			link: replaceCdata(linkEl ? sanitizeText(linkEl.textContent) : ""),
			img: replaceCdata(urlEl ? sanitizeText(urlEl.textContent) : (defaultImg || ""))
		};
		var items = xmlData.querySelectorAll("item");
		data.items = [];
		for (var i = 0; i < items.length; i++) {
			var nodes = items[i].childNodes;
			var obj = {};
			for (var ii = 0; ii < nodes.length; ii++) {
				if (nodes[ii].tagName) {
					obj[nodes[ii].tagName.toLowerCase()] = sanitizeText(replaceCdata(nodes[ii].textContent));
				}
			}
			data.items.push(obj);
		}
		return { ok: true, data: data };
	}

	function handleParseLotteryData(htmlStr, startIdx, endIdx) {
		var htmlData = (new DOMParser()).parseFromString(htmlStr, "text/html");
		var tds = htmlData.querySelectorAll("td");
		var data = [];
		for (var i = startIdx; i < endIdx; i++) {
			if (tds[i]) {
				var font = tds[i].querySelector("font");
				data.push(sanitizeText(font ? font.textContent : tds[i].textContent));
			}
		}
		return { ok: true, data: data };
	}

	function handleParseLotteryTerm(htmlStr) {
		var htmlData = (new DOMParser()).parseFromString(htmlStr, "text/html");
		var options = htmlData.querySelectorAll("#no option");
		var data = [];
		for (var i = 0; i < options.length; i++) {
			data.push(sanitizeText(options[i].value));
		}
		return { ok: true, data: data };
	}

	function handleParseBingImage(xmlStr) {
		var data = (new DOMParser()).parseFromString(xmlStr, "text/xml");
		var urlEl = data.querySelector("images>image>url");
		var copyEl = data.querySelector("images>image>copyright");
		var linkEl = data.querySelector("images>image>copyrightlink");
		return {
			ok: true,
			data: {
				id: 0,
				imageURL: "https://www.bing.com" + sanitizeText(urlEl ? urlEl.textContent : ""),
				copyrightString: sanitizeText(copyEl ? copyEl.textContent : ""),
				copyrightURL: sanitizeText(linkEl ? linkEl.textContent : "")
			}
		};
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
				case "parseRss":
					sendResponse(handleParseRss(message.xml, message.defaultImg));
					break;
				case "parseLotteryData":
					sendResponse(handleParseLotteryData(message.html, message.start, message.end));
					break;
				case "parseLotteryTerm":
					sendResponse(handleParseLotteryTerm(message.html));
					break;
				case "parseBingImage":
					sendResponse(handleParseBingImage(message.xml));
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
