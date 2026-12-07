'use client';
// 히어로 우측 대표 사진 — 3D 액자 (2026-12-07)
//  - 흰 유리테 액자를 36px 두께의 입체 판으로, 상하좌우 최대 약 25° 기울기
//  - 가만히 있으면 8초에 한 바퀴 천천히 원을 그리며 흔들림
//  - PC: 마우스 위치를 따라 기울기 / 휴대폰: 손가락으로 끌기 + 폰 기울기(아이폰은 '기울여 보기' 한 번 터치)
//  - 깊이 3단: 책장(뒤) < 인물 < 이름표(앞) — 현재 대표 사진에서 미리 분리해 둔 레이어 사용
//    (관리자가 사진을 바꾸면 레이어 없이 사진 한 장으로 같은 3D 액자 효과만 적용)
//  - 이미지가 없거나 로드 실패 시 자동으로 숨김
import { useEffect, useRef, useState } from 'react';

const LAYERS = {
  src: '/uploads/1783312361429-66d8ba0a.jpeg',
  bg: '/portrait3d/bg_20261207.webp',
  person: '/portrait3d/person_20261207.webp',
  front: '/portrait3d/nameplate_20261207.webp',
};
const MAX_TILT = 25;      // 마우스·손가락·폰 기울기 최대 각도
const AUTO_TILT = 14;     // 가만히 있을 때 흔들림 각도
const AUTO_PERIOD = 8000; // 가만히 있을 때 한 바퀴(ms)
const IDLE_MS = 2500;     // 입력이 없으면 이 시간 뒤 자동 흔들림으로
const EDGE_LAYERS = 12;   // 두께 36px = 12겹 × 3px

