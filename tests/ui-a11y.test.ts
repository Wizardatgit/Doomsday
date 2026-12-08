import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
  'path', 'circle', 'rect', 'line', 'polygon', 'polyline', 'ellipse', 'stop', 'use',
]);

/** Scans rendered HTML and asserts no <button> or role="button" encloses another interactive button. */
function assertNoNestedButtons(html: string, viewName: string) {
  const stack: { tag: string; isInteractiveButton: boolean }[] = [];
  const tagRegex = /<\/?([a-zA-Z0-9-]+)([^>]*)>/g;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(html)) !== null) {
    const raw = match[0];
    const tag = match[1]!.toLowerCase();
    const attrs = match[2] ?? '';
    const isClosing = raw.startsWith('</');
    const isSelfClosing = raw.endsWith('/>') || VOID_TAGS.has(tag);

    if (isClosing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i]!.tag === tag) {
          stack.splice(i);
          break;
        }
      }
      continue;
    }

    const isInteractiveButton = tag === 'button' || /\brole\s*=\s*"button"/i.test(attrs);
    if (isInteractiveButton) {
      const ancestor = stack.find((item) => item.isInteractiveButton);
      assert.equal(
        ancestor,
        undefined,
        `${viewName}: found nested <${tag}> interactive button inside <${ancestor?.tag}>`,
      );
    }

    if (!isSelfClosing) {
      stack.push({ tag, isInteractiveButton });
    }
  }
}

let vite: ViteDevServer;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
});

after(async () => {
  await vite?.close();
});

