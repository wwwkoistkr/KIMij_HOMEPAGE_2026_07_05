// 사이트 지도: 홈페이지 전체 구조를 3D 지도 + 평면 목록으로 안내 (서비스·게시물은 DB에서 자동 반영)
import Link from 'next/link';
import type { Metadata } from 'next';
import { db, getSettings } from '@/lib/db';
import SiteMap3D, { type MapNode } from '@/components/SiteMap3D';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: '사이트 지도 | 케이앤에스 글로벌 행정사무소',
  description: '비자·체류, 인허가, 법인설립, 행정심판 등 케이앤에스 글로벌 행정사무소의 모든 서비스와 안내 페이지를 한눈에 찾아보세요.'
};

type Raw = { id: string; p: string | null; n: string; t: MapNode['t']; u: string; note: string };

const STEPS = ['무료 상담', '서류 검토', '접수·대행', '진행 관리', '완료·사후관리'];

function buildNodes(raw: Raw[]): MapNode[] {
  const kids: Record<string, string[]> = {};
  raw.forEach((r) => { if (r.p) (kids[r.p] ||= []).push(r.id); });
  const by: Record<string, Raw> = Object.fromEntries(raw.map((r) => [r.id, r]));
  const leaves = (id: string): number => (kids[id]?.length ? kids[id].reduce((s, k) => s + leaves(k), 0) : 1);
  const RAD = [0, 8, 15, 21];
  const H: Record<MapNode['t'], number> = { home: 6, section: 3.4, page: 2, ext: 1.6, item: 1.2 };
  const out: MapNode[] = [];
  const place = (id: string, d: number, a0: number, a1: number) => {
    const r = by[id]; const a = (a0 + a1) / 2;
    out.push({ ...r, d, x: RAD[d] * Math.cos(a), z: RAD[d] * Math.sin(a), h: H[r.t] - (d === 3 ? 0.35 : 0) });
    const tot = leaves(id); let cur = a0;
    (kids[id] || []).forEach((k) => { const span = ((a1 - a0) * leaves(k)) / tot; place(k, d + 1, cur, cur + span); cur += span; });
  };
  place('home', 0, -Math.PI / 2, 1.5 * Math.PI);
  return out;
}

