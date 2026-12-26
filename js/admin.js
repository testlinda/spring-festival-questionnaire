/**
 * Spring Festival Admin Panel
 * Admin dashboard - Image management, message management, configuration management
 */

const app = Vue.createApp({
  // Keep spaces between inline elements, as Vue 2 did (Vue 3 drops them by default)
  compilerOptions: { whitespace: 'preserve' },
  data: () => ({
    // Auth
    isAdmin: false,
    checkingAuth: true,
    userEmail: '',
    
    // Tab
    activeTab: 'addresses',
    
    // Config
    config: {
      images: {
        main: { url: '' }
      },
      imagekit: {
        publicKey: '',
        urlEndpoint: ''
      }
    },
    
    // Messages
    messages: {
      hello: '',
      thankyou: ''
    },
    
    // Addresses
    addresses: [],
    addressesLoaded: false,  // loaded only on request, to keep Apps Script calls low
    sortBy: null,  // 'name', 'zone_id', 'last_update'
    sortOrder: 'asc',  // 'asc' or 'desc'

    // Address card export
    selectedUids: [],
    overflowingUids: [],
    senderInput: { name: '', address: '', phone: '' },  // persisted in localStorage only
    fontStatus: {
      sender: { state: 'none', fileName: '' },     // state: none | loading | ready | error
      recipient: { state: 'none', fileName: '' }
    },
    cardImages: [],  // [{ id, name, url }], used in turn, one per card
    cardBackgrounds: [],  // same shape and turns; covers the whole card
    cardLayout: 'standard',  // 'standard' or 'avoid-text' (rows clear of the template's grey text)
    pageBackground: { state: 'none', fileName: '', url: '', error: '' },  // state: none | loading | ready | error

    // Upload
    uploadProgress: null
  }),
  
  async mounted() {
    console.log('Admin panel initializing...');
    
    // Wait for API Manager initialization
    await window.waitForAPI();

    this.senderInput = window.addressCardExport.loadSender();

    // Check admin permissions
    await this.checkAdminStatus();
  },
  
  computed: {
    /**
     * Get sorted address list
     */
    sortedAddresses() {
      if (!this.addresses || this.addresses.length === 0) {
        return [];
      }
      
      let sorted = [...this.addresses];
      
      if (this.sortBy) {
        sorted.sort((a, b) => {
          let aValue = a[this.sortBy];
          let bValue = b[this.sortBy];
          
          // Handle empty/null values
          if (aValue === '' || aValue === null || aValue === undefined) {
            aValue = '';
          }
          if (bValue === '' || bValue === null || bValue === undefined) {
            bValue = '';
          }
          
          // For last_update, parse as date if not empty
          if (this.sortBy === 'last_update' && aValue !== '' && bValue !== '') {
            aValue = new Date(aValue).getTime() || 0;
            bValue = new Date(bValue).getTime() || 0;
          } else if (typeof aValue === 'string') {
            // Case-insensitive string comparison
            aValue = aValue.toLowerCase();
            bValue = bValue.toLowerCase();
          }
          
          if (aValue < bValue) {
            return this.sortOrder === 'asc' ? -1 : 1;
          }
          if (aValue > bValue) {
            return this.sortOrder === 'asc' ? 1 : -1;
          }
          return 0;
        });
      }
      
      return sorted;
    },

    fontsReady() {
      return this.fontStatus.sender.state === 'ready' && this.fontStatus.recipient.state === 'ready';
    },

    cardSender() {
      const { cleanValue: clean, withSuffix } = window.addressCardExport;
      const sender = this.senderInput;
      return {
        address: clean(sender.address),
        // The phone shares the name line (full-width space), so it adds no third line.
        nameLine: [withSuffix(clean(sender.name), '寄'), clean(sender.phone)].filter(Boolean).join('\u3000')
      };
    },

    senderConfigured() {
      const clean = window.addressCardExport.cleanValue;
      return Boolean(clean(this.senderInput.name) || clean(this.senderInput.address));
    },

    /**
     * Cards in the order the list is displayed (sortedAddresses).
     */
    selectedCards() {
      const { cleanValue: clean, formatZone, withSuffix } = window.addressCardExport;
      const urlInTurn = (images, index) => images.length > 0 ? images[index % images.length].url : '';
      return this.sortedAddresses
        .filter(addr => this.selectedUids.includes(addr._uid))
        .map((addr, index) => {
          const zone = formatZone(clean(addr.zone_id));
          const address = clean(addr.address);
          return {
            uid: addr._uid,
            name: withSuffix(clean(addr.name), '收'),
            zone,
            address,
            isNameOnly: !zone && !address,  // handed over in person: no sender either
            imageUrl: urlInTurn(this.cardImages, index),
            backgroundUrl: urlInTurn(this.cardBackgrounds, index)
          };
        });
    },

    cardPages() {
      const { chunk, CARDS_PER_PAGE } = window.addressCardExport;
      return chunk(this.selectedCards, CARDS_PER_PAGE[this.cardLayout]);
    },

    canPrint() {
      return this.fontsReady && this.selectedCards.length > 0;
    }
  },

  watch: {
    activeTab(newTab) {
      document.body.classList.toggle('print-address-cards', newTab === 'export');
      if (newTab === 'export') {
        this.checkCardOverflow();
      }
    },

    selectedCards() {
      this.checkCardOverflow();
    },

    fontsReady() {
      this.checkCardOverflow();
    },

    senderInput: {
      deep: true,
      handler(sender) {
        if (!window.addressCardExport.saveSender(sender)) {
          this.showToast('寄件者資訊無法儲存在此瀏覽器', 'warning');
        }
        this.checkCardOverflow();
      }
    }
  },

  methods: {
    /**
     * Sort address list
     */
    sortAddresses(field) {
      if (this.sortBy === field) {
        // Toggle sort order if clicking the same field
        this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
      } else {
        // Set new sort field and reset to ascending
        this.sortBy = field;
        this.sortOrder = 'asc';
      }
    },
    
    /**
     * Get sort indicator for column header
     */
    getSortIndicator(field) {
      if (this.sortBy !== field) {
        return '⇅';
      }
      return this.sortOrder === 'asc' ? '↑' : '↓';
    },
    
    /**
     * Check admin permissions
     */
    async checkAdminStatus() {
      try {
        // Get password from localStorage
        const adminPassword = localStorage.getItem('adminPassword');
        
        if (!adminPassword) {
          // Prompt for password
          const password = prompt('請輸入管理員密碼：');
          if (!password) {
            this.isAdmin = false;
            this.checkingAuth = false;
            return;
          }
          
          // Verify password
          const result = await window.apiManager.checkAdmin(password);
          
          if (result.isAdmin) {
            // Save password to localStorage
            localStorage.setItem('adminPassword', password);
            this.isAdmin = true;
            this.userEmail = result.email || 'admin';
          } else {
            this.showToast('密碼錯誤', 'error');
            this.isAdmin = false;
          }
        } else {
          // Use saved password for verification
          const result = await window.apiManager.checkAdmin(adminPassword);
          
          if (result.isAdmin) {
            this.isAdmin = true;
            this.userEmail = result.email || 'admin';
          } else {
            // Password expired, clear and re-enter
            localStorage.removeItem('adminPassword');
            await this.checkAdminStatus();
          }
        }
      } catch (error) {
        console.error('Permission check failed:', error);
        this.isAdmin = false;
      } finally {
        this.checkingAuth = false;
      }
    },
    
    /**
     * Load configuration
     */
    async loadConfig() {
      try {
        const password = localStorage.getItem('adminPassword');
        const result = await window.apiManager.getConfig(password);
        if (result.status === 'ok') {
          this.config = {
            images: result.config.images || {},
            imagekit: result.config.imagekit || { publicKey: '', urlEndpoint: '' }
          };
          console.log('Config loaded:', this.config);
        }
      } catch (error) {
        console.error('Failed to load config:', error);
        this.showToast('載入配置失敗', 'error');
      }
    },
    
    /**
     * Save configuration
     */
    async saveConfig() {
      try {
        const password = localStorage.getItem('adminPassword');
        const result = await window.apiManager.setConfig(this.config, password);
        if (result.status === 'ok') {
          this.showToast('配置已儲存', 'success');
        } else {
          this.showToast('儲存失敗: ' + result.message, 'error');
        }
      } catch (error) {
        console.error('Failed to save config:', error);
        this.showToast('儲存配置失敗', 'error');
      }
    },
    
    /**
     * Load messages
     */
    async loadMessages() {
      try {
        const password = localStorage.getItem('adminPassword');
        const result = await window.apiManager.listMessages(password);
        if (result.status === 'ok' && result.messages) {
          // Convert array to object
          const messagesObj = {};
          result.messages.forEach(msg => {
            messagesObj[msg.type] = msg.message;
          });
          
          this.messages = {
            hello: messagesObj.hello || '',
            thankyou: messagesObj.thankyou || ''
          };
          
          console.log('Messages loaded:', this.messages);
        }
      } catch (error) {
        console.error('Failed to load messages:', error);
        this.showToast('載入訊息失敗', 'error');
      }
    },
    
    /**
     * Save messages
     */
    async saveMessages() {
      try {
        const password = localStorage.getItem('adminPassword');
        
        // Save hello message
        await window.apiManager.setMessage('hello', this.messages.hello, password);
        
        // Save thankyou message
        await window.apiManager.setMessage('thankyou', this.messages.thankyou, password);
        
        this.showToast('訊息已儲存', 'success');
      } catch (error) {
        console.error('Failed to save messages:', error);
        this.showToast('儲存訊息失敗', 'error');
      }
    },
    
    /**
     * Load address list
     */
    async loadAddresses() {
      try {
        const password = localStorage.getItem('adminPassword');
        const result = await window.apiManager.listAddresses(password);
        if (result.status === 'ok') {
          // Ensure addresses is an array (API might return array directly or object)
          let addressList = result.addresses;
          if (Array.isArray(addressList)) {
            this.addresses = addressList;
          } else if (typeof addressList === 'object') {
            // Convert object to array format
            this.addresses = Object.entries(addressList).map(([name, data]) => ({
              name,
              ...data
            }));
          } else {
            this.addresses = [];
          }
          // Backend rows have no id; _uid is stable until the next reload.
          this.addresses = this.addresses.map((addr, i) => ({ ...addr, _uid: i + 1 }));
          this.addressesLoaded = true;
          this.restoreAddressSelection();
          console.log('Address list loaded:', this.addresses.length);
        }
      } catch (error) {
        console.error('Failed to load address list:', error);
        this.showToast('載入地址清單失敗', 'error');
      }
    },
    
    /**
     * Delete address
     */
    async deleteAddress(name) {
      if (!confirm(`確定要刪除 "${name}" 的地址嗎？`)) {
        return;
      }
      
      try {
        const password = localStorage.getItem('adminPassword');
        const result = await window.apiManager.deleteAddress(name, password);
        if (result.status === 'ok') {
          this.showToast('地址已刪除', 'success');
          // Reload list
          await this.loadAddresses();
        } else {
          this.showToast('刪除失敗: ' + result.message, 'error');
        }
      } catch (error) {
        console.error('Failed to delete address:', error);
        this.showToast('刪除地址失敗', 'error');
      }
    },
    
    /**
     * Handle image upload
     */
    async handleImageUpload(event, type) {
      const file = event.target.files[0];
      if (!file) return;
      
      // Check file size (25MB)
      if (file.size > 25 * 1024 * 1024) {
        this.showToast('圖片大小不能超過 25MB', 'error');
        return;
      }
      
      // Check file type (only allow PNG)
      if (file.type !== 'image/png') {
        this.showToast('請上傳 PNG 檔（支援透明背景）', 'error');
        return;
      }
      
      try {
        this.uploadProgress = `正在上傳 ${type} 圖片...`;
        
        // Read file as Base64
        const base64 = await this.readFileAsBase64(file);
        
        // Upload to ImageKit
        const password = localStorage.getItem('adminPassword');
        const result = await window.apiManager.uploadImage(base64, type, password);
        
        if (result.status === 'ok') {
          this.showToast('圖片上傳成功', 'success');
          
          // Reload config to display new image
          await this.loadConfig();
        } else {
          this.showToast('上傳失敗: ' + result.message, 'error');
        }
      } catch (error) {
        console.error('Failed to upload image:', error);
        this.showToast('上傳圖片失敗', 'error');
      } finally {
        this.uploadProgress = null;
        // Clear input
        event.target.value = '';
      }
    },

    /**
     * Clear specific image's CDN cache
     */
    async purgeImageCache(type) {
      const imageUrl = this.config.images?.[type]?.url;
      if (!imageUrl) {
        this.showToast('目前沒有可清除的圖片 URL', 'warning');
        return;
      }
      
      if (!confirm('確定要清除這張圖片的 CDN 快取嗎？')) {
        return;
      }
      
      try {
        this.uploadProgress = `正在清除 ${type} 圖片快取...`;
        const password = localStorage.getItem('adminPassword');
        const result = await window.apiManager.purgeImageCache(type, password, imageUrl);
        
        if (result.status === 'ok') {
          this.showToast('已送出 CDN 清除請求', 'success');
        } else {
          this.showToast('清除失敗: ' + result.message, 'error');
        }
      } catch (error) {
        console.error('Failed to clear cache:', error);
        this.showToast('清除快取失敗', 'error');
      } finally {
        this.uploadProgress = null;
      }
    },
    
    /**
     * Read file as Base64
     */
    readFileAsBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    },
    
    /**
     * Show toast message
     */
    showToast(message, type = 'info') {
      const container = document.getElementById('toast-container');
      const toast = document.createElement('div');
      toast.className = `toast ${type}`;
      
      // Set border color based on type
      const borderColors = {
        success: 'border-green-500',
        error: 'border-red-500',
        warning: 'border-yellow-500',
        info: 'border-blue-500'
      };
      
      toast.innerHTML = `
        <div class="bg-white dark:bg-gray-800 border-l-4 ${borderColors[type]} rounded shadow-lg p-4 max-w-sm">
          <p class="text-sm font-medium text-gray-900 dark:text-white">${message}</p>
        </div>
      `;
      
      container.appendChild(toast);
      
      setTimeout(() => {
        toast.style.animation = 'slideOutRight 0.3s ease-out';
        setTimeout(() => toast.remove(), 300);
      }, 3000);
    },

    /**
     * True when name, zone_id or address is empty or a placeholder such as "not found".
     */
    isIncompleteAddress(addr) {
      const isMissing = window.addressCardExport.isMissing;
      return isMissing(addr.name) || isMissing(addr.zone_id) || isMissing(addr.address);
    },

    selectAllCompleteAddresses() {
      this.selectedUids = this.addresses
        .filter(addr => !this.isIncompleteAddress(addr))
        .map(addr => addr._uid);
      this.saveAddressSelection();
    },

    deselectAllAddresses() {
      this.selectedUids = [];
      this.saveAddressSelection();
    },

    /**
     * Applies the remembered choices. Rows without one get the default, so people
     * who fill in their address later are selected.
     */
    restoreAddressSelection() {
      const { getSelectionKeys, loadSelectionChanges } = window.addressCardExport;
      const keys = getSelectionKeys(this.addresses);
      const changes = loadSelectionChanges();
      this.selectedUids = this.addresses
        .filter((addr, i) => changes.has(keys[i]) ? changes.get(keys[i]) : !this.isIncompleteAddress(addr))
        .map(addr => addr._uid);
    },

    saveAddressSelection() {
      const { getSelectionKeys, saveSelectionChanges } = window.addressCardExport;
      const keys = getSelectionKeys(this.addresses);
      const changes = new Map();
      this.addresses.forEach((addr, i) => {
        const checked = this.selectedUids.includes(addr._uid);
        if (checked === this.isIncompleteAddress(addr)) {
          changes.set(keys[i], checked);
        }
      });
      if (!saveSelectionChanges(changes)) {
        this.showToast('勾選無法儲存在此瀏覽器', 'warning');
      }
    },

    toggleAddressSelection(uid) {
      const idx = this.selectedUids.indexOf(uid);
      if (idx > -1) {
        this.selectedUids.splice(idx, 1);
      } else {
        this.selectedUids.push(uid);
      }
      this.saveAddressSelection();
    },

    async handleFontFile(event, role) {
      const file = event.target.files[0];
      // Reset so picking the same file again still fires change.
      event.target.value = '';
      if (!file) {
        return;
      }

      this.fontStatus[role] = { state: 'loading', fileName: file.name };
      try {
        await window.addressCardExport.loadFontFromFile(role, file);
        this.fontStatus[role] = { state: 'ready', fileName: file.name };
      } catch (error) {
        console.error('Font load failed:', role, error.name);
        this.fontStatus[role] = { state: 'error', fileName: file.name };
        this.showToast('字型檔無法讀取', 'error');
      }
    },

    /**
     * Adds the picked images after the existing ones. File dialogs do not return a
     * reliable order, so each batch is sorted by file name.
     * @param {string} list - 'cardImages' or 'cardBackgrounds'
     */
    async handleCardImageFiles(event, list) {
      const files = Array.from(event.target.files)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      // Reset so picking the same file again still fires change.
      event.target.value = '';

      for (const file of files) {
        try {
          const { url } = await window.addressCardExport.loadImageFromFile(file);
          this[list].push({ id: url, name: file.name, url });
        } catch (error) {
          console.warn('Card image load failed:', error.name);
          this.showToast(`圖片無法讀取：${file.name}`, 'error');
        }
      }
    },

    removeCardImage(list, id) {
      this[list] = this[list].filter(image => image.id !== id);
      URL.revokeObjectURL(id);
    },

    async handlePageBackgroundFile(event) {
      const file = event.target.files[0];
      // Reset so picking the same file again still fires change.
      event.target.value = '';
      if (!file) {
        return;
      }

      this.clearPageBackground();
      this.pageBackground = { state: 'loading', fileName: file.name, url: '', error: '' };
      try {
        const url = await window.addressCardExport.loadBackgroundFromFile(file);
        this.pageBackground = { state: 'ready', fileName: file.name, url, error: '' };
      } catch (error) {
        console.warn('Background load failed:', error.name);
        const message = error instanceof RangeError ? '背景圖不是 A4 直式比例' : '背景圖無法讀取';
        this.pageBackground = { state: 'error', fileName: file.name, url: '', error: message };
        this.showToast(message, 'error');
      }
    },

    clearPageBackground() {
      if (this.pageBackground.url) {
        URL.revokeObjectURL(this.pageBackground.url);
      }
      this.pageBackground = { state: 'none', fileName: '', url: '', error: '' };
    },

    /**
     * Measures clipped cards. Runs only on the export tab: hidden cards measure 0.
     */
    async checkCardOverflow() {
      if (this.activeTab !== 'export') {
        return;
      }
      await this.$nextTick();
      await document.fonts.ready;
      this.overflowingUids = window.addressCardExport.findOverflowingCards(this.$refs.cardSheet);
    },

    async printAddressCards() {
      if (!this.canPrint) {
        return;
      }
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const suffix = this.cardLayout === 'avoid-text' ? '-avoid-text' : '';
      await window.addressCardExport.printCards(`address-cards-${date}${suffix}`);
    }
  }
}).mount('#app');

// Listen for API events
window.addEventListener('api-loading', (e) => {
  const overlay = document.getElementById('loading-overlay');
  if (e.detail.loading) {
    overlay.classList.remove('hidden');
  } else {
    overlay.classList.add('hidden');
  }
});

window.addEventListener('api-message', (e) => {
  if (app && app.showToast) {
    app.showToast(e.detail.message, e.detail.type);
  }
});
