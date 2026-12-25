/* Makes a small JPEG from any photo the browser can open. It is enough for the AI, and it covers WEBP and GIF too. */
window.NostalgiaPhoto = window.NostalgiaPhoto || {
    small: async function (file) {
        var url = URL.createObjectURL(file);
        try {
            var image = new Image();
            image.src = url;
            await image.decode();
            var scale = Math.min(1, 896 / Math.max(image.naturalWidth, image.naturalHeight));
            var canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            var context = canvas.getContext('2d');
            context.fillStyle = '#fff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', 0.85); });
            if (!blob) throw new Error();
            return blob;
        } catch (_) {
            throw new Error('This photo could not be read. Please try another one.');
        } finally { URL.revokeObjectURL(url); }
    }
};
