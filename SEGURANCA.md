# Diretrizes de Segurança, Mídia e Conformidade (LGPD) — Maré Certa

Este documento reúne todas as decisões arquiteturais, boas práticas de segurança, gestão de custos de infraestrutura e conformidade legal (LGPD) para a evolução do **Maré Certa** em formato de rede social e comunidade de pescadores.

---

## 1. Armazenamento e Upload de Fotos (Feed de Capturas)

### 1.1. Proteção de Credenciais e Segurança no Upload
* **PROIBIDO:** Nunca expor chaves administrativas (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, Service Accounts ou senhas de banco de dados) no código JavaScript do navegador.
* **Se usar Amazon S3 ou Cloudflare R2:**
  * O front-end **nunca** envia credenciais diretas.
  * O upload deve ser feito obrigatoriamente através de **URLs Pré-assinadas (*Presigned URLs*)**:
    1. O cliente autenticado solicita uma permissão temporária de upload ao backend (ou Cloud Function / script PHP seguro na hospedagem).
    2. O backend valida a sessão e gera uma URL assinada válida por 5 minutos exclusiva para aquele arquivo.
    3. O navegador faz o upload via método `PUT` direto para a URL pré-assinada.
* **Se usar Firebase Storage:**
  * Integra-se nativamente com o Firebase Authentication já existente.
  * O upload é protegido via regras declarativas de segurança (*Security Rules*):
    ```text
    rules_version = '2';
    service firebase.storage {
      match /b/{bucket}/o {
        match /captures/{userId}/{imageId} {
          allow read: if true;
          allow write: if request.auth != null 
                       && request.auth.uid == userId
                       && request.resource.size < 1 * 1024 * 1024
                       && request.resource.contentType.matches('image/(jpeg|png|webp)');
        }
      }
    }
    ```

### 1.2. Otimização de Imagens e Controle de Custos (Front-end)
* **Compressão no Navegador (Obrigatória):** O celular do pescador tira fotos de 4 MB a 10 MB. Antes de qualquer upload:
  * Redimensionar a imagem para no máximo 1080px na maior dimensão.
  * Converter para o formato moderno **WebP** com qualidade entre 75% e 80%.
  * O tamanho final deve ficar entre 60 KB e 120 KB (redução de mais de 95% de banda).
* **Prevenção contra Custos de Tráfego de Saída (*Egress*):**
  * O Amazon S3 cobra após 100 GB de download mensal. Se o feed crescer para 50.000 usuários, prefira **Cloudflare R2** (zero custo de tráfego) ou coloque uma CDN (Cloudflare/CloudFront) cacheando as imagens públicas na frente do S3.
* **Não salvar fotos no disco local da HostGator:** Evita estourar o limite de *Inodes* (quantidade máxima de arquivos da cPanel) e travamento de I/O em horários de pico.

---

## 2. Conformidade com a LGPD (Lei Geral de Proteção de Dados - Lei 13.709/2018)

### 2.1. Princípio da Minimização de Dados
* Coletar apenas o estritamente necessário para o funcionamento da plataforma:
  * E-mail e senha (gerenciados pelo Firebase Auth com hash seguro).
  * Nome de exibição público / apelido do pescador.
  * Fotos e metadados das capturas (espécie, peso opcional, praia/região e data).
* **Localização Precisa:** O GPS exato do aparelho não deve ser salvo em banco sem autorização explícita; o pescador escolhe o ponto de pesca público (ex: *"Praia do Bessa"* ou *"Cabedelo"*).

### 2.2. Direitos do Titular (Direito ao Esquecimento)
* O usuário deve ter na tela de **Meu Perfil** a opção visível de:
  1. **Excluir capturas/fotos:** Remoção imediata do banco de dados e do bucket de armazenamento.
  2. **Excluir conta:** Apagar o perfil do Firebase Auth e anonimizar ou remover todos os registros associados.

