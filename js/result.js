var app = Forest.install(Vue.createApp({
  // Keep spaces between inline elements, as Vue 2 did (Vue 3 drops them by default)
  compilerOptions: { whitespace: 'preserve' },
  data() {
    return {
		thankyou: "",
		playing: false,
		play_count: 0
    };
  },
  async beforeMount(){
	  await window.waitForAPI();
	  await this.loadMessages();
  },
  mounted() {
	// The envelope must not be stamped before its picture is there; a missing picture does not matter
	const pictures = Array.from(this.$refs.stage.querySelectorAll('img'), image => image.decode().catch(() => {}));
	Promise.all([Forest.ready, ...pictures]).then(() => this.play());
  },
  methods: {
	play() {
		// A new key recreates the stage, which restarts its CSS animations
		this.play_count++;
		this.playing = true;
		clearTimeout(this.showerTimer);
		this.showerTimer = setTimeout(() => Forest.shower(), 2300);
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

