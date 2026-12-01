// Novidades do painel, da mais recente para a mais antiga. A cada atualização, acrescente uma entrada no topo
export type ChangelogEntry = { id: string; date: string; title: string; items: string[] };

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: "2026-12-01r",
    date: "2026-12-01",
    title: "Calculadora nova",
    items: [
      "No computador, os custos ficam à esquerda e o resultado fica fixo à direita: preço, lucro em R$ e %, custo, impostos e taxas, com uma barra colorida e o sinal verde, amarelo ou vermelho conforme a margem mínima das Configurações.",
      "No celular, o preço fica numa barra no pé da tela. Toque nela para ver os detalhes.",
      "Cada custo ocupa uma linha só e mostra a conta (ex.: 2 pessoas × 3 dias × R$ 650). Os subcustos abrem dentro da linha. Arraste pela alça para reordenar, duplique, ou exclua (no celular, deslizando para o lado).",
      "Ao digitar o nome, o painel sugere itens já usados. Enter cria a próxima linha.",
      "Digite quanto quer cobrar e a margem se ajusta sozinha. Também tem Preço mínimo, Preço sugerido e arredondamento para um valor redondo.",
      "Salve modelos (ex.: Transfer aeroporto) ou parta de um orçamento anterior. Compare dois cenários lado a lado (A/B).",
      "Avisos de margem abaixo da meta e de item bem acima da média. A planilha fica guardada se você sair da página. Recomeçar tem Desfazer.",
      "\"Criar proposta com esse preço\" leva a planilha direto para uma proposta nova.",
    ],
  },
  {
    id: "2026-12-01q",
    date: "2026-12-01",
    title: "Lançamentos no Financeiro",
    items: [
      "Nova aba Lançamentos: tudo o que entra e sai numa lista só (serviços, custos dos serviços e lançamentos avulsos), com busca e filtros de período, tipo, status, categoria e cliente.",
      "O painel lembra o último filtro, e o endereço da página guarda os filtros: dá para mandar o link já filtrado.",
      "Toque num lançamento para editar ali mesmo (descrição, valor, data, categoria, pago). Também dá para duplicar ou excluir.",
      "Excluiu sem querer? Aparece \"Desfazer\" por 5 segundos.",
      "Marque vários para mudar status, data ou categoria de uma vez, ou para excluir todos.",
      "Atalhos no computador: N cria um lançamento, / vai para a busca e Esc fecha. No celular, o botão + fica no canto da tela.",
    ],
  },
  {
    id: "2026-12-01p",
    date: "2026-12-01",
    title: "Menu lateral recolhível",
    items: [
      "No computador, o botão \"Recolher menu\" no fim da barra lateral deixa só os ícones e dá mais espaço para a tela. Passe o mouse num ícone para ver o nome; \"Expandir menu\" volta ao normal.",
      "O painel lembra a escolha neste navegador. No celular o menu continua igual.",
    ],
  },
  {
    id: "2026-12-01o",
    date: "2026-12-01",
    title: "Financeiro com Resumo",
    items: [
      "Nova aba Resumo, a primeira do Financeiro: receita, lucro, margem e ticket médio do mês, com a linha dos últimos 12 meses e a comparação com o mês anterior.",
      "\"O que os números dizem\": quanto da receita vem dos maiores clientes, quanto é preciso faturar para pagar as despesas, a faixa do Simples, serviços abaixo da meta de margem e gastos acima do normal.",
      "\"Para onde vai o caixa\": quanto deve sobrar em 30, 60 e 90 dias, com aviso se o caixa for ficar negativo.",
      "\"Quem me deve\": o que falta receber separado por atraso (em dia, 1 a 30, 31 a 60 e mais de 60 dias).",
      "Gráficos do ano (dinheiro que entra, custos e lucro; margem contra a meta) e de onde vem a receita, por tipo de serviço e por cliente. Tocar em qualquer coisa abre o detalhe.",
      "Site e painel sem o \"elástico\" ao rolar além do topo ou do fim da página.",
    ],
  },
  {
    id: "2026-12-01n",
    date: "2026-12-01",
    title: "Painel e links no endereço publicado",
    items: [
      "O painel passa a funcionar em kalebnobre7-bit.github.io/dias-protection/admin, com o mesmo login.",
      "Links de proposta, credenciamento e avaliação copiados de lá já saem com o endereço publicado e abrem no celular do cliente.",
      "Equipe e Frota do site seguem o painel a cada atualização publicada.",
    ],
  },
  {
    id: "2026-12-01m",
    date: "2026-12-01",
    title: "Credenciamento mais protegido (LGPD)",
    items: [
      "Link da portaria: o documento da equipe aparece mascarado (CPF como ***.456.789-**) e a CNH não vai mais no link.",
      "No painel, currículo e documento do serviço fechado continuam com o documento e a CNH completos.",
    ],
  },
  {
    id: "2026-12-01l",
    date: "2026-12-01",
    title: "Links do cliente mais claros",
    items: [
      "Proposta, avaliação e credenciamento: enquanto carrega aparece um indicador, e se a internet do cliente cair aparece \"Não deu para carregar\" com botão Tentar de novo (antes dizia que o link estava inválido).",
      "Avaliação: o aviso \"dê uma nota ao serviço\" aparece logo embaixo das estrelas, e o campo em foco fica destacado.",
      "Proposta e avaliação em inglês: o celular do cliente reconhece o idioma (tradutor automático e leitor de tela).",
      "Aba PT/EN da proposta maior para tocar no celular.",
    ],
  },
  {
    id: "2026-12-01k",
    date: "2026-12-01",
    title: "Documentos mais caprichados",
    items: [
      "Impressão e PDF: blocos grandes não pulam mais inteiros para a próxima página deixando um buraco; título fica junto do conteúdo e linhas de tabela não se partem.",
      "Proposta em português: \"2 diárias\", \"3 horas\" no plural (antes ficava \"2 diária\").",
      "Relatório do cliente no celular: a rota aparece embaixo do serviço, sem a tabela estourar a tela.",
      "Abas de idioma e tipo de documento maiores para tocar no celular; assinaturas do risco não se separam no fim da página.",
    ],
  },
  {
    id: "2026-12-01j",
    date: "2026-12-01",
    title: "Site mais confortável no celular",
    items: [
      "Menu do celular fecha com Esc e marca a página em que a pessoa está.",
      "Rodapé: links maiores para tocar com o dedo, e o botão flutuante de pedido não cobre mais o fim da página; em inglês a cidade aparece como \"Brazil\".",
      "Pedido: os passos da trilha no topo ficaram mais fáceis de tocar no celular.",
      "Cartão digital: troca de idioma e link para o site mais fáceis de tocar.",
      "Segurança de patrimônio ganhou a imagem de prévia ao compartilhar o link no WhatsApp e no LinkedIn.",
      "Quem pede \"reduzir movimento\" no celular vê o site sem atrasos de animação.",
    ],
  },
  {
    id: "2026-12-01i",
    date: "2026-12-01",
    title: "Painel mais confortável no celular",
    items: [
      "Botões, abas, setas e campos maiores no celular (fáceis de tocar com o dedo); no computador seguem do mesmo tamanho.",
      "Menu lateral e janelas fecham com Esc; se a internet cair, aparece um aviso com botão Recarregar em vez da tela ficar vazia.",
      "Serviços, Propostas, Financeiro e Relatórios lembram o último filtro escolhido neste aparelho.",
      "Início e Financeiro: embaixo da receita e do lucro, quanto foi no mês anterior. Listas vazias mostram o próximo passo (registrar serviço, cadastrar veículo…).",
      "Proposta, currículo, risco e WhatsApp abrem direto no iPhone depois de salvar; datas de hoje seguem o horário de Brasília.",
      "Aba Inglês: a tradução da análise de risco fica guardada só na análise, sem ir junto no link do cliente.",
      "Login mostra Entrando… e avisa quando está sem internet.",
    ],
  },
  {
    id: "2026-12-01h",
    date: "2026-12-01",
    title: "Análise de risco completa",
    items: [
      "Proposta › aba Risco: pontos de apoio (hospital, delegacia, bombeiros) com endereço, distância e telefone; plano de comunicação e códigos da equipe; controle de versão com revisões, elaborado/aprovado por e distribuição.",
      "Documento de risco: tabela de pontos de apoio, comunicação e códigos, histórico de versões, versão vigente no cabeçalho e linhas de assinatura, em PT/EN.",
    ],
  },
  {
    id: "2026-12-01g",
    date: "2026-12-01",
    title: "Aviso de serviço sem custos",
    items: [
      "Início › Precisa de atenção: serviço agendado ou concluído, já iniciado, com valor e nenhum custo lançado (até 60 dias depois do fim), para a margem não ficar irreal.",
      "Serviço: abaixo dos valores, aviso de que nenhum custo foi lançado (em vermelho quando o serviço já está concluído).",
    ],
  },
  {
    id: "2026-12-01f",
    date: "2026-12-01",
    title: "Resumo das novidades",
    items: ["Novidades: botão Copiar p/ WhatsApp em cada dia monta a mensagem com tudo o que mudou, pronta para colar no grupo."],
  },
  {
    id: "2026-12-01e",
    date: "2026-12-01",
    title: "Análise de risco e documentos no celular",
    items: [
      "Proposta › aba Risco: ameaças com probabilidade × impacto (nível calculado), locais, rotas principal e alternativa, medidas e emergência. Vira um documento A4 confidencial com matriz de risco e equipe, em PT/EN. É interna: não vai no link do cliente.",
      "Documentos (proposta, link do cliente, currículo, relatório, risco): no celular a marca encolhe e a tabela de valores mostra quantidade e unitário embaixo da descrição, sem cortar o total.",
    ],
  },
  {
    id: "2026-12-01d",
    date: "2026-12-01",
    title: "Mapa de calor do site",
    items: ["Site público: Microsoft Clarity mostra onde os visitantes clicam e até onde rolam a página. Não roda no painel, na proposta, no credenciamento nem na avaliação."],
  },
  {
    id: "2026-12-01c",
    date: "2026-12-01",
    title: "Diária com as horas certas",
    items: ["Catálogo de itens, itens do serviço e pedidos do site: \"Diária de até Xh\" segue as horas da diária em Configurações (antes vinha 12h fixo), também em inglês."],
  },
  {
    id: "2026-12-01b",
    date: "2026-12-01",
    title: "Pendências, meta de margem, cronograma e relatório",
    items: [
      "Início: bloco Precisa de atenção com propostas vencidas, sem resposta ou não abertas, serviço sem equipe, credenciamento vencendo, pesquisa a enviar e contas a pagar.",
      "Meta de margem líquida em Configurações (padrão 19%): calculadora, proposta e serviço avisam quando ficam abaixo.",
      "Proposta: cronograma dia a dia (data, horário, atividade) e link de vídeo, no documento e no link do cliente, em PT/EN.",
      "Clientes › Relatório: documento A4 por período com serviços, dias, valores, equipe e notas da pesquisa, para renovação de contrato.",
    ],
  },
  {
    id: "2026-12-01",
    date: "2026-12-01",
    title: "Margem, clientes e novidades",
    items: [
      "Serviço: o bloco de valores mostra a margem (lucro ÷ valor cobrado).",
      "Financeiro › Por serviço: resultado por cliente; tocar num cliente filtra a lista de serviços.",
      "Clientes: campo próprio para as preferências de atendimento, que aparece no serviço e na proposta.",
      "Proposta: destaque da diária (até quantas horas) e de que hora extra é cobrada à parte, logo abaixo do total.",
      "Esta tela de Novidades, com aviso no menu quando algo muda.",
    ],
  },
  {
    id: "2026-11-30",
    date: "2026-11-30",
    title: "Pesquisa de satisfação",
    items: [
      "Link no serviço para o cliente avaliar pelo celular a nota do serviço e de cada profissional.",
      "A média dos clientes aparece em Agentes, Motoristas e na escolha da equipe da proposta.",
    ],
  },
  {
    id: "2026-11-24",
    date: "2026-11-24",
    title: "Propostas, equipe e financeiro",
    items: [
      "Proposta como link: o cliente abre no celular, troca PT/EN e aceita digitando o nome; o serviço é criado sozinho.",
      "Link de credenciamento da equipe para portaria de evento ou condomínio, com validade (LGPD).",
      "Horas extras pelos horários reais do serviço e vencimento dos custos, com lista A pagar.",
      "Pop-up de orçamento no site, que chega em Propostas › Solicitações do site.",
      "Calculadora manda o preço para a proposta; imposto pela faixa do Simples; fator multiplicador.",
      "Equipe com favorito, nota e lista negra; álbum de até 6 fotos por veículo na proposta.",
      "Financeiro com receita bruta, Caixa, DRE, visão por serviço/semestre/ano, rateio de custos fixos e adiantamentos.",
    ],
  },
  {
    id: "2026-11-09",
    date: "2026-11-09",
    title: "Primeiros pedidos",
    items: [
      "Cliente e Contratante, tela de Motoristas e proposta em inglês.",
      "Dias não contínuos na proposta e no serviço; custos fixos em todos os meses.",
    ],
  },
];

const SEEN_KEY = "dias-admin-changelog-seen";

// O que já foi visto fica no navegador; sem acesso ao armazenamento, nada aparece como novo
export function changelogUnseen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== CHANGELOG[0]?.id;
  } catch {
    return false;
  }
}

export function markChangelogSeen() {
  try {
    if (CHANGELOG[0]) localStorage.setItem(SEEN_KEY, CHANGELOG[0].id);
  } catch {
    // sem armazenamento: segue sem marcar
  }
}