### 2.3. Termos de Uso e Política de Privacidade
* Checkbox de aceite obrigatório no cadastro com link para:
  * **Política de Privacidade:** Detalhando quais dados são gravados, finalidade exclusiva para a comunidade/ranking e uso de cookies do Google AdSense.
  * **Termos de Uso:**
    * Declaração de que o usuário é titular dos direitos autorais da foto postada.
    * **Proibição expressa de fotos de pesca ilegal ou predatória** (peixes abaixo da medida mínima legal estipulada pelo IBAMA/Ministério da Pesca ou espécies ameaçadas em período de defeso).
    * Isenção de responsabilidade sobre acidentes marítimos (a previsão do mar é informativa e probabilística).

---

## 3. Resiliência de APIs e Tráfego Intenso (Pico de 50.000 Usuários)

### 3.1. Cache no Cliente (`localStorage`)
* Dados climáticos e de ondas (Open-Meteo) mudam a cada hora, não a cada segundo.
* Salvar a previsão consultada no `localStorage` do navegador com validade (TTL) de **1 a 2 horas**.
* Se o mesmo pescador abrir o site 10 vezes no mesmo dia para olhar a maré, 9 requisições serão servidas direto do cache do aparelho, zerando consumo de API.

### 3.2. Eliminação de Proxies CORS Públicos em Produção
* Em desenvolvimento, serviços como `corsproxy.io` ou `allorigins.win` são toleráveis para testes.
* Em produção com alto tráfego, esses serviços públicos bloqueiam requisições (erro 429).
* Dados anuais de maré oficiais dos portos devem ser pré-processados e servidos como arquivos estáticos locais (como já feito com `cabedelo-2026.js`), tornando a maré imune a quedas de APIs externas.

### 3.3. Moderação Comunitária de Comentários
* Ao implementar a seção de comentários nas fotos do feed:
  * Limitar tamanho do texto (ex: 280 caracteres).
  * Aplicar filtro básico de palavras ofensivas/spam.
  * Botão de "Denunciar Foto/Comentário" para revisão pelo administrador.

---
## 4. Segurança contra Raios e Descargas Atmosféricas (Pesca de Praia com Varas de Carbono)

A pesca de praia (*surfcasting*) apresenta uma vulnerabilidade extrema a descargas atmosféricas:
1. **O pescador e a vara são o ponto mais alto da praia aberta:** Em quilômetros de faixa de areia plana e aberta, uma vara de carbono ou grafite armada (3,90 m a 4,50 m no suporte) atua como um para-raios natural atraindo a descarga líder descendente (*stepped leader*).
2. **Condutividade do carbono:** A fibra de carbono conduz eletricidade de altíssima amperagem com baixa resistência. O contato direto ou a proximidade da descarga causa arco voltaico fulminante, queimaduras profundas, fibrilação ventricular ou óbito instantâneo.
3. **Peculiaridade climática do litoral tropical (ex: Nordeste brasileiro):** A água morna do mar (28 °C a 30 °C) gera um CAPE (*Convective Available Potential Energy*) de base elevado (1.000 a 1.800 J/kg) mesmo em dias de céu 100% limpo e ensolarado. Nessas situações, a inversão térmica dos ventos alísios atua como uma "tampa" (*capping inversion*), bloqueando a subida de ar e impedindo nuvens de tempestade. Um alerta de raios puramente baseado em CAPE geraria alertas vermelhos falsos constantes no sol, dessensibilizando e confundindo os pescadores.

Por esses motivos, o **Maré Certa** adota a fórmula de segurança calibrada que cruza a **energia potencial convectiva (CAPE)**, o **código meteorológico observacional (WMO)** e a **exposição de varas condutoras de carbono**:

$\text{Score} = P\_CAPE + P\_WMO + B\_carbono$

---

### 4.1. Tabela 1: Pontos do CAPE ($P\_CAPE$)

O CAPE quantifica a energia potencial disponível para aceleração vertical do ar convectivo (em Joules por quilograma). A velocidade máxima teórica da corrente ascendente é dada por $w_{\max} = \sqrt{2 \cdot CAPE}$.

