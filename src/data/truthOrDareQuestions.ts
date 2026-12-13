export type TruthOrDareType = 'truth' | 'dare';

export type TruthOrDareCategory =
  | 'Descontraído'
  | 'Romântico'
  | 'Ousado Leve'
  | 'Criativo';

export type TruthOrDareRoomCategory = 'Misto' | TruthOrDareCategory;

export interface TruthOrDarePrompt {
  id: string;
  type: TruthOrDareType;
  category: TruthOrDareCategory;
  text: string;
}

export const TOD_CATEGORIES: TruthOrDareCategory[] = [
  'Descontraído',
  'Romântico',
  'Ousado Leve',
  'Criativo',
];

export const TOD_ROOM_CATEGORIES: TruthOrDareRoomCategory[] = [
  'Misto',
  'Descontraído',
  'Romântico',
  'Ousado Leve',
  'Criativo',
];

export const TOD_REACTIONS = ['👏', '😂', '🔥', '😮', '💜'] as const;

export const TRUTH_OR_DARE_PROMPTS: TruthOrDarePrompt[] = [
  // =========================================================================
  // VERDADES — DESCONTRAÍDO (15)
  // =========================================================================
  {
    id: 't_desc_01',
    type: 'truth',
    category: 'Descontraído',
    text: 'Qual foi a coisa mais engraçada que já fizeste para tentar impressionar alguém?',
  },
  {
    id: 't_desc_02',
    type: 'truth',
    category: 'Descontraído',
    text: 'Qual é o teu maior talento inútil de que te orgulhas em segredo?',
  },
  {
    id: 't_desc_03',
    type: 'truth',
    category: 'Descontraído',
    text: 'Qual foi a última mentira branca que contaste esta semana?',
  },
  {
    id: 't_desc_04',
    type: 'truth',
    category: 'Descontraído',
    text: 'Que música cantas aos gritos quando achas que ninguém está a ouvir?',
  },
  {
    id: 't_desc_05',
    type: 'truth',
    category: 'Descontraído',
    text: 'Qual foi a mensagem mais embaraçosa que já enviaste para a pessoa errada?',
  },
  {
    id: 't_desc_06',
    type: 'truth',
    category: 'Descontraído',
    text: 'Qual é a mania mais estranha que tens antes de dormir?',
  },
  {
    id: 't_desc_07',
    type: 'truth',
    category: 'Descontraído',
    text: 'Se o teu histórico recente do YouTube ou TikTok fosse mostrado aqui, o que surpreenderia mais?',
  },
  {
    id: 't_desc_08',
    type: 'truth',
    category: 'Descontraído',
    text: 'Qual foi a pior desculpa que já inventaste para não sair de casa?',
  },
  {
    id: 't_desc_09',
    type: 'truth',
    category: 'Descontraído',
    text: 'Já fingiste conhecer uma música ou um filme só para acompanhar a conversa?',
  },
  {
    id: 't_desc_10',
    type: 'truth',
    category: 'Descontraído',
    text: 'Qual é a combinação de comida mais esquisita que adoras comer?',
  },
  {
    id: 't_desc_11',
    type: 'truth',
    category: 'Descontraído',
    text: 'Qual foi a compra por impulso mais absurda que já fizeste?',
  },
  {
    id: 't_desc_12',
    type: 'truth',
    category: 'Descontraído',
    text: 'Qual é a série ou desenho animado da infância que ainda gostas de ver hoje?',
  },
  {
    id: 't_desc_13',
    type: 'truth',
    category: 'Descontraído',
    text: 'Se pudesses apagar um momento constrangedor do teu passado, qual seria?',
  },
  {
    id: 't_desc_14',
    type: 'truth',
    category: 'Descontraído',
    text: 'Qual é o teu emoji mais usado e o que isso diz sobre o teu humor?',
  },
  {
    id: 't_desc_15',
    type: 'truth',
    category: 'Descontraído',
    text: 'Já riste tanto num momento sério que não conseguiste parar?',
  },

  // =========================================================================
  // VERDADES — ROMÂNTICO (15)
  // =========================================================================
  {
    id: 't_rom_01',
    type: 'truth',
    category: 'Romântico',
    text: 'O que te faz reparar imediatamente em alguém nos primeiros 10 segundos?',
  },
  {
    id: 't_rom_02',
    type: 'truth',
    category: 'Romântico',
    text: 'Qual foi o gesto mais romântico que já fizeram por ti — ou que fizeste por alguém?',
  },
  {
    id: 't_rom_03',
    type: 'truth',
    category: 'Romântico',
    text: 'Acreditas em amor à primeira vista ou em conexão construída aos poucos?',
  },
  {
    id: 't_rom_04',
    type: 'truth',
    category: 'Romântico',
    text: 'Qual é a tua linguagem do amor principal: palavras, tempo de qualidade, toque, presentes ou atitudes?',
  },
  {
    id: 't_rom_05',
    type: 'truth',
    category: 'Romântico',
    text: 'Que pequeno detalhe num encontro te faz sorrir na hora?',
  },
  {
    id: 't_rom_06',
    type: 'truth',
    category: 'Romântico',
    text: 'Qual foi a maior prova de carinho que já recebeste inesperadamente?',
  },
  {
    id: 't_rom_07',
    type: 'truth',
    category: 'Romântico',
    text: 'Preferes um encontro surpresa planeado por outra pessoa ou escolherem tudo juntos?',
  },
  {
    id: 't_rom_08',
    type: 'truth',
    category: 'Romântico',
    text: 'Qual música seria a banda sonora perfeita para um encontro teu ao pôr do sol?',
  },
  {
    id: 't_rom_09',
    type: 'truth',
    category: 'Romântico',
    text: 'Qual é a maior qualidade que alguém pode ter para conquistar a tua confiança?',
  },
  {
    id: 't_rom_10',
    type: 'truth',
    category: 'Romântico',
    text: 'Já escreveste uma mensagem longa para alguém e apagaste antes de enviar?',
  },
  {
    id: 't_rom_11',
    type: 'truth',
    category: 'Romântico',
    text: 'Qual é a memória mais doce de um encontro ou viagem a dois que guardas até hoje?',
  },
  {
    id: 't_rom_12',
    type: 'truth',
    category: 'Romântico',
    text: 'O que consideras um "green flag" gigante numa conversa?',
  },
  {
    id: 't_rom_13',
    type: 'truth',
    category: 'Romântico',
    text: 'Preferes receber uma carta escrita à mão ou uma surpresa de última hora à porta de casa?',
  },
  {
    id: 't_rom_14',
    type: 'truth',
    category: 'Romântico',
    text: 'Qual é o teu ponto fraco quando alguém tenta ser charmoso contigo?',
  },
  {
    id: 't_rom_15',
    type: 'truth',
    category: 'Romântico',
    text: 'Qual foi a lição mais importante que aprendeste sobre relacionamentos?',
  },

  // =========================================================================
  // VERDADES — OUSADO LEVE (15)
  // =========================================================================
  {
    id: 't_ous_01',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Qual é o "red flag" que quase toda a gente ignora, mas tu detetas logo?',
  },
  {
    id: 't_ous_02',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Qual foi a primeira impressão mais errada que já tiveste sobre alguém aqui ou na vida real?',
  },
  {
    id: 't_ous_03',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Costumas dar o primeiro passo ou ficas à espera de sinais claros?',
  },
  {
    id: 't_ous_04',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Qual foi o elogio mais inesperado que já te deixaram sem palavras?',
  },
  {
    id: 't_ous_05',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Já foste a um encontro que querias terminar nos primeiros 15 minutos? O que aconteceu?',
  },
  {
    id: 't_ous_06',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Qual é a coisa mais espontânea que já fizeste numa sexta-feira à noite?',
  },
  {
    id: 't_ous_07',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'O que nunca aceitarias num relacionamento, mesmo que a pessoa fosse perfeita no resto?',
  },
  {
    id: 't_ous_08',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Já enviaste uma foto ou mensagem apenas para chamar a atenção de alguém específico?',
  },
  {
    id: 't_ous_09',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Qual é o teu tipo de paquera favorito: olhar intenso, humor inteligente ou conversa direta?',
  },
  {
    id: 't_ous_10',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Qual foi a coisa mais atrevida que já respondeste a uma provocação simpática?',
  },
  {
    id: 't_ous_11',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Se tivesses de admitir um ciúme bobo que já sentiste, qual foi?',
  },
  {
    id: 't_ous_12',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Já voltaste atrás numa decisão que juraste que nunca mudarias? Porquê?',
  },
  {
    id: 't_ous_13',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'O que faz uma conversa às 2 da manhã ficar inesquecível para ti?',
  },
  {
    id: 't_ous_14',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Qual foi o segredo mais engraçado que um amigo já te confiou?',
  },
  {
    id: 't_ous_15',
    type: 'truth',
    category: 'Ousado Leve',
    text: 'Se pudesses ler os pensamentos de alguém por 30 segundos, quem escolherias agora?',
  },

  // =========================================================================
  // VERDADES — CRIATIVO (15)
  // =========================================================================
  {
    id: 't_cri_01',
    type: 'truth',
    category: 'Criativo',
    text: 'Se a tua vida amorosa fosse o título de um filme, como se chamaria?',
  },
  {
    id: 't_cri_02',
    type: 'truth',
    category: 'Criativo',
    text: 'Se pudesses viajar amanhã para qualquer cidade com tudo pago, para onde ias e quem levavas?',
  },
  {
    id: 't_cri_03',
    type: 'truth',
    category: 'Criativo',
    text: 'Se tivesses um superpoder apenas para usar em encontros, qual escolherias?',
  },
  {
    id: 't_cri_04',
    type: 'truth',
    category: 'Criativo',
    text: 'Que celebridade ou artista convidarias para um jantar cheio de histórias?',
  },
  {
    id: 't_cri_05',
    type: 'truth',
    category: 'Criativo',
    text: 'Se pudesses trocar de profissão por uma semana só pela experiência, qual seria?',
  },
  {
    id: 't_cri_06',
    type: 'truth',
    category: 'Criativo',
    text: 'Qual é o teu plano perfeito para um domingo sem telemóvel e sem pressas?',
  },
  {
    id: 't_cri_07',
    type: 'truth',
    category: 'Criativo',
    text: 'Se tivesses de criar uma regra obrigatória para todos os primeiros encontros do mundo, qual seria?',
  },
  {
    id: 't_cri_08',
    type: 'truth',
    category: 'Criativo',
    text: 'Qual seria o prato assinatura que cozinharias para impressionar esta mesa?',
  },
  {
    id: 't_cri_09',
    type: 'truth',
    category: 'Criativo',
    text: 'Se pudesses reviver um único dia da tua vida sem mudar nada, qual escolhias?',
  },
  {
    id: 't_cri_10',
    type: 'truth',
    category: 'Criativo',
    text: 'Que conselho darias ao teu "eu" de há 5 anos em apenas uma frase?',
  },
  {
    id: 't_cri_11',
    type: 'truth',
    category: 'Criativo',
    text: 'Se a tua personalidade fosse um clima ou estação do ano, qual seria e porquê?',
  },
  {
    id: 't_cri_12',
    type: 'truth',
    category: 'Criativo',
    text: 'Qual é o sonho maluco da tua lista de desejos que ainda vais realizar?',
  },
  {
    id: 't_cri_13',
    type: 'truth',
    category: 'Criativo',
    text: 'Se tivesses de viver apenas com 3 objetos numa ilha bonita durante um mês, o que levavas?',
  },
  {
    id: 't_cri_14',
    type: 'truth',
    category: 'Criativo',
    text: 'Qual seria o nome da tua banda se formasses uma com os jogadores desta mesa?',
  },
  {
    id: 't_cri_15',
    type: 'truth',
    category: 'Criativo',
    text: 'Qual é a pergunta que gostarias sempre que te fizessem numa primeira conversa?',
  },

  // =========================================================================
  // CONSEQUÊNCIAS — DESCONTRAÍDO (15)
  // =========================================================================
  {
    id: 'd_desc_01',
    type: 'dare',
    category: 'Descontraído',
    text: 'Escreve no chat da mesa o teu maior elogio exagerado para a última pessoa que falou.',
  },
  {
    id: 'd_desc_02',
    type: 'dare',
    category: 'Descontraído',
    text: 'Conta uma piada seca aqui no chat e defende-a como se fosse a melhor piada do ano.',
  },
  {
    id: 'd_desc_03',
    type: 'dare',
    category: 'Descontraído',
    text: 'Manda uma mensagem no chat usando apenas emojis para explicar como foi o teu dia hoje.',
  },
  {
    id: 'd_desc_04',
    type: 'dare',
    category: 'Descontraído',
    text: 'Imita o estilo de fala de um apresentador de rádio e apresenta o próximo jogador da mesa.',
  },
  {
    id: 'd_desc_05',
    type: 'dare',
    category: 'Descontraído',
    text: 'Partilha a última música que ouviste hoje e explica o porquê em 5 palavras.',
  },
  {
    id: 'd_desc_06',
    type: 'dare',
    category: 'Descontraído',
    text: 'Escreve uma frase inteira sem usar a letra "A" para descrever o teu fim de semana ideal.',
  },
  {
    id: 'd_desc_07',
    type: 'dare',
    category: 'Descontraído',
    text: 'Confessa no chat qual é a tua desculpa favorita quando chegas atrasado.',
  },
  {
    id: 'd_desc_08',
    type: 'dare',
    category: 'Descontraído',
    text: 'Escreve 3 factos sobre ti — dois verdadeiros e um inventado — para a mesa tentar adivinhar.',
  },
  {
    id: 'd_desc_09',
    type: 'dare',
    category: 'Descontraído',
    text: 'Escolhe alguém da mesa e dá-lhe uma alcunha carinhosa digna de novela.',
  },
  {
    id: 'd_desc_10',
    type: 'dare',
    category: 'Descontraído',
    text: 'Descreve o teu prato favorito como se fosse uma crítica de restaurante de 5 estrelas.',
  },
  {
    id: 'd_desc_11',
    type: 'dare',
    category: 'Descontraído',
    text: 'Manda no chat uma frase de bom humor que usarias num estado de segunda-feira de manhã.',
  },
  {
    id: 'd_desc_12',
    type: 'dare',
    category: 'Descontraído',
    text: 'Faz um mini discurso de agradecimento como se acabasses de ganhar um prémio nesta mesa.',
  },
  {
    id: 'd_desc_13',
    type: 'dare',
    category: 'Descontraído',
    text: 'Escreve uma mensagem no chat completamente ao contrário (de trás para a frente) com uma palavra secreta.',
  },
  {
    id: 'd_desc_14',
    type: 'dare',
    category: 'Descontraído',
    text: 'Recomenda agora um filme, série ou música obrigatória para todos na sala.',
  },
  {
    id: 'd_desc_15',
    type: 'dare',
    category: 'Descontraído',
    text: 'Escreve um lema engraçado que poderia estar estampado numa t-shirt tua.',
  },

  // =========================================================================
  // CONSEQUÊNCIAS — ROMÂNTICO (15)
  // =========================================================================
  {
    id: 'd_rom_01',
    type: 'dare',
    category: 'Romântico',
    text: 'Escreve uma rima romântica de duas linhas dedicada ao espírito desta mesa.',
  },
  {
    id: 'd_rom_02',
    type: 'dare',
    category: 'Romântico',
    text: 'Cria o convite perfeito de primeiro encontro em apenas duas frases no chat.',
  },
  {
    id: 'd_rom_03',
    type: 'dare',
    category: 'Romântico',
    text: 'Partilha o verso de uma música romântica que resume o teu lado mais carinhoso.',
  },
  {
    id: 'd_rom_04',
    type: 'dare',
    category: 'Romântico',
    text: 'Dá um elogio genuíno e elegante à energia de cada pessoa que está a jogar contigo.',
  },
  {
    id: 'd_rom_05',
    type: 'dare',
    category: 'Romântico',
    text: 'Descreve em 3 palavras como seria um pôr do sol perfeito a dois.',
  },
  {
    id: 'd_rom_06',
    type: 'dare',
    category: 'Romântico',
    text: 'Escreve uma mensagem de "bom dia" tão criativa que faria qualquer pessoa sorrir.',
  },
  {
    id: 'd_rom_07',
    type: 'dare',
    category: 'Romântico',
    text: 'Inventa o nome de um cocktail romântico e diz os 3 ingredientes principais.',
  },
  {
    id: 'd_rom_08',
    type: 'dare',
    category: 'Romântico',
    text: 'Escreve uma pequena dedicatória anónima cheia de charme no chat.',
  },
  {
    id: 'd_rom_09',
    type: 'dare',
    category: 'Romântico',
    text: 'Propõe um tema para um encontro diferente que quase ninguém costuma fazer.',
  },
  {
    id: 'd_rom_10',
    type: 'dare',
    category: 'Romântico',
    text: 'Resume numa frase o que torna uma pessoa verdadeiramente encantadora.',
  },
  {
    id: 'd_rom_11',
    type: 'dare',
    category: 'Romântico',
    text: 'Escolhe 3 emojis que representam o teu tipo de romance ideal e explica-os.',
  },
  {
    id: 'd_rom_12',
    type: 'dare',
    category: 'Romântico',
    text: 'Escreve uma resposta charmosa para alguém que te diz "estava mesmo a pensar em ti".',
  },
  {
    id: 'd_rom_13',
    type: 'dare',
    category: 'Romântico',
    text: 'Cria uma mini playlist de 3 músicas para um jantar à luz das velas.',
  },
  {
    id: 'd_rom_14',
    type: 'dare',
    category: 'Romântico',
    text: 'Conta qual seria a surpresa mais bonita que prepararias num aniversário especial.',
  },
  {
    id: 'd_rom_15',
    type: 'dare',
    category: 'Romântico',
    text: 'Deixa uma mensagem positiva no chat para quem ainda está à procura de uma conexão real.',
  },

  // =========================================================================
  // CONSEQUÊNCIAS — OUSADO LEVE (15)
  // =========================================================================
  {
    id: 'd_ous_01',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Escreve no chat a cantada mais ousada e bem-humorada que conheces (e assume com confiança!).',
  },
  {
    id: 'd_ous_02',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Faz um elogio misterioso no chat sem revelar a quem na mesa se aplica.',
  },
  {
    id: 'd_ous_03',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Dá uma nota de 1 a 10 para o teu próprio nível de charme hoje e justifica sem modéstia.',
  },
  {
    id: 'd_ous_04',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Escreve uma pergunta picante mas respeitosa para o próximo jogador responder na próxima ronda.',
  },
  {
    id: 'd_ous_05',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Responde durante esta ronda como se estivesses a tentar conquistar um júri exigente.',
  },
  {
    id: 'd_ous_06',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Confessa qual é a tua melhor arma secreta quando queres que alguém te note.',
  },
  {
    id: 'd_ous_07',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Manda no chat uma frase de "plot twist" que mudaria qualquer conversa parada.',
  },
  {
    id: 'd_ous_08',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Descreve o teu estilo de flerte usando apenas 4 palavras.',
  },
  {
    id: 'd_ous_09',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Admite no chat qual foi a última vez que ficaste vermelho ou sem jeito com um elogio.',
  },
  {
    id: 'd_ous_10',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Escreve uma resposta confiante para "por que razão devíamos sair juntos este sábado?".',
  },
  {
    id: 'd_ous_11',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Troca o teu estilo por um minuto: fala como se fosses um detetive de cinema noir a investigar a mesa.',
  },
  {
    id: 'd_ous_12',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Diz uma opinião impopular sobre namoros e defende-a nos comentários da mesa.',
  },
  {
    id: 'd_ous_13',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Escolhe duas palavras que nunca podem faltar numa boa química entre duas pessoas.',
  },
  {
    id: 'd_ous_14',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Escreve um desafio criativo para o anfitrião ou próximo jogador cumprir.',
  },
  {
    id: 'd_ous_15',
    type: 'dare',
    category: 'Ousado Leve',
    text: 'Manda o teu melhor "quebra-gelo" de 1 linha que usarias para iniciar conversa hoje.',
  },

  // =========================================================================
  // CONSEQUÊNCIAS — CRIATIVO (15)
  // =========================================================================
  {
    id: 'd_cri_01',
    type: 'dare',
    category: 'Criativo',
    text: 'Inventa uma mini história de 3 frases onde todos os jogadores desta mesa vão parar a uma festa surpresa.',
  },
  {
    id: 'd_cri_02',
    type: 'dare',
    category: 'Criativo',
    text: 'Cria um slogan publicitário divertido para vender o teu bom humor hoje.',
  },
  {
    id: 'd_cri_03',
    type: 'dare',
    category: 'Criativo',
    text: 'Escreve um haiku (3 versos curtos) sobre diversão, amizade ou café da tarde.',
  },
  {
    id: 'd_cri_04',
    type: 'dare',
    category: 'Criativo',
    text: 'Dá um título de livro para o momento que estás a viver neste ano.',
  },
  {
    id: 'd_cri_05',
    type: 'dare',
    category: 'Criativo',
    text: 'Descreve o teu fim de semana perfeito usando apenas nomes de músicas ou filmes.',
  },
  {
    id: 'd_cri_06',
    type: 'dare',
    category: 'Criativo',
    text: 'Cria um novo feriado nacional e explica como as pessoas o celebrariam.',
  },
  {
    id: 'd_cri_07',
    type: 'dare',
    category: 'Criativo',
    text: 'Transforma uma tarefa chata do dia a dia num evento épico de cinema em duas frases.',
  },
  {
    id: 'd_cri_08',
    type: 'dare',
    category: 'Criativo',
    text: 'Inventa uma previsão do tempo poética para o resto desta noite.',
  },
  {
    id: 'd_cri_09',
    type: 'dare',
    category: 'Criativo',
    text: 'Escreve no chat uma notícia de última hora fictícia e hilariante sobre esta sala de jogo.',
  },
  {
    id: 'd_cri_10',
    type: 'dare',
    category: 'Criativo',
    text: 'Cria uma receita maluca de 3 passos para ter um dia 10/10.',
  },
  {
    id: 'd_cri_11',
    type: 'dare',
    category: 'Criativo',
    text: 'Imagina que esta mesa é um programa de TV: escolhe o nome do programa e o apresentador.',
  },
  {
    id: 'd_cri_12',
    type: 'dare',
    category: 'Criativo',
    text: 'Escreve uma mensagem como se fosses um viajante do tempo vindo de 2099.',
  },
  {
    id: 'd_cri_13',
    type: 'dare',
    category: 'Criativo',
    text: 'Inventa uma regra divertida para a próxima ronda do jogo (ex.: responder rimando).',
  },
  {
    id: 'd_cri_14',
    type: 'dare',
    category: 'Criativo',
    text: 'Dá uma banda sonora em 2 músicas para a energia atual desta mesa.',
  },
  {
    id: 'd_cri_15',
    type: 'dare',
    category: 'Criativo',
    text: 'Escreve uma carta de 2 frases para o teu "eu" de sexta-feira à noite.',
  },
];

