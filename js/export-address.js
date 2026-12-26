/**
 * Address card export: runtime font registration and printing.
 *
 * Fonts are registered with the FontFace API from a file the user picks. They
 * never live in the repo, on the site, or in config.json (which is public):
 * the fonts are commercial and must not be distributed.
 *
 * The page background, card backgrounds and card images are also picked by the user
 * and never uploaded. The page background stays out of the repo: it carries a company name.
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

  // Rows whose checkbox differs from the default (complete rows checked, others
  // not). Only names are stored, and only in this browser.
  const SELECTION_STORAGE_KEY = 'spring-festival-card-selection';

  // Must match the grid rows in css/print-cards.css.
  const CARDS_PER_PAGE = {
    'standard': 10,
    'avoid-text': 6
  };

  // The page background covers a whole A4 portrait page.
  const PAGE_ASPECT_RATIO = 210 / 297;
  const ASPECT_TOLERANCE = 0.01;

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

  /**
   * Returns an object URL and the aspect ratio of an image file. The caller revokes
   * the URL. Rejects when the browser cannot decode the file as an image.
   */
  async function loadImageFromFile(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return { url, ratio: image.naturalWidth / image.naturalHeight };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }

  /**
   * Returns an object URL for the page background image. The caller revokes it.
   * Rejects with a RangeError when the image is not A4 portrait: the card positions
   * only fit the A4 portrait template.
   */
  async function loadBackgroundFromFile(file) {
    const { url, ratio } = await loadImageFromFile(file);
    if (Math.abs(ratio - PAGE_ASPECT_RATIO) > ASPECT_TOLERANCE) {
      URL.revokeObjectURL(url);
      throw new RangeError('Background is not A4 portrait');
    }
    return url;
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

  /**
   * Splits a postal code after the third digit: 103037 -> "103 037", 24244 -> "242 44".
   */
  function formatZone(zone) {
    return zone.replace(/^(\d{3})(\d{2,3})$/, '$1 $2');
  }

  /**
   * Adds an envelope suffix (收 or 寄) after a name, unless it is already there.
   */
  function withSuffix(name, suffix) {
    return name === '' || name.endsWith(suffix) ? name : `${name} ${suffix}`;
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

  /**
   * One key per address, in list order. Backend rows have no id and names can
   * repeat, so the key is the name plus its occurrence: "1:Amy", "2:Amy".
   */
  function getSelectionKeys(addresses) {
    const seen = new Map();
    return addresses.map(({ name }) => {
      const count = (seen.get(name) || 0) + 1;
      seen.set(name, count);
      return `${count}:${name}`;
    });
  }

  /**
   * Returns a Map of selection key -> checked, for rows that differ from the default.
   */
  function loadSelectionChanges() {
    try {
      return new Map(Object.entries(JSON.parse(localStorage.getItem(SELECTION_STORAGE_KEY) || '{}')));
    } catch (error) {
      console.error('Selection load failed:', error.name);
      return new Map();
    }
  }

  /**
   * Returns false when localStorage is unavailable (private mode, quota).
   */
  function saveSelectionChanges(changes) {
    try {
      localStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(Object.fromEntries(changes)));
      return true;
    } catch (error) {
      console.error('Selection save failed:', error.name);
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
    const images = document.querySelectorAll('.card-page img');
    await Promise.all(Array.from(images).map(image => image.decode()));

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
    CARDS_PER_PAGE,
    loadFontFromFile,
    loadImageFromFile,
    loadBackgroundFromFile,
    isMissing,
    cleanValue,
    formatZone,
    withSuffix,
    loadSender,
    saveSender,
    getSelectionKeys,
    loadSelectionChanges,
    saveSelectionChanges,
    chunk,
    findOverflowingCards,
    printCards
  };
})();