| CAPE (J/kg) | Pontos ($P\_CAPE$) | Classificação Convectiva | Corrente Ascendente Teórica ($w_{\max}$) |
|---|---|---|---|
| **< 300** | **0** | Atmosfera estável | $< 24\text{ m/s}$ ($< 86\text{ km/h}$) |
| **300 a 999** | **1** | Instabilidade fraca | $24\text{ a }45\text{ m/s}$ ($86\text{ a }162\text{ km/h}$) |
| **1000 a 1999** | **2** | Instabilidade moderada | $45\text{ a }63\text{ m/s}$ ($162\text{ a }227\text{ km/h}$) |
| **2000 a 3499** | **3** | Instabilidade forte / convecção severa | $63\text{ a }84\text{ m/s}$ ($227\text{ a }302\text{ km/h}$) |
| **$\ge$ 3500** | **4** | Instabilidade extrema / supercélulas | $> 84\text{ m/s}$ ($> 302\text{ km/h}$) |

---

### 4.2. Tabela 2: Pontos do Código Meteorológico WMO ($P\_WMO$)

O código meteorológico WMO (*weather code*) reporta a condição do céu e a presença de hidrometeoros ou trovoadas na grade:

| Códigos WMO | Significado Meteorológico | Pontos ($P\_WMO$) |
|---|---|---|
| **0, 1, 2, 3, 45, 48** | Céu limpo, poucas nuvens, nublado sem chuva ou nevoeiro | **0** |
| **51, 53, 55** | Chuvisco/garoa fina (convecção rasa/nuvem quente: fisicamente sem raios) | **0** |
| **25 a 27, 61 a 65, 80 a 82** | Chuva leve/moderada, pancadas convectivas (*showers*) | **1** |
| **17, 29, 91 a 94** | Trovão ouvido, trovoada recente na última hora, trovoada leve | **3** |
| **95, 97** | Trovoada ativa (leve, moderada ou forte) | **4** |
| **96, 99** | Trovoada ativa severa com queda de granizo | **5** |

---

### 4.3. Regras Físicas Mandatórias: Convecção Rasa e Inibição Convectiva (CIN)

1. **Convecção Rasa / Nuvem Quente (WMO 51, 53, 55):**
   Nuvens estratocúmulo de chuvisco costeiro possuem topo baixo (< 2.000 m) com água líquida (sem gelo). Como a eletrificação exige a isoterma de -10 °C a -20 °C (quase 5.000 m nos trópicos), o risco de raios é **fisicamente nulo**. O card permanece em **Card Normal (Verde/Azul)** com chip `👁️ Observação` e aviso para observar nuvens escuras passageiras (sem exibir J/kg).
2. **Inibição Convectiva (|CIN| > 50 J/kg):**
   Mesmo com CAPE elevado (ex: 1.500 J/kg), uma barreira estável (|CIN| > 50 J/kg) bloqueia a convecção profunda. O ar espalha na horizontal gerando céu cinzento sem trovoada. O card permanece em **Card Normal (Verde/Azul)** com chip `👁️ ⚡ Observação` (sem exibir J/kg).

---

### 4.4. Tabela 3: Bônus de Exposição para Varas de Carbono ($B\_carbono$)

O bônus mede o aumento crítico de risco provocado pelo uso de varas de pesca em grafite/carbono na beira da água. Ele só é acionado quando há perigo real presente:
- Existência de qualquer nuvem de chuva/pancada ($P\_WMO \ge 1$); **OU**
- Energia térmica extrema na atmosfera capaz de romper a tampa de inversão e formar nuvem cumulonimbus explosiva em poucos minutos ($CAPE \ge 2000\text{ J/kg}$).

| Condição da Janela | $B\_carbono$ | Comportamento no Céu Limpo ($WMO = 0$) |
|---|---|---|
| $P\_WMO \ge 1$ **OU** $CAPE \ge 2000\text{ J/kg}$ | **+1** | $CAPE < 2000 \implies B\_carbono = 0$ (evita falso alarme no sol) |
| $P\_WMO = 0$ **E** $CAPE < 2000\text{ J/kg}$ | **0** | $CAPE \ge 2000 \implies B\_carbono = 1$ (alerta preventivo de convecção súbita) |

