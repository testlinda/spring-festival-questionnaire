/**
 * Forest UI for the public pages (index / edit / result).
 *
 * - Vue components shared by the pages: <forest-hero>, <forest-foot>, <post-card>
 * - Leaf effects, page transition, splash, toast and loading feedback
 *
 * Page scripts use: Forest.install(app), Forest.go(url), Forest.ready,
 * Forest.shower(count), Forest.burst(x, y, count)
 */
(function () {
  'use strict';

  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const rand = (min, max) => min + Math.random() * (max - min);

  // [leaf, vein] pairs picked from the footer artwork
  const LEAF_COLOURS = [
    ['#4f9a5f', '#b5dfa6'], ['#347a60', '#94d3b0'], ['#8f8a50', '#d9d6a0'],
    ['#a3ad58', '#e0e6a8'], ['#7d5746', '#cdb39a'], ['#66a870', '#c8e8bd']
  ];

  /** Leaf with a ragged, torn-paper outline like the artwork. */
  function leafSVG(className = '') {
    const [fill, vein] = LEAF_COLOURS[Math.floor(Math.random() * LEAF_COLOURS.length)];
    const points = [];
    for (let i = 0; i < 30; i++) {
      const angle = (i / 30) * Math.PI * 2;
      const r = rand(.92, 1.05);
      const taper = 1 - .25 * Math.cos(angle);
      points.push(`${(44 + Math.cos(angle) * 38 * r).toFixed(1)},${(35 + Math.sin(angle) * 25 * r * taper).toFixed(1)}`);
    }
    return `<svg class="${className}" viewBox="0 0 100 70" aria-hidden="true">
      <polygon points="${points.join(' ')}" fill="${fill}"/>
      <g fill="none" stroke-linecap="round"><path d="M78 35 95 27" stroke="${fill}" stroke-width="9"/>
      <path d="M20 37 72 34M38 36 29 25M54 35 45 23M40 36 34 47M56 35 51 48" stroke="${vein}" stroke-width="4"/></g></svg>`;
  }

  function leafElement(className) {
    const holder = document.createElement('div');
    holder.innerHTML = leafSVG(className);
    return holder.firstElementChild;
  }

  function flyLeaf(x, y, dx, dy, duration, delay = 0) {
    const leaf = leafElement('flying-leaf');
    leaf.style.left = `${x}px`;
    leaf.style.top = `${y}px`;
    document.body.appendChild(leaf);
    const spin = rand(-540, 540);
    const animation = leaf.animate([
      { transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 },
      { transform: `translate(${dx * .5}px, ${dy * .5 - 30}px) rotate(${spin * .5}deg)`, opacity: 1, offset: .3 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${spin}deg)`, opacity: 0 }
    ], { duration, delay, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' });
    animation.onfinish = () => leaf.remove();
  }

  function burst(x, y, count = 12) {
    if (reduced) return;
    for (let i = 0; i < count; i++) {
      flyLeaf(x, y, rand(-190, 190), rand(-170, 70), rand(1100, 2000));
    }
  }

  function shower(count = 28) {
    if (reduced) return;
    for (let i = 0; i < count; i++) {
      flyLeaf(rand(0, innerWidth), -30, rand(-120, 120), innerHeight + 80, rand(2600, 4600), rand(0, 900));
    }
  }

  // ------------------------------------------------------------
  // Page transition: torn-paper bands sweep over, then away
  // ------------------------------------------------------------

  /** Both side edges are ragged, within the 8% of each side that lies outside the viewport. */
  function tornPolygon() {
    const left = [];
    const right = [];
    const phase = rand(0, 6);
    // A slow wave plus fine jitter reads as torn paper rather than saw teeth
    for (let y = 0; y <= 100; y += .8) {
      const wave = Math.sin(y / 9 + phase) + .6 * Math.sin(y / 3.7 + phase * 2);
      right.push(`${(97.5 + wave + rand(-.4, .4)).toFixed(2)}% ${y.toFixed(1)}%`);
      left.unshift(`${(2.5 + wave + rand(-.4, .4)).toFixed(2)}% ${y.toFixed(1)}%`);
    }
    return `polygon(${right.concat('97% 100%', '3% 100%', left).join(',')})`;
  }

  function createSweep(leaving) {
    const sweep = document.createElement('div');
    sweep.className = leaving ? 'sweep' : 'sweep out';
    ['#e9cf8e', '#7fb77f', '#2f5d46'].forEach((colour, index) => {
      const band = document.createElement('div');
      band.className = 'sweep-band';
      band.style.background = colour;
      band.style.clipPath = tornPolygon();
      band.animate(
        leaving
          ? [{ transform: 'translateX(-100%)' }, { transform: 'none' }]
          : [{ transform: 'none' }, { transform: 'translateX(100%)' }],
        {
          duration: 520,
          // The dark band is on top: it covers last and leaves first.
          delay: (leaving ? index : 2 - index) * 90,
          easing: 'cubic-bezier(.65,0,.35,1)',
          fill: 'both'
        }
      );
      sweep.appendChild(band);
    });
    for (let i = 0; i < 16; i++) {
      const leaf = leafElement('sweep-leaf');
      leaf.style.top = `${rand(-4, 96)}%`;
      const spin = rand(-300, 300);
      leaf.animate([
        { transform: 'translateX(-90px)' },
        { transform: `translateX(${innerWidth + 120}px) rotate(${spin}deg)` }
      ], { duration: rand(560, 820), delay: rand(0, 160), easing: 'ease-in-out', fill: 'both' });
      sweep.appendChild(leaf);
    }
    document.body.appendChild(sweep);
    return sweep;
  }

  let leaving = false;
  async function go(url) {
    if (leaving) return;
    leaving = true;
    if (!reduced) {
      createSweep(true);
      try { sessionStorage.setItem('forest-arriving', '1'); } catch (error) { /* storage blocked */ }
      await wait(720);
    }
    location.href = url;
  }

  // Back/forward cache restores the page as it was left: covered.
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    leaving = false;
    document.querySelectorAll('.sweep').forEach(el => el.remove());
    try { sessionStorage.removeItem('forest-arriving'); } catch (error) { /* storage blocked */ }
  });

  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-sweep]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(link.href);
  });

  /** Resolves once the splash or the arriving sweep has cleared. */
  async function enter() {
    if (reduced) {
      root.classList.remove('arriving', 'splash-on');
    } else if (root.classList.contains('arriving')) {
      await wait(120);
      const sweep = createSweep(false);
      root.classList.remove('arriving');
      setTimeout(() => sweep.remove(), 1100);
      await wait(450);
    } else if (root.classList.contains('splash-on')) {
      const splash = document.getElementById('splash');
      await Promise.race([
        wait(1800),
        new Promise(resolve => splash.addEventListener('click', () => {
          splash.animate({ opacity: [1, 0] }, { duration: 450, fill: 'forwards' });
          resolve();
        }, { once: true }))
      ]);
      setTimeout(() => root.classList.remove('splash-on'), 450);
    }
  }
  const ready = enter();

  // ------------------------------------------------------------
  // Feedback: toast and loading bar
  // ------------------------------------------------------------

  let toastTimer;
  window.addEventListener('api-message', event => {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `forest-toast ${event.detail.type}`;
    toast.textContent = event.detail.message;
    // One at a time: a failed request reports twice (API layer, then page).
    container.replaceChildren(toast);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.remove(), 4000);
  });

  const vine = document.createElement('div');
  vine.className = 'vine';
  document.body.appendChild(vine);
  let pending = 0;
  window.addEventListener('api-loading', event => {
    pending = Math.max(0, pending + (event.detail.loading ? 1 : -1));
    vine.classList.toggle('on', pending > 0);
  });

  // ------------------------------------------------------------
  // Ambient interaction
  // ------------------------------------------------------------

  document.addEventListener('pointerdown', event => {
    const button = event.target.closest('.cta');
    if (!button || button.disabled || reduced) return;
    const box = button.getBoundingClientRect();
    const size = Math.max(box.width, box.height);
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - box.left - size / 2}px;top:${event.clientY - box.top - size / 2}px`;
    button.appendChild(ripple);
    setTimeout(() => ripple.remove(), 700);
  });

  if (!reduced) {
    if (window.matchMedia('(pointer: fine)').matches) {
      let frame = 0;
      window.addEventListener('pointermove', event => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          root.style.setProperty('--px', (event.clientX / innerWidth * 2 - 1).toFixed(3));
          root.style.setProperty('--py', (event.clientY / innerHeight * 2 - 1).toFixed(3));
        });
      }, { passive: true });
    }
    const ambient = document.createElement('div');
    ambient.className = 'ambient';
    for (let i = 0; i < 6; i++) {
      const leaf = leafElement('');
      const duration = rand(16, 28);
      leaf.style.cssText = `left:${rand(0, 94)}%;animation-duration:${duration}s;animation-delay:${-rand(0, duration)}s`;
      ambient.appendChild(leaf);
    }
    document.body.prepend(ambient);
  }

  // ------------------------------------------------------------
  // Vue components
  // ------------------------------------------------------------

  const spread = (count, minTop, maxTop) => Array.from({ length: count }, () => ({
    left: `${rand(16, 98)}%`,
    top: `${rand(minTop, maxTop)}%`,
    animationDelay: `${-rand(0, 5)}s`
  }));

  const ForestHero = {
    props: { src: String, title: String, subtitle: String, step: Number },
    data: () => ({
      labels: ['查詢', '確認／修改', '完成'],
      stars: spread(20, 0, 34),
      flies: spread(7, 40, 92)
    }),
    template: `
      <header class="hero">
        <h1>{{ title }}</h1>
        <p class="hero-sub">{{ subtitle }}</p>
        <div class="landscape">
          <div class="scene">
            <div class="sky" aria-hidden="true">
              <svg class="sun-disc day" viewBox="0 0 100 100"><g filter="url(#rough)">
                <g class="rays" stroke="#eeb650" stroke-width="6" stroke-linecap="round">
                  <path v-for="n in 8" :key="n" d="M50 5V14" :transform="'rotate(' + n * 45 + ' 50 50)'"/>
                </g><circle cx="50" cy="50" r="27" fill="#f3c45a"/></g></svg>
              <svg class="moon-disc night" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#fffbe6" filter="url(#rough)"/></svg>
              <svg v-for="n in 2" :key="n" :class="'cloud day c' + n" viewBox="0 0 160 60"><path filter="url(#rough)" fill="#fffdf6"
                d="M22 54C4 52 6 32 24 32 26 14 50 10 60 22 74 2 108 8 108 28 132 20 150 36 140 50 138 56 126 55 118 55Z"/></svg>
              <i v-for="(star, n) in stars" :key="'s' + n" class="star night" :style="star"></i>
            </div>
            <img class="trees" :class="{ waiting: !src }" :src="src || null" alt="手繪森林裡的黑西西" />
            <div class="fireflies" aria-hidden="true"><i v-for="(fly, n) in flies" :key="n" class="fly night" :style="fly"></i></div>
          </div>
        </div>
        <ol class="steps" aria-label="填寫進度" :style="{ '--progress': (step - 1) / 2 }">
          <li v-for="(label, n) in labels" :key="label"
            :class="{ done: n + 1 < step || step === 3, now: n + 1 === step }"
            :aria-current="n + 1 === step ? 'step' : null">
            <i><b>{{ n + 1 < step || step === 3 ? '✓' : n + 1 }}</b></i>{{ label }}
          </li>
        </ol>
      </header>`
  };

  const BEAR_LINES = ['沙沙沙～🍃', '賀卡準備出發囉！', '謝謝你來森林找我 🐻', '地址寫對，信才找得到你喔', '嘿嘿，再點一下嘛'];

  const ForestFoot = {
    props: { src: String },
    data: () => ({ line: '', count: 0 }),
    methods: {
      poke(event) {
        const box = event.currentTarget.getBoundingClientRect();
        burst(box.left + box.width / 2, box.top + box.height * .35, 12);
        this.line = BEAR_LINES[this.count++ % BEAR_LINES.length];
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { this.line = ''; }, 2600);
      }
    },
    template: `
      <footer class="forest-foot">
        <div class="foot-scene">
          <img :class="{ waiting: !src }" :src="src || null" alt="黑西西坐在草地上，落葉和信件隨風飄過" />
          <button type="button" class="bear-hit" aria-label="跟黑西西打招呼" @click="poke"></button>
          <transition name="pop"><p v-if="line" :key="line" class="bubble" role="status">{{ line }}</p></transition>
        </div>
      </footer>`
  };

  const PostCard = {
    props: { name: String, zone: String, address: String },
    computed: {
      digits() {
        const zone = (this.zone || '').trim();
        return Array.from({ length: 6 }, (_, n) => zone[n] || '');
      }
    },
    template: `
      <div class="postcard">
        <div>
          <div class="zone" role="img" :aria-label="'郵遞區號 ' + (zone || '未填寫')">
            <span v-for="(digit, n) in digits" :key="n"><b v-if="digit" :key="digit">{{ digit }}</b></span>
          </div>
          <p class="pc-address"><template v-if="address">{{ address }}</template><span v-else class="pc-empty">地址會寫在這裡</span></p>
          <p class="pc-name"><template v-if="name">{{ name }} <small>收</small></template><span v-else class="pc-empty">收件人</span></p>
        </div>
        <div class="stamp" aria-hidden="true">
          <img src="./img/stamp.jpg" alt="" width="200" height="234">
        </div>
      </div>`
  };

  /** Fades an element in when scrolled to. Without IntersectionObserver it stays visible. */
  const reveal = {
    mounted(el) {
      if (reduced || !('IntersectionObserver' in window)) return;
      el.classList.add('reveal');
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        el.classList.add('in');
      }, { rootMargin: '0px 0px -30px' });
      observer.observe(el);
    }
  };

  // Rough edges for the inline SVG drawings
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="4"/>
    <feDisplacementMap in="SourceGraphic" scale="5" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`);

  /**
   * Artwork URLs from the backend config. The pages wait for these instead of starting with the
   * plain URLs below: the CDN keeps serving an old picture there after a new upload.
   */
  async function images() {
    const base = 'https://ik.imagekit.io/ccblack/spring-festival/';
    const urls = { header: base + 'header.png', main: base + 'main.png', footer: base + 'foot.png' };
    try {
      const result = window.apiManager && await window.apiManager.getConfig();
      for (const key in urls) urls[key] = result?.config?.images?.[key]?.url || urls[key];
    } catch (error) {
      console.error('Failed to load config images:', error);
    }
    return urls;
  }

  window.Forest = {
    ready,
    images,
    go,
    burst,
    shower,
    reduced,
    leafSVG,
    install(app) {
      return app
        .component('forest-hero', ForestHero)
        .component('forest-foot', ForestFoot)
        .component('post-card', PostCard)
        .directive('reveal', reveal);
    }
  };
})();
