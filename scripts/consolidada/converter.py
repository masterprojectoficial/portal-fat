"""Converte uma aba de um .xlsx grande em texto separado por tabulação, sem carregar a planilha inteira na memória.

Serve para comparar o motor da Frente 3 com a base do ano (test/comparar-consolidada.js).
O arquivo gerado tem dado de aluno: grave fora do repositório e apague depois de usar.

Uso: python scripts/consolidada/converter.py <planilha.xlsx> <nome da aba> <saida.tsv>
"""
import html
import re
import sys
import zipfile

CELULA = re.compile(r'<c r="([A-Z]+)\d+"([^>]*?)(?:/>|>(.*?)</c>)', re.S)
TEXTO = re.compile(r'<t(?:\s[^>]*)?>(.*?)</t>', re.S)


def coluna(letras):
    n = 0
    for ch in letras:
        n = n * 26 + ord(ch) - 64
    return n - 1


def limpo(partes):
    return re.sub(r'[\t\r\n]', ' ', html.unescape(''.join(partes)))


def caminho_da_aba(z, nome):
    livro = z.read('xl/workbook.xml').decode('utf8')
    rels = z.read('xl/_rels/workbook.xml.rels').decode('utf8')
    abas = {}
    for m in re.finditer(r'<sheet\s[^>]*>', livro):
        t = m.group(0)
        abas[html.unescape(re.search(r'name="([^"]*)"', t).group(1))] = re.search(r'r:id="([^"]*)"', t).group(1)
    if nome not in abas:
        sys.exit('Aba não encontrada. Abas do arquivo: ' + ', '.join(abas))
    for m in re.finditer(r'<Relationship\s[^>]*>', rels):
        t = m.group(0)
        if re.search(r'\bId="([^"]*)"', t).group(1) == abas[nome]:
            alvo = re.search(r'Target="([^"]*)"', t).group(1)
            return alvo[1:] if alvo.startswith('/') else 'xl/' + alvo
    sys.exit('Aba sem conteúdo.')


def main(origem, aba, destino):
    z = zipfile.ZipFile(origem)
    textos = []
    if 'xl/sharedStrings.xml' in z.namelist():
        bruto = z.read('xl/sharedStrings.xml').decode('utf8')
        for m in re.finditer(r'<si>(.*?)</si>|<si/>', bruto, re.S):
            textos.append(limpo(TEXTO.findall(re.sub(r'<rPh.*?</rPh>', '', m.group(1) or '', flags=re.S))))
    linhas, resto = 0, b''
    with z.open(caminho_da_aba(z, aba)) as f, open(destino, 'w', encoding='utf8', newline='\n') as saida:
        while True:
            bloco = f.read(1 << 24)
            if not bloco:
                break
            bloco = resto + bloco
            corte = bloco.rfind(b'</row>')
            if corte < 0:
                resto = bloco
                continue
            resto = bloco[corte + 6:]
            for trecho in bloco[:corte].decode('utf8').split('</row>'):
                linha = []
                for m in CELULA.finditer(trecho):
                    letras, atributos, corpo = m.groups()
                    if not corpo:
                        continue
                    if 't="inlineStr"' in atributos:
                        valor = limpo(TEXTO.findall(corpo))
                    else:
                        a = corpo.find('<v>')
                        if a < 0:
                            continue
                        valor = corpo[a + 3:corpo.find('</v>', a)]
                        if 't="s"' in atributos:
                            valor = textos[int(valor)]
                        elif 't="' in atributos:
                            valor = limpo([valor])
                    i = coluna(letras)
                    linha.extend([''] * (i + 1 - len(linha)))
                    linha[i] = valor
                if linha:
                    saida.write('\t'.join(linha) + '\n')
                    linhas += 1
    print(linhas, 'linhas gravadas')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