test('SettingsModal and DossierDrawer expose WAI-ARIA dialog semantics and accessible names', async () => {
  const { SettingsModal } = await vite.ssrLoadModule('/src/components/SettingsModal.tsx');
  const { DossierDrawer } = await vite.ssrLoadModule('/src/components/DossierDrawer.tsx');

  const settingsHtml = renderToStaticMarkup(
    React.createElement(SettingsModal, {
      onClose: () => {},
      tmdbApiKey: '',
      onSaveTmdbKey: () => {},
      watchedCount: 3,
      onExportBackup: () => '{}',
      onImportBackup: () => ({ ok: true, watchedIds: [] }),
      onResetProgress: () => {},
    }),
  );
  assert.match(settingsHtml, /role="dialog"/);
  assert.match(settingsHtml, /aria-modal="true"/);
  assert.match(settingsHtml, /aria-labelledby="settings-modal-title"/);
  assert.match(settingsHtml, /id="settings-modal-title"/);
  assert.match(settingsHtml, /<label[^>]*for="tmdb-api-key-input"/);
  assert.match(settingsHtml, /<input[^>]*id="tmdb-api-key-input"/);
  assert.match(settingsHtml, /role="status"/);
  assertNoNestedButtons(settingsHtml, 'SettingsModal');

  for (const selected of [
    { kind: 'character', id: 'doctor-doom' },
    { kind: 'title', id: 'thunderbolts' },
    { kind: 'reality', id: 'earth-828' },
    { kind: 'place', id: 'place-wakanda' },
    { kind: 'thread', id: 'thread-doom-franklin' },
  ] as const) {
    for (const shield of [false, true]) {
      const drawerHtml = renderToStaticMarkup(
        React.createElement(DossierDrawer, {
          selected,
          onClose: () => {},
          onSelect: () => {},
          onFocusGraph: () => {},
          onTracePath: () => {},
          watchedSet: new Set<string>(),
          onToggleWatched: () => {},
          spoilerShield: shield,
          showTheories: false,
          tmdbApiKey: '',
        }),
      );
      assert.match(drawerHtml, /role="dialog"/, `DossierDrawer(${selected.kind}) missing role="dialog"`);
      assert.match(drawerHtml, /aria-modal="true"/, `DossierDrawer(${selected.kind}) missing aria-modal="true"`);
      assert.match(drawerHtml, /aria-label="/, `DossierDrawer(${selected.kind}) missing aria-label`);
      assert.match(drawerHtml, /Multiverse Web/, `DossierDrawer(${selected.kind}) must label web button "Multiverse Web"`);
      if (selected.kind === 'character') {
        assert.match(drawerHtml, /Multiverse Journey Rail/);
      } else if (selected.kind === 'title') {
        assert.match(drawerHtml, /35mm Post-Credits Stingers/);
      } else if (selected.kind === 'thread') {
        assert.match(drawerHtml, /Red-String Evidence Chain/);
      }
      assertNoNestedButtons(drawerHtml, `DossierDrawer(${selected.kind}, shield=${shield})`);
    }
  }
});

test('primary views contain zero nested interactive button descendants (even with Spoiler Shield ON)', async () => {
  const watchedSet = new Set<string>(['iron-man', 'avengers-endgame']);
  const noop = () => {};

  const { CommandHub } = await vite.ssrLoadModule('/src/components/CommandHub.tsx');
  const { CharacterDirectory } = await vite.ssrLoadModule('/src/components/CharacterDirectory.tsx');
  const { RealitiesAtlas } = await vite.ssrLoadModule('/src/components/RealitiesAtlas.tsx');
  const { SacredTimeline } = await vite.ssrLoadModule('/src/components/SacredTimeline.tsx');
  const { FactionsHub } = await vite.ssrLoadModule('/src/components/FactionsHub.tsx');
  const { ThreadsTracker } = await vite.ssrLoadModule('/src/components/ThreadsTracker.tsx');
  const { ConnectionGraph } = await vite.ssrLoadModule('/src/components/ConnectionGraph.tsx');
  const { PathFinder } = await vite.ssrLoadModule('/src/components/PathFinder.tsx');

  for (const shield of [false, true]) {
    const views: [string, React.ReactElement][] = [
      [
        'CommandHub',
        React.createElement(CommandHub, {
          watchedSet,
          spoilerShield: shield,
          showTheories: false,
          tmdbApiKey: '',
          welcomeExpanded: true,
          onToggleWelcome: noop,
          onOpenBeginnerPath: noop,
          onSelect: noop,
          onNavigate: noop,
          onOpenFaction: noop,
          onLaunchPresetPath: noop,
        }),
      ],
      [
        'CharacterDirectory',
        React.createElement(CharacterDirectory, {
          watchedSet,
          spoilerShield: shield,
          tmdbApiKey: '',
          onSelect: noop,
        }),
      ],
      [
        'RealitiesAtlas',
        React.createElement(RealitiesAtlas, {
          watchedSet,
          spoilerShield: shield,
          onSelect: noop,
        }),
      ],
      [
        'SacredTimeline',
        React.createElement(SacredTimeline, {
          watchedSet,
          spoilerShield: shield,
          tmdbApiKey: '',
          timelinePreset: 'all',
          onChangePreset: noop,
          onToggleWatched: noop,
          onMarkEraWatched: noop,
          onSelect: noop,
        }),
      ],
      [
        'FactionsHub',
        React.createElement(FactionsHub, {
          watchedSet,
          spoilerShield: shield,
          tmdbApiKey: '',
          initialExpandedFactionId: 'fantastic-four',
          onClearInitialFaction: noop,
          onSelect: noop,
        }),
      ],
      [
        'ThreadsTracker',
        React.createElement(ThreadsTracker, {
          watchedSet,
          spoilerShield: shield,
          showTheories: false,
          onSelect: noop,
        }),
      ],
      [
        'ConnectionGraph',
        React.createElement(ConnectionGraph, {
          showTheories: false,
          onSelect: noop,
        }),
      ],
      [
        'PathFinder',
        React.createElement(PathFinder, {
          originKey: 'title:x-men-2000',
          targetKey: 'title:avengers-doomsday',
          onChangeOrigin: noop,
          onChangeTarget: noop,
          showTheories: false,
          watchedSet,
          spoilerShield: shield,
          tmdbApiKey: '',
          onSelect: noop,
        }),
      ],
    ];

    for (const [name, element] of views) {
      const html = renderToStaticMarkup(element);
      assert.ok(html.length > 200, `Expected non-empty markup for ${name}`);
      assertNoNestedButtons(html, `${name}(shield=${shield})`);

      if (!shield) {
        if (name === 'CommandHub' || name === 'SacredTimeline') {
          assert.match(html, /<button[^>]*>Open Folder →<\/button>/, `${name} must expose keyboard dossier buttons`);
        }
        if (name === 'ThreadsTracker') {
          assert.match(html, /<button[^>]*>Open Dossier →<\/button>/, 'ThreadsTracker must expose keyboard dossier buttons');
        }
        if (name === 'PathFinder') {
          assert.match(html, /<label[^>]*for="path-origin-select"/);
          assert.match(html, /<select[^>]*id="path-origin-select"/);
          assert.match(html, /<label[^>]*for="path-target-select"/);
          assert.match(html, /<select[^>]*id="path-target-select"/);
        }
        if (name === 'FactionsHub') {
          assert.match(html, /aria-expanded="true"/);
          assert.match(html, /\b1 operative\b/, 'Doctor Doom faction should use singular "1 operative"');
        }
        if (name === 'ConnectionGraph') {
          assert.match(html, /role="button"[^>]*tabindex="0"/i, 'Liquid-glass SVG droplets must be keyboard focusable');
          assert.match(html, /doom-web-stage/, 'Full-bleed Doctor Doom web must render doom-web-stage container');
          assert.match(html, /id="doom-beam-glow"/, 'Full-bleed Doctor Doom web must define doom-beam-glow filter');
          assert.match(html, /id="drop-glass-emerald"/, 'Full-bleed Doctor Doom web must define drop-glass-emerald gradient');
          assert.match(html, /4 Colliding Worlds/, 'Full-bleed Doctor Doom web must expose Story Map presets');
          assert.match(html, /Doom&#x27;s Targets|Doom's Targets/, 'Full-bleed Doctor Doom web must expose Doom Targets preset');
        }
      }
    }
  }
});

test('EntityVisual renders emblem fallback without image and respects hideZoomTrigger', async () => {
  const { EntityVisual } = await vite.ssrLoadModule('/src/components/TvaArt.tsx');

  const fallbackHtml = renderToStaticMarkup(
    React.createElement(EntityVisual, {
      variant: 'poster',
      code: 'E-616',
      title: 'Iron Man',
      subtitle: '2008',
      accentColor: '#c2410c',
    }),
  );
  assert.doesNotMatch(fallbackHtml, /<img\b/);
  assert.match(fallbackHtml, /<svg\b/);
  assert.match(fallbackHtml, /E-616/);
  assert.match(fallbackHtml, /2008/);

  const withZoomHtml = renderToStaticMarkup(
    React.createElement(EntityVisual, {
      variant: 'plate',
      code: 'E-828',
      title: 'Baxter Building',
      subtitle: 'Earth-828',
      accentColor: '#38bdf8',
      staticImagePath: './places/baxter-828.jpg',
    }),
  );
  assert.match(withZoomHtml, /<img\b/);
  assert.match(withZoomHtml, /role="button"/);

  const hiddenZoomHtml = renderToStaticMarkup(
    React.createElement(EntityVisual, {
      variant: 'plate',
      code: 'E-828',
      title: 'Baxter Building',
      subtitle: 'Earth-828',
      accentColor: '#38bdf8',
      staticImagePath: './places/baxter-828.jpg',
      hideZoomTrigger: true,
    }),
  );
  assert.match(hiddenZoomHtml, /<img\b/);
  assert.doesNotMatch(hiddenZoomHtml, /role="button"/);
});

test('App shell exposes 6 streamlined tabs, skip link, Watch Progress card, and zero nested buttons', async () => {
  const { App } = await vite.ssrLoadModule('/src/App.tsx');
  const html = renderToStaticMarkup(React.createElement(App));
  assert.match(html, /href="#main-content"/);
  assert.match(html, /id="main-content"/);
  assert.match(html, /<nav[^>]*aria-label="Primary sections"/);
  assert.match(html, /Home Desk/);
  assert.match(html, /Watch Order/);
  assert.match(html, /Multiverse Web/);
  assert.match(html, /Cast &amp; Teams/);
  assert.match(html, /Evidence Board/);
  assert.match(html, /Realities Atlas/);
  assert.match(html, /aria-current="page"/);
  assert.match(html, /aria-pressed="/);
  assert.match(html, /Watch Progress/);
  assert.match(html, /Must-Watch/);
  assert.match(html, /All Titles/);
  assert.match(html, /Up Next/);
  assert.match(html, /Open Timeline →/);
  assertNoNestedButtons(html, 'App');
});

test('RealitiesAtlas segmented filter uses WAI-ARIA toggle-button group (no orphaned role="tab")', async () => {
  const { RealitiesAtlas } = await vite.ssrLoadModule('/src/components/RealitiesAtlas.tsx');
  const html = renderToStaticMarkup(
    React.createElement(RealitiesAtlas, {
      watchedSet: new Set<string>(),
      spoilerShield: false,
      onSelect: () => {},
    }),
  );
  assert.doesNotMatch(html, /role="tab"/, 'Segmented filter without tabpanels must not use role="tab"');
  assert.match(html, /role="group"[^>]*aria-label="Atlas sections"/);
  assert.match(html, /aria-pressed="true"/);
});

test('SacredTimeline exposes List/Posters layout switcher, labelled selects, and zero nested buttons', async () => {
  const { SacredTimeline } = await vite.ssrLoadModule('/src/components/SacredTimeline.tsx');
  const html = renderToStaticMarkup(
    React.createElement(SacredTimeline, {
      watchedSet: new Set<string>(),
      spoilerShield: false,
      tmdbApiKey: '',
      timelinePreset: 'all',
      onChangePreset: () => {},
      onToggleWatched: () => {},
      onMarkEraWatched: () => {},
      onSelect: () => {},
    }),
  );
  assert.match(html, /role="group"[^>]*aria-label="Timeline layout"/);
  assert.match(html, /List<\/button>/);
  assert.match(html, /Posters<\/button>/);
  assert.match(html, /aria-label="Filter by era"/);
  assertNoNestedButtons(html, 'SacredTimeline');
});

test('all 21 local place plates are JPGs with zero crude SVG placeholders, and publish/security assets exist', () => {
  const placesDir = path.join(process.cwd(), 'public', 'places');
  const placeFiles = fs.readdirSync(placesDir);
  const svgPlaceholders = placeFiles.filter((name) => name.endsWith('.svg'));
  const jpgPlates = placeFiles.filter((name) => name.endsWith('.jpg'));
  assert.deepEqual(svgPlaceholders, [], 'Expected zero SVG placeholders in public/places/');
  assert.ok(jpgPlates.length >= 21, `Expected >= 21 comic .jpg plates, found ${jpgPlates.length}`);

  const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  assert.match(indexHtml, /http-equiv="Content-Security-Policy"/);
  assert.match(indexHtml, /https:\/\/thumb\.wikimedia\.org/);
  assert.match(indexHtml, /name="referrer"\s+content="strict-origin-when-cross-origin"/);
  assert.match(indexHtml, /property="og:image"/);

  for (const relPath of ['public/robots.txt', 'public/404.html', 'README.md']) {
    assert.ok(fs.existsSync(path.join(process.cwd(), relPath)), `Missing publish file ${relPath}`);
  }
});

test('App renders all 4 comic backdrop assets, keeps sidebar and hero day countdowns aligned, and honors reduced-motion rules', async () => {
  const { App } = await vite.ssrLoadModule('/src/App.tsx');
  const cleanHtml = renderToStaticMarkup(React.createElement(App)).replace(/<!--\s*-->/g, '');

  const comicFiles = [
    'comic-portal.jpg',
    'comic-citadel.jpg',
    'comic-clockwork.jpg',
    'comic-starburst.jpg',
  ];
  for (const name of comicFiles) {
    assert.ok(cleanHtml.includes(`src="./comic/${name}"`), `App HTML missing comic backdrop ${name}`);
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', 'comic', name)),
      `Missing public/comic/${name}`,
    );
  }

  for (const slideFile of [
    'slide-01-loom.jpg',
    'slide-02-breach.jpg',
    'slide-03-828.jpg',
    'slide-04-teams.jpg',
    'slide-05-doom.jpg',
  ]) {
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', 'story', slideFile)),
      `Missing public/story/${slideFile}`,
    );
  }

  assert.match(cleanHtml, /TVA Orientation Reel interactive story projector/);

  const sidebarMatch = cleanHtml.match(/\bT-(\d+)D\b/);
  const heroMatch = cleanHtml.match(/\bT-(\d+) DAYS\b/);
  assert.ok(sidebarMatch, 'Sidebar T-<days>D countdown not found in rendered App HTML');
  assert.ok(heroMatch, 'Desk Overview T-<days> DAYS countdown not found in rendered App HTML');
  assert.equal(sidebarMatch[1], heroMatch[1], 'Sidebar and Desk Overview day countdowns must match');

  const css = fs.readFileSync(path.join(process.cwd(), 'src', 'index.css'), 'utf8');
  const reducedBlock = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?\n)\}/);
  assert.ok(reducedBlock, 'src/index.css missing @media (prefers-reduced-motion: reduce) block');
  const blockBody = reducedBlock[1];
  for (const selector of [
    '.tva-loom-pulse',
    '.tva-view-enter',
    '.tva-backdrop-fade',
    '.tva-drawer-slide',
    '.tva-modal-pop',
    '.tva-stamp-pop',
    '.tva-branch-drift',
    '.tva-slide-frame',
    '.tva-desk-stage',
    '.tva-polaroid-lift',
    '.tva-card-sheen',
  ]) {
    assert.ok(blockBody.includes(selector), `Reduced-motion block missing ${selector}`);
  }
  assert.match(blockBody, /animation:\s*none;/);
  assert.match(blockBody, /transition:\s*none;/);
  assert.match(
    css,
    /\.tva-desk-stage\s*\{\s*background-color:\s*transparent;/,
    '.tva-desk-stage base background-color must remain transparent so body dual-grid stays visible',
  );
});