export default function Portrait({ src, alt }: { src: string; alt: string }) {
  const [ok, setOk] = useState(true);
  const [needGyroBtn, setNeedGyroBtn] = useState(false);
  const sceneRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const gyroOn = useRef(false);
  const layered = !!src && src.split('?')[0].endsWith(LAYERS.src);

  useEffect(() => {
    const scene = sceneRef.current, card = cardRef.current;
    if (!scene || !card) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const cur = { x: 0, y: 0 }, target = { x: 0, y: 0 };
    let lastInput = -1e9, raf = 0, visible = true, dragging = false;
    let dragStart = { x: 0, y: 0, tx: 0, ty: 0 };
    let gyroBase: { b: number; g: number } | null = null;
    const clamp = (v: number) => Math.max(-MAX_TILT, Math.min(MAX_TILT, v));
    const input = (x: number, y: number) => { target.x = clamp(x); target.y = clamp(y); lastInput = performance.now(); };

    // PC: 화면 안 마우스 위치 → 액자 중심 기준 기울기
    const onMouse = (e: MouseEvent) => {
      if (dragging) return;
      const r = card.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const nx = (e.clientX - cx) / (window.innerWidth / 2), ny = (e.clientY - cy) / (window.innerHeight / 2);
      input(-ny * MAX_TILT * 1.2, nx * MAX_TILT * 1.2);
    };
    const onLeave = () => { lastInput = -1e9; };
    // 손가락(또는 마우스)으로 끌기
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      dragging = true; dragStart = { x: e.clientX, y: e.clientY, tx: target.x, ty: target.y };
      scene.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      input(dragStart.tx - (e.clientY - dragStart.y) / 5, dragStart.ty + (e.clientX - dragStart.x) / 5);
    };
    const onUp = () => { dragging = false; };
    // 폰 기울기
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return;
      if (!gyroBase) gyroBase = { b: e.beta, g: e.gamma };
      const dx = e.beta - gyroBase.b, dy = e.gamma - gyroBase.g;
      if (Math.abs(dx) + Math.abs(dy) < 1.2 && performance.now() - lastInput > IDLE_MS) return; // 손떨림은 무시 → 자동 흔들림 유지
      gyroOn.current = true;
      input(-dx * 1.4, dy * 1.6);
    };

    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible) return;
      if (!dragging && t - lastInput > IDLE_MS) {
        if (reduce) { target.x = 0; target.y = 0; }
        else {
          const a = (t / AUTO_PERIOD) * Math.PI * 2;   // 상 → 우 → 하 → 좌
          target.x = AUTO_TILT * Math.cos(a); target.y = AUTO_TILT * Math.sin(a);
        }
      }
      cur.x += (target.x - cur.x) * 0.07; cur.y += (target.y - cur.y) * 0.07;
      card.style.setProperty('--rx', cur.x.toFixed(2) + 'deg');
      card.style.setProperty('--ry', cur.y.toFixed(2) + 'deg');
      card.style.setProperty('--px', (cur.y / MAX_TILT).toFixed(3));
      card.style.setProperty('--py', (-cur.x / MAX_TILT).toFixed(3));
    };
    raf = requestAnimationFrame(tick);

    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; });
    io.observe(scene);
    window.addEventListener('mousemove', onMouse, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    scene.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    if (DOE && typeof DOE.requestPermission === 'function') { if (touch) setNeedGyroBtn(true); }   // 아이폰: 버튼으로 허용
    else window.addEventListener('deviceorientation', onOrient);
    (scene as unknown as { __orient?: (e: DeviceOrientationEvent) => void }).__orient = onOrient;

    return () => {
      cancelAnimationFrame(raf); io.disconnect();
      window.removeEventListener('mousemove', onMouse);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      scene.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('deviceorientation', onOrient);
    };
  }, [ok]);

  const enableGyro = async () => {
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    try {
      const r = await DOE?.requestPermission?.();
      if (r === 'granted') {
        const h = (sceneRef.current as unknown as { __orient?: (e: DeviceOrientationEvent) => void })?.__orient;
        if (h) window.addEventListener('deviceorientation', h);
      }
    } catch { /* 거절하면 끌기·자동 흔들림만 */ }
    setNeedGyroBtn(false);
  };

  if (!src || !ok) return null;
  const imgCls = 'absolute inset-0 w-full h-full object-cover object-top select-none pointer-events-none';
  return (
    <div ref={sceneRef} className="p3d-scene relative inline-block touch-pan-y">
      <div ref={cardRef} className="p3d-card relative">
        {/* 두께 36px 흰 유리 판 (12겹) */}
        {Array.from({ length: EDGE_LAYERS }, (_, i) => (
          <div key={i} className="p3d-edge" aria-hidden="true"
            style={{ transform: `translateZ(${-(i + 1) * 3}px)`, opacity: 1 - i * 0.03, filter: `brightness(${1 - i * 0.035})` }} />
        ))}
        <div className="p3d-plate" aria-hidden="true" />
        {/* 사진 (깊이 3단) */}
        <div className="p3d-face relative w-56 sm:w-64 lg:w-80 aspect-[4/5] rounded-3xl overflow-hidden">
          {layered ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={LAYERS.bg} alt="" className={`${imgCls} p3d-l-bg`} draggable={false} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={LAYERS.person} alt={alt} className={`${imgCls} p3d-l-person`} draggable={false}
                onError={() => setOk(false)} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={LAYERS.front} alt="" className={`${imgCls} p3d-l-front`} draggable={false} />
            </>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={alt} onError={() => setOk(false)} className={`${imgCls} p3d-l-single`} draggable={false} />
          )}
          <div className="p3d-gloss" aria-hidden="true" />
        </div>
        <span className="p3d-badge absolute -bottom-5 left-1/2 whitespace-nowrap rounded-full bg-[var(--color-navy-900)]/80 backdrop-blur px-4 py-1.5 text-sm font-bold text-[var(--color-accent)]">
          대표 행정사
        </span>
      </div>
      <div className="absolute -bottom-4 -right-4 w-24 h-24 rounded-full bg-[var(--color-accent)]/25 blur-2xl -z-10" aria-hidden="true" />
      {needGyroBtn && (
        <button type="button" onClick={enableGyro}
          className="absolute -bottom-16 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/15 border border-white/30 px-3 py-1 text-xs text-white/85">
          📱 폰을 기울여 움직이기
        </button>
      )}
    </div>
  );
}