export const TOTAL_TRUTH_COUNT = TRUTH_OR_DARE_PROMPTS.filter((p) => p.type === 'truth').length;
export const TOTAL_DARE_COUNT = TRUTH_OR_DARE_PROMPTS.filter((p) => p.type === 'dare').length;

export function pickRandomTodPrompt(
  type: TruthOrDareType,
  roomCategory: TruthOrDareRoomCategory,
  usedPromptIds: string[] = []
): TruthOrDarePrompt {
  const usedSet = new Set(usedPromptIds);

  const byTypeAndCategory = TRUTH_OR_DARE_PROMPTS.filter(
    (item) =>
      item.type === type &&
      (roomCategory === 'Misto' || item.category === roomCategory)
  );

  const unusedInCategory = byTypeAndCategory.filter((item) => !usedSet.has(item.id));
  if (unusedInCategory.length > 0) {
    return unusedInCategory[Math.floor(Math.random() * unusedInCategory.length)];
  }

  if (byTypeAndCategory.length > 0) {
    return byTypeAndCategory[Math.floor(Math.random() * byTypeAndCategory.length)];
  }

  const fallback = TRUTH_OR_DARE_PROMPTS.filter((item) => item.type === type);
  return fallback[Math.floor(Math.random() * fallback.length)];
}
