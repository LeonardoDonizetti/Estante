# Estante — leitor de PDF

App web instalável (PWA) para ler e-books em PDF no celular, offline.

**Abrir:** https://leonardodonizetti.github.io/Estante/ → no Chrome, "Instalar app".

## Recursos
- Estante com capas, progresso, busca, filtros (Lendo / Quero ler / Lidos) e ordenação
- Continua de onde parou; "Continuar lendo" no topo
- Modo página (deslizar ou tocar nas bordas) ou rolagem contínua
- Temas claro, sépia e noite; zoom; tela cheia (toque no meio); tela sempre ligada
- Sumário do PDF, busca no texto do livro, ir para página
- Grifar trechos do texto (4 cores) e anotar sobre o trecho grifado; notas por página; marcadores; Caderno com todos os grifos e notas; copiar
- Ler em voz alta com voz neural (Piper "Faber", pt-BR, offline após baixar 60 MB) ou voz do aparelho; velocidade ajustável
- Tempo estimado para terminar o capítulo e o livro (pela sua velocidade)
- Estatísticas: minutos por dia, meta diária, dias seguidos, livros lidos
- Backup das notas/marcadores/progresso (exportar e importar)

Tudo fica salvo no próprio aparelho (IndexedDB). PDF.js 3.11.174 incluído em `lib/`.