test('StoryProjector slides reference valid data IDs, wrap cleanly, and render zero nested buttons', async () => {
  const { StoryProjector, STORY_SLIDES, stepSlideIndex } = await vite.ssrLoadModule(
    '/src/components/StoryProjector.tsx',
  );
  const { charactersById, titlesById, threadsById } = await vite.ssrLoadModule('/src/data/index.ts');

  assert.equal(STORY_SLIDES.length, 5);
  assert.equal(stepSlideIndex(4, 1, 5), 0);
  assert.equal(stepSlideIndex(0, -1, 5), 4);

  for (const slide of STORY_SLIDES) {
    assert.ok(threadsById.has(slide.threadId), `Story slide ${slide.id} references missing thread ${slide.threadId}`);
    for (const tid of slide.titleIds) {
      assert.ok(titlesById.has(tid), `Story slide ${slide.id} references missing title ${tid}`);
    }
    for (const cid of slide.characterIds) {
      assert.ok(charactersById.has(cid), `Story slide ${slide.id} references missing character ${cid}`);
    }
    const diskPath = path.join(process.cwd(), 'public', slide.imagePath.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(diskPath), `Story slide ${slide.id} missing image at ${diskPath}`);
  }

  for (const shield of [false, true]) {
    const html = renderToStaticMarkup(
      React.createElement(StoryProjector, {
        watchedSet: new Set<string>(),
        spoilerShield: shield,
        onSelect: () => {},
      }),
    );
    assert.match(html, /The Road to Doomsday in 60 Seconds/);
    assertNoNestedButtons(html, `StoryProjector(shield=${shield})`);
  }
});

