# Legends of Eldoria — Remake

Jogo completo e jogável de ponta a ponta no navegador e no celular,
reescrito a partir da versão anterior (que continua no repositório).

**Jogar:** abra `remake/` num servidor HTTP (ou o GitHub Pages do projeto).
A raiz do repositório redireciona para o remake.

## A história

Na **Noite Estilhaçada**, o Véu que separava Eldoria do desconhecido se
rompeu e as Sombras levaram vidas e lembranças. Os magos acenderam as
**Sete Chamas da Vigília**; séculos depois, uma delas enfraquece sobre a
vila de **Brumavale**.

- **Capítulo I — A Casa do Limiar.** Elian, de nove anos, acorda numa casa
  congelada no tempo: o pássaro Piu parado de asas abertas, a fagulha que
  não cai, o pão inteiro sem a fatia da janela. O disco das sete marcas,
  o segundo despertar, a manhã na vila, a broa de Dona Marta — e uma voz
  igual à do avô Tomás chamando "passarinho" de fora. Tomás revela ser
  guardião da chama e entrega a Elian a **Lanterna da Vigília**.
- **Capítulo II — A Chama da Serra.** À noite, avô e neto sobem a serra.
  Elian aprende a **Fagulha** e o **Clarão**, enfrenta Sombras
  Rastejantes, Investidoras e Tecelãs, e no santuário encontra
  **O Chamador** — a coisa do outro lado do Véu que imita as vozes de
  quem a gente ama. Para vencer, ele precisa responder com o próprio nome.

Final completo, com amanhecer em Brumavale, a fatia da broa explicada e
epílogo. Coletáveis opcionais: 3 fagulhas de memória na serra.

## Controles

| Ação | Teclado | Toque |
| --- | --- | --- |
| Mover | Setas ou A/D | ◀ ▶ |
| Pular | Espaço / W / ↑ | ⬆ |
| Interagir / avançar diálogo | E | ✋ |
| Fagulha (cap. II) | J ou F | ⚔ |
| Clarão (cap. II) | L | ✨ |
| Diário | Q | 📖 |
| Som ligado/desligado | M | 🔊 |
| Pular cutscene | P | botão "Pular" |

Retrato e paisagem jogáveis; paisagem dá tela maior. O progresso salva
automaticamente no navegador (Continuar no menu), com checkpoints antes
dos combates e do chefão.

## Estrutura do remake

```
remake/
  index.html      página única
  style.css
  js/audio.js     música e efeitos 100% sintetizados (WebAudio)
  js/art.js       sprites existentes + arte procedural em Canvas
  js/core.js      motor: cenas, física, diálogo, save, HUD, menu
  js/story1.js    cutscene + Capítulo I
  js/story2.js    Capítulo II + chefão + final
  SPEC.md         especificação de integração das frentes
```

Sem dependências e sem compilação: HTML, CSS e JavaScript com Canvas 2D.
As pinturas e sprites da versão anterior são reaproveitados via `../`.
