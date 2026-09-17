/**
 * Professional ERP / Excel style Enter-key navigation utility.
 * Allows rapid hands-free data entry across inputs, selects, and searchable dropdowns.
 * 
 * Behavior:
 * - Enter: moves focus to the next input field and auto-selects its text.
 * - Shift + Enter: moves focus to the previous input field and auto-selects its text.
 * - Respects disabled, hidden, read-only elements and containers with data-no-enter-nav="true".
 * - When reaching the last field, triggers onLastElement callback (e.g. to automatically add a new row).
 */

export function focusAndSelect(el) {
  if (!el) return;
  try {
    el.focus();
    const tag = el.tagName.toLowerCase();
    if (tag === 'input') {
      const type = (el.type || 'text').toLowerCase();
      // Only call select() on types that support text selection
      if (!['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'hidden', 'image', 'range', 'color', 'date', 'time', 'datetime-local'].includes(type)) {
        el.select();
        setTimeout(() => {
          try { el.select(); } catch (err) {}
        }, 10);
      }
    } else if (tag === 'textarea') {
      el.select();
    }
  } catch (err) {
    // Fallback: focus was already called
  }
}

/**
 * Returns all navigable interactive elements inside a container.
 */
export function getNavigableElements(container) {
  if (!container) return [];

  const selector = [
    'input:not([type="hidden"]):not([type="file"]):not([disabled]):not([readonly])',
    'select:not([disabled])',
    'textarea:not([disabled]):not([readonly])',
    'button[data-enter-nav="true"]:not([disabled])'
  ].join(', ');

  const rawElements = Array.from(container.querySelectorAll(selector));

  return rawElements.filter(el => {
    // Exclude any element inside a container with data-no-enter-nav="true"
    if (el.closest('[data-no-enter-nav="true"]')) return false;
    if (el.getAttribute('data-no-enter-nav') === 'true') return false;
    if (el.getAttribute('tabindex') === '-1' || el.tabIndex === -1) return false;

    // Check visibility
    return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  });
}

/**
 * Handles Enter key on container level.
 * Returns true if navigation was handled.
 */
export function handleEnterKeyNavigation(e, container, onLastElement) {
  if (e.key !== 'Enter') return false;

  const target = e.target;
  if (!target) return false;

  const tag = target.tagName.toLowerCase();

  // If inside a textarea, allow normal newline unless Ctrl+Enter is used
  if (tag === 'textarea' && !e.ctrlKey) {
    return false;
  }

  // If inside an open dropdown popover, let the dropdown handle selection
  if (target.closest('[data-dropdown-open="true"]')) {
    return false;
  }

  // Ignore standard action buttons (e.g. Delete, Move, Save, Forward)
  if (tag === 'button' && target.getAttribute('data-enter-nav') !== 'true') {
    return false;
  }

  const elements = getNavigableElements(container);
  let currentIndex = elements.indexOf(target);

  if (currentIndex === -1) {
    if (e.shiftKey) {
      // Find the nearest preceding navigable element
      for (let i = elements.length - 1; i >= 0; i--) {
        if (target.compareDocumentPosition(elements[i]) & Node.DOCUMENT_POSITION_PRECEDING) {
          e.preventDefault();
          focusAndSelect(elements[i]);
          return true;
        }
      }
    } else {
      // Find the nearest following navigable element
      for (let i = 0; i < elements.length; i++) {
        if (target.compareDocumentPosition(elements[i]) & Node.DOCUMENT_POSITION_FOLLOWING) {
          e.preventDefault();
          focusAndSelect(elements[i]);
          return true;
        }
      }
    }
    return false;
  }

  e.preventDefault();

  if (e.shiftKey) {
    // Shift + Enter: move to previous field
    const prevIndex = currentIndex - 1;
    if (prevIndex >= 0) {
      focusAndSelect(elements[prevIndex]);
      return true;
    }
    return false;
  } else {
    // Enter: move to next field
    const nextIndex = currentIndex + 1;
    if (nextIndex < elements.length) {
      focusAndSelect(elements[nextIndex]);
      return true;
    } else if (typeof onLastElement === 'function') {
      // Last field in container: call handler (e.g. to add a new row)
      onLastElement();
      return true;
    }
    return false;
  }
}

/**
 * Moves focus to the next field following a specific element.
 */
export function advanceFocusFrom(currentElement, container, onLastElement) {
  if (!currentElement) return false;

  const root = container || currentElement.closest('[data-enter-container="true"]') || document.body;
  const elements = getNavigableElements(root);
  let currentIndex = elements.indexOf(currentElement);

  if (currentIndex === -1) {
    for (let i = 0; i < elements.length; i++) {
      if (currentElement.compareDocumentPosition(elements[i]) & Node.DOCUMENT_POSITION_FOLLOWING) {
        focusAndSelect(elements[i]);
        return true;
      }
    }
    return false;
  }

  const nextIndex = currentIndex + 1;
  if (nextIndex < elements.length) {
    focusAndSelect(elements[nextIndex]);
    return true;
  } else if (typeof onLastElement === 'function') {
    onLastElement();
    return true;
  }
  return false;
}
