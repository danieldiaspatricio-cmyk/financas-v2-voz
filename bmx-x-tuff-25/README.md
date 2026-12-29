# Viking X Tuff 25

Jogo 3D de mountain bike em terceira pessoa. Três trilhas, rampas, saltos, manobras e controles de toque.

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
| Superman, tabletop, sem as mãos | botões laranja | J, K, L |

## Gerar o APK

    cd android && ./gradlew assembleRelease

O resultado fica em `android/app/build/outputs/apk/release/`. O APK é assinado com uma chave de testes que está no repositório; para a Play Store, crie outra.

Bibliotecas: three.js r160 (licença MIT).
