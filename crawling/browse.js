// 1. Jalankan BLOK INI DULU sampai muncul "Selesai scroll." (JANGAN paste bareng bagian 2!)
(async () => {
    window.stopScroll = false;
    const totalItem = 1927;
    const delay = (ms) => new Promise((r) => setTimeout(r, ms));
    const selector = '[data-slot="card"]:has(a[href^="/doc/"])';

    let total = 0;

    while (!window.stopScroll) {
        if (total >= totalItem) {
            window.stopScroll = true;
            break;
        }

        const cards = document.querySelectorAll(selector);
        const lastCard = cards[cards.length - 1];
        if (lastCard) {
            lastCard.scrollIntoView({ behavior: 'instant', block: 'center' });
        }
        window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: 'instant',
        });

        await delay(2000);

        total = document.querySelectorAll(selector).length;
    }

    console.log(`Selesai scroll. Total card: ${total}`);
})();

// 2. Jalankan BLOK INI SETELAH "Selesai scroll." muncul di Console
copy(Array.from(document.querySelectorAll('[data-slot="card"]:has(a[href^="/doc/"])')).map((card) => ({
    link: card.querySelector('a[href^="/doc/"]')?.getAttribute('href'),
    judul: card.querySelector('a[href^="/doc/"] > p')?.textContent.trim(),
    subJudul: card.querySelector('a[href^="/doc/"] > h3')?.textContent.trim(),
    download: "pending"
})))