test('PathFinder presets resolve cleanly, pickRandomTracePair stays distinct, and Evidence Board has zero nested buttons', async () => {
  const { PathFinder, QUICK_PAIRS, pickRandomTracePair } = await vite.ssrLoadModule(
    '/src/components/PathFinder.tsx',
  );
  const { buildUnifiedGraph, findShortestPath } = await vite.ssrLoadModule('/src/lib/graph.ts');
  const graph = buildUnifiedGraph(false);

  assert.ok(QUICK_PAIRS.length >= 8);
  for (const q of QUICK_PAIRS) {
    const pathResult = findShortestPath(graph, q.from, q.to);
    assert.ok(pathResult && pathResult.length >= 2, `Preset "${q.label}" did not resolve in graph`);
  }

  const randomPair = pickRandomTracePair(graph, QUICK_PAIRS[0].from, QUICK_PAIRS[0].to);
  assert.notEqual(randomPair.from, randomPair.to);
  assert.ok(
    randomPair.from !== QUICK_PAIRS[0].from || randomPair.to !== QUICK_PAIRS[0].to,
    'pickRandomTracePair must return a distinct route',
  );
  assert.ok(findShortestPath(graph, randomPair.from, randomPair.to));

  for (const shield of [false, true]) {
    const html = renderToStaticMarkup(
      React.createElement(PathFinder, {
        originKey: QUICK_PAIRS[0].from,
        targetKey: QUICK_PAIRS[0].to,
        onChangeOrigin: () => {},
        onChangeTarget: () => {},
        showTheories: false,
        watchedSet: new Set<string>(),
        spoilerShield: shield,
        tmdbApiKey: '',
        onSelect: () => {},
      }),
    );
    assert.match(html, /VECTOR TRACK/);
    assert.match(html, /Route Brief/);
    assert.match(html, /Random Trace/);
    assertNoNestedButtons(html, `PathFinder(shield=${shield})`);
  }
});

