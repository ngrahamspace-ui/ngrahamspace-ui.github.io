document.addEventListener("DOMContentLoaded", () => {
    const photos = Array.from(document.querySelectorAll("[data-adventure-photo]"));
    const viewer = document.getElementById("photoViewer");
    if (!photos.length || !viewer || typeof viewer.showModal !== "function") return;

    const image = document.getElementById("photoViewerImage");
    const video = document.getElementById("photoViewerVideo");
    const position = document.getElementById("photoViewerPosition");
    let current = 0;
    let opener;

    const showPhoto = (index) => {
        video.pause();
        video.removeAttribute("src");
        video.load();
        current = (index + photos.length) % photos.length;
        const photo = photos[current];
        const isVideo = photo.dataset.mediaType === "video";
        video.hidden = !isVideo;
        image.hidden = isVideo;
        if (isVideo) {
            image.removeAttribute("src");
            video.poster = photo.querySelector("img").src;
            video.src = photo.href;
            video.play().catch(() => {});
        } else {
            image.src = photo.href;
            image.alt = photo.querySelector("img").alt;
        }
        position.textContent = `${current + 1} / ${photos.length}`;
    };

    photos.forEach((photo, index) => {
        photo.addEventListener("click", (event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
            event.preventDefault();
            opener = photo;
            showPhoto(index);
            viewer.showModal();
            document.body.classList.add("dialog-open");
        });
    });

    document.getElementById("closePhotoViewer").addEventListener("click", () => viewer.close());
    document.getElementById("previousPhoto").addEventListener("click", () => showPhoto(current - 1));
    document.getElementById("nextPhoto").addEventListener("click", () => showPhoto(current + 1));
    viewer.addEventListener("keydown", (event) => {
        if (event.target === video) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            showPhoto(current + (event.key === "ArrowLeft" ? -1 : 1));
        }
    });
    viewer.addEventListener("close", () => {
        document.body.classList.remove("dialog-open");
        image.removeAttribute("src");
        video.pause();
        video.removeAttribute("src");
        video.load();
        opener?.focus({ preventScroll: true });
    });
});
