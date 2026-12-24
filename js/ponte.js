/* Liga as telas ao CRM que roda dentro do navegador e cuida dos endereços: no GitHub Pages o site fica em /nome-do-repositorio/. */
export const BASE = new URL('..', import.meta.url).pathname, RAIZ = new URL('..', import.meta.url).href;
export const semBase = (u) => (BASE !== '/' && u.startsWith(BASE) ? '/' + u.slice(BASE.length) : u);
export const comBase = (u) => (/^\/(?!\/)/.test(u) ? BASE + semBase(u).slice(1) : u);
export const caminhoAtual = () => semBase(location.pathname).replace(/^\/index\.html$/, '/');
export const enderecos = (html) => html.replace(/ (href|src)="(\/(?!\/)[^"]*)"/g, (_, a, u) => ` ${a}="${comBase(u)}"`);
for (const k of ['pushState', 'replaceState']) { const f = history[k].bind(history); history[k] = (e, t, u) => f(e, t, typeof u === 'string' ? comBase(u) : u); }
// Um endereço interno aberto direto passa pelo 404.html, que o entrega aqui.
{ const r = new URLSearchParams(location.search).get('abrir'); if (r?.startsWith('/')) history.replaceState(null, '', r); }

/* ---------- Uma aba por vez ---------- */
// Só uma aba pode usar o banco. A mais nova assume; a anterior termina o que estava fazendo, solta os arquivos e avisa.
const canal = new BroadcastChannel('nexpage-crm'), esperando = new Map(); let motor = null, ligando = null, soltarVez = null, quantos = 0, cedendo = false;
const FALTA = 'Este navegador não permite guardar os dados do CRM. Use uma versão atual do Chrome, Edge, Firefox ou Safari, fora da janela anônima.';
function ligar() {
  return ligando ||= new Promise((ok, falha) => {
    if (!navigator.locks || !navigator.storage?.getDirectory) return falha(new Error(FALTA));
    canal.postMessage('ceder');
    navigator.locks.request('nexpage-crm', () => new Promise((soltar) => {
      soltarVez = soltar; motor = new Worker(new URL('./motor.js', import.meta.url), { type: 'module' });
      motor.onerror = (e) => { falha(new Error(e.message || FALTA)); };
      motor.onmessage = ({ data: d }) => {
        if (d.pronto) return ok(); if (d.falhou) { console.error(d.falhou); return falha(new Error(FALTA)); }
        if (d.fechado) { motor.terminate(); motor = null; soltarVez(); return; }
        esperando.get(d.id)?.(d);
      };
    })).catch(falha);
  });
}
canal.onmessage = ({ data }) => { if (data === 'ceder' && motor) { cedendo = true; ceder(); } };
function ceder() {
  if (!cedendo || esperando.size || !motor) return; cedendo = false; ligando = Promise.reject(new Error('O CRM está aberto em outra aba.')); ligando.catch(() => {});
  for (const d of document.querySelectorAll('dialog')) d.remove();
  document.querySelector('#app').innerHTML = '<main class="entrada"><h1>O CRM está aberto em outra aba</h1><p>Para proteger os dados, só uma aba pode usar o CRM por vez.</p><button class="btn pri" type="button">Usar nesta aba</button></main>';
  document.querySelector('.entrada .btn').onclick = () => location.reload();
  motor.postMessage({ fechar: true });
}

/* ---------- Pedidos ---------- */
const guardar = (v) => { try { if (v === undefined) return localStorage.getItem('nexpage-sessao') || ''; if (v) localStorage.setItem('nexpage-sessao', v); else localStorage.removeItem('nexpage-sessao'); } catch { /* sem armazenamento */ } return ''; };
/* Mesma forma do fetch: devolve uma Response, com o andamento chegando aos poucos quando houver. */
export async function buscar(rota, { method = 'GET', headers = {}, body } = {}) {
  await ligar(); const corpo = body instanceof Blob ? await body.arrayBuffer() : body, id = ++quantos, sessao = guardar();
  return new Promise((ok, falha) => {
    let c; const fim = () => { esperando.delete(id); ceder(); };
    esperando.set(id, (d) => {
      if (d.erro) { fim(); return c ? c.error(new Error(d.erro)) : falha(new Error(d.erro)); }
      if (d.parte) return c.enqueue(new TextEncoder().encode(d.parte));
      if (d.fim) { c.close(); return fim(); }
      const { 'Set-Cookie': biscoito, ...cab } = d.cabecalhos; if (biscoito) { guardar(biscoito.match(/^nexpage_crm=([^;]*)/)[1]); if (d.status === 200) navigator.storage.persist?.().catch(() => {}); }
      if (!d.fluxo) fim();
      ok(new Response(d.fluxo ? new ReadableStream({ start(x) { c = x; } }) : d.corpo, { status: d.status, headers: cab }));
    });
    motor.postMessage({ id, metodo: method, rota, cabecalhos: { ...headers, cookie: sessao ? 'nexpage_crm=' + sessao : '' }, corpo });
  });
}

/* ---------- Downloads e novas abas ---------- */
export async function baixarDaApi(rota) {
  const r = await buscar(rota); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || 'Não foi possível baixar.');
  const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = r.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] || 'crm'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="' + BASE + 'api/"]'); if (a) { e.preventDefault(); baixarDaApi(semBase(a.getAttribute('href'))).catch((x) => alert(x.message)); } });
