import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/customer/CartDrawer.css";

export default function CartDrawer({ children }) {
  const navigate = useNavigate();
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    dialog.showModal();

    return () => {
      if (dialog.open) dialog.close();

      document.body.style.overflow = previousOverflow;

      if (previousFocus?.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  const close = () => {
    // V145_ORDER_SUBMISSION_GUARD
    const busy = dialogRef.current?.querySelector(
      '[aria-busy="true"]'
    );
    if (busy) return;
    navigate(-1);
  };

  return (
    <dialog
      ref={dialogRef}
      className="v145-cart-dialog"
      aria-label="Shopping cart"
      onCancel={event => {
        event.preventDefault();
        close();
      }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;

        const rect = event.currentTarget.getBoundingClientRect();

        if (event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom) {
          close();
        }
      }}
    >
      <button
        type="button"
        className="v145-dialog-close"
        aria-label="Close shopping cart"
        onClick={close}
        autoFocus
      >
        ×
      </button>

      {children}
    </dialog>
  );
}
