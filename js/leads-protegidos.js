/* Traz os leads cifrados que acompanham o site. Sem a chave, os arquivos são ilegíveis.
   CRM vazio: carrega tudo. CRM com dados: só soma as empresas que faltam, sem mexer em status, notas e contatos. */
import { api, apiFluxo, E, Falha, formulario, aviso, plural, pode } from './nucleo.js';
import { RAIZ } from './ponte.js';

const guardar = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* sem armazenamento */ } return null; };
const versao = async () => { const r = await fetch(RAIZ + 'leads-versao.txt', { cache: 'no-cache' }).catch(() => null); return r?.ok ? (await r.text()).trim() : ''; };
async function abrirCofre(arquivo, texto) {
  const t = texto.replace(/\s/g, ''), errada = () => new Falha('Chave incorreta. Copie a linha inteira do arquivo CHAVE-DOS-LEADS.txt.', 400, { campo: 'chave' });
  if (!/^[\w-]{43}$/.test(t)) throw errada();
  const r = await fetch(RAIZ + arquivo, { cache: 'no-cache' }).catch(() => null); if (!r?.ok) throw new Falha('Não foi possível baixar os leads. Confira a internet e tente de novo.', 0);
  const b = await r.arrayBuffer(), k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='), (c) => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
  let claro; try { claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)); } catch { throw errada(); }
  return new Response(new Blob([claro]).stream().pipeThrough(new DecompressionStream('gzip'))).blob();
}
async function carregarTudo(chave) {
  const copia = (await api('POST', '/copias/enviar', await abrirCofre('leads.bin', chave))).find((c) => c.motivo === 'enviada'), r = await api('POST', `/copias/${copia.nome}/restaurar`);
  return `Leads carregados: ${plural(r.empresas, 'empresa', 'empresas')}`;
}
async function somar(chave) {
  const partes = Number((await versao()).split(' ')[1]), fontes = []; if (!partes) throw new Falha('Não foi possível baixar os leads. Confira a internet e tente de novo.', 0);
  for (let i = 1; i <= partes; i++) { const l = await api('POST', `/importar/ler?nome=OpenStreetMap-${i}.xlsx`, await abrirCofre(`novos-${i}.bin`, chave)); fontes.push(...l.folhas.map((f) => ({ id: l.id, folha: f.indice, mapa: f.mapa }))); }
  const r = await apiFluxo('/importar/gravar', { fontes, segmento_id: null }, () => {});
  return r.novas ? `${plural(r.novas, 'empresa nova', 'empresas novas')} no seu CRM` : 'Seu CRM já tinha todas as empresas';
}
export function trazerLeads() {
  const cheio = E.base.segmentos.some((s) => s.total);
  formulario({ titulo: cheio ? 'Adicionar novos leads' : 'Trazer meus leads', botao: cheio ? 'Adicionar leads' : 'Trazer leads', campos: [{ id: 'chave', nome: 'Chave dos leads', tipo: 'password', completar: 'off', obrigatorio: true, dica: 'Está no arquivo CHAVE-DOS-LEADS.txt, no computador onde o CRM foi preparado.' }],
    texto: cheio ? 'Cole a mesma chave para somar as empresas novas às que você já tem. Status, observações e contatos registrados não mudam.' : 'Cole a chave para carregar seus leads neste navegador.',
    salvar: async ({ chave }) => { const v = await versao(), texto = await (cheio ? somar : carregarTudo)(chave); if (v) guardar('nexpage-leads', v); dispatchEvent(new Event('gravou')); aviso(texto); } });
}
let ofereceu = false;
export async function oferecerLeads() {
  if (ofereceu || !pode('admin')) return; ofereceu = true;
  const v = await versao(); if ((!E.base.segmentos.some((s) => s.total) || (v && v !== guardar('nexpage-leads'))) && !document.querySelector('dialog[open]')) trazerLeads();
}
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-trazer-leads]')) trazerLeads(); });
