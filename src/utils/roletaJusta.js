/**
 * Motor de sorteio justo (Shuffle Bag / Urna Embaralhada) com trava anti-repetição
 * na virada de ciclo e remoção automática de jogadores eliminados.
 */
export class RoletaJusta {
  constructor() {
    this.urna = [];
    this.ultimoSorteado = null;
  }

  embaralhar(lista) {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  sortear(jogadoresVivos) {
    if (!Array.isArray(jogadoresVivos) || jogadoresVivos.length === 0) {
      return null;
    }

    if (jogadoresVivos.length === 1) {
      this.urna = [];
      this.ultimoSorteado = jogadoresVivos[0];
      return jogadoresVivos[0];
    }

    // Remove eliminados que ainda estavam na urna
    this.urna = this.urna.filter((j) => jogadoresVivos.includes(j));

    // Reabastece e embaralha quando a urna esvazia
    if (this.urna.length === 0) {
      this.urna = this.embaralhar(jogadoresVivos);

      // Evita repetir o último sorteado do ciclo anterior (o próximo sai do topo via .pop())
      const topo = this.urna.length - 1;
      if (this.urna[topo] === this.ultimoSorteado && topo > 0) {
        const indiceTroca = Math.floor(Math.random() * topo);
        [this.urna[topo], this.urna[indiceTroca]] = [
          this.urna[indiceTroca],
          this.urna[topo],
        ];
      }
    }

    const escolhido = this.urna.pop();
    this.ultimoSorteado = escolhido;
    return escolhido;
  }

  restantesNoCiclo(jogadoresVivos) {
    if (!jogadoresVivos || jogadoresVivos.length <= 1) return 0;
    const validos = this.urna.filter((j) => jogadoresVivos.includes(j));
    return validos.length === 0 ? jogadoresVivos.length : validos.length;
  }

  resetar() {
    this.urna = [];
    this.ultimoSorteado = null;
  }
}

/**
 * Calcula o ângulo final exato para a seta superior (3π/2) parar dentro da fatia do vencedor.
 */
export function calcularAnguloDestino(anguloAtual, indiceVencedor, totalSegmentos) {
  const TAU = Math.PI * 2;
  const anguloSegmento = TAU / totalSegmentos;

  // Desvio natural dentro de ±32% do centro da fatia (longe das divisórias)
  const desvioNatural = (Math.random() - 0.5) * (anguloSegmento * 0.64);
  const anguloFatia = indiceVencedor * anguloSegmento + anguloSegmento / 2 + desvioNatural;

  const alvoNormalizado = (((3 * Math.PI) / 2 - anguloFatia) % TAU + TAU) % TAU;
  const atualNormalizado = ((anguloAtual % TAU) + TAU) % TAU;
  const delta = ((alvoNormalizado - atualNormalizado) % TAU + TAU) % TAU;

  const voltasExtras = (5 + Math.floor(Math.random() * 3)) * TAU;
  return anguloAtual + voltasExtras + delta;
}
