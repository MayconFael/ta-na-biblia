import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  BookOpen,
  HelpCircle,
  Trophy,
  Volume2,
  VolumeX,
  Database,
  Plus,
  Trash2,
  Play,
  RotateCw,
  Heart,
  SkipForward,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  Upload,
  Download,
  RefreshCw,
  Globe,
  X,
  Settings,
  Users,
  Award,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { RoletaJusta, calcularAnguloDestino } from './utils/roletaJusta.js';
import { audioEngine } from './utils/audioEngine.js';
import {
  carregarBancoPerguntas,
  salvarBancoPerguntas,
  restaurarBancoPadrao,
  carregarIdsVistos,
  salvarIdsVistos,
  carregarOtaUrl,
  sincronizarOta,
} from './utils/questionStore.js';

const RANKING_KEY = 'tnb_ranking_v2';
const CORES_ROLETA = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#d97706',
  '#9333ea',
  '#0891b2',
  '#e11d48',
  '#4f46e5',
  '#059669',
  '#ca8a04',
  '#7c3aed',
  '#0284c7',
];

function embaralhar(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function carregarRankingLocal() {
  try {
    const raw = localStorage.getItem(RANKING_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export default function App() {
  // Telas: 'cadastro' | 'roleta' | 'pergunta' | 'placar' | 'vencedor'
  const [tela, setTela] = useState('cadastro');
  const [muted, setMuted] = useState(audioEngine.muted);

  // Banco híbrido
  const [banco, setBanco] = useState({ versao: '...', atualizadoEm: '', perguntas: [] });
  const [seenIds, setSeenIds] = useState([]);
  const [otaUrl, setOtaUrl] = useState('');
  const [dbStatus, setDbStatus] = useState(null);
  const [syncing, setSyncing] = useState(false);

  // Configurações da partida
  const [dificuldadeFiltro, setDificuldadeFiltro] = useState('todas');
  const [tempoPorPergunta, setTempoPorPergunta] = useState(40);

  // Cadastro
  const [nomeInput, setNomeInput] = useState('');
  const [erroCadastro, setErroCadastro] = useState('');
  const [jogadores, setJogadores] = useState([]);

  // Estado da partida
  const [stats, setStats] = useState({});
  const [deckPerguntas, setDeckPerguntas] = useState([]);
  const [indicePergunta, setIndicePergunta] = useState(0);
  const [jogadorAtual, setJogadorAtual] = useState(null);

  // Roleta
  const roletaMotorRef = useRef(new RoletaJusta());
  const canvasRef = useRef(null);
  const anguloRef = useRef(0);
  const animFrameRef = useRef(null);
  const [girando, setGirando] = useState(false);
  const [nomeSorteado, setNomeSorteado] = useState('');
  const [corSorteada, setCorSorteada] = useState('#2563eb');

  // Pergunta e Timer sem deriva
  const [tempoRestante, setTempoRestante] = useState(40);
  const timerRafRef = useRef(null);
  const lastUrgencySecRef = useRef(null);
  const answeredRef = useRef(false);
  const [feedback, setFeedback] = useState(null); // { tipo: 'acerto'|'erro'|'tempo'|'repasse', pontosGanhos, explicacao, referencia }

  // Ranking e Modais
  const [ranking, setRanking] = useState(() => carregarRankingLocal());
  const [modalAberto, setModalAberto] = useState(null); // 'regras' | 'ranking' | 'banco' | 'confirmResetRanking' | 'confirmSair'
  const [vencedorInfo, setVencedorInfo] = useState(null);

  const fileInputRef = useRef(null);

  // Carregamento inicial do IndexedDB
  useEffect(() => {
    let ativo = true;
    (async () => {
      const [pacote, vistos, url] = await Promise.all([
        carregarBancoPerguntas(),
        carregarIdsVistos(),
        carregarOtaUrl(),
      ]);
      if (!ativo) return;
      setBanco(pacote);
      setSeenIds(vistos);
      setOtaUrl(url);
    })();
    return () => {
      ativo = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (timerRafRef.current) cancelAnimationFrame(timerRafRef.current);
    };
  }, []);

  const perguntasAtivas = useMemo(
    () => banco.perguntas.filter((p) => p.ativa !== false),
    [banco.perguntas]
  );

  const perguntasFiltradas = useMemo(() => {
    if (dificuldadeFiltro === 'todas') return perguntasAtivas;
    return perguntasAtivas.filter((p) => p.dificuldade === dificuldadeFiltro);
  }, [perguntasAtivas, dificuldadeFiltro]);

  const jogadoresVivos = useMemo(
    () => jogadores.filter((j) => (stats[j]?.vidas ?? 0) > 0),
    [jogadores, stats]
  );

  const perguntaAtual = deckPerguntas[indicePergunta] || null;

  const toggleMute = () => {
    const novo = !muted;
    setMuted(novo);
    audioEngine.setMuted(novo);
    if (!novo) audioEngine.tick();
  };

  // ==================== CADASTRO ====================
  const adicionarJogador = (e) => {
    if (e) e.preventDefault();
    const nome = nomeInput.trim();
    if (!nome) {
      setErroCadastro('Digite o nome do jogador.');
      return;
    }
    if (nome.length > 22) {
      setErroCadastro('Use no máximo 22 caracteres.');
      return;
    }
    if (jogadores.some((j) => j.toLowerCase() === nome.toLowerCase())) {
      setErroCadastro('Este jogador já está na lista.');
      return;
    }
    if (jogadores.length >= 12) {
      setErroCadastro('Limite máximo de 12 jogadores por partida.');
      return;
    }
    setJogadores((prev) => [...prev, nome]);
    setNomeInput('');
    setErroCadastro('');
    audioEngine.tick();
  };

  const removerJogador = (nome) => {
    setJogadores((prev) => prev.filter((j) => j !== nome));
  };

  // ==================== INICIAR PARTIDA ====================
  const montarBaralhoPriorizandoIneditas = () => {
    const vistasSet = new Set(seenIds);
    const ineditas = embaralhar(perguntasFiltradas.filter((p) => !vistasSet.has(p.id)));
    const jaVistas = embaralhar(perguntasFiltradas.filter((p) => vistasSet.has(p.id)));
    return [...ineditas, ...jaVistas];
  };

  const iniciarPartida = () => {
    if (jogadores.length === 0) {
      setErroCadastro('Adicione pelo menos 1 jogador para começar.');
      return;
    }
    const baralho = montarBaralhoPriorizandoIneditas();
    if (baralho.length === 0) {
      setErroCadastro('Nenhuma pergunta disponível para essa dificuldade.');
      return;
    }

    const iniciais = {};
    jogadores.forEach((j) => {
      iniciais[j] = {
        pontos: 0,
        vidas: 3,
        repasses: 2,
        acertos: 0,
        erros: 0,
        temposGastos: [],
      };
    });

    roletaMotorRef.current.resetar();
    setStats(iniciais);
    setDeckPerguntas(baralho);
    setIndicePergunta(0);
    setNomeSorteado('');
    setFeedback(null);
    audioEngine.inicio();

    if (jogadores.length === 1) {
      setJogadorAtual(jogadores[0]);
      abrirTelaPergunta(jogadores[0], baralho[0]);
    } else {
      setTela('roleta');
    }
  };

  // ==================== ROLETA HiDPI ====================
  const desenharRoleta = (lista, angulo) => {
    const canvas = canvasRef.current;
    if (!canvas || !lista || lista.length === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const size = 280;
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const raio = size / 2 - 8;
    const total = lista.length;
    const seg = (Math.PI * 2) / total;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angulo);

    for (let i = 0; i < total; i++) {
      const start = i * seg;
      const end = start + seg;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, raio, start, end);
      ctx.closePath();
      ctx.fillStyle = CORES_ROLETA[i % CORES_ROLETA.length];
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.stroke();

      // Nome dentro da fatia
      ctx.save();
      ctx.rotate(start + seg / 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${total > 8 ? 11 : 14}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const label = lista[i].length > 13 ? lista[i].slice(0, 12) + '…' : lista[i];
      ctx.fillText(label, raio - 14, 0);
      ctx.restore();
    }

    ctx.restore();

    // Aro dourado externo
    ctx.beginPath();
    ctx.arc(cx, cy, raio, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#f5c542';
    ctx.stroke();

    // Miolo central
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#0b132b';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#f5c542';
    ctx.stroke();
  };

  useEffect(() => {
    if (tela === 'roleta' && jogadoresVivos.length > 0) {
      desenharRoleta(jogadoresVivos, anguloRef.current);
    }
  }, [tela, jogadoresVivos]);

  const girarRoleta = () => {
    if (girando || jogadoresVivos.length === 0) return;
    audioEngine.ensureContext();

    if (jogadoresVivos.length === 1) {
      const unico = jogadoresVivos[0];
      setJogadorAtual(unico);
      abrirTelaPergunta(unico, deckPerguntas[indicePergunta]);
      return;
    }

    const escolhido = roletaMotorRef.current.sortear(jogadoresVivos);
    const indiceVencedor = jogadoresVivos.indexOf(escolhido);
    const total = jogadoresVivos.length;
    const seg = (Math.PI * 2) / total;

    const anguloInicial = anguloRef.current;
    const anguloFinal = calcularAnguloDestino(anguloInicial, indiceVencedor, total);
    const duracaoMs = 3500;
    const inicio = performance.now();

    let ultimoSegmentoPassado = Math.floor(anguloInicial / seg);

    setGirando(true);
    setNomeSorteado('');

    const animar = (agora) => {
      const progresso = Math.min((agora - inicio) / duracaoMs, 1);
      const eased = 1 - Math.pow(1 - progresso, 4);
      const atual = anguloInicial + (anguloFinal - anguloInicial) * eased;

      anguloRef.current = atual;
      desenharRoleta(jogadoresVivos, atual);

      const segmentoAtual = Math.floor(atual / seg);
      if (segmentoAtual !== ultimoSegmentoPassado) {
        ultimoSegmentoPassado = segmentoAtual;
        audioEngine.tick();
      }

      if (progresso < 1) {
        animFrameRef.current = requestAnimationFrame(animar);
      } else {
        setGirando(false);
        setJogadorAtual(escolhido);
        setNomeSorteado(escolhido);
        setCorSorteada(CORES_ROLETA[indiceVencedor % CORES_ROLETA.length]);
        audioEngine.inicio();

        setTimeout(() => {
          abrirTelaPergunta(escolhido, deckPerguntas[indicePergunta]);
        }, 1250);
      }
    };

    animFrameRef.current = requestAnimationFrame(animar);
  };

  // ==================== PERGUNTA & TIMER ====================
  const pararTimer = () => {
    if (timerRafRef.current) {
      cancelAnimationFrame(timerRafRef.current);
      timerRafRef.current = null;
    }
  };

  const registrarPerguntaVista = (id) => {
    if (!id) return;
    setSeenIds((prev) => {
      if (prev.includes(id)) return prev;
      const atualizado = [...prev, id];
      salvarIdsVistos(atualizado).catch(() => {});
      return atualizado;
    });
  };

  const abrirTelaPergunta = (jogador, pergunta) => {
    if (!pergunta) {
      finalizarPartida(stats);
      return;
    }
    pararTimer();
    answeredRef.current = false;
    lastUrgencySecRef.current = null;
    setJogadorAtual(jogador);
    setFeedback(null);
    setTempoRestante(tempoPorPergunta);
    setTela('pergunta');

    const inicio = performance.now();
    const limiteMs = tempoPorPergunta * 1000;

    const tickTimer = (agora) => {
      if (answeredRef.current) return;
      const decorrido = agora - inicio;
      const restanteSec = Math.max(0, (limiteMs - decorrido) / 1000);
      setTempoRestante(restanteSec);

      const segInteiro = Math.ceil(restanteSec);
      if (segInteiro <= 5 && segInteiro > 0 && lastUrgencySecRef.current !== segInteiro) {
        lastUrgencySecRef.current = segInteiro;
        audioEngine.urgencia();
      }

      if (restanteSec <= 0) {
        handleTimeout(jogador, pergunta);
        return;
      }
      timerRafRef.current = requestAnimationFrame(tickTimer);
    };

    timerRafRef.current = requestAnimationFrame(tickTimer);
  };

  const handleTimeout = (jogador, pergunta) => {
    if (answeredRef.current) return;
    answeredRef.current = true;
    pararTimer();
    audioEngine.erro();
    registrarPerguntaVista(pergunta.id);

    setStats((prev) => {
      const atual = prev[jogador];
      return {
        ...prev,
        [jogador]: {
          ...atual,
          vidas: Math.max(0, atual.vidas - 1),
          erros: atual.erros + 1,
          temposGastos: [...atual.temposGastos, tempoPorPergunta],
        },
      };
    });

    setFeedback({
      tipo: 'tempo',
      pontosGanhos: 0,
      explicacao: pergunta.explicacao,
      referencia: pergunta.referencia,
      correta: pergunta.correta,
    });
  };

  const responder = (escolhaUsuario) => {
    if (answeredRef.current || !perguntaAtual || !jogadorAtual) return;
    answeredRef.current = true;
    pararTimer();

    const tempoGasto = Math.max(0.2, tempoPorPergunta - tempoRestante);
    const acertou = escolhaUsuario === perguntaAtual.correta;
    registrarPerguntaVista(perguntaAtual.id);

    // Bônus proporcional de velocidade: +10 base até +5 bônus
    const bonusVelocidade = acertou
      ? Math.round((tempoRestante / tempoPorPergunta) * 5)
      : 0;
    const pontosGanhos = acertou ? 10 + bonusVelocidade : 0;

    if (acertou) {
      audioEngine.acerto();
    } else {
      audioEngine.erro();
    }

    setStats((prev) => {
      const atual = prev[jogadorAtual];
      return {
        ...prev,
        [jogadorAtual]: {
          ...atual,
          pontos: atual.pontos + pontosGanhos,
          vidas: acertou ? atual.vidas : Math.max(0, atual.vidas - 1),
          acertos: atual.acertos + (acertou ? 1 : 0),
          erros: atual.erros + (acertou ? 0 : 1),
          temposGastos: [...atual.temposGastos, tempoGasto],
        },
      };
    });

    setFeedback({
      tipo: acertou ? 'acerto' : 'erro',
      pontosGanhos,
      bonusVelocidade,
      explicacao: perguntaAtual.explicacao,
      referencia: perguntaAtual.referencia,
      correta: perguntaAtual.correta,
    });
  };

  const repassarPergunta = () => {
    if (answeredRef.current || !jogadorAtual) return;
    const repassesRestantes = stats[jogadorAtual]?.repasses ?? 0;
    if (repassesRestantes <= 0) return;

    answeredRef.current = true;
    pararTimer();
    audioEngine.repasse();

    setStats((prev) => ({
      ...prev,
      [jogadorAtual]: {
        ...prev[jogadorAtual],
        repasses: prev[jogadorAtual].repasses - 1,
      },
    }));

    const proximoIndice = indicePergunta + 1;
    setIndicePergunta(proximoIndice);

    if (proximoIndice >= deckPerguntas.length) {
      finalizarPartida(stats);
      return;
    }

    setTimeout(() => {
      abrirTelaPergunta(jogadorAtual, deckPerguntas[proximoIndice]);
    }, 350);
  };

  const irParaPlacar = () => {
    const proximoIndice = indicePergunta + 1;
    setIndicePergunta(proximoIndice);

    const vivosAgora = jogadores.filter((j) => (stats[j]?.vidas ?? 0) > 0);
    if (vivosAgora.length === 0 || proximoIndice >= deckPerguntas.length) {
      finalizarPartida(stats);
      return;
    }
    setTela('placar');
  };

  const proximaRodada = () => {
    const vivosAgora = jogadores.filter((j) => (stats[j]?.vidas ?? 0) > 0);
    if (vivosAgora.length === 0 || indicePergunta >= deckPerguntas.length) {
      finalizarPartida(stats);
      return;
    }

    if (vivosAgora.length === 1) {
      abrirTelaPergunta(vivosAgora[0], deckPerguntas[indicePergunta]);
    } else {
      setNomeSorteado('');
      setTela('roleta');
    }
  };

  // ==================== FINALIZAR & RANKING ====================
  const ordenarClassificacao = (mapaStats) => {
    return jogadores
      .map((nome) => {
        const s = mapaStats[nome] || {
          pontos: 0,
          vidas: 0,
          repasses: 0,
          acertos: 0,
          erros: 0,
          temposGastos: [],
        };
        const mediaTempo =
          s.temposGastos.length > 0
            ? s.temposGastos.reduce((a, b) => a + b, 0) / s.temposGastos.length
            : tempoPorPergunta;
        return { nome, ...s, mediaTempo };
      })
      .sort((a, b) => {
        if (b.pontos !== a.pontos) return b.pontos - a.pontos;
        if (b.vidas !== a.vidas) return b.vidas - a.vidas;
        if (a.mediaTempo !== b.mediaTempo) return a.mediaTempo - b.mediaTempo;
        return b.repasses - a.repasses;
      });
  };

  const finalizarPartida = (mapaStats) => {
    pararTimer();
    const classificacao = ordenarClassificacao(mapaStats);
    const campeao = classificacao[0];
    setVencedorInfo({ campeao, classificacao });
    setTela('vencedor');
    audioEngine.vitoria();

    if (campeao && campeao.pontos > 0) {
      const atual = carregarRankingLocal();
      const existente = atual.find(
        (r) => r.nome.toLowerCase() === campeao.nome.toLowerCase()
      );
      if (existente) {
        const novasVitorias = existente.vitorias + 1;
        existente.mediaTempo =
          (existente.mediaTempo * existente.vitorias + campeao.mediaTempo) /
          novasVitorias;
        existente.vitorias = novasVitorias;
        existente.melhorPontuacao = Math.max(
          existente.melhorPontuacao || 0,
          campeao.pontos
        );
        existente.vidasRestantes += campeao.vidas;
      } else {
        atual.push({
          nome: campeao.nome,
          vitorias: 1,
          melhorPontuacao: campeao.pontos,
          vidasRestantes: campeao.vidas,
          mediaTempo: campeao.mediaTempo,
        });
      }

      atual.sort((a, b) => {
        if (b.vitorias !== a.vitorias) return b.vitorias - a.vitorias;
        if (b.melhorPontuacao !== a.melhorPontuacao)
          return b.melhorPontuacao - a.melhorPontuacao;
        return a.mediaTempo - b.mediaTempo;
      });

      const top10 = atual.slice(0, 10);
      localStorage.setItem(RANKING_KEY, JSON.stringify(top10));
      setRanking(top10);
    }
  };

  const resetarRankingConfirmado = () => {
    localStorage.removeItem(RANKING_KEY);
    setRanking([]);
    setModalAberto(null);
  };

  const voltarParaInicio = () => {
    pararTimer();
    setModalAberto(null);
    setFeedback(null);
    setNomeSorteado('');
    setTela('cadastro');
  };

  // ==================== GERENCIADOR DE BANCO ====================
  const importarJsonArquivo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const texto = await file.text();
      const parsed = JSON.parse(texto);
      const pacote = await salvarBancoPerguntas(parsed);
      setBanco(pacote);
      setDbStatus({
        tipo: 'ok',
        msg: `${pacote.perguntas.length} perguntas importadas com sucesso (v${pacote.versao}).`,
      });
      audioEngine.acerto();
    } catch (err) {
      setDbStatus({ tipo: 'erro', msg: err.message || 'Erro ao ler o arquivo JSON.' });
      audioEngine.erro();
    } finally {
      e.target.value = '';
    }
  };

  const baixarModeloJson = () => {
    const modelo = {
      versao: '2.1.0',
      atualizadoEm: new Date().toISOString().slice(0, 10),
      perguntas: banco.perguntas.slice(0, 5),
    };
    const blob = new Blob([JSON.stringify(modelo, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-perguntas-ta-na-biblia.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const executarSyncOta = async () => {
    setSyncing(true);
    setDbStatus(null);
    try {
      const pacote = await sincronizarOta(otaUrl);
      setBanco(pacote);
      setDbStatus({
        tipo: 'ok',
        msg: `Sincronizado! ${pacote.perguntas.length} perguntas carregadas (v${pacote.versao}).`,
      });
      audioEngine.acerto();
    } catch (err) {
      setDbStatus({ tipo: 'erro', msg: err.message });
      audioEngine.erro();
    } finally {
      setSyncing(false);
    }
  };

  const limparHistoricoVistas = async () => {
    await salvarIdsVistos([]);
    setSeenIds([]);
    setDbStatus({ tipo: 'ok', msg: 'Histórico de perguntas já vistas foi zerado.' });
  };

  const restaurarPadrao = async () => {
    const pacote = await restaurarBancoPadrao();
    setBanco(pacote);
    setDbStatus({
      tipo: 'ok',
      msg: `Banco padrão restaurado (${pacote.perguntas.length} perguntas).`,
    });
  };

  const classificacaoAtual = useMemo(
    () => ordenarClassificacao(stats),
    [stats, jogadores]
  );

  const faltamNoCiclo = roletaMotorRef.current.restantesNoCiclo(jogadoresVivos);
  const percentualTempo = Math.max(0, Math.min(100, (tempoRestante / tempoPorPergunta) * 100));

  return (
    <div className="celestial-bg min-h-screen w-full flex flex-col items-center px-3 py-4 pb-8 text-slate-100">
      {/* Barra superior fixa estilo App Nativo */}
      <header className="w-full max-w-md flex items-center justify-between mb-4 px-1">
        <button
          onClick={() => (tela === 'cadastro' ? null : setModalAberto('confirmSair'))}
          className="flex items-center gap-2 text-left"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shadow">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300 leading-none">
              Tá na Bíblia
            </p>
            <p className="text-[11px] text-slate-300 leading-tight">
              ou Tá Amarrado?
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            onClick={toggleMute}
            aria-label="Som"
            className="w-9 h-9 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-200 active:scale-95"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
          <button
            onClick={() => {
              setDbStatus(null);
              setModalAberto('banco');
            }}
            aria-label="Banco de Perguntas"
            className="w-9 h-9 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-amber-300 active:scale-95"
          >
            <Database className="w-4 h-4" />
          </button>
          <button
            onClick={() => setModalAberto('ranking')}
            aria-label="Ranking"
            className="w-9 h-9 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-amber-400 active:scale-95"
          >
            <Trophy className="w-4 h-4" />
          </button>
          <button
            onClick={() => setModalAberto('regras')}
            aria-label="Regras"
            className="w-9 h-9 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-sky-300 active:scale-95"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="w-full max-w-md flex-1 flex flex-col justify-center">
        {/* ==================== TELA 1: CADASTRO ==================== */}
        {tela === 'cadastro' && (
          <section className="pergaminho-card rounded-3xl p-5 text-slate-900 space-y-5">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-900/10 border border-amber-700/20 text-amber-900 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                {perguntasFiltradas.length} perguntas prontas • Offline
              </div>
              <h1 className="text-2xl font-black tracking-tight text-slate-900 pt-1">
                Tá na Bíblia ou Tá Amarrado?
              </h1>
              <p className="text-xs text-slate-600">
                Descubra o que está nas Escrituras e o que é ditado popular.
              </p>
            </div>

            {/* Form jogadores */}
            <form onSubmit={adicionarJogador} className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Jogadores ({jogadores.length}/12)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={nomeInput}
                  onChange={(e) => {
                    setNomeInput(e.target.value);
                    if (erroCadastro) setErroCadastro('');
                  }}
                  placeholder="Nome do jogador..."
                  maxLength={22}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border-2 border-amber-300 focus:border-amber-600 focus:outline-none text-sm font-semibold text-slate-900 placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  className="btn-3d px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm shadow-[0_4px_0_#065f46] flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" /> Add
                </button>
              </div>
              {erroCadastro && (
                <p className="text-xs font-semibold text-rose-700 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> {erroCadastro}
                </p>
              )}
            </form>

            {/* Lista de jogadores */}
            {jogadores.length > 0 ? (
              <ul className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {jogadores.map((j, i) => (
                  <li
                    key={j}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/90 border border-amber-200 shadow-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-6 h-6 rounded-full text-white text-xs font-black flex items-center justify-center"
                        style={{ backgroundColor: CORES_ROLETA[i % CORES_ROLETA.length] }}
                      >
                        {i + 1}
                      </span>
                      <span className="font-bold text-sm text-slate-800">{j}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removerJogador(j)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                      aria-label={`Remover ${j}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-2xl border-2 border-dashed border-amber-400/60 bg-amber-50/60 py-5 px-4 text-center text-xs text-amber-900/80">
                Adicione 1 jogador para treino solo ou 2+ jogadores para ativar a <strong>Roleta Justa</strong>.
              </div>
            )}

            {/* Configurações rápidas */}
            <div className="rounded-2xl bg-amber-900/5 border border-amber-800/15 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-900">
                <Settings className="w-3.5 h-3.5" /> Configurações da Partida
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Dificuldade
                  </span>
                  <select
                    value={dificuldadeFiltro}
                    onChange={(e) => setDificuldadeFiltro(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-white border border-amber-300 text-xs font-bold text-slate-800"
                  >
                    <option value="todas">Todas ({perguntasAtivas.length})</option>
                    <option value="facil">
                      Fácil ({perguntasAtivas.filter((p) => p.dificuldade === 'facil').length})
                    </option>
                    <option value="medio">
                      Médio ({perguntasAtivas.filter((p) => p.dificuldade === 'medio').length})
                    </option>
                    <option value="dificil">
                      Difícil ({perguntasAtivas.filter((p) => p.dificuldade === 'dificil').length})
                    </option>
                  </select>
                </div>
                <div>
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tempo / Pergunta
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {[30, 40, 60].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTempoPorPergunta(t)}
                        className={`py-2 rounded-lg text-xs font-bold border ${
                          tempoPorPergunta === t
                            ? 'bg-amber-600 text-white border-amber-700'
                            : 'bg-white text-slate-700 border-amber-300'
                        }`}
                      >
                        {t}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={iniciarPartida}
              disabled={jogadores.length === 0}
              className="btn-3d w-full py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 disabled:from-slate-400 disabled:to-slate-400 text-white font-black text-base uppercase tracking-wider shadow-[0_5px_0_#1e3a8a] disabled:shadow-none flex items-center justify-center gap-2"
            >
              <Play className="w-5 h-5 fill-current" /> Iniciar Partida
            </button>
          </section>
        )}

        {/* ==================== TELA 2: ROLETA JUSTA ==================== */}
        {tela === 'roleta' && (
          <section className="bg-slate-900/80 backdrop-blur border-2 border-amber-400/50 rounded-3xl p-5 text-center space-y-4 shadow-2xl">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Urna Justa Ativa • Faltam {faltamNoCiclo} no ciclo
              </div>
              <h2 className="text-xl font-black text-amber-300">Quem responde agora?</h2>
              <p className="text-xs text-slate-400">
                Pergunta {indicePergunta + 1} de {deckPerguntas.length} • {jogadoresVivos.length} vivos
              </p>
            </div>

            <div className="relative flex items-center justify-center py-2">
              {/* Ponteiro superior */}
              <div
                className="absolute top-0 left-1/2 -translate-x-1/2 z-20"
                style={{
                  width: 0,
                  height: 0,
                  borderLeft: '14px solid transparent',
                  borderRight: '14px solid transparent',
                  borderTop: '26px solid #ef4444',
                  filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.6))',
                }}
              />
              <canvas
                ref={canvasRef}
                className="rounded-full shadow-[0_12px_35px_rgba(0,0,0,0.6)]"
              />
            </div>

            <div className="min-h-[52px] flex items-center justify-center">
              {nomeSorteado ? (
                <div
                  className="px-5 py-2.5 rounded-2xl font-black text-lg text-white shadow-lg animate-bounce"
                  style={{ backgroundColor: corSorteada }}
                >
                  🎯 {nomeSorteado}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  {girando
                    ? 'Sorteando jogador sem repetir a rodada...'
                    : 'Toque abaixo para girar a roleta.'}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={girarRoleta}
              disabled={girando || Boolean(nomeSorteado)}
              className="btn-3d w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 disabled:from-slate-600 disabled:to-slate-600 text-white font-black text-base uppercase tracking-wider shadow-[0_5px_0_#065f46] disabled:shadow-none flex items-center justify-center gap-2"
            >
              <RotateCw className={`w-5 h-5 ${girando ? 'animate-spin' : ''}`} />
              {girando ? 'Girando...' : 'Girar Roleta'}
            </button>
          </section>
        )}

        {/* ==================== TELA 3: PERGUNTA ==================== */}
        {tela === 'pergunta' && perguntaAtual && jogadorAtual && (
          <section className="space-y-3">
            {/* Cabeçalho do jogador */}
            <div className="bg-slate-900/85 border border-amber-400/40 rounded-2xl p-3 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-amber-300">
                  Vez de
                </span>
                <p className="text-base font-black text-white leading-tight">{jogadorAtual}</p>
              </div>
              <div className="flex items-center gap-3 text-xs font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-amber-400/15 text-amber-300">
                  🏆 {stats[jogadorAtual]?.pontos ?? 0}
                </span>
                <span className="flex items-center gap-1 text-rose-400">
                  <Heart className="w-4 h-4 fill-current" /> {stats[jogadorAtual]?.vidas ?? 0}
                </span>
                <span className="flex items-center gap-1 text-sky-300">
                  <SkipForward className="w-4 h-4" /> {stats[jogadorAtual]?.repasses ?? 0}
                </span>
              </div>
            </div>

            {/* Barra de tempo */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold px-1">
                <span className="text-slate-300">
                  {perguntaAtual.categoria} •{' '}
                  <span className="uppercase text-amber-300">{perguntaAtual.dificuldade}</span>
                </span>
                <span
                  className={`flex items-center gap-1 ${
                    tempoRestante <= 8 ? 'text-rose-400 animate-pulse' : 'text-sky-300'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" /> {Math.ceil(tempoRestante)}s
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-slate-800 overflow-hidden border border-slate-700">
                <div
                  className={`h-full transition-colors duration-200 ${
                    percentualTempo > 45
                      ? 'bg-emerald-400'
                      : percentualTempo > 20
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                  }`}
                  style={{ width: `${percentualTempo}%` }}
                />
              </div>
            </div>

            {/* Cartão Pergaminho da Frase */}
            <div
              className={`pergaminho-card rounded-3xl p-5 text-slate-900 min-h-[160px] flex flex-col justify-center text-center ${
                feedback && (feedback.tipo === 'erro' || feedback.tipo === 'tempo')
                  ? 'animate-shake'
                  : ''
              }`}
            >
              <span className="text-[11px] font-bold uppercase tracking-widest text-amber-800/70 mb-2">
                Pergunta #{indicePergunta + 1}
              </span>
              <p className="text-lg font-extrabold leading-snug text-slate-900">
                “{perguntaAtual.texto}”
              </p>
            </div>

            {/* Botões de resposta OU Feedback */}
            {!feedback ? (
              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => responder(true)}
                    className="btn-3d py-4 px-3 rounded-2xl bg-emerald-600 text-white font-black text-sm uppercase tracking-wide shadow-[0_5px_0_#065f46] flex flex-col items-center gap-1"
                  >
                    <CheckCircle2 className="w-6 h-6" />
                    Tá na Bíblia
                  </button>
                  <button
                    type="button"
                    onClick={() => responder(false)}
                    className="btn-3d py-4 px-3 rounded-2xl bg-rose-600 text-white font-black text-sm uppercase tracking-wide shadow-[0_5px_0_#881337] flex flex-col items-center gap-1"
                  >
                    <XCircle className="w-6 h-6" />
                    Tá Amarrado
                  </button>
                </div>

                <button
                  type="button"
                  onClick={repassarPergunta}
                  disabled={(stats[jogadorAtual]?.repasses ?? 0) <= 0}
                  className="btn-3d w-full py-2.5 rounded-xl bg-amber-400 disabled:bg-slate-700 text-slate-900 disabled:text-slate-400 font-extrabold text-xs uppercase tracking-wider shadow-[0_4px_0_#b45309] disabled:shadow-none flex items-center justify-center gap-1.5"
                >
                  <SkipForward className="w-4 h-4" />
                  Repassar Pergunta ({stats[jogadorAtual]?.repasses ?? 0} restantes)
                </button>
              </div>
            ) : (
              <div
                className={`rounded-2xl p-4 border-2 space-y-3 ${
                  feedback.tipo === 'acerto'
                    ? 'bg-emerald-950/90 border-emerald-400 text-emerald-50'
                    : 'bg-rose-950/90 border-rose-400 text-rose-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-black text-base">
                    {feedback.tipo === 'acerto' ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        Acertou! +{feedback.pontosGanhos} pts
                      </>
                    ) : feedback.tipo === 'tempo' ? (
                      <>
                        <Clock className="w-5 h-5 text-rose-400" />
                        Tempo Esgotado! (-1 ❤️)
                      </>
                    ) : (
                      <>
                        <XCircle className="w-5 h-5 text-rose-400" />
                        Errou! (-1 ❤️)
                      </>
                    )}
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-black/30 border border-white/15">
                    {feedback.referencia}
                  </span>
                </div>

                {feedback.tipo === 'acerto' && feedback.bonusVelocidade > 0 && (
                  <p className="text-[11px] text-emerald-300 font-semibold">
                    Inclui +{feedback.bonusVelocidade} pts de bônus de velocidade!
                  </p>
                )}

                <p className="text-sm leading-relaxed opacity-95">{feedback.explicacao}</p>

                <button
                  type="button"
                  onClick={irParaPlacar}
                  className="btn-3d w-full py-3 rounded-xl bg-white text-slate-900 font-black text-sm uppercase tracking-wider shadow-[0_4px_0_#cbd5e1] flex items-center justify-center gap-2"
                >
                  Ver Placar <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </section>
        )}

        {/* ==================== TELA 4: PLACAR ==================== */}
        {tela === 'placar' && (
          <section className="pergaminho-card rounded-3xl p-5 text-slate-900 space-y-4">
            <div className="text-center">
              <h2 className="text-2xl font-black text-slate-900">Placar da Rodada</h2>
              <p className="text-xs text-slate-600">
                Restam {deckPerguntas.length - indicePergunta} perguntas no baralho
              </p>
            </div>

            <ul className="space-y-2 max-h-72 overflow-y-auto">
              {classificacaoAtual.map((p, idx) => {
                const eliminado = p.vidas <= 0;
                return (
                  <li
                    key={p.nome}
                    className={`flex items-center justify-between p-3 rounded-2xl border ${
                      eliminado
                        ? 'bg-slate-200/80 border-slate-300 opacity-65'
                        : 'bg-white border-amber-300 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-full bg-amber-100 text-amber-900 font-black text-xs flex items-center justify-center">
                        {idx + 1}º
                      </span>
                      <div>
                        <p className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                          {p.nome}
                          {eliminado && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">
                              Eliminado
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {p.acertos} acertos • média {p.mediaTempo.toFixed(1)}s
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="font-black text-emerald-700 text-sm">{p.pontos} pts</p>
                      <p className="text-[11px] font-bold text-slate-600">
                        ❤️ {p.vidas} • ⏭️ {p.repasses}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={proximaRodada}
                className="btn-3d w-full py-3.5 rounded-2xl bg-blue-600 text-white font-black text-base uppercase tracking-wider shadow-[0_5px_0_#1e3a8a] flex items-center justify-center gap-2"
              >
                Próxima Rodada <ArrowRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => finalizarPartida(stats)}
                className="w-full py-2 rounded-xl text-xs font-bold text-amber-900/80 hover:bg-amber-900/10"
              >
                Encerrar partida e declarar vencedor
              </button>
            </div>
          </section>
        )}

        {/* ==================== TELA 5: VENCEDOR ==================== */}
        {tela === 'vencedor' && vencedorInfo && (
          <section className="pergaminho-card rounded-3xl p-5 text-slate-900 text-center space-y-4">
            <div className="space-y-1">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-400/25 border-2 border-amber-500 flex items-center justify-center text-amber-600 animate-bounce">
                <Award className="w-9 h-9" />
              </div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-800">
                Fim de Jogo
              </p>
              <h2 className="text-2xl font-black text-slate-900">
                {vencedorInfo.campeao?.pontos > 0
                  ? `🏆 ${vencedorInfo.campeao.nome}`
                  : 'Partida Encerrada'}
              </h2>
              {vencedorInfo.campeao && (
                <p className="text-xs font-semibold text-slate-600">
                  {vencedorInfo.campeao.pontos} pontos • {vencedorInfo.campeao.vidas} vidas • média{' '}
                  {vencedorInfo.campeao.mediaTempo.toFixed(1)}s
                </p>
              )}
            </div>

            <div className="bg-white/85 rounded-2xl p-3 border border-amber-200 text-left space-y-1.5">
              <p className="text-[11px] font-black uppercase text-amber-900 mb-1">
                Resultado Final
              </p>
              {vencedorInfo.classificacao.map((p, idx) => (
                <div
                  key={p.nome}
                  className="flex items-center justify-between text-xs font-bold py-1 border-b border-amber-100 last:border-0"
                >
                  <span>
                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`}{' '}
                    {p.nome}
                  </span>
                  <span className="text-emerald-700">{p.pontos} pts</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={iniciarPartida}
                className="btn-3d py-3 rounded-xl bg-emerald-600 text-white font-black text-xs uppercase tracking-wider shadow-[0_4px_0_#065f46]"
              >
                Revanche
              </button>
              <button
                type="button"
                onClick={voltarParaInicio}
                className="btn-3d py-3 rounded-xl bg-blue-600 text-white font-black text-xs uppercase tracking-wider shadow-[0_4px_0_#1e3a8a]"
              >
                Novo Grupo
              </button>
            </div>
          </section>
        )}
      </main>

      {/* ==================== MODAIS ==================== */}
      {modalAberto === 'regras' && (
        <Modal titulo="Regras do Jogo" onClose={() => setModalAberto(null)}>
          <ul className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
            <li>
              <strong>1. Roleta Justa (Urna):</strong> Em partidas com 2 ou mais jogadores, todos
              jogam a mesma quantidade de vezes por ciclo, sem repetições injustas.
            </li>
            <li>
              <strong>2. Pontuação com Bônus:</strong> Acertar rende <strong>+10 pontos</strong> +
              até <strong>+5 pontos</strong> extras conforme a rapidez da resposta.
            </li>
            <li>
              <strong>3. Vidas:</strong> Cada jogador começa com <strong>3 vidas</strong>. Errar ou
              deixar o tempo acabar custa 1 vida.
            </li>
            <li>
              <strong>4. Repasse:</strong> Cada jogador tem <strong>2 repasses</strong> para pular
              uma pergunta difícil sem perder vida.
            </li>
            <li>
              <strong>5. Sem Repetição:</strong> O app guarda no aparelho as perguntas já vistas e
              prioriza sempre perguntas inéditas nas próximas partidas.
            </li>
          </ul>
        </Modal>
      )}

      {modalAberto === 'ranking' && (
        <Modal titulo="Melhores Vencedores" onClose={() => setModalAberto(null)}>
          {ranking.length === 0 ? (
            <p className="text-xs text-slate-600 text-center py-6">
              Nenhuma vitória registrada ainda. Complete uma partida para inaugurar o ranking!
            </p>
          ) : (
            <ul className="space-y-2 max-h-64 overflow-y-auto">
              {ranking.map((r, idx) => (
                <li
                  key={r.nome}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs"
                >
                  <div>
                    <p className="font-extrabold text-slate-900">
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`}{' '}
                      {r.nome}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Recorde: {r.melhorPontuacao} pts • Média {r.mediaTempo.toFixed(1)}s
                    </p>
                  </div>
                  <span className="font-black text-amber-800">{r.vitorias} vit.</span>
                </li>
              ))}
            </ul>
          )}
          {ranking.length > 0 && (
            <button
              type="button"
              onClick={() => setModalAberto('confirmResetRanking')}
              className="mt-4 w-full py-2 rounded-xl bg-rose-100 text-rose-700 font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Zerar Ranking
            </button>
          )}
        </Modal>
      )}

      {modalAberto === 'banco' && (
        <Modal titulo="Banco de Perguntas (Híbrido)" onClose={() => setModalAberto(null)}>
          <div className="space-y-3 text-xs text-slate-700">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                <p className="text-lg font-black text-slate-900">{perguntasAtivas.length}</p>
                <p className="text-[10px] font-bold text-slate-500">Ativas</p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <p className="text-lg font-black text-emerald-700">
                  {Math.max(0, perguntasAtivas.length - seenIds.length)}
                </p>
                <p className="text-[10px] font-bold text-slate-500">Inéditas</p>
              </div>
              <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
                <p className="text-sm font-black text-sky-800 pt-1">v{banco.versao}</p>
                <p className="text-[10px] font-bold text-slate-500">Versão</p>
              </div>
            </div>

            {dbStatus && (
              <div
                className={`p-2.5 rounded-xl font-semibold text-xs ${
                  dbStatus.tipo === 'ok'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {dbStatus.msg}
              </div>
            )}

            {/* Importação local JSON */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <p className="font-bold text-slate-800">Expandir com arquivo JSON (500+ perguntas)</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={importarJsonArquivo}
                className="hidden"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="py-2 px-3 rounded-lg bg-blue-600 text-white font-bold flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" /> Importar JSON
                </button>
                <button
                  type="button"
                  onClick={baixarModeloJson}
                  className="py-2 px-3 rounded-lg bg-slate-200 text-slate-800 font-bold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Modelo JSON
                </button>
              </div>
            </div>

            {/* Atualização remota OTA */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <p className="font-bold text-slate-800 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-blue-600" /> Atualização Remota (OTA)
              </p>
              <input
                type="url"
                value={otaUrl}
                onChange={(e) => setOtaUrl(e.target.value)}
                placeholder="https://.../perguntas.json"
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
              />
              <button
                type="button"
                onClick={executarSyncOta}
                disabled={syncing || !otaUrl.trim()}
                className="w-full py-2 rounded-lg bg-emerald-600 disabled:bg-slate-400 text-white font-bold flex items-center justify-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Baixando...' : 'Sincronizar Banco Remoto'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={limparHistoricoVistas}
                className="py-2 rounded-lg bg-amber-100 text-amber-900 font-bold"
              >
                Zerar Já Vistas
              </button>
              <button
                type="button"
                onClick={restaurarPadrao}
                className="py-2 rounded-lg bg-slate-200 text-slate-700 font-bold"
              >
                Restaurar 70 Padrão
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modalAberto === 'confirmResetRanking' && (
        <Modal titulo="Zerar Ranking?" onClose={() => setModalAberto('ranking')}>
          <p className="text-xs text-slate-700 mb-4">
            Todas as vitórias salvas neste aparelho serão apagadas permanentemente.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setModalAberto('ranking')}
              className="py-2.5 rounded-xl bg-slate-200 text-slate-800 font-bold text-xs"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={resetarRankingConfirmado}
              className="py-2.5 rounded-xl bg-rose-600 text-white font-bold text-xs"
            >
              Sim, apagar
            </button>
          </div>
        </Modal>
      )}

      {modalAberto === 'confirmSair' && (
        <Modal titulo="Sair da Partida?" onClose={() => setModalAberto(null)}>
          <p className="text-xs text-slate-700 mb-4">
            O andamento da partida atual será perdido e você voltará para a tela inicial.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setModalAberto(null)}
              className="py-2.5 rounded-xl bg-slate-200 text-slate-800 font-bold text-xs"
            >
              Continuar Jogando
            </button>
            <button
              type="button"
              onClick={voltarParaInicio}
              className="py-2.5 rounded-xl bg-rose-600 text-white font-bold text-xs"
            >
              Sair para Início
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({ titulo, children, onClose }) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl p-5 shadow-2xl border-2 border-amber-400 text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-black text-slate-900">{titulo}</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
