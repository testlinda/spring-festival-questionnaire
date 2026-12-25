/**
 * Forest UI for the public pages (index / edit / result).
 *
 * - Vue components shared by the pages: <forest-hero>, <forest-foot>, <post-card>
 * - Leaf effects, page transition, splash, toast and loading feedback
 *
 * Page scripts use: Forest.install(app), Forest.go(url), Forest.ready,
 * Forest.shower(count), Forest.burst(x, y, count, reach)
 */
(function () {
  'use strict';

  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const rand = (min, max) => min + Math.random() * (max - min);

  /** Position of a random leaf in img/leaves.webp: 5 hand-drawn shapes (rows) in 6 colours (columns). */
  const leafCell = () => `${Math.floor(rand(0, 6)) * 20}% ${Math.floor(rand(0, 5)) * 25}%`;

  function leafElement(className = '') {
    const leaf = document.createElement('i');
    leaf.className = `leaf ${className}`;
    leaf.setAttribute('aria-hidden', 'true');
    leaf.style.backgroundPosition = leafCell();
    return leaf;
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

  function burst(x, y, count = 12, reach = 190) {
    if (reduced) return;
    for (let i = 0; i < count; i++) {
      flyLeaf(x, y, rand(-reach, reach), rand(-.9 * reach, .37 * reach), rand(1100, 2000));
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
      const leaf = leafElement();
      const duration = rand(16, 28);
      leaf.style.cssText += `left:${rand(0, 94)}%;animation-duration:${duration}s;animation-delay:${-rand(0, duration)}s`;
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

  // Scene units: the header artwork is 1200 x 300.
  const SCENE = { width: 1200, height: 300 };
  const SHEET = { width: 1269, height: 138 };

  // Every tree in img/trees.webp: [x in the sheet, x, y, width, height in the scene]
  const TREES = [
    [0, 588, 42, 79, 119], [83, 455, 71, 62, 99], [149, 715, 46, 83, 127], [236, 119, 56, 83, 118],
    [323, 322, 65, 78, 116], [405, 823, 78, 80, 116], [489, 526, 74, 92, 131], [585, 888, 76, 79, 130],
    [668, 71, 93, 88, 127], [760, 1067, 89, 87, 131], [851, 364, 111, 81, 126], [936, 217, 124, 78, 121],
    [1018, 999, 119, 84, 126], [1106, 414, 169, 66, 88], [1176, 582, 125, 89, 138]
  ].map(([sheetX, x, y, width, height]) => ({
    left: `${x / SCENE.width * 100}%`,
    top: `${y / SCENE.height * 100}%`,
    width: `${width / SCENE.width * 100}%`,
    height: `${height / SCENE.height * 100}%`,
    // Lower on the page is closer to the viewer; the bear is layered by his feet the same way.
    zIndex: y + height,
    backgroundSize: `${SHEET.width / width * 100}% ${SHEET.height / height * 100}%`,
    backgroundPosition: `${sheetX / (SHEET.width - width) * 100}% 0`
  }));

  /**
   * The bear's walk, as [x, y, seconds to rest there] of his feet. He goes behind trees that stand
   * lower than his feet and in front of the others. A path may cross the foot line of a tree only
   * where he does not overlap that tree, otherwise he pops from behind it to the front.
   */
  const HOME = [773, 262];
  const PATHS = {
    right: [[-40, 205], [188, 205], [300, 210], [346, 272], [506, 272], [552, 228], [697, 228], [...HOME, 2.6], [850, 232], [1240, 232]],
    left: [[1240, 262], [773, 264, 2], [700, 277], [556, 277], [512, 250], [-40, 250]]
  };
  const BEAR = { size: 52, middle: 20, speed: 42 }; // scene units; middle: centre of his body in the picture

  /** The part of a path between two x positions, cut exactly at both ends. */
  function clipPath(path, min, max) {
    const clipped = [];
    path.forEach((point, n) => {
      const last = path[n - 1];
      if (last) {
        const [x1, y1] = last;
        const [x2, y2] = point;
        const cuts = [min, max].filter(x => (x - x1) * (x - x2) < 0).map(x => [x, y1 + (y2 - y1) * (x - x1) / (x2 - x1)]);
        clipped.push(...(x2 < x1 ? cuts.reverse() : cuts));
      }
      if (point[0] >= min && point[0] <= max) clipped.push(point);
    });
    return clipped;
  }

  /** Walks the bear through the trees and back, turning around just outside the visible part. */
  function startWalk(bear) {
    const woods = bear.parentNode;
    const body = bear.firstElementChild;
    let [x, y] = HOME;
    let heading = 'right';
    let path = visiblePath();
    path = path.slice(path.findIndex(point => point[0] === HOME[0]) + 1);
    let rest = 1.5;
    let last = performance.now();

    function place() {
      bear.style.transform = `translate(${(x - BEAR.middle) / BEAR.size * 100}%, ${(y / BEAR.size - 1) * 100}%)`;
      bear.style.zIndex = Math.round(y);
    }

    /** The visible part in scene units, since phones show only the middle; unit is one of them in pixels. */
    function view() {
      const scene = woods.getBoundingClientRect();
      const frame = woods.closest('.landscape').getBoundingClientRect();
      const unit = scene.width / SCENE.width;
      return { min: (frame.left - scene.left) / unit, max: (frame.right - scene.left) / unit, unit };
    }

    function visiblePath() {
      const { min, max } = view();
      return clipPath(PATHS[heading], min - 40, max + 40);
    }

    function walk(distance) {
      if (!path.length) {
        heading = heading === 'right' ? 'left' : 'right';
        path = visiblePath();
        if (!path.length) return;
      }
      const [toX, toY, pause = 0] = path[0];
      const left = Math.hypot(toX - x, toY - y);
      if (Math.abs(toX - x) > 1) body.classList.toggle('mirrored', toX > x); // his bag stays behind him
      if (left <= distance) {
        [x, y] = path.shift();
        rest = pause;
      } else {
        x += (toX - x) * distance / left;
        y += (toY - y) * distance / left;
      }
      place();
    }

    function step(now) {
      const seconds = Math.min(.1, (now - last) / 1000);
      last = now;
      if (rest > 0) rest -= seconds;
      else walk(BEAR.speed * seconds);
      bear.classList.toggle('walking', rest <= 0);
      requestAnimationFrame(step);
    }

    place();
    if (!reduced) requestAnimationFrame(step);
    return {
      stop(seconds) { rest = Math.max(rest, seconds); },
      /**
       * Where his speech bubble goes, with its tip at his head: on the side he faces, away from
       * the bag, or on the other side when it would not fit in the view there.
       */
      speech() {
        const { min, max, unit } = view();
        const reach = 10 + 32 / unit;
        let side = body.classList.contains('mirrored') ? 'right' : 'left';
        if (side === 'right' && x + reach > max) side = 'left';
        else if (side === 'left' && x - reach < min) side = 'right';
        const tip = (side === 'right' ? x + 10 : x - 10) / SCENE.width * 100;
        return {
          side,
          place: { [side === 'right' ? 'left' : 'right']: `${side === 'right' ? tip : 100 - tip}%`, bottom: `${(1 - (y - BEAR.size) / SCENE.height) * 100}%` }
        };
      }
    };
  }

  const PUZZLED = 3; // seconds

  const ForestHero = {
    props: { title: String, subtitle: String, step: Number },
    emits: ['title-click'],
    data: () => ({
      trees: TREES,
      puzzled: null, // where the question mark is while the bear stands puzzled
      labels: ['查詢', '確認／修改', '完成'],
      stars: spread(20, 0, 34),
      flies: spread(7, 40, 92)
    }),
    mounted() {
      this.walk = startWalk(this.$refs.bear);
    },
    methods: {
      shakeTree(event) {
        if (reduced) return;
        event.currentTarget.animate(
          [0, -5, 4, -3, 2, 0].map(angle => ({ transform: `rotate(${angle}deg)` })),
          { duration: 650, easing: 'ease-out' }
        );
        burst(event.clientX, event.clientY, 5, 120);
      },
      puzzle() {
        this.walk.stop(PUZZLED);
        this.puzzled = this.walk.speech();
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { this.puzzled = null; }, PUZZLED * 1000);
        if (reduced) return;
        this.$refs.bear.querySelector('img').animate([
          { transform: 'none' },
          { transform: 'scale(1.06, .92)', offset: .15 },
          { transform: 'translateY(-32%) scale(.96, 1.06)', offset: .5 },
          { transform: 'scale(1.05, .94)', offset: .85 },
          { transform: 'none' }
        ], { duration: 420, easing: 'ease-out' });
      }
    },
    template: `
      <header class="hero">
        <h1 @click="$emit('title-click')">{{ title }}</h1>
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
            <div class="woods">
              <i v-for="(tree, n) in trees" :key="n" class="tree" :style="tree" aria-hidden="true" @click="shakeTree"></i>
              <button ref="bear" type="button" class="walker" aria-label="在森林裡散步的黑西西" @click="puzzle">
                <span><img src="./img/bear-walking.png" alt="" width="52" height="52" draggable="false" /></span>
              </button>
              <transition name="pop"><b v-if="puzzled" :class="['puzzled', puzzled.side]" :style="puzzled.place" aria-hidden="true">?</b></transition>
            </div>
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

  const BEAR_LINES = ['沙沙沙～🍃', '等賀卡準備好，就寄給你喔！', '謝謝你來森林找我 🐻', '地址寫對，賀卡才找得到你喔', '嘿嘿，再點一下嘛'];

  const WIND_LEAVES = 10;

  /** Height of one crossing in the wind, and where it lies when motion is reduced (css: .drift). */
  const breeze = (rest, maxTop = 86) => ({ top: `${rand(0, maxTop)}%`, '--rest': `${rest}%` });

  const ForestFoot = {
    data: () => ({
      line: '',
      count: 0,
      leaves: Array.from({ length: WIND_LEAVES }, (_, n) => {
        const duration = rand(18, 30);
        return {
          drift: {
            ...breeze(n * 100 / WIND_LEAVES + rand(0, 6)),
            animationDuration: `${duration}s`,
            // Already spread over the whole width when the page opens
            animationDelay: `${-duration * (n + rand(0, .8)) / WIND_LEAVES}s`
          },
          leaf: {
            '--size': rand(22, 46).toFixed(1),
            backgroundPosition: leafCell(),
            animationDuration: `${rand(3.5, 6)}s`,
            animationDelay: `${-rand(0, 6)}s`
          }
        };
      }),
      letter: null
    }),
    mounted() {
      if (reduced) this.sendLetter();
      else setTimeout(this.sendLetter, 1500);
    },
    methods: {
      /** A leaf that has left on the left side comes back as another one at another height. */
      renewLeaf(leaf) {
        leaf.drift.top = breeze().top;
        leaf.leaf.backgroundPosition = leafCell();
      },
      sendLetter() {
        this.letter = breeze(24, 60);
      },
      letterGone() {
        this.letter = null;
        setTimeout(this.sendLetter, rand(15, 35) * 1000);
      },
      poke(event) {
        if (!reduced) {
          this.$refs.bear.animate(
            [0, -3.5, 3, -2.5, 2, -1, 0].map(angle => ({ transform: `translateX(${angle * .3}%) rotate(${angle}deg)` })),
            { duration: 550, easing: 'ease-out' }
          );
        }
        const box = event.currentTarget.getBoundingClientRect();
        burst(box.left + box.width / 2, box.top + box.height * .35, 12);
        this.line = BEAR_LINES[this.count++ % BEAR_LINES.length];
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { this.line = ''; }, 2600);
      }
    },
    template: `
      <footer class="forest-foot">
        <div class="wind" aria-hidden="true">
          <div v-for="(leaf, n) in leaves" :key="n" class="drift" :style="leaf.drift" @animationiteration.self="renewLeaf(leaf)">
            <i class="leaf" :style="leaf.leaf"></i>
          </div>
          <div v-if="letter" class="drift" :style="letter" @animationend.self="letterGone">
            <img src="./img/letter-paw.webp" alt="" draggable="false" />
          </div>
        </div>
        <div class="foot-scene">
          <div class="writer" aria-hidden="true">
            <img src="./img/foot-chair.webp" alt="" draggable="false" />
            <div ref="bear" class="writer-bear">
              <img src="./img/foot-bear.webp" alt="" draggable="false" />
              <img class="writer-pen" src="./img/foot-pen.webp" alt="" draggable="false" />
              <img class="writer-hands" src="./img/foot-hands.webp" alt="" draggable="false" />
            </div>
          </div>
          <button type="button" class="bear-hit" aria-label="跟坐在草地上寫賀卡的黑西西打招呼" @click="poke"></button>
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
   * URL of the main picture from the backend config. The page waits for it instead of starting with
   * the plain URL below: the CDN keeps serving an old picture there after a new upload.
   */
  async function mainImage() {
    let url;
    try {
      const result = window.apiManager && await window.apiManager.getConfig();
      url = result?.config?.images?.main?.url;
    } catch (error) {
      console.error('Failed to load the main image config:', error);
    }
    return url || 'https://ik.imagekit.io/ccblack/spring-festival/main.png';
  }

  window.Forest = {
    ready,
    mainImage,
    go,
    burst,
    shower,
    reduced,
    install(app) {
      return app
        .component('forest-hero', ForestHero)
        .component('forest-foot', ForestFoot)
        .component('post-card', PostCard)
        .directive('reveal', reveal);
    }
  };
})();
