# Viking X Tuff 25

Jogo 3D de mountain bike em terceira pessoa. Joga-se sozinho, em dois no mesmo aparelho ou em até quatro no mesmo Wi-Fi. Cinco trilhas (uma na neve com lago congelado e uma noturna), rampas, saltos, manobras e controles de toque.

- `VikingXTuff25.apk`: instalador para Android 7 ou mais novo. Funciona sem internet.
- `web/`: o jogo. Abra `index.html` em um navegador.
- `android/`: projeto do Android Studio. Ele usa os mesmos arquivos de `web/`.

## Controles

| Ação | Toque | Teclado |
|---|---|---|
| Virar | direcional | ← → |
| Pedalar / frear | Pedalar / Freio | ↑ / ↓ |
| Pular (segure e solte) | Pular | espaço |
| Andar em uma roda, no chão | direcional para trás | Q |
| Backflip / frontflip, no ar | direcional para baixo / cima | ↓ / ↑ |
| 360, no ar | direcional para o lado | ← → |
| Turbo, só nas elétricas (segure) | Turbo | Shift |
| Manobras, no ar | três botões laranja, escolhidos na loja | J, K, L |

## Piloto, pontos e lojas

O piloto pode ser masculino ou feminino. Cada manobra soma pontos na carteira na hora do pouso, e eles compram bicicletas, roupas, capacetes e proteção. Não há dinheiro de verdade. Tocar em um item experimenta; só o que foi comprado vai para a trilha. Tudo fica salvo no aparelho.

A REVR V5 Pro elétrica já vem liberada. O turbo gasta a bateria, que recarrega ao frear, descer sem pedalar e acertar manobras. Os itens e preços ficam em `CATALOG`, em `web/rider.js`.

## Manobras

São nove; três já vêm liberadas. As de segurar (como Superman) precisam ser soltas antes do pouso. As de giro (barspin, tailwhip, bike flip) dão uma volta por toque e precisam terminar antes do pouso.

## Desafio

- **Neste aparelho:** dois jogadores descem em turnos contra o fantasma um do outro. Vence o melhor tempo ou a melhor pontuação.
- **Mesmo Wi-Fi** (só no aplicativo): um cria a sala, os outros tocam nela, e todos correm ao vivo. Não passa pela internet e não há bate-papo. O anfitrião anuncia a sala por UDP (porta 47825) e responde a quem procura; os convidados entram por TCP (porta 47826), pela lista ou pelo código; ver `LanLink.java` e a seção de rede em `web/game.js`. Redes que isolam os aparelhos, como as de visitantes, não funcionam.

## Imagem

Tudo é gerado por código, sem fotos nem modelos baixados. Técnicas e onde ficam:

- `world.js`: texturas PBR por ruído, normais, rugosidade, oclusão, instanciamento por blocos com nível de detalhe, céu HDR, neve com dispersão de luz, sulco do pneu, lago com reflexo planar.
- `post.js`: HDR, bloom, luz volumétrica, desfoque de movimento, correção de cor.
- `rider.js`: bicicletas, ciclista, roupas, capacetes e o catálogo das lojas.

O botão Gráficos tem quatro níveis: automático, cinema, leve e rápido. No automático, o jogo reduz a resolução e os efeitos se o aparelho não acompanhar, e vai para o rápido nos chips gráficos de entrada (Galaxy Tab S6 Lite e parecidos).

## Lançar uma versão

O aplicativo baixa sozinho o conteúdo de `web/` deste repositório, primeiro do ramo `claude/determined-maxwell-a53a88` e também de `main`, e usa o número mais alto. Para lançar: mude `VERSION` em `web/game.js`, rode `python3 versao.py 43 4.3` e envie ao GitHub. Os aparelhos pegam a novidade ao abrir o jogo com internet.

Cada arquivo é conferido por SHA-256, e uma versão que não abre é descartada. Quem pode gravar neste repositório pode mudar o jogo nos aparelhos. Só mudanças em `android/` exigem APK novo; se `web/` passar a depender delas, suba `MIN_APK` em `versao.py`. Não apague nem renomeie os dois ramos ao mesmo tempo, ou os aparelhos param de receber versões.

## Gerar o APK

    cd android && ./gradlew assembleRelease

O resultado fica em `android/app/build/outputs/apk/release/`. O APK é assinado com uma chave de testes que está no repositório; para a Play Store, crie outra.

Bibliotecas: three.js r160 (licença MIT).

## Lugares reais

`web/places.js` traz o Parque Ipanema (Ipatinga) e o Pico da Ibituruna (Governador Valadares). São recriações livres: os pontos marcantes seguem descrições públicas (lago com ilha, cata-vento e passarelas, seis quiosques, maria-fumaça, letreiro; capela-pedestal com N. Sra. das Graças, torre de TV, rampa de voo livre, Rio Doce), mas distâncias, cores e o traçado das pistas foram adaptados ao jogo.
