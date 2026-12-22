import { optimizedImage, retryOriginal } from "../utils/optimizedImage.mjs";
import { useEffect, useRef, useState } from "react";
import "../styles/customer/ProductImageGallery.css";

export default function ProductImageGallery({
  product,
  options = [], onSelect,
  discount = 0
}) {
  const linked = options.length > 1;
  const images = linked ? options.map(option => option.image) : [...new Set([
    product.image,
    ...(Array.isArray(product.images) ? product.images : [])
  ].filter(value => typeof value === "string" && value))]
    .slice(0, 4);

  const [selected, setSelected] = useState(0);
  const [failed, setFailed] = useState([]);
  const [zoom, setZoom] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const lastSwipe = useRef(0);

  const dialog = useRef(null);
  const touch = useRef(null);

  const available = images.filter(src => !failed.includes(src));
  const index = linked ? available.indexOf(product.image) : Math.min(selected, Math.max(0, available.length - 1));
  function selectPhoto(position) {
    if (linked) onSelect(options.find(option => option.image === available[position]).id);
    else setSelected(position);
    setZoom(false);
  }
  const current = available[index];

  function changePhoto(step) {
    if (available.length < 2) return;

    selectPhoto(
      (index + step + available.length) % available.length
    );

    setZoom(false);
  }

  function markFailed(src) {
    setFailed(previous =>
      previous.includes(src) ? previous : [...previous, src]
    );
    setZoom(false);
  }

  function openPreview() {
    if (!current || !dialog.current) return;
    if (Date.now() - lastSwipe.current < 350) return;
    setZoom(false);

    if (!dialog.current.open) {
      dialog.current.showModal();
      setPreviewOpen(true);
    }
  }

  function closePreview() {
    dialog.current?.close();
    setPreviewOpen(false);
    setZoom(false);
  }

  function touchStart(event) {
    touch.current = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY
    };
  }

  function touchEnd(event) {
    if (!touch.current) return;

    const dx = event.changedTouches[0].clientX - touch.current.x;
    const dy = event.changedTouches[0].clientY - touch.current.y;

    touch.current = null;

    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      lastSwipe.current = Date.now();
      changePhoto(dx < 0 ? 1 : -1);
    }
  }

  useEffect(() => {
    if (!current && dialog.current?.open) {
      dialog.current.close();
    }
  }, [current]);

  return (
    <section className="pig-gallery" aria-label="Product photos">

      <div className="pig-main"
        onTouchStart={touchStart}
        onTouchEnd={touchEnd}>

        {current ? (
          <button className="pig-image-button"
            type="button"
            onClick={openPreview}
            aria-label="Enlarge product photo">

            <img key={current}
              src={optimizedImage(current, "detail")}
              alt={product.name}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={event=>retryOriginal(event,current,()=>markFailed(current))} />

          </button>
        ) : (
          <div className="pig-empty">
            <svg viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.4"
              aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <circle cx="8" cy="8" r="2"/>
              <path d="m3 17 5-5 4 4 4-5 5 6"/>
            </svg>
            <span>Photo unavailable</span>
          </div>
        )}

        {discount > 0 && (
          <span className="pig-discount">{discount}% OFF</span>
        )}

        {available.length > 1 && (
          <>
            <button type="button"
              className="pig-arrow pig-prev"
              aria-label="Previous photo"
              onClick={() => changePhoto(-1)}>‹</button>

            <button type="button"
              className="pig-arrow pig-next"
              aria-label="Next photo"
              onClick={() => changePhoto(1)}>›</button>
          </>
        )}

        {current && (
          <span className="pig-counter">
            {index + 1} / {available.length}
          </span>
        )}
      </div>

      {available.length > 1 && (
        <div className="pig-thumbnails">
          {available.map((src, position) => (
            <button type="button"
              key={src}
              className={position === index ? "pig-active" : ""}
              aria-label={linked ? options.find(option => option.image === src).unit : "View photo " + (position + 1)}
              aria-pressed={position === index}
              onClick={() => selectPhoto(position)}>

              <img src={optimizedImage(src, "thumbnail")}
                alt=""
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={event=>retryOriginal(event,src,()=>markFailed(src))} />
            </button>
          ))}
        </div>
      )}

      {current && (
        <p className="pig-hint">
          Tap photo to enlarge
        </p>
      )}

      <dialog className="pig-dialog"
        ref={dialog}
        aria-label={product.name + " photo preview"}
        onClose={() => {
          setZoom(false);
          setPreviewOpen(false);
        }}
        onKeyDown={event => {
          if (event.key === "ArrowLeft") changePhoto(-1);
          if (event.key === "ArrowRight") changePhoto(1);
        }}>

        <header className="pig-dialog-header">
          <strong>{product.name}</strong>
          <button type="button"
            autoFocus
            aria-label="Close preview"
            onClick={closePreview}>×</button>
        </header>

        <div className="pig-preview"
          onTouchStart={touchStart}
          onTouchEnd={event => {
            if (!zoom) touchEnd(event);
          }}>

          {previewOpen && current && (
            <img src={optimizedImage(current, "detail")}
              alt={product.name}
              className={zoom ? "pig-zoomed" : ""}
              referrerPolicy="no-referrer"
              onError={event=>retryOriginal(event,current,()=>markFailed(current))} />
          )}
        </div>

        <footer className="pig-dialog-controls">
          <button type="button"
            disabled={available.length < 2}
            onClick={() => changePhoto(-1)}>Previous</button>

          <button type="button"
            onClick={() => setZoom(value => !value)}>
            {zoom ? "Zoom out" : "Zoom in"}
          </button>

          <button type="button"
            disabled={available.length < 2}
            onClick={() => changePhoto(1)}>Next</button>
        </footer>
      </dialog>
    </section>
  );
}