export default async function SiteMapPage() {
  const s = await getSettings();
  const d = await db();
  const cats = [...d.categories].sort((a, b) => a.sortOrder - b.sortOrder);
  const services = d.services.filter((v) => v.isPublished).sort((a, b) => a.sortOrder - b.sortOrder);
  const posts = d.posts.filter((p) => p.isPublished).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const notices = posts.filter((p) => p.type === 'notice').slice(0, 3);
  const blogs = posts.filter((p) => p.type === 'blog').slice(0, 4);

  const raw: Raw[] = [
    { id: 'home', p: null, n: '홈', t: 'home', u: '/', note: '사무소의 모든 안내가 시작되는 첫 화면입니다.' },
    { id: 'about', p: 'home', n: '사무소소개', t: 'section', u: '/#about', note: '케이앤에스가 일하는 방식과 강점을 소개합니다.' },
    { id: 'svc', p: 'home', n: '서비스안내', t: 'section', u: '/#services', note: '분야별 행정 서비스를 모두 모아 두었습니다.' },
    ...cats.flatMap((c) => {
      const list = services.filter((v) => v.categoryId === c.id);
      if (!list.length) return [];
      return [
        { id: `c${c.id}`, p: 'svc', n: c.name, t: 'item' as const, u: '/#services', note: `${c.name} 분야 서비스 ${list.length}개` },
        ...list.map((v) => ({ id: `s${v.id}`, p: `c${c.id}`, n: v.title, t: 'page' as const, u: `/services/${v.slug}`, note: v.summary || '' }))
      ];
    }),
    { id: 'proc', p: 'home', n: '진행절차', t: 'section', u: '/#process', note: '상담부터 사후관리까지 5단계로 진행됩니다.' },
    ...STEPS.map((x, i) => ({ id: `p${i}`, p: 'proc', n: `${i + 1} ${x}`, t: 'item' as const, u: '/#process', note: `진행 ${i + 1}단계` })),
    { id: 'lib', p: 'home', n: '공지·자료실', t: 'section', u: '/#notice', note: '공지사항과 행정 칼럼을 볼 수 있습니다.' },
    { id: 'notice', p: 'lib', n: '공지사항', t: 'page', u: '/notice', note: '사무소 공지 전체 목록' },
    ...notices.map((p) => ({ id: `n${p.id}`, p: 'notice', n: p.title, t: 'page' as const, u: `/posts/${p.id}`, note: '공지사항' })),
    { id: 'blog', p: 'lib', n: '블로그·칼럼', t: 'page', u: '/blog', note: '비자·체류, 귀화 등 실무 칼럼 전체 목록' },
    ...blogs.map((p) => ({ id: `b${p.id}`, p: 'blog', n: p.title, t: 'page' as const, u: `/posts/${p.id}`, note: p.topic || '칼럼' })),
    { id: 'contact', p: 'home', n: '상담문의', t: 'section', u: '/#contact', note: '온라인으로 무료 상담을 신청할 수 있습니다.' },
    { id: 'tel', p: 'contact', n: `전화 ${s.phone}`, t: 'ext', u: `tel:${s.phone.replace(/-/g, '')}`, note: s.businessHours || '' },
    { id: 'mail', p: 'contact', n: '이메일 문의', t: 'ext', u: `mailto:${s.email}`, note: s.email },
    { id: 'foot', p: 'home', n: '이용 안내', t: 'section', u: '', note: '개인정보 처리와 이용약관 안내' },
    { id: 'priv', p: 'foot', n: '개인정보처리방침', t: 'page', u: '/privacy', note: '' },
    { id: 'terms', p: 'foot', n: '이용약관', t: 'page', u: '/terms', note: '' }
  ];
  const nodes = buildNodes(raw);
  const top = raw.filter((r) => r.p === 'home');
  const childrenOf = (id: string) => raw.filter((r) => r.p === id);
  const Item = ({ r }: { r: Raw }) => (
    <li>
      {r.u ? <Link href={r.u} className="hover:text-[var(--color-primary)] hover:underline">{r.n}</Link> : <span>{r.n}</span>}
      {childrenOf(r.id).length > 0 && (
        <ul className="pl-3 ml-1 mt-1 mb-2 border-l border-[var(--color-line)] space-y-1">
          {childrenOf(r.id).map((c) => <Item key={c.id} r={c} />)}
        </ul>
      )}
    </li>
  );

  return (
    <>
      <section className="bg-[var(--color-navy-900)] text-white">
        <div className="container-max px-6 lg:px-10 pt-28 pb-10">
          <p className="sec-caption">SITE MAP</p>
          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-tight">원하시는 업무를 한눈에 찾아보세요</h1>
          <p className="mt-4 max-w-2xl text-white/70 leading-relaxed">
            홈페이지의 모든 안내를 하나의 지도로 펼쳤습니다. 지도를 돌려 보고, 건물을 누르면 해당 서비스로 바로 이동할 수 있습니다.
          </p>
        </div>
      </section>
      <section className="bg-[var(--color-bg-soft)] py-10 md:py-14">
        <div className="container-max px-6 lg:px-10">
          <SiteMap3D nodes={nodes} />
        </div>
      </section>
      <section className="bg-[var(--color-bg)] section-pad">
        <div className="container-max px-6 lg:px-10">
          <h2 className="text-2xl font-extrabold mb-6">전체 메뉴 목록</h2>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3 text-[15px] leading-relaxed">
            {top.map((sct) => (
              <div key={sct.id}>
                <h3 className="font-bold text-lg mb-2 pb-1 border-b-2 border-[var(--color-accent)]">
                  {sct.u ? <Link href={sct.u} className="hover:underline">{sct.n}</Link> : sct.n}
                </h3>
                <ul className="space-y-1">{childrenOf(sct.id).map((c) => <Item key={c.id} r={c} />)}</ul>
              </div>
            ))}
          </div>
          <div className="mt-12 text-center">
            <Link href="/#contact" className="btn btn-primary">무료 상담 신청하기</Link>
          </div>
        </div>
      </section>
    </>
  );
}
