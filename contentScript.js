function showToast(text) {
    if (!document.body) return;

    const existing = document.getElementById("__supercopy_toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "__supercopy_toast";
    toast.textContent = text;

    Object.assign(toast.style, {
        position: "fixed",
        right: "16px",
        top: "16px",
        zIndex: "2147483647",
        background: "rgba(0, 0, 0, 0.85)",
        color: "#fff",
        padding: "8px 12px",
        borderRadius: "4px",
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
        fontSize: "12px",
        boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
        opacity: "0",
        transition: "opacity 0.2s ease-out"
    });

    document.body.appendChild(toast);

    requestAnimationFrame(() => {
        toast.style.opacity = "1";
    });

    setTimeout(() => {
        toast.style.opacity = "0";
        setTimeout(() => {
            toast.remove();
        }, 200);
    }, 1500);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "GET_SELECTION") {
        const selection = window.getSelection().toString();
        chrome.runtime.sendMessage({
            type: "ADD_TO_BUFFER",
            text: selection
        });
    }

    if (message.type === "PASTE_TEXT") {
        const text = message.text || "";
        if (!text) return;

        let pasted = false;
        const el = document.activeElement;

        if (
            el &&
            (el.tagName === "TEXTAREA" ||
                (el.tagName === "INPUT" &&
                    /^(text|search|url|tel|password|email|number)$/i.test(el.type)))
        ) {
            const start = el.selectionStart ?? el.value.length;
            const end = el.selectionEnd ?? start;
            const value = el.value;
            const before = value.slice(0, start);
            const after = value.slice(end);

            el.value = before + text + after;
            const newPos = before.length + text.length;
            el.selectionStart = el.selectionEnd = newPos;
            pasted = true;
        } else if (el && el.isContentEditable) {
            // Try to insert into contentEditable
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0) {
                const range = sel.getRangeAt(0);
                range.deleteContents();
                range.insertNode(document.createTextNode(text));
                range.collapse(false);
                pasted = true;
            }
        }

        if (!pasted) {
            // Fallback: copy to clipboard and let user Ctrl+V
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).catch((err) => {
                    console.error("SuperCopy clipboard write failed:", err);
                });
            }
            showToast("SuperCopy: copied to clipboard (press Ctrl+V to paste).");
        }
    }

    if (message.type === "SHOW_TOAST") {
        showToast(message.message || "");
    }
});