#### Matriz no Céu Limpo ($WMO = 0$):
* $CAPE < 300\text{ J/kg}$: $0 + 0 + 0 = \mathbf{0} \implies$ **Normal** (Verde)
* $CAPE\text{ 300 a 999 J/kg}$: $1 + 0 + 0 = \mathbf{1} \implies$ **Normal** (Verde)
* $CAPE\text{ 1000 a 1999 J/kg}$: $2 + 0 + 0 = \mathbf{2} \implies$ **Normal** (Verde — praia ensolarada sem falsos alarmes)
* $CAPE\text{ 2000 a 3499 J/kg}$: $3 + 0 + 1 = \mathbf{4} \implies$ **Isolada de Raios** (Laranja — atenção preventiva)
* $CAPE \ge 3500\text{ J/kg}$: $4 + 0 + 1 = \mathbf{5} \implies$ **Índice Alto** (Vermelho — energia severa extrema)

---

### 4.4. Tabela 4: Os 4 Níveis de Cards e Ações do Pescador

| Card Visual | Regra de Disparo | Exemplo Prático | Ação Obrigatória para o Pescador |
|---|---|---|---|
| 🟢 **1. Card Normal** | $\text{Score} \le 2$ e nenhum código WMO $\in [17, 29, 91\dots99]$ | $CAPE\text{ 400 (1)} + WMO\text{ 0 (0)} + B\text{ 0} = \mathbf{1}$ | **Pesca liberada com monitoramento:** Condições favoráveis e seguras. |
| 🟠 **2. Isolada de Raios** | $\text{Score } 3\text{ a }4$ | $CAPE\text{ 1200 (2)} + WMO\text{ 81 (1)} + B\text{ 1} = \mathbf{4}$ | **Pesca com atenção redobrada:** Se o céu fechar no mar ou ouvir trovão, recolher as varas imediatamente. |
| 🔴 **3. Índice de Raios Alto** | $\text{Score } 5\text{ a }7$, **ou** WMO ativo $\in [95, 97]$ | $CAPE\text{ 2400 (3)} + WMO\text{ 91 (3)} + B\text{ 1} = \mathbf{7}$ | **Pesca NÃO recomendada — Risco de vida:** Recolha as varas de carbono da areia, coloque-as deitadas horizontalmente e procure abrigo coberto e fechado. |
| ⛔ **4. Pesca Interditada** | $\text{Score} \ge 8$, **ou** WMO severo $\in [96, 99]$ | $CAPE\text{ 3600 (4)} + WMO\text{ 95 (4)} + B\text{ 1} = \mathbf{9}$ | **PESCA PROIBIDA — RISCO EXTREMO À VIDA:** Evacue o local imediatamente (orla, represa ou margem de rio). Não permaneça ao ar livre nem embaixo de árvores ou tendas. |

#### Regras de Bloqueio Imediato:
* Se $WMO \in [96, 99]$ (trovoada ativa severa com granizo), o card é forçado imediatamente para **Pesca Interditada**, independentemente de qualquer outro fator.
* Se $WMO \in [95, 97]$ (trovoada ativa confirmada), o card é forçado no mínimo para **Card Vermelho (Alto)**.

---

### 4.5. Regras de Campo para o Pescador

1. **Regra 30-30:**
   * **Cálculo da Distância:** Conte os segundos decorridos entre ver o relâmpago e ouvir o trovão. Divida esse valor por 3 para obter a distância aproximada em quilômetros:
     $\text{Distância (km)} \approx \frac{\Delta t\text{ (segundos)}}{3}$
     Se o trovão for ouvido em **menos de 30 segundos** (distância menor que 10 km), você já está no raio de alcance das descargas laterais. Interrompa a pescaria imediatamente.
   * **Espera de 30 minutos:** Após o último trovão audível ou clarão avistado, aguarde no mínimo **30 minutos completos** antes de recolocar os suportes e levantar as varas de carbono na praia.
2. **Comportamento seguro na praia:**
   * Nunca permaneça sob árvores isoladas, coqueiros ou tendas metálicas.
   * Mantenha as varas de carbono desmontadas ou deitadas horizontalmente no chão caso não consiga levá-las imediatamente para o carro.
   * O interior de veículos com capota de aço (gaiola de Faraday) e edificações de alvenaria são os abrigos mais seguros.

---
*Documento atualizado com a Metodologia de Raios e Varas de Carbono na branch `desenvolvimento` em 09/11/2026.*