test('ReadinessTicket, citation URL guard, and Settings import size cap behave safely', async () => {
  const { ReadinessTicket, computeReadinessStats, parseRuntimeHours } = await vite.ssrLoadModule(
    '/src/components/ReadinessTicket.tsx',
  );
  const { isSafeHttpsUrl } = await vite.ssrLoadModule('/src/components/DossierDrawer.tsx');
  const { MAX_IMPORT_BYTES } = await vite.ssrLoadModule('/src/components/SettingsModal.tsx');
  const { BEGINNER_12_IDS } = await vite.ssrLoadModule('/src/data/index.ts');

  assert.equal(MAX_IMPORT_BYTES, 100 * 1024);
  assert.equal(isSafeHttpsUrl('https://www.marvel.com/movies/avengers-doomsday'), true);
  assert.equal(isSafeHttpsUrl('http://example.com'), false);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsUrl('data:text/html,<script>'), false);

  assert.equal(parseRuntimeHours('2h 30m'), 2.5);
  assert.equal(parseRuntimeHours('6 eps'), 4.5);

  const emptyStats = computeReadinessStats(new Set());
  assert.equal(emptyStats.rank, 'VARIANT ROOKIE');
  assert.equal(emptyStats.done, 0);
  assert.ok(emptyStats.remainingHours > 15);

  const midStats = computeReadinessStats(new Set(BEGINNER_12_IDS.slice(0, 7)));
  assert.equal(midStats.rank, 'SACRED TIMELINE AGENT');

  const fullStats = computeReadinessStats(new Set(BEGINNER_12_IDS));
  assert.equal(fullStats.rank, 'LOOM MASTER');
  assert.equal(fullStats.remainingHours, 0);

  const ticketHtml = renderToStaticMarkup(
    React.createElement(ReadinessTicket, {
      watchedSet: new Set(['iron-man', 'the-avengers']),
      onToggleWatched: () => {},
      onSelect: () => {},
      onOpenTimeline: () => {},
    }),
  );
  assert.match(ticketHtml, /TVA WATCH TICKET/);
  assert.match(ticketHtml, /VARIANT ROOKIE/);
  assert.match(ticketHtml, /Still To Watch/);
  assertNoNestedButtons(ticketHtml, 'ReadinessTicket');
});

