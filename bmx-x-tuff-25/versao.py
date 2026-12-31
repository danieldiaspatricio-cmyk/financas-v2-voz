#!/usr/bin/env python3
"""Fecha uma versão do jogo: grava web/version.json, que os aparelhos leem para se atualizar.
Uso: python3 versao.py 43 4.3        (número sempre crescente, nome mostrado no menu)
     python3 versao.py --conferir    (falha se web/ mudou depois da última versão)"""
import hashlib, json, pathlib, sys
MIN_APK = 6  # menor versionCode capaz de rodar este conteúdo; suba só quando web/ depender de algo novo no Java
web = pathlib.Path(__file__).parent / 'web'
files = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(web.iterdir()) if p.name != 'version.json'}
alvo = web / 'version.json'
if sys.argv[1:] == ['--conferir']:
    sys.exit(0 if json.loads(alvo.read_text())['files'] == files else 'web/ mudou: rode versao.py com um número novo')
build, nome = int(sys.argv[1]), sys.argv[2]
if alvo.exists() and json.loads(alvo.read_text())['build'] > build: sys.exit('o número da versão não pode diminuir')
alvo.write_text(json.dumps({'build': build, 'name': nome, 'minApk': MIN_APK, 'files': files}, indent=1) + '\n')
print('versão', nome, 'com', len(files), 'arquivos')
