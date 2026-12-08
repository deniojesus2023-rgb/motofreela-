/**
 * Página pública do parceiro (modelo aprovado 19a · Capa grafite), gerada no servidor.
 * Só usa o que a RPC `public_page` devolve: nunca CPF, telefone, placa, endereço, Pix,
 * cidade nem localização.
 */
export interface PublicService {
  id: 'avulsa' | 'turno' | 'agendada' | 'recorrente';
  from?: number | null;
  price?: number | null;
  hours?: number | null;
  fuel_included?: boolean;
}

export interface PublicPageData {
  courier_id: string;
  slug: string;
  name: string;
  photo: string | null;
  verified: boolean;
  rating: number;
  rating_count: number;
  services_count: number;
  show_rate: number;
  available_until: string | null;
  radius_km: number;
  services: PublicService[];
  review: { comment: string; author: string; stars: number } | null;
  indexable: boolean;
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const brl = (v: number | null | undefined) =>
  `R$ ${Number(v ?? 0)
    .toFixed(Number(v ?? 0) % 1 ? 2 : 0)
    .replace('.', ',')}`;

const SERVICE: Record<
  PublicService['id'],
  { title: string; desc: (s: PublicService) => string; label: string; verb: string }
> = {
  avulsa: {
    title: 'Entrega avulsa',
    desc: () => 'Coleta em ~10 min',
    label: 'a partir de',
    verb: 'entrega',
  },
  turno: {
    title: 'Turno',
    desc: (s) => `${s.hours ?? 5} horas${s.fuel_included ? ' · combustível incluso' : ''}`,
    label: 'por turno',
    verb: 'turno',
  },
  agendada: {
    title: 'Agendada',
    desc: () => 'Dia e hora combinados',
    label: 'a partir de',
    verb: 'entrega agendada',
  },
  recorrente: {
    title: 'Recorrente',
    desc: () => 'Toda semana, no mesmo horário',
    label: 'a partir de',
    verb: 'entrega recorrente',
  },
};
const priceOf = (s: PublicService) => (s.id === 'turno' ? s.price : s.from) ?? 0;

const LOGO = (fg: string) =>
  `<svg viewBox="0 0 48 48" width="26" height="26" aria-hidden="true"><path d="M8 25 C8 16 12 11 18 11 L26.5 36" fill="none" stroke="${fg}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M31.5 11 L40 36" fill="none" stroke="${fg}" stroke-width="7" stroke-linecap="round"/><circle cx="8" cy="37" r="4" fill="#CBFA38"/></svg>`;

const initials = (n: string) =>
  n
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

export function untilLabel(t: string | null): string | null {
  if (!t) return null;
  const [h, m] = t.split(':');
  return `Disponível hoje até ${m && m !== '00' ? `${h}:${m}` : `${Number(h)}h`}`;
}

/** HTML completo da página. `origin` = endereço do site (para links absolutos e Open Graph). */
export function renderPublicPage(d: PublicPageData, origin: string): string {
  const url = `${origin}/p/${d.slug}`;
  const services = d.services.filter((s) => SERVICE[s.id]);
  const initial = services.find((s) => s.id === 'turno') ?? services[0];
  const rating = Number(d.rating || 0)
    .toFixed(1)
    .replace('.', ',');
  const first = services[0];
  const description = [
    first ? `${SERVICE[first.id].title} ${SERVICE[first.id].label} ${brl(priceOf(first))}` : null,
    d.rating_count ? `nota ${rating} (${d.rating_count} avaliações)` : null,
    `${d.services_count.toLocaleString('pt-BR')} serviços pela MotoFreela`,
  ]
    .filter(Boolean)
    .join(' · ');
  const until = untilLabel(d.available_until);
  const hire = (s: PublicService) =>
    `/contratar?pro=${encodeURIComponent(d.courier_id)}&slug=${encodeURIComponent(d.slug)}&servico=${s.id}`;

  const photo = d.photo
    ? `<img class="photo" src="${esc(d.photo)}" alt="Foto de ${esc(d.name)}" width="92" height="108">`
    : `<div class="photo ph" aria-hidden="true">${esc(initials(d.name))}</div>`;

  const items = services
    .map(
      (s) => `<label class="svc">
  <input type="radio" name="servico" value="${s.id}" data-href="${esc(hire(s))}" data-verb="${esc(SERVICE[s.id].verb)}" data-price="${esc(brl(priceOf(s)))}"${s === initial ? ' checked' : ''}>
  <span class="dot" aria-hidden="true"></span>
  <span class="svc-t"><strong>${SERVICE[s.id].title}</strong><small>${esc(SERVICE[s.id].desc(s))}</small></span>
  <span class="svc-p"><small>${SERVICE[s.id].label}</small><strong>${brl(priceOf(s))}</strong></span>
</label>`,
    )
    .join('\n');

  const review = d.review
    ? `<figure class="review"><span class="q" aria-hidden="true">“</span><blockquote>${esc(d.review.comment)}</blockquote><figcaption>${esc(d.review.author)} · ${'★'.repeat(Math.max(1, Math.min(5, d.review.stars || 5)))}</figcaption></figure>`
    : '';

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="format-detection" content="telephone=no">
<title>${esc(d.name)} · MotoFreela</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${d.indexable ? 'index, follow' : 'noindex, nofollow'}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="profile">
<meta property="og:site_name" content="MotoFreela">
<meta property="og:title" content="${esc(d.name)} · Contrate pela MotoFreela">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(origin)}/og-motofreela.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#131713">
<link rel="icon" href="/icons/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@700;800&family=Inter:wght@400;500;600&display=swap" media="print" onload="this.media='all'">
<style>
:root{--g:#131713;--g2:#1C211C;--l:#CBFA38;--bg:#F7F7F5;--ink:#131713;--mut:#5E625E;--line:#E3E7E0}
*{box-sizing:border-box;margin:0}
body{background:var(--bg);color:var(--ink);font:16px/1.45 Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
h1,h2,.num{font-family:'Plus Jakarta Sans',Inter,system-ui,sans-serif;letter-spacing:-.03em}
.wrap{max-width:1120px;margin:0 auto}
.cover{position:relative;overflow:hidden;background:var(--g);color:#fff;padding:calc(env(safe-area-inset-top) + 16px) 20px 22px;border-radius:0 0 28px 28px}
.mark{position:absolute;right:-90px;top:-30px;width:300px;height:300px;pointer-events:none}
.top{position:relative;display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:8px;font:400 19px 'Plus Jakarta Sans',sans-serif;letter-spacing:-.04em;color:#fff;text-decoration:none}
.brand b{font-weight:800}
.share{width:44px;height:44px;border-radius:14px;border:0;background:var(--g2);color:#fff;display:grid;place-items:center;cursor:pointer}
.who{position:relative;display:flex;gap:14px;align-items:flex-end;margin-top:22px}
.photo{width:92px;height:108px;border-radius:26px;object-fit:cover;flex:none;background:var(--l)}
.ph{display:grid;place-items:center;color:var(--g);font:800 32px 'Plus Jakarta Sans',sans-serif}
.chip{display:inline-block;background:var(--l);color:var(--g);font-weight:600;font-size:12px;padding:4px 10px;border-radius:999px;margin-bottom:8px}
h1{font-size:26px;line-height:1.1;display:flex;align-items:center;gap:6px}
.area{color:#BEC2BE;font-size:14px;margin-top:4px}
.stats{position:relative;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:18px}
.stat{background:var(--g2);border-radius:16px;padding:12px}
.num{display:block;font-size:20px;font-weight:700;color:#fff}
.stat small{color:#BEC2BE;font-size:12px}
.body{padding:22px 20px 140px}
h2{font-size:19px;margin-bottom:12px}
.svcs{display:grid;gap:10px}
.svc{display:flex;align-items:center;gap:12px;background:#fff;border:1.5px solid var(--line);border-radius:18px;padding:14px;cursor:pointer}
.svc input{position:absolute;opacity:0;pointer-events:none}
.dot{width:20px;height:20px;border-radius:50%;border:2px solid #C9CEC6;flex:none}
.svc:has(input:checked){border-color:var(--g)}
.svc:has(input:checked) .dot{border:6px solid var(--g);background:var(--l)}
.svc:has(input:focus-visible){outline:3px solid var(--l);outline-offset:2px}
.svc-t{flex:1;display:flex;flex-direction:column}
.svc-t small,.svc-p small{color:var(--mut);font-size:13px}
.svc-p{display:flex;flex-direction:column;align-items:flex-end;white-space:nowrap}
.review{position:relative;margin-top:18px;background:#ECEEEA;border-radius:18px;padding:16px 16px 14px 40px}
.review .q{position:absolute;left:14px;top:6px;font:800 34px 'Plus Jakarta Sans',sans-serif;color:var(--g)}
.review figcaption{color:var(--mut);font-size:13px;margin-top:6px}
.cta{position:fixed;left:0;right:0;bottom:0;background:rgba(247,247,245,.94);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);padding:12px 20px calc(env(safe-area-inset-bottom) + 12px);border-top:1px solid var(--line)}
.btn{display:flex;align-items:center;justify-content:space-between;gap:12px;height:56px;border-radius:18px;background:var(--l);color:var(--g);font-weight:700;font-size:16px;padding:0 8px 0 18px;text-decoration:none}
.pill{background:var(--g);color:#fff;border-radius:12px;padding:8px 12px;font-weight:600}
.hint{text-align:center;color:var(--mut);font-size:13px;margin-top:8px}
.foot{text-align:center;color:var(--mut);font-size:12px;margin-top:28px}
.foot a{color:var(--ink)}

.cta h2{display:none}
@media (min-width:960px){
  body{padding:32px}
  .grid{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:28px;align-items:start}
  .cover{border-radius:28px;padding:28px}
  .body{padding:24px 4px}
  .cta{position:sticky;top:32px;border:0;border-radius:24px;background:#fff;padding:22px;box-shadow:0 1px 0 var(--line)}
  .cta h2{display:block;margin-bottom:14px}
}
</style>
</head>
<body>
<div class="wrap grid">
<main>
<header class="cover">
  <svg class="mark" viewBox="0 0 48 48" aria-hidden="true"><path d="M8 25 C8 16 12 11 18 11 L26.5 36" fill="none" stroke="#1E231E" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M31.5 11 L40 36" fill="none" stroke="#1E231E" stroke-width="7" stroke-linecap="round"/></svg>
  <div class="top">
    <a class="brand" href="/" aria-label="MotoFreela">${LOGO('#FFFFFF')}<span><b>moto</b>freela</span></a>
    <button class="share" id="share" type="button" aria-label="Compartilhar esta página"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg></button>
  </div>
  <div class="who">
    ${photo}
    <div>
      ${until ? `<span class="chip">${esc(until)}</span>` : ''}
      <h1>${esc(d.name)}${d.verified ? ' <svg width="20" height="20" viewBox="0 0 24 24" aria-label="Entregador verificado" role="img"><path d="M12 2l2.4 1.8 3-.2.9 2.9 2.4 1.8-1 2.8 1 2.8-2.4 1.8-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9L3.3 15.7l1-2.8-1-2.8 2.4-1.8.9-2.9 3 .2z" fill="#CBFA38"/><path d="m8.5 12 2.5 2.5 4.5-5" fill="none" stroke="#131713" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}</h1>
      <p class="area">Centro e bairros vizinhos · ${esc(d.radius_km)} km</p>
    </div>
  </div>
  <div class="stats">
    <div class="stat"><span class="num">${rating} ★</span><small>${d.rating_count} avaliações</small></div>
    <div class="stat"><span class="num">${d.services_count.toLocaleString('pt-BR')}</span><small>serviços</small></div>
    <div class="stat"><span class="num">${d.show_rate}%</span><small>comparece</small></div>
  </div>
</header>
<section class="body">
  <h2>Escolha o serviço</h2>
  <div class="svcs" role="radiogroup" aria-label="Escolha o serviço">
${items}
  </div>
  ${review}
  <p class="foot">Contratação segura pela <a href="/">MotoFreela</a>. Pagamento e acompanhamento pelo app.</p>
</section>
</main>
${
  initial
    ? `<aside class="cta" aria-label="Contratar">
  <h2>Contratar ${esc(d.name.split(' ')[0])}</h2>
  <a class="btn" id="cta" href="${esc(hire(initial))}"><span id="cta-t">Contratar ${esc(SERVICE[initial.id].verb)}</span><span class="pill" id="cta-p">${brl(priceOf(initial))}</span></a>
  <p class="hint">Você só entra na conta para confirmar</p>
</aside>`
    : ''
}
</div>
<script>
(function(){
  var cta=document.getElementById('cta'),t=document.getElementById('cta-t'),p=document.getElementById('cta-p');
  document.querySelectorAll('input[name=servico]').forEach(function(i){i.addEventListener('change',function(){
    if(!cta)return;cta.href=i.dataset.href;t.textContent='Contratar '+i.dataset.verb;p.textContent=i.dataset.price;});});
  var s=document.getElementById('share');
  s&&s.addEventListener('click',function(){
    var u=${JSON.stringify(url)};
    if(navigator.share){navigator.share({title:document.title,url:u}).catch(function(){});}
    else if(navigator.clipboard){navigator.clipboard.writeText(u).then(function(){s.setAttribute('aria-label','Link copiado');});}
  });
})();
</script>
</body>
</html>`;
}

export function renderNotFound(origin: string): string {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Página não encontrada · MotoFreela</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#131713;color:#fff;font:16px/1.5 Inter,system-ui,sans-serif;text-align:center;padding:24px}a{display:inline-block;margin-top:18px;background:#CBFA38;color:#131713;font-weight:700;padding:14px 22px;border-radius:16px;text-decoration:none}</style></head>
<body><main>${LOGO('#FFFFFF')}<h1 style="font-size:24px;margin:16px 0 6px">Esta página não está disponível</h1><p style="color:#BEC2BE">O link pode ter mudado ou a página foi pausada pelo entregador.</p><a href="${esc(origin)}/">Pedir uma entrega na MotoFreela</a></main></body></html>`;
}