test('ConnectionGraph exports 7 verified Doom backdrops, CSP allows Marvel and Wallhaven, and reduced motion covers Doom beams', async () => {
  const { ConnectionGraph, DOOM_BACKDROPS } = await vite.ssrLoadModule('/src/components/ConnectionGraph.tsx');

  assert.equal(DOOM_BACKDROPS.length, 7);
  for (const backdrop of DOOM_BACKDROPS) {
    assert.match(backdrop.url, /^https:\/\/(?:cdn\.marvel\.com|w\.wallhaven\.cc)\//);
    assert.ok(backdrop.label.trim().length > 0);
    assert.ok(backdrop.credit.trim().length > 0);
    assert.equal(backdrop.credit.includes('\u2014'), false, `Em dash found in credit for ${backdrop.id}`);
  }

  for (const focusKey of [null, 'character:doctor-doom']) {
    const html = renderToStaticMarkup(
      React.createElement(ConnectionGraph, {
        showTheories: false,
        focusKey,
        onSelect: () => {},
        onOpenPathFinder: () => {},
      }),
    );
    assert.match(html, /doom-web-stage/);
    assert.match(html, /id="doom-beam-glow"/);
    assert.match(html, /id="drop-glass-emerald"/);
    assertNoNestedButtons(html, `ConnectionGraph(focusKey=${String(focusKey)})`);
  }

  const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  const cspMatch = indexHtml.match(/http-equiv="Content-Security-Policy"[\s\S]*?content="([^"]+)"/i);
  assert.ok(cspMatch, 'index.html missing Content-Security-Policy meta tag');
  assert.match(cspMatch[1], /img-src[^;]*https:\/\/cdn\.marvel\.com/);
  assert.match(cspMatch[1], /img-src[^;]*https:\/\/w\.wallhaven\.cc/);

  const css = fs.readFileSync(path.join(process.cwd(), 'src', 'index.css'), 'utf8');
  const reducedBlocks = [...css.matchAll(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?\n)\}/g)];
  assert.ok(reducedBlocks.length >= 2, 'src/index.css must include both desk and Doom reduced-motion blocks');
  const combinedReduced = reducedBlocks.map((m) => m[1]).join('\n');
  assert.ok(combinedReduced.includes('.doom-beam-comet'), 'Reduced-motion CSS missing .doom-beam-comet');
  assert.ok(combinedReduced.includes('.doom-water-ripple'), 'Reduced-motion CSS missing .doom-water-ripple');
  assert.match(
    css,
    /\.tva-desk-stage\s*\{\s*background-color:\s*transparent;/,
    '.tva-desk-stage base background-color must remain transparent',
  );
});

