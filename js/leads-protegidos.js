/* Traz os leads cifrados que acompanham o site. Sem a chave, o arquivo é ilegível. */
import { api, E, Falha, formulario, aviso, plural, pode } from './nucleo.js';
import { RAIZ } from './ponte.js';

async function abrirCofre(texto) {
  const t = texto.replace(/\s/g, ''), errada = () => new Falha('Chave incorreta. Copie a linha inteira do arquivo CHAVE-DOS-LEADS.txt.', 400, { campo: 'chave' });
  if (!/^[\w-]{43}$/.test(t)) throw errada();
  const r = await fetch(RAIZ + 'leads.bin', { cache: 'no-cache' }).catch(() => null); if (!r?.ok) throw new Falha('Não foi possível baixar os leads. Confira a internet e tente de novo.', 0);
  const b = await r.arrayBuffer(), k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='), (c) => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
  let claro; try { claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)); } catch { throw errada(); }
  return new Response(new Blob([claro]).stream().pipeThrough(new DecompressionStream('gzip'))).blob();
}
export function trazerLeads() {
  const cheio = E.base.segmentos.some((s) => s.total);
  formulario({ titulo: 'Trazer meus leads', botao: 'Trazer leads', campos: [{ id: 'chave', nome: 'Chave dos leads', tipo: 'password', completar: 'off', obrigatorio: true, dica: 'Está no arquivo CHAVE-DOS-LEADS.txt, no computador onde o CRM foi preparado.' }],
    texto: cheio ? 'Atenção: os dados deste navegador serão trocados pelos leads guardados no site. Antes disso guardamos uma cópia do estado atual, em Cópias de segurança.' : 'Cole a chave para carregar seus leads neste navegador. Você só precisa fazer isso uma vez.',
    salvar: async ({ chave }) => {
      const copia = (await api('POST', '/copias/enviar', await abrirCofre(chave))).find((c) => c.motivo === 'enviada'), r = await api('POST', `/copias/${copia.nome}/restaurar`);
      dispatchEvent(new Event('gravou')); aviso(`Leads carregados: ${plural(r.empresas, 'empresa', 'empresas')}`);
    } });
}
export const oferecerLeads = () => { if (pode('admin') && !E.base.segmentos.some((s) => s.total)) trazerLeads(); };
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-trazer-leads]')) trazerLeads(); });
