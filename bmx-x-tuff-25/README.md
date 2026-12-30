# Viking X Tuff 25

Jogo 3D de mountain bike em terceira pessoa. Cinco trilhas (uma na neve com lago congelado e uma noturna), rampas, saltos, manobras e controles de toque.

- `VikingXTuff25.apk`: instalador para Android 7 ou mais novo. Funciona sem internet.
- `web/`: o jogo. Abra `index.html` em um navegador.
- `android/`: projeto do Android Studio. Ele usa os mesmos arquivos de `web/`.

## Controles

| Ação | Toque | Teclado |
|---|---|---|
| Virar | direcional | ← → |
| Pedalar / frear | Pedalar / Freio | ↑ / ↓ |
| Pular (segure e solte) | Pular | espaço |
| Backflip / frontflip, no ar | direcional para baixo / cima | ↓ / ↑ |
| 360, no ar | direcional para o lado | ← → |
| Turbo, só nas elétricas (segure) | Turbo | Shift |
| Superman, tabletop, sem as mãos | botões laranja | J, K, L |

## Piloto, pontos e lojas

O piloto pode ser masculino ou feminino. Cada manobra soma pontos na carteira na hora do pouso, e eles compram bicicletas, roupas, capacetes e proteção. Não há dinheiro de verdade. Tocar em um item experimenta; só o que foi comprado vai para a trilha. Tudo fica salvo no aparelho.

A REVR V5 Pro elétrica já vem liberada. O turbo gasta a bateria, que recarrega ao frear, descer sem pedalar e acertar manobras. Os itens e preços ficam em `CATALOG`, em `web/rider.js`.

## Imagem

Tudo é gerado por código, sem fotos nem modelos baixados. Técnicas e onde ficam:

- `world.js`: texturas PBR por ruído, normais, rugosidade, oclusão, instanciamento por blocos com nível de detalhe, céu HDR, neve com dispersão de luz, sulco do pneu, lago com reflexo planar.
- `post.js`: HDR, bloom, luz volumétrica, desfoque de movimento, correção de cor.
- `rider.js`: bicicletas, ciclista, roupas, capacetes e o catálogo das lojas.

O botão Gráficos tem três níveis. No automático, o jogo reduz a resolução e depois os efeitos se o aparelho não acompanhar.

## Gerar o APK

    cd android && ./gradlew assembleRelease

O resultado fica em `android/app/build/outputs/apk/release/`. O APK é assinado com uma chave de testes que está no repositório; para a Play Store, crie outra.

Bibliotecas: three.js r160 (licença MIT).
