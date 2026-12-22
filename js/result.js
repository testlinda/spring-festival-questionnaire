var app = Forest.install(Vue.createApp({
  // Keep spaces between inline elements, as Vue 2 did (Vue 3 drops them by default)
  compilerOptions: { whitespace: 'preserve' },
  data() {
    return {
		thankyou: "",
		headerSrc: "",
		footSrc: "",
		playing: false,
		play_count: 0
    };
  },
  async beforeMount(){
	  await window.waitForAPI();
	  await this.loadMessages();
	  await this.loadImagesFromConfig();
  },
  mounted() {
	Forest.ready.then(() => this.play());
  },
  methods: {
	play() {
		// A new key recreates the stage, which restarts its CSS animations
		this.play_count++;
		this.playing = true;
		clearTimeout(this.showerTimer);
		this.showerTimer = setTimeout(() => Forest.shower(), 2300);
	},
	async loadImagesFromConfig() {
		const images = await Forest.images();
		this.headerSrc = images.header;
		this.footSrc = images.footer;
	},
	async loadMessages() {
		if (!window.apiManager) {
			this.thankyou = "感謝您的填寫！";
			return;
		}
		try {
			const res = await window.apiManager.getMessages();
			const thankyouEntry = (res && res.messages) ? res.messages.find(m => m.type === 'thankyou') : null;
			this.thankyou = (thankyouEntry && thankyouEntry.message) ? thankyouEntry.message : "感謝您的填寫！";
		} catch (error) {
			console.error('Failed to load thank you message:', error);
			this.thankyou = "感謝您的填寫！";
		}
    },
  },
})).mount("#app");

