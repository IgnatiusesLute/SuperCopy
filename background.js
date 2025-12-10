// ---------------- Storage helpers ----------------

async function getBuffer() {
    return new Promise((resolve) => {
        chrome.storage.local.get(["multiCopyBuffer"], (result) => {
            resolve(result.multiCopyBuffer || "");
        });
    });
}

async function setBuffer(value) {
    return new Promise((resolve) => {
        chrome.storage.local.set({ multiCopyBuffer: value }, () => resolve());
    });
}

async function getStack() {
    return new Promise((resolve) => {
        chrome.storage.local.get(["multiCopyStack"], (result) => {
            const stack = result.multiCopyStack;
            resolve(Array.isArray(stack) ? stack : []);
        });
    });
}

async function setStack(stack) {
    return new Promise((resolve) => {
        chrome.storage.local.set({ multiCopyStack: stack }, () => resolve());
    });
}

// mode: "combine" | "combine_clear" | "stack" | "queue"
async function getMode() {
    return new Promise((resolve) => {
        chrome.storage.local.get(["mode"], (result) => {
            const mode = result.mode;
            if (
                mode === "combine" ||
                mode === "combine_clear" ||
                mode === "stack" ||
                mode === "queue"
            ) {
                resolve(mode);
            } else {
                resolve("combine"); // default
            }
        });
    });
}

// ---------------- Utilities ----------------

function isSpecialPage(url) {
    if (!url) return true;
    return (
        url.startsWith("chrome://") ||
        url.startsWith("brave://") ||
        url.startsWith("edge://") ||
        url.startsWith("about:") ||
        url.startsWith("chrome-extension://")
    );
}

function showToastInTab(tabId, message) {
    if (!tabId) return;
    chrome.tabs.sendMessage(tabId, { type: "SHOW_TOAST", message });
}

// ---------------- Commands ----------------

chrome.commands.onCommand.addListener(async (command) => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return;

    if (isSpecialPage(tab.url)) {
        showToastInTab(tab.id, "SuperCopy: cannot run on this page.");
        return;
    }

    const mode = await getMode();

    if (command === "add_selection") {
        // Ctrl+Shift+C – capture selection
        chrome.tabs.sendMessage(tab.id, { type: "GET_SELECTION" });

    } else if (command === "smart_paste") {
        // Ctrl+Shift+V – behavior depends on mode
        if (mode === "stack") {
            // LIFO
            const stack = await getStack();
            if (!stack.length) {
                showToastInTab(tab.id, "SuperCopy: stack is empty.");
                return;
            }

            const top = stack[stack.length - 1];
            stack.pop();
            await setStack(stack);

            chrome.tabs.sendMessage(tab.id, { type: "PASTE_TEXT", text: top });

            const msg =
                stack.length > 0
                    ? `SuperCopy: pasted from stack (${stack.length} left).`
                    : "SuperCopy: pasted last item from stack (now empty).";
            showToastInTab(tab.id, msg);

        } else if (mode === "queue") {
            // FIFO
            const stack = await getStack(); // reuse same array
            if (!stack.length) {
                showToastInTab(tab.id, "SuperCopy: queue is empty.");
                return;
            }

            const first = stack[0];
            stack.shift();
            await setStack(stack);

            chrome.tabs.sendMessage(tab.id, { type: "PASTE_TEXT", text: first });

            const msg =
                stack.length > 0
                    ? `SuperCopy: pasted from queue (${stack.length} left).`
                    : "SuperCopy: pasted last item from queue (now empty).";
            showToastInTab(tab.id, msg);

        } else {
            // combine / combine_clear
            const buffer = await getBuffer();
            if (!buffer) {
                showToastInTab(tab.id, "SuperCopy: buffer is empty.");
                return;
            }

            chrome.tabs.sendMessage(tab.id, { type: "PASTE_TEXT", text: buffer });

            if (mode === "combine_clear") {
                await setBuffer("");
                await setStack([]);
                showToastInTab(tab.id, "SuperCopy: pasted & cleared.");
            } else {
                showToastInTab(tab.id, "SuperCopy: pasted combined text.");
            }
        }

    } else if (command === "clear_all") {
        // Ctrl+Shift+X – clear buffer & stack
        await setBuffer("");
        await setStack([]);
        showToastInTab(tab.id, "SuperCopy: buffer & stack cleared.");
    }
});

// ---------------- Messages from contentScript ----------------

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "ADD_TO_BUFFER") {
        (async () => {
            const newPart = (message.text || "").trim();
            if (!newPart) {
                if (sender.tab && sender.tab.id) {
                    showToastInTab(sender.tab.id, "SuperCopy: no text selected.");
                }
                return;
            }

            // Always update both buffer and stack so you can switch modes freely
            const currentBuffer = await getBuffer();
            const combined = currentBuffer ? currentBuffer + " " + newPart : newPart;
            await setBuffer(combined);

            const stack = await getStack();
            stack.push(newPart);
            await setStack(stack);

            if (sender.tab && sender.tab.id) {
                showToastInTab(sender.tab.id, "SuperCopy: captured selection.");
            }
        })();

        return true;
    }
});