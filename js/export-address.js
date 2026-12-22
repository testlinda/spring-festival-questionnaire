/**
 * Address card export: runtime font registration and printing.
 *
 * Fonts are registered with the FontFace API from an ArrayBuffer (user-selected
 * file or a URL from config.json). They never live in the repo or on the site.
 *
 * A FontFace is only valid in the document that registered it, so printing must
 * happen in this page (window.print), never in a window opened with window.open.
 */
(function () {
  const FONT_FAMILIES = {
    sender: 'AddressCard-Sender',
    recipient: 'AddressCard-Recipient'
  };

  // Kept outside Vue data: a FontFace holds the whole font binary.
  const registeredFaces = {
    sender: null,
    recipient: null
  };

  const PLACEHOLDER_VALUES = ['not found'];

  // Sender details are personal data. They stay in this browser's localStorage
  // and must never go into config.json, which is served publicly.
  const SENDER_STORAGE_KEY = 'spring-festival-card-sender';
  const EMPTY_SENDER = { name: '', address: '', phone: '' };

  function assertRole(role) {
    if (!Object.prototype.hasOwnProperty.call(FONT_FAMILIES, role)) {
      throw new Error('Unknown font role: ' + role);
    }
  }

  /**
   * Registers a font for the given role, replacing any font registered before.
   * Rejects when the buffer is not a font the browser can parse.
   */
  async function registerFont(role, buffer) {
    assertRole(role);
    const face = new FontFace(FONT_FAMILIES[role], buffer);
    await face.load();

    if (registeredFaces[role]) {
      document.fonts.delete(registeredFaces[role]);
    }
    document.fonts.add(face);
    registeredFaces[role] = face;
  }

  async function loadFontFromFile(role, file) {
    const buffer = await file.arrayBuffer();
    await registerFont(role, buffer);
  }

  async function loadFontFromUrl(role, url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('Font fetch failed: HTTP ' + response.status);
    }
    const buffer = await response.arrayBuffer();
    await registerFont(role, buffer);
  }

  /**
   * True when the value is empty or a backend placeholder such as "not found".
   */
  function isMissing(value) {
    if (value === null || value === undefined) {
      return true;
    }
    const text = String(value).trim();
    return text === '' || PLACEHOLDER_VALUES.includes(text.toLowerCase());
  }

  function cleanValue(value) {
    return isMissing(value) ? '' : String(value).trim();
  }

  function loadSender() {
    try {
      const saved = JSON.parse(localStorage.getItem(SENDER_STORAGE_KEY) || '{}');
      return {
        name: String(saved.name || ''),
        address: String(saved.address || ''),
        phone: String(saved.phone || '')
      };
    } catch (error) {
      console.error('Sender load failed:', error.name);
      return { ...EMPTY_SENDER };
    }
  }

  /**
   * Returns false when localStorage is unavailable (private mode, quota).
   */
  function saveSender(sender) {
    try {
      localStorage.setItem(SENDER_STORAGE_KEY, JSON.stringify({
        name: sender.name,
        address: sender.address,
        phone: sender.phone
      }));
      return true;
    } catch (error) {
      console.error('Sender save failed:', error.name);
      return false;
    }
  }

  function chunk(list, size) {
    const pages = [];
    for (let i = 0; i < list.length; i += size) {
      pages.push(list.slice(i, i + size));
    }
    return pages;
  }

  /**
   * Returns the data-uid values of cards whose content is clipped.
   * Cards use overflow: hidden, so scrollHeight exceeds clientHeight when clipped.
   */
  function findOverflowingCards(root) {
    if (!root) {
      return [];
    }
    const cards = root.querySelectorAll('[data-card-uid]');
    return Array.from(cards)
      .filter(card => card.scrollHeight > card.clientHeight + 1)
      .map(card => Number(card.getAttribute('data-card-uid')));
  }

  /**
   * Opens the browser print dialog. Chrome uses document.title as the default
   * PDF file name, so the title is swapped for the duration of the dialog.
   */
  async function printCards(fileTitle) {
    await document.fonts.ready;

    const originalTitle = document.title;
    const restoreTitle = () => {
      document.title = originalTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);

    document.title = fileTitle;
    window.print();
  }

  window.addressCardExport = {
    FONT_FAMILIES,
    loadFontFromFile,
    loadFontFromUrl,
    isMissing,
    cleanValue,
    loadSender,
    saveSender,
    chunk,
    findOverflowingCards,
    printCards
  };
})();
