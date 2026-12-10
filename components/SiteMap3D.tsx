'use client';
// 사이트 지도 3D 뷰: 홈을 중심으로 메뉴·서비스를 원형 도시처럼 배치 (three.js, 드래그 회전·확대·클릭 이동)
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

export type MapNode = {
  id: string; p: string | null; n: string; t: 'home' | 'section' | 'page' | 'ext' | 'item';
  u: string; note: string; d: number; x: number; z: number; h: number;
};

const COLORS = { home: '#0A0F1E', section: '#1E4E8C', page: '#C8A04B', ext: '#4F9A8B', item: '#CBD3DE', route: '#E0563B', ground: '#FFFFFF', line: '#D5DCE6' };
const KIND = { home: '홈', section: '홈 안내 구역', page: '상세 페이지', ext: '연락 방법', item: '안내 항목' };
const W: Record<number, number> = { 0: 3, 1: 2.2, 2: 1.6, 3: 1.3 };

export default function SiteMap3D({ nodes }: { nodes: MapNode[] }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ select: (id: string) => void; spin: (v: boolean) => void; view: (top: boolean) => void } | null>(null);
  const [sel, setSel] = useState<MapNode | null>(null);
  const [spinning, setSpinning] = useState(true);
  const [failed, setFailed] = useState(false);
  const by = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const chain = (n: MapNode | null) => { const c: MapNode[] = []; for (let x = n; x; x = x.p ? by[x.p] : null) c.unshift(x); return c; };

  useEffect(() => {
    let stop = false; let raf = 0; let cleanup = () => {};
    import('three').then((THREE) => {
      const stage = stageRef.current, labels = labelsRef.current;
      if (stop || !stage || !labels) return;
      let R: any;
      try { R = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { setFailed(true); return; }
      R.setPixelRatio(Math.min(window.devicePixelRatio, 2)); stage.prepend(R.domElement);
      Object.assign(R.domElement.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
      const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
      S.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 0.8));
      const sun = new THREE.DirectionalLight(0xffffff, 0.65); sun.position.set(-20, 40, 15); S.add(sun);
      const ground = new THREE.Mesh(new THREE.CircleGeometry(25, 96), new THREE.MeshLambertMaterial({ color: COLORS.ground }));
      ground.rotation.x = -Math.PI / 2; S.add(ground);
      [8, 15, 21].forEach((r) => {
        const pts = Array.from({ length: 129 }).map((_, i) => new THREE.Vector3(r * Math.cos((i / 64) * Math.PI), 0.02, r * Math.sin((i / 64) * Math.PI)));
        S.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: COLORS.line })));
      });
      const mats: Record<string, any> = {};
      (['home', 'section', 'page', 'ext', 'item'] as const).forEach((t) => (mats[t] = new THREE.MeshLambertMaterial({ color: COLORS[t] })));
      const hot = new THREE.MeshLambertMaterial({ color: COLORS.route });
      const rib = new THREE.MeshLambertMaterial({ color: COLORS.line });
      const ribHot = new THREE.MeshLambertMaterial({ color: COLORS.route });
      const ribbon = (a: MapNode, b: MapNode, m: any, y: number, w: number) => {
        const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
        const r = new THREE.Mesh(new THREE.BoxGeometry(L, 0.05, w), m);
        r.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2); r.rotation.y = -Math.atan2(dz, dx); return r;
      };
      const meshes: any[] = [], meshOf: Record<string, any> = {}, labelOf: Record<string, HTMLDivElement> = {};
      labels.innerHTML = '';
      nodes.forEach((n) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(W[n.d], n.h, W[n.d]), mats[n.t]);
        m.position.set(n.x, n.h / 2, n.z); m.userData.id = n.id; S.add(m); meshes.push(m); meshOf[n.id] = m;
        if (n.p) S.add(ribbon(by[n.p], n, rib, 0.04, 0.12));
        const el = document.createElement('div'); el.textContent = n.n.length > 16 ? n.n.slice(0, 15) + '…' : n.n;
        el.className = 'absolute whitespace-nowrap rounded px-1.5 font-semibold -translate-x-1/2 -translate-y-full bg-white/90 text-[var(--color-ink)] ' + (n.d === 0 ? 'text-[15px] font-extrabold' : n.d === 1 ? 'text-[13px]' : 'text-[12px]');
        labels.append(el); labelOf[n.id] = el;
      });
      const routeG = new THREE.Group(); S.add(routeG);
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let th = -0.9, ph = 0.95, rad = 64, spin = !reduce, route = new Set<string>(), sub = new Set<string>();
      setSpinning(spin);
      const select = (id: string) => {
        nodes.forEach((n) => (meshOf[n.id].material = mats[n.t])); routeG.clear(); route = new Set(); sub = new Set();
        const node = by[id]; const c = chain(node);
        c.forEach((n) => { route.add(n.id); meshOf[n.id].material = hot; });
        for (let i = 1; i < c.length; i++) routeG.add(ribbon(c[i - 1], c[i], ribHot, 0.09, 0.32));
        const walk = (pid: string) => nodes.filter((k) => k.p === pid).forEach((k) => { sub.add(k.id); walk(k.id); });
        walk(id); setSel(node);
      };
      api.current = {
        select: (id) => { select(id); spin = false; setSpinning(false); },
        spin: (v) => { spin = v; setSpinning(v); },
        view: (top) => { ph = top ? 0.08 : 0.95; rad = 64; if (!top) th = -0.9; }
      };
      const first = nodes.find((n) => n.id === 'svc'); if (first) select(first.id);
      const pts = new Map<number, { x: number; y: number }>(); let moved = 0;
      const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
      const down = (e: PointerEvent) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; spin = false; setSpinning(false); };
      const move = (e: PointerEvent) => {
        const p = pts.get(e.pointerId); if (!p) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy);
        if (pts.size === 2) {
          const [a, b] = Array.from(pts.values()); const d0 = Math.hypot(a.x - b.x, a.y - b.y);
          p.x = e.clientX; p.y = e.clientY; const [c, d] = Array.from(pts.values()); const d1 = Math.hypot(c.x - d.x, c.y - d.y);
          if (d0 && d1) rad = Math.min(90, Math.max(14, (rad * d0) / d1)); return;
        }
        th += dx * 0.006; ph = Math.min(1.45, Math.max(0.06, ph - dy * 0.005)); p.x = e.clientX; p.y = e.clientY;
      };
      const up = (e: PointerEvent) => {
        if (pts.size === 1 && moved < 6) {
          const r = stage.getBoundingClientRect();
          v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
          ray.setFromCamera(v2, cam); const h = ray.intersectObjects(meshes)[0]; if (h) select(h.object.userData.id);
        }
        pts.delete(e.pointerId);
      };
      const cancel = (e: PointerEvent) => pts.delete(e.pointerId);
      const wheel = (e: WheelEvent) => { e.preventDefault(); rad = Math.min(90, Math.max(14, rad * (1 + e.deltaY * 0.001))); };
      stage.addEventListener('pointerdown', down); stage.addEventListener('pointermove', move);
      stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', cancel);
      stage.addEventListener('wheel', wheel, { passive: false });
      let w = 0, h = 0;
      const ro = new ResizeObserver(() => { w = stage.clientWidth; h = stage.clientHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); });
      ro.observe(stage);
      const tmp = new THREE.Vector3();
      const frame = () => {
        if (spin) th += 0.0016;
        const r = rad * (w < 500 ? 1.25 : 1);
        cam.position.set(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)); cam.lookAt(0, 0, 0); R.render(S, cam);
        const placed: number[][] = [];
        const order = [...nodes].sort((a, b) => Number(route.has(b.id)) - Number(route.has(a.id)) || a.d - b.d);
        order.forEach((n) => {
          const el = labelOf[n.id];
          const show = route.has(n.id) || n.d <= 1 || (n.d === 2 && rad < 72) || (n.d === 3 && (rad < 34 || sub.has(n.id) || route.has(n.p || '')));
          tmp.set(n.x, n.h + 0.3, n.z).project(cam);
          const x = ((tmp.x + 1) / 2) * w, y = ((1 - tmp.y) / 2) * h;
          let ok = show && tmp.z < 1 && x > 0 && x < w && y > 10 && y < h;
          if (ok) {
            const bw = el.offsetWidth || 60, box = [x - bw / 2, y - 18, x + bw / 2, y];
            if (!route.has(n.id) && placed.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) ok = false; else placed.push(box);
          }
          el.style.display = ok ? '' : 'none';
          if (ok) {
            el.style.left = x + 'px'; el.style.top = y + 'px';
            el.style.background = route.has(n.id) ? COLORS.route : ''; el.style.color = route.has(n.id) ? '#fff' : '';
          }
        });
        raf = requestAnimationFrame(frame);
      };
      frame();
      cleanup = () => {
        cancelAnimationFrame(raf); ro.disconnect(); R.dispose(); R.domElement.remove();
        stage.removeEventListener('pointerdown', down); stage.removeEventListener('pointermove', move);
        stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', cancel); stage.removeEventListener('wheel', wheel);
      };
    }).catch(() => setFailed(true));
    return () => { stop = true; cleanup(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes]);

  const path = chain(sel);
  const go = sel && sel.u ? sel.u : '';

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div ref={stageRef} className="relative h-[58svh] min-h-[380px] lg:h-[600px] rounded-2xl overflow-hidden border border-[var(--color-line)] bg-gradient-to-b from-[#EAF1F8] to-[#F5F7FA] touch-none cursor-grab select-none">
        <div ref={labelsRef} className="absolute inset-0 pointer-events-none" aria-hidden="true" />
        {failed && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-gray-500">이 기기에서는 3D 지도를 표시할 수 없습니다. 아래 전체 메뉴 목록을 이용해 주세요.</p>}
        <p className="absolute right-3 top-3 text-xs text-gray-600 bg-white/85 rounded px-2 py-1">드래그로 회전 · 휠/두 손가락으로 확대 · 건물을 눌러 선택</p>
        <div className="absolute left-3 bottom-3 flex flex-wrap gap-2">
          {[['spin', spinning ? '회전 멈춤' : '회전 시작'], ['top', '위에서 보기'], ['reset', '처음 시점']].map(([k, label]) => (
            <button key={k} type="button" className="min-h-9 px-3 rounded-lg border border-[var(--color-line)] bg-white text-sm font-semibold hover:border-[var(--color-accent)]"
              onClick={() => (k === 'spin' ? api.current?.spin(!spinning) : api.current?.view(k === 'top'))}>{label}</button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 content-start">
        <div className="card !transform-none hover:!shadow-none p-5">
          {sel ? (
            <>
              <p className="text-xs font-semibold text-[var(--color-navy-600)]">{KIND[sel.t]}</p>
              <h2 className="text-xl font-extrabold leading-snug mt-1">{sel.n}</h2>
              {sel.note && <p className="mt-2 text-[15px] text-gray-600 leading-relaxed">{sel.note}</p>}
              <p className="mt-3 text-sm text-gray-500">
                {path.map((n, i) => <span key={n.id}>{i > 0 && ' → '}<span className={i === path.length - 1 ? 'font-bold text-[#E0563B]' : ''}>{n.n}</span></span>)}
              </p>
              {go && <Link href={go} className="btn btn-primary mt-4 inline-flex">{sel.t === 'ext' ? '바로 연락하기' : '이 페이지로 이동'}</Link>}
            </>
          ) : <p className="text-sm text-gray-500">지도에서 건물을 눌러 보세요.</p>}
        </div>
        <div className="card !transform-none hover:!shadow-none p-5 text-sm space-y-2">
          <p className="font-bold text-base mb-1">지도 보는 법</p>
          {(['home', 'section', 'page', 'ext', 'item'] as const).map((t) => (
            <p key={t}><span className="inline-block w-3 h-3 rounded-sm mr-2 align-[-1px]" style={{ background: COLORS[t] }} />{KIND[t]}</p>
          ))}
          <p><span className="inline-block w-3 h-3 rounded-sm mr-2 align-[-1px]" style={{ background: COLORS.route }} />선택한 곳까지 가는 길</p>
          <p className="text-gray-500 pt-1">바깥 원으로 갈수록 더 자세한 안내 페이지입니다.</p>
        </div>
      </div>
    </div>
  );
}
