import { PERGUNTAS_PADRAO, VERSAO_BANCO_PADRAO } from '../data/perguntasPadrao.js';

const DB_NAME = 'ta_na_biblia_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const KEY_PACK = 'question_pack';
const KEY_SEEN = 'seen_ids';
const KEY_OTA_URL = 'ota_url';
const LS_FALLBACK_PREFIX = 'tnb_kv_';

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function kvGet(key) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    const raw = localStorage.getItem(LS_FALLBACK_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  }
}

async function kvSet(key, value) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(LS_FALLBACK_PREFIX + key, JSON.stringify(value));
  }
}

export function validarEPadronizarPacote(rawData, origem = 'custom') {
  const lista = Array.isArray(rawData) ? rawData : rawData?.perguntas;
  if (!Array.isArray(lista) || lista.length === 0) {
    throw new Error('O JSON precisa conter uma lista válida em "perguntas".');
  }

  const idsVistos = new Set();
  const padronizadas = [];

  lista.forEach((item, index) => {
    if (!item || typeof item.texto !== 'string' || !item.texto.trim()) return;
    if (typeof item.correta !== 'boolean') return;

    let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `IMP-${index + 1}`;
    while (idsVistos.has(id)) {
      id = `${id}-${index + 1}`;
    }
    idsVistos.add(id);

    const dif = ['facil', 'medio', 'dificil'].includes(item.dificuldade)
      ? item.dificuldade
      : 'medio';

    padronizadas.push({
      id,
      texto: item.texto.trim(),
      correta: item.correta,
      explicacao:
        typeof item.explicacao === 'string' && item.explicacao.trim()
          ? item.explicacao.trim()
          : item.correta
          ? 'Esta afirmação tem base bíblica.'
          : 'Esta afirmação não está na Bíblia.',
      referencia:
        typeof item.referencia === 'string' && item.referencia.trim()
          ? item.referencia.trim()
          : 'Referência bíblica',
      categoria:
        typeof item.categoria === 'string' && item.categoria.trim()
          ? item.categoria.trim()
          : 'Geral',
      dificuldade: dif,
      ativa: item.ativa !== false,
    });
  });

  if (padronizadas.length === 0) {
    throw new Error('Nenhuma pergunta válida encontrada. Verifique os campos "texto" e "correta".');
  }

  return {
    versao: (!Array.isArray(rawData) && rawData?.versao) || 'custom-1.0',
    origem,
    atualizadoEm:
      (!Array.isArray(rawData) && rawData?.atualizadoEm) ||
      new Date().toISOString().slice(0, 10),
    perguntas: padronizadas,
  };
}

export async function carregarBancoPerguntas() {
  const salvo = await kvGet(KEY_PACK);
  const ehCustomizado = salvo && (salvo.origem === 'custom' || salvo.origem === 'ota');

  if (ehCustomizado && Array.isArray(salvo.perguntas) && salvo.perguntas.length > 0) {
    return salvo;
  }

  const padrao = {
    versao: VERSAO_BANCO_PADRAO,
    origem: 'padrao',
    atualizadoEm: new Date().toISOString().slice(0, 10),
    perguntas: PERGUNTAS_PADRAO,
  };
  await kvSet(KEY_PACK, padrao);
  return padrao;
}

export async function salvarBancoPerguntas(rawData, origem = 'custom') {
  const pacote = validarEPadronizarPacote(rawData, origem);
  await kvSet(KEY_PACK, pacote);
  return pacote;
}

export async function restaurarBancoPadrao() {
  const padrao = {
    versao: VERSAO_BANCO_PADRAO,
    origem: 'padrao',
    atualizadoEm: new Date().toISOString().slice(0, 10),
    perguntas: PERGUNTAS_PADRAO,
  };
  await kvSet(KEY_PACK, padrao);
  return padrao;
}

export async function carregarIdsVistos() {
  const seen = await kvGet(KEY_SEEN);
  return Array.isArray(seen) ? seen : [];
}

export async function salvarIdsVistos(ids) {
  const unicos = Array.from(new Set(ids));
  await kvSet(KEY_SEEN, unicos);
  return unicos;
}

export async function carregarOtaUrl() {
  const url = await kvGet(KEY_OTA_URL);
  return typeof url === 'string' ? url : '';
}

export async function sincronizarOta(url) {
  const limpa = url.trim();
  if (!/^https?:\/\//i.test(limpa)) {
    throw new Error('Informe uma URL válida começando com https://');
  }
  const resp = await fetch(limpa, { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`Falha ao baixar banco remoto (HTTP ${resp.status}).`);
  }
  const json = await resp.json();
  const pacote = await salvarBancoPerguntas(json, 'ota');
  await kvSet(KEY_OTA_URL, limpa);
  return pacote;
}
