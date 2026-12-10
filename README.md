# Tá na Bíblia ou Tá Amarrado? (App Android)

Projeto React + Vite + Tailwind CSS + Capacitor pronto para gerar APK pelo GitHub Actions e evoluir para publicação na Google Play Store (`.aab`).

## O que já vem pronto
- **Roleta Justa (Urna Embaralhada / Shuffle Bag):** Todos os jogadores vivos jogam a mesma quantidade de vezes por ciclo, sem repetições injustas.
- **Banco Híbrido (IndexedDB + JSON + OTA):** 70 perguntas revisadas offline, histórico de perguntas já vistas, importação de arquivo `.json` (500+ perguntas) e sincronização via URL remota.
- **Áudio 100% Offline:** Motor Web Audio API sem dependência de arquivos externos.
- **Compilação automática de APK:** Workflow pronto em `.github/workflows/build-apk.yml`.

## Como gerar seu APK sem instalar o Android Studio
1. Extraia o arquivo `.zip` e entre na pasta `ta-na-biblia`.
2. Crie um repositório no [GitHub](https://github.com/new) chamado `ta-na-biblia`.
3. Envie os arquivos da pasta `ta-na-biblia` para o repositório (certifique-se de incluir a pasta oculta `.github/workflows/build-apk.yml`):
   ```bash
   git init
   git add .
   git commit -m "Versao inicial Ta na Biblia"
   git branch -M main
   git remote add origin https://github.com/SEU_USUARIO/ta-na-biblia.git
   git push -u origin main
   ```
4. No GitHub, abra a aba **Actions** e aguarde o workflow **Compilar APK Android** ficar verde (cerca de 3 a 5 minutos).
5. Clique na execução concluída, role até **Artifacts** e baixe `ta-na-biblia-apk` (contém o `app-debug.apk` pronto para instalar no celular).

## Como testar no navegador do PC
```bash
npm install
npm run dev
```

## Como expandir para 500 perguntas
- Abra o app, toque no ícone de **Banco de Dados** no topo, clique em **Modelo JSON** para ver o formato exato e depois use **Importar JSON** (ou edite diretamente `src/data/perguntasPadrao.js` antes de gerar um novo APK).
