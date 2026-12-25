// Hidden entrance: this many clicks on the title, each within the pause, open the admin page.
const ADMIN_CLICKS = 5;
const ADMIN_CLICK_PAUSE = 2000; // ms

var app = Forest.install(Vue.createApp({
  // Keep spaces between inline elements, as Vue 2 did (Vue 3 drops them by default)
  compilerOptions: { whitespace: 'preserve' },
  data() {
    return {
		hello: "",
		userName: "",
		address: "",
		zone_id: "",
		mdf: null,
		search_loading: false,
		search_done: false,
		send_status: "",
		send_loading: false,
		send_lock: false,
		send_done: false,
		send_ok: false,
			errors: {
				name: "",
				zone_id: "",
				address: ""
			},
			validationRules: {
				name: { minLength: 2, maxLength: 50, required: true },
				zoneId: { pattern: "^[0-9]{3,6}$", required: true },
				address: { minLength: 5, maxLength: 200, required: true }
			},
		// Images from config
		mainSrc: "",
		footSrc: "",
		letter_open: false,
		art_loaded: false,
		art_seen: false, // the bear jumps out once the envelope opening is on screen
		searchedName: "",
		search_status: 'ok',
		preventConfirm: false
    };
  },
  async beforeMount(){
	  await window.waitForAPI();
	  await this.loadMessages();
	  await this.loadImagesFromConfig();
	  this.loadValidationRules();
  },
	mounted() {
		Forest.ready.then(() => { this.letter_open = true; });
		this.watchArt();
	},
	computed: {
		nextLabel() {
			if (this.mdf === false) return "確認送出 →";
			return this.preventConfirm ? "新增地址 →" : "下一步 →";
		}
	},
	watch: {
		// The result belongs to the searched name: drop it once the name changes,
		// otherwise one person's address could be sent under another name.
		userName(name) {
			this.errors.name = "";
			if (this.search_done && name.trim() !== this.searchedName) {
				this.search_done = false;
				this.send_done = false;
				this.mdf = null;
			}
		}
	},
  methods: {

	countTitleClick() {
		clearTimeout(this.titleClickTimer);
		this.titleClicks = (this.titleClicks || 0) + 1;
		if (this.titleClicks >= ADMIN_CLICKS) {
			this.titleClicks = 0;
			location.href = "admin.html";
			return;
		}
		this.titleClickTimer = setTimeout(() => { this.titleClicks = 0; }, ADMIN_CLICK_PAUSE);
	},

	loadValidationRules() {
		const rules = window.apiManager?.config?.validation;
		if (!rules) return;
		this.validationRules = {
			name: {
				minLength: rules.name?.minLength ?? this.validationRules.name.minLength,
				maxLength: rules.name?.maxLength ?? this.validationRules.name.maxLength,
				required: rules.name?.required ?? this.validationRules.name.required
			},
			zoneId: {
				pattern: rules.zoneId?.pattern ?? this.validationRules.zoneId.pattern,
				required: rules.zoneId?.required ?? this.validationRules.zoneId.required
			},
			address: {
				minLength: rules.address?.minLength ?? this.validationRules.address.minLength,
				maxLength: rules.address?.maxLength ?? this.validationRules.address.maxLength,
				required: rules.address?.required ?? this.validationRules.address.required
			}
		};
	},

	clearErrors() {
		this.errors = { name: "", zone_id: "", address: "" };
	},

	validateName(name) {
		const trimmed = (name || "").trim();
		const { required, minLength, maxLength } = this.validationRules.name;
		if (required && !trimmed) return "請輸入姓名";
		if (trimmed.length < minLength) return `姓名至少需 ${minLength} 字`;
		if (trimmed.length > maxLength) return `姓名請勿超過 ${maxLength} 字`;
		return "";
	},

	validateZone(zone) {
		const trimmed = (zone || "").trim();
		const { required, pattern } = this.validationRules.zoneId;
		if (required && !trimmed) return "請輸入郵遞區號";
		const re = new RegExp(pattern);
		if (trimmed && !re.test(trimmed)) return "郵遞區號格式不正確";
		return "";
	},

	validateAddress(address) {
		const trimmed = (address || "").trim();
		const { required, minLength, maxLength } = this.validationRules.address;
		if (required && !trimmed) return "請輸入地址";
		if (trimmed.length < minLength) return `地址至少需 ${minLength} 字`;
		if (trimmed.length > maxLength) return `地址請勿超過 ${maxLength} 字`;
		return "";
	},

	validateForSearch() {
		this.clearErrors();
		const nameErr = this.validateName(this.userName);
		if (nameErr) {
			this.errors.name = nameErr;
			window.apiManager?.showToast(nameErr, 'error');
			return false;
		}
		// Trim stored value to keep consistency
		this.userName = this.userName.trim();
		return true;
	},

	validateForSend() {
		this.clearErrors();
		const nameErr = this.validateName(this.userName);
		const zoneErr = this.validateZone(this.zone_id);
		const addrErr = this.validateAddress(this.address);
		if (nameErr) this.errors.name = nameErr;
		if (zoneErr) this.errors.zone_id = zoneErr;
		if (addrErr) this.errors.address = addrErr;
		if (nameErr || zoneErr || addrErr) {
			const first = nameErr || zoneErr || addrErr;
			window.apiManager?.showToast(first, 'error');
			return false;
		}
		this.userName = this.userName.trim();
		this.zone_id = this.zone_id.trim();
		this.address = this.address.trim();
		return true;
	},

	async loadMessages() {
		if (!window.apiManager) return;
		try {
			const res = await window.apiManager.getMessages();
			const helloEntry = (res && res.messages) ? res.messages.find(m => m.type === 'hello') : null;
			this.hello = (helloEntry && helloEntry.message) ? helloEntry.message : "";
		} catch (error) {
			console.error('Failed to load messages:', error);
			this.hello = "無法載入訊息";
		}
    },
	async loadImagesFromConfig() {
		const images = await Forest.images();
		this.mainSrc = images.main;
		this.footSrc = images.footer;
	},
	watchArt() {
		if (!('IntersectionObserver' in window)) {
			this.art_seen = true;
			return;
		}
		// A closed letter clips the stage to nothing, so reopening it replays the jump
		new IntersectionObserver(([entry]) => {
			if (entry.intersectionRatio >= .5 && this.letter_open) this.art_seen = true;
			else if (!this.letter_open) this.art_seen = false;
		}, { threshold: [0, .5] }).observe(this.$refs.art);
	},
	gotoSearch() {
		document.getElementById('search').scrollIntoView({ behavior: Forest.reduced ? 'auto' : 'smooth', block: 'center' });
		document.getElementById('input_username').focus({ preventScroll: true });
	},
	showResult() {
		const title = this.$refs.resultTitle;
		if (!title) return;
		title.focus({ preventScroll: true });
		document.getElementById('search-result').scrollIntoView({ behavior: Forest.reduced ? 'auto' : 'smooth', block: 'start' });
	},
    async searchUser() {
		if (this.search_loading) {
			return;
		}
		if (!this.validateForSearch()) {
			return;
		}
		
		this.search_loading = true;
		this.search_done = false;
		this.send_done = false;
		this.mdf = null;
		
		try {
			const data = await window.apiManager.getAddress(this.userName);
			this.search_status = data.status || 'ok';
			const isOk = this.search_status === 'ok';
			this.zone_id = isOk ? (data.zone_id || "") : "";
			this.address = isOk ? (data.address || "") : "";
			this.preventConfirm = !isOk;
			// Force user to新增/修改 when not ok
			this.mdf = isOk ? null : true;
			this.searchedName = this.userName;
			this.search_done = true;
			this.$nextTick(() => this.showResult());
		} catch (error) {
			console.error('Search failed:', error);
			if (window.apiManager) {
				window.apiManager.showToast('查詢失敗，請稍後再試', 'error');
			}
		} finally {
			this.search_loading = false;
		}
    },
    async confirmSend() {
		if (this.send_loading || this.send_lock) {
			return;
		}
		if (!this.validateForSend()) {
			return;
		}
		this.send_loading = true;
		this.send_done = false;
		
		try {
			const result = await window.apiManager.setAddress(
				this.userName, 
				this.zone_id, 
				this.address
			);
			
			this.send_status = result.status;
			this.send_ok = (this.send_status === "ok");
			
			if (this.send_ok) {
				// Lock further submissions until navigation completes
				this.send_lock = true;
				this.storeLocalData();
				setTimeout(() => {
					this.gotoResult();
				}, 1000);
			}
		} catch (error) {
			console.error('Send failed:', error);
			this.send_status = "error";
			this.send_ok = false;
			if (window.apiManager) {
				window.apiManager.showToast('送出失敗，請稍後再試', 'error');
			}
		} finally {
			// Keep loading state on success to prevent double submit; release on failure
			if (!this.send_ok) {
				this.send_loading = false;
				this.send_lock = false;
			}
			this.send_done = true;
		}
    },
	getLocalData() {
		try {
			const data = JSON.parse(localStorage.getItem('spring-festival-data') || '{}');
			this.hello = data.hello || '';
			this.userName = data.userName || '';
			this.address = data.address || '';
			this.zone_id = data.zone_id || '';
		} catch (error) {
			console.error('Failed to load local data:', error);
		}
    },
	storeLocalData() {
		const data = {
			hello: this.hello,
			userName: this.userName,
			address: this.address,
			zone_id: this.zone_id,
			timestamp: Date.now()
		};
		localStorage.setItem('spring-festival-data', JSON.stringify(data));
    },
	gotoEdit() {
		this.storeLocalData();
		Forest.go("edit.html");
	},
	gotoResult() {
		Forest.go("result.html");
	},
	gotoNext() {
		if (!this.preventConfirm && this.mdf === false) {
			this.confirmSend();
		} else if (this.mdf === true) {
			this.gotoEdit();
		}
	}
  },
})).mount("#app");