test('4-theme system tokens, App theme switcher, getThemeMode helper, and DossierDrawer archival crest frames are intact', async () => {
  const { App } = await vite.ssrLoadModule('/src/App.tsx');
  const { DossierDrawer } = await vite.ssrLoadModule('/src/components/DossierDrawer.tsx');
  const { VALID_THEMES, getThemeMode } = await vite.ssrLoadModule('/src/state/useAppState.ts');

  assert.deepEqual([...VALID_THEMES], ['light', 'dark', 'doom', 'marvel']);
  assert.equal(getThemeMode('light'), 'light');
  assert.equal(getThemeMode('dark'), 'dark');
  assert.equal(getThemeMode('doom'), 'dark');
  assert.equal(getThemeMode('marvel'), 'dark');

  const appHtml = renderToStaticMarkup(React.createElement(App));
  for (const themeLabel of ['Parchment', 'Night Shift', 'Latveria', 'Marvel Burst']) {
    assert.ok(appHtml.includes(themeLabel), `App Desk Theme selector missing "${themeLabel}" button`);
  }
  assert.match(
    appHtml,
    /aria-label="Switch theme, current: Parchment"/,
    'App mobile header must render the accessible theme cycle button',
  );

  const css = fs.readFileSync(path.join(process.cwd(), 'src', 'index.css'), 'utf8');
  assert.match(css, /html\[data-theme="dark"\]\s*\{/);
  assert.match(css, /html\[data-theme="doom"\]\s*\{/);
  assert.match(css, /html\[data-theme="marvel"\]\s*\{/);
  assert.match(css, /html\[data-theme-mode="dark"\]/);
  assert.match(css, /\.tva-accent-stamp\s*\{/);
  assert.match(css, /\.tva-accent-text\s*\{/);
  assert.match(css, /--desk-bg:\s*#120f0c;/);
  assert.match(css, /--folder-bg:\s*#1c1713;/);
  assert.match(css, /\.tva-desk-stage\s*\{\s*background-color:\s*transparent;/);
  const reducedBlocks = [...css.matchAll(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?\n)\}/g)];
  assert.ok(reducedBlocks.length >= 2, 'src/index.css must retain both reduced-motion blocks');

  for (const selected of [
    { kind: 'reality' as const, id: 'earth-10005' },
    { kind: 'title' as const, id: 'avengers-doomsday' },
  ]) {
    const html = renderToStaticMarkup(
      React.createElement(DossierDrawer, {
        selected,
        onClose: () => {},
        onSelect: () => {},
        onFocusGraph: () => {},
        onTracePath: () => {},
        watchedSet: new Set<string>(),
        onToggleWatched: () => {},
        spoilerShield: false,
        showTheories: false,
        tmdbApiKey: '',
      }),
    );

    assert.match(html, /w-10 h-12 rounded-\[3px\]/, `DossierDrawer(${selected.id}) must render rectangular archival frames`);
    assert.match(html, /rounded-\[3px\][^>]*bg-\[#1b1511\][^>]*>[\s\S]*?<svg\b/, `DossierDrawer(${selected.id}) must render FactionEmblemIcon SVG inside crest plate`);
    assert.doesNotMatch(html, /w-10 h-10 rounded-full/, `DossierDrawer(${selected.id}) must not render circular monogram avatars`);
    assert.doesNotMatch(html, /radial-gradient\(circle at 35% 30%/, `DossierDrawer(${selected.id}) must not render shiny gradient monogram bubbles`);
    assertNoNestedButtons(html, `DossierDrawer(${selected.kind}:${selected.id})`);
  }
});
