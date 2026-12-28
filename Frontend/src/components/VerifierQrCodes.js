import React, { useEffect, useState } from "react";
import Lightbox from "yet-another-react-lightbox";
import "yet-another-react-lightbox/styles.css";
import {
  getOrderVerifierQrCodes,
  getOrderVerifierQrFile,
} from "../api/order.api";
import "./VerifierQrCodes.scss";

// images: [{ key, url, failed }]. No onRemove means view only.
export function QrImageGrid({ images, onRemove, disabled }) {
  const [openKey, setOpenKey] = useState(null);
  const ready = images.filter((image) => image.url);
  const openIndex = ready.findIndex((image) => image.key === openKey);

  return (
    // Keys pressed here must not reach the form, where Enter saves it
    <div className="verifier-qr-list" onKeyDown={(e) => e.stopPropagation()}>
      {images.map((image, index) => (
        <div className="verifier-qr-item" key={image.key}>
          <button
            type="button"
            className="verifier-qr-preview"
            onClick={() => setOpenKey(image.key)}
            disabled={!image.url}
            title="View QR code"
          >
            {image.url ? (
              <img src={image.url} alt={`QR code ${index + 1}`} />
            ) : image.failed ? (
              "Could not load"
            ) : (
              "Loading..."
            )}
          </button>
          {onRemove && (
            <button
              type="button"
              className="verifier-qr-remove"
              onClick={() => onRemove(image)}
              disabled={disabled}
              aria-label={`Remove QR code ${index + 1}`}
              title="Remove"
            >
              ✕
            </button>
          )}
        </div>
      ))}
      <Lightbox
        open={openIndex >= 0}
        close={() => setOpenKey(null)}
        index={Math.max(openIndex, 0)}
        slides={ready.map((image) => ({ src: image.url }))}
        carousel={{ finite: true }}
      />
    </div>
  );
}

// Payment modal: QR codes of the order's current verifier, view only
export function OrderVerifierQrCodes({ orderId, verifierId }) {
  const [images, setImages] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const urls = [];
    setImages(null);
    setFailed(false);
    if (!orderId || !verifierId) {
      setImages([]);
      return undefined;
    }

    const patch = (key, values) =>
      setImages((prev) =>
        (prev || []).map((image) =>
          image.key === key ? { ...image, ...values } : image
        )
      );

    getOrderVerifierQrCodes(orderId)
      .then(({ data }) => {
        if (!active) return;
        setImages(data.map(({ id }) => ({ key: id, url: null })));
        data.forEach(({ id }) => {
          getOrderVerifierQrFile(orderId, id)
            .then((res) => {
              if (!active) return;
              const url = URL.createObjectURL(res.data);
              urls.push(url);
              patch(id, { url });
            })
            .catch(() => active && patch(id, { failed: true }));
        });
      })
      .catch(() => active && setFailed(true));

    return () => {
      active = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [orderId, verifierId]);

  return (
    <div className="form-group verifier-qr-full-row">
      <label>QR Codes</label>
      {failed ? (
        <p className="verifier-qr-note">Could not load QR codes.</p>
      ) : images === null ? (
        <p className="verifier-qr-note">Loading...</p>
      ) : images.length ? (
        <QrImageGrid images={images} />
      ) : (
        <p className="verifier-qr-note">No QR codes on verifier profile</p>
      )}
    </div>
  );
}
