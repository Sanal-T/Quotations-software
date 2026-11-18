import React from 'react';
import Lightbox from 'yet-another-react-lightbox';
import 'yet-another-react-lightbox/styles.css';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import Thumbnails from 'yet-another-react-lightbox/plugins/thumbnails';
import 'yet-another-react-lightbox/plugins/thumbnails.css';
import Fullscreen from 'yet-another-react-lightbox/plugins/fullscreen';
import Download from 'yet-another-react-lightbox/plugins/download';
import Captions from 'yet-another-react-lightbox/plugins/captions';
import 'yet-another-react-lightbox/plugins/captions.css';
import Counter from 'yet-another-react-lightbox/plugins/counter';
import 'yet-another-react-lightbox/plugins/counter.css';
import Rotate from 'yet-another-react-lightbox/plugins/rotate';

/**
 * Production-Standard High-Resolution Image Preview & Lightbox Modal
 * Powered by yet-another-react-lightbox with Zoom, Thumbnails, Fullscreen,
 * Rotate, Download, Captions, and Counter plugins.
 */
export default function ImagePreviewModal({
  isOpen,
  onClose,
  images = [],
  initialIndex = 0,
  productTitle = ''
}) {
  const slides = (Array.isArray(images) ? images : [])
    .map((item, idx) => {
      if (typeof item === 'string') {
        return {
          src: item,
          title: `Image ${idx + 1}`,
          description: productTitle ? `Product: ${productTitle}` : undefined
        };
      }
      return {
        src: item?.url || item?.src || '',
        title: item?.title || `Image ${idx + 1}`,
        description: productTitle ? `Product: ${productTitle}` : undefined
      };
    })
    .filter(item => Boolean(item.src));

  if (!isOpen || slides.length === 0) return null;

  const validIndex = Math.max(0, Math.min(initialIndex, slides.length - 1));

  return (
    <Lightbox
      open={isOpen}
      close={onClose}
      index={validIndex}
      slides={slides}
      plugins={[Zoom, Thumbnails, Fullscreen, Download, Captions, Counter, Rotate]}
      zoom={{
        maxZoomPixelRatio: 4,
        zoomInMultiplier: 1.5,
        doubleTapDelay: 300,
        doubleClickDelay: 300,
        doubleClickMaxStops: 2,
        keyboardMoveOffset: 50,
        wheelZoomDistanceFactor: 100,
        pinchZoomDistanceFactor: 100,
        scrollToZoom: true
      }}
      thumbnails={{
        position: 'bottom',
        width: 88,
        height: 64,
        border: 2,
        borderRadius: 10,
        padding: 4,
        gap: 12,
        showToggle: slides.length > 1
      }}
      captions={{
        showToggle: true,
        descriptionTextAlign: 'center'
      }}
      counter={{
        container: { style: { top: 16, left: 16 } }
      }}
      styles={{
        root: {
          '--yarl__color_backdrop': 'rgba(11, 15, 25, 0.92)'
        },
        container: {
          backdropFilter: 'blur(16px)'
        }
      }}
      animation={{
        fade: 240,
        swipe: 280
      }}
      controller={{
        closeOnPullDown: true,
        closeOnBackdropClick: true
      }}
    />
  );
}
