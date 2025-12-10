document.addEventListener("DOMContentLoaded", () => {
    const radios = Array.from(document.querySelectorAll('input[name="mode"]'));

    chrome.storage.local.get(["mode"], (result) => {
        const mode = result.mode || "combine";
        const current = radios.find((r) => r.value === mode);
        if (current) current.checked = true;
    });

    radios.forEach((radio) => {
        radio.addEventListener("change", () => {
            if (radio.checked) {
                chrome.storage.local.set({ mode: radio.value });
            }
        });
    });
});