// Termos de Uso e Política de Privacidade da MotoFreela: um só texto para todos os apps.
// Revisão jurídica recomendada antes da abertura ao público.
// Ao mudar o conteúdo, suba LEGAL_VERSION (e o TERMS_VERSION do cadastro, em @motofreela/db).

/** Quem responde pela MotoFreela (controlador dos dados, art. 5º, VI, LGPD; Decreto 7.962/2013). */
export const LEGAL_OWNER = {
  /** Nome completo do titular. Quando houver CNPJ, trocar por razão social + CNPJ. */
  name: 'Dênio Jesus Rodrigues de Souza',
  brand: 'MotoFreela',
  document: 'CPF 142.945.896-80',
  address: 'Rua Jesus Marino Vieira da Silva, 300, Vale Verde, Mateus Leme/MG',
  email: 'motofreela.oficial@gmail.com',
  dpoEmail: 'motofreela.oficial@gmail.com',
  forum: 'Mateus Leme/MG',
};

export const LEGAL_VERSION = '2026-12';
export const LEGAL_UPDATED = '10 de dezembro de 2026';

export type LegalSlug = 'termos' | 'privacidade' | 'termos-entregador' | 'termos-loja';

export interface LegalSection {
  title: string;
  paragraphs: string[];
}
export interface LegalDoc {
  slug: LegalSlug;
  title: string;
  /** Rótulo curto para listas e links. */
  short: string;
  intro: string;
  sections: LegalSection[];
}

const owner = () =>
  `${LEGAL_OWNER.brand}${LEGAL_OWNER.name ? `, de ${LEGAL_OWNER.name}` : ''}, inscrita no ${LEGAL_OWNER.document}, com endereço na ${LEGAL_OWNER.address}`;

const contato = () => `Fale com a gente pelo suporte do app ou pelo e-mail ${LEGAL_OWNER.email}.`;

const TERMOS: LegalDoc = {
  slug: 'termos',
  title: 'Termos de Uso',
  short: 'Termos de Uso',
  intro: `Estes Termos regulam o uso da plataforma MotoFreela (apps, sites e painéis), mantida por ${owner()}. Ao criar a conta ou usar a plataforma, você concorda com estes Termos e com a Política de Privacidade.`,
  sections: [
    {
      title: '1. O que é a MotoFreela',
      paragraphs: [
        'A MotoFreela é uma plataforma de tecnologia que conecta quem precisa enviar, buscar ou receber algo (clientes e empresas) a entregadores autônomos e a lojas parceiras do MotoFreela Food.',
        'A MotoFreela não é transportadora, não é restaurante e não emprega os entregadores. Os entregadores são profissionais independentes que escolhem livremente quando ficar online e quais corridas aceitar. As lojas são responsáveis pelos produtos que vendem.',
      ],
    },
    {
      title: '2. Conta e cadastro',
      paragraphs: [
        'Para usar a plataforma você precisa ter 18 anos ou mais, informar dados verdadeiros e manter seu celular atualizado. O acesso é feito por código enviado ao seu celular; não compartilhe esse código com ninguém.',
        'A conta é pessoal. Você responde pelo que for feito nela. Se perceber uso indevido, avise o suporte imediatamente.',
        'Podemos recusar, suspender ou encerrar contas com dados falsos, fraude, uso abusivo, violação destes Termos ou da lei.',
      ],
    },
    {
      title: '3. Pedidos de entrega',
      paragraphs: [
        'Ao pedir uma entrega, você informa coleta, destino, tipo e tamanho do item. O preço é calculado pela plataforma antes da confirmação e considera distância, tamanho, horário e taxas exibidas na tela.',
        'Você declara que o item é lícito, está bem embalado e cabe no baú de uma moto. É proibido enviar: drogas ilícitas, armas, munição, explosivos, inflamáveis, animais, dinheiro em espécie acima de valor simbólico, documentos furtados ou qualquer item proibido por lei. O entregador pode recusar itens suspeitos ou inadequados.',
        'O código de segurança da entrega deve ser informado somente a quem recebe. Ao informar o código, a entrega é considerada concluída.',
        'Se nenhum entregador aceitar, o pedido pode ser encerrado sem custo, e você pode tentar de novo ou oferecer um bônus.',
      ],
    },
    {
      title: '4. MotoFreela Food',
      paragraphs: [
        'Os produtos, preços, fotos, disponibilidade, qualidade, embalagem e informações nutricionais ou de alergênicos são de responsabilidade da loja. Em caso de dúvida sobre ingredientes, fale com a loja pelo chat antes de pedir.',
        'A loja pode aceitar ou recusar o pedido. Pedidos recusados ou não aceitos no prazo são cancelados sem custo para você.',
        'Depois que a loja começa o preparo, o cancelamento pode não ser possível ou pode ser analisado pelo suporte.',
      ],
    },
    {
      title: '5. Pagamentos',
      paragraphs: [
        'Os meios de pagamento disponíveis aparecem no app (por exemplo, Pix, cartão, dinheiro na entrega ou faturamento para empresas). Pagamentos online são processados por parceiros de pagamento.',
        'No pagamento em dinheiro, o valor é pago diretamente ao entregador ou à loja, conforme o pedido.',
        'Reembolsos, quando cabíveis, são feitos pelo mesmo meio de pagamento, em até 30 dias após a aprovação pelo suporte.',
      ],
    },
    {
      title: '6. Cancelamentos e problemas',
      paragraphs: [
        'Você pode cancelar pelo app até o entregador coletar o item. Depois da coleta, o cancelamento é feito pelo suporte. Se no futuro houver taxa de cancelamento (por exemplo, pelo deslocamento já feito pelo entregador), ela será mostrada antes de você confirmar.',
        'Itens danificados, extraviados ou entregas não realizadas devem ser comunicados pelo suporte do app em até 7 dias. Vamos analisar o caso com as informações do pedido (etapas, localização, foto de entrega) e responder com transparência.',
        'Nossa responsabilidade por item extraviado ou danificado durante a entrega fica limitada ao valor declarado ou, na falta dele, ao valor do frete, salvo quando a lei determinar o contrário. Nada nestes Termos afasta seus direitos previstos no Código de Defesa do Consumidor.',
      ],
    },
    {
      title: '7. Empresas',
      paragraphs: [
        'Empresas podem cadastrar equipe, limites mensais e pedir aprovação de entregas acima do limite. O administrador da empresa responde pelas pessoas que convida e pelos pedidos feitos em nome da empresa.',
        'Entregas faturadas são cobradas conforme a fatura exibida no painel da empresa.',
      ],
    },
    {
      title: '8. Avaliações, chat e conduta',
      paragraphs: [
        'Avaliações e mensagens devem ser respeitosas e verdadeiras. É proibido ofender, ameaçar, discriminar, assediar ou combinar pagamentos e corridas por fora da plataforma para fugir das regras de segurança.',
        'Podemos remover conteúdo que viole estes Termos e suspender contas envolvidas.',
      ],
    },
    {
      title: '9. Pontos, cupons e indicações',
      paragraphs: [
        'Pontos, cupons, prêmios, campanhas e indicações seguem as regras mostradas no app no momento do uso, incluindo validade e limites. Não têm valor em dinheiro e não podem ser vendidos ou transferidos.',
        'Uso de contas falsas, autoindicação, manipulação de pedidos ou qualquer fraude cancela os benefícios obtidos e pode encerrar a conta.',
      ],
    },
    {
      title: '10. Disponibilidade e mudanças',
      paragraphs: [
        'Trabalhamos para a plataforma funcionar sempre, mas podem ocorrer falhas, manutenções e indisponibilidades de internet, GPS, operadoras ou parceiros.',
        'Podemos atualizar estes Termos. Mudanças importantes serão avisadas no app; se você continuar usando depois do aviso, as novas regras passam a valer.',
      ],
    },
    {
      title: '11. Contato e foro',
      paragraphs: [
        contato(),
        `Estes Termos seguem as leis brasileiras. Fica eleito o foro de ${LEGAL_OWNER.forum}, sem prejuízo do direito do consumidor de propor ação no foro do seu domicílio.`,
      ],
    },
  ],
};

const PRIVACIDADE: LegalDoc = {
  slug: 'privacidade',
  title: 'Política de Privacidade',
  short: 'Política de Privacidade',
  intro: `Esta Política explica quais dados pessoais a MotoFreela trata, para quê, com quem compartilha, por quanto tempo guarda e como você exerce seus direitos, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018). A controladora dos dados é ${owner()}.`,
  sections: [
    {
      title: '1. Dados que coletamos',
      paragraphs: [
        'Cadastro: nome, celular, e-mail, CPF (guardado criptografado; mostramos apenas parte dele), foto de perfil opcional e tipo de conta.',
        'Pedidos: endereços de coleta e entrega, nome e telefone de quem recebe, itens, valores, forma de pagamento, mensagens do chat, avaliações e foto de comprovante de entrega.',
        'Entregadores: além do cadastro, documentos (CNH e outros enviados), dados da moto, chave Pix, ganhos e saques, e localização do celular enquanto estiver online ou em entrega.',
        'Lojas e empresas: dados do estabelecimento, CNPJ, equipe, cardápio e pedidos.',
        'Uso do app: aparelho, sistema, avisos ativados (push), registros de acesso e de segurança (como data, hora e IP, guardados por no mínimo 6 meses, conforme o Marco Civil da Internet).',
      ],
    },
    {
      title: '2. Para que usamos',
      paragraphs: [
        'Executar o serviço que você pediu: criar a conta, calcular preço, chamar entregador, mostrar o pedido em tempo real, permitir o chat e concluir a entrega (base legal: execução de contrato).',
        'Segurança e prevenção a fraudes: confirmar identidade, verificar documentos de entregadores, código de segurança da entrega, bloqueio de abusos (base legal: legítimo interesse e proteção do crédito).',
        'Pagamentos, notas e obrigações legais e fiscais (base legal: cumprimento de obrigação legal).',
        'Avisos sobre seus pedidos e sua conta. Promoções e novidades só conforme suas preferências de aviso, que você pode mudar a qualquer momento no app (base legal: consentimento ou legítimo interesse).',
        'Melhorar o serviço com estatísticas, sempre que possível sem identificar você.',
      ],
    },
    {
      title: '3. Localização',
      paragraphs: [
        'Do cliente: usamos os endereços que você informa e, se você permitir, a localização do celular para sugerir o endereço.',
        'Do entregador: a localização é usada enquanto ele está online ou em entrega, para oferecer corridas próximas e mostrar o trajeto ao cliente. Fora disso, não acompanhamos o entregador.',
      ],
    },
    {
      title: '4. Com quem compartilhamos',
      paragraphs: [
        'Entre as partes do pedido, só o necessário: o entregador vê o primeiro nome do cliente, os endereços e o telefone de quem recebe; o cliente vê nome, foto, moto e localização do entregador durante a entrega; a loja vê o nome e o endereço de entrega do pedido feito nela.',
        'Fornecedores que nos ajudam a operar, sob contrato e só para essa finalidade: hospedagem e banco de dados (Supabase), mapas e endereços (Google Maps), envio de SMS (Twilio), mensagens (WhatsApp/Meta), avisos no celular (Expo, Apple e Google) e parceiros de pagamento. Alguns desses serviços guardam dados fora do Brasil, com garantias de proteção previstas na LGPD.',
        'Autoridades, quando a lei ou uma ordem judicial exigir.',
        'Não vendemos seus dados.',
      ],
    },
    {
      title: '5. Por quanto tempo guardamos',
      paragraphs: [
        'Enquanto a conta estiver ativa e pelo tempo necessário para cumprir obrigações legais.',
        'Avisos do app: até 180 dias. Localização registrada nas etapas da entrega: até 90 dias. Telefone de quem recebe: até 180 dias após o pedido terminar. Última posição de entregador parado: até 30 dias.',
        'Pedidos, pagamentos e documentos fiscais: pelo prazo legal (em geral, 5 anos). Registros de acesso: no mínimo 6 meses.',
        'Depois desses prazos, os dados são apagados ou anonimizados.',
      ],
    },
    {
      title: '6. Seus direitos',
      paragraphs: [
        'Você pode, a qualquer momento: confirmar se tratamos seus dados, acessar e receber uma cópia deles, corrigir dados errados, pedir anonimização ou exclusão do que for desnecessário, pedir a portabilidade, saber com quem compartilhamos, revogar consentimentos e se opor a tratamentos.',
        'Excluir a conta: no app, em Perfil → Excluir conta. Seu nome, celular, CPF, e-mail, foto, endereços salvos e avisos são apagados. Ficam apenas os registros de pedidos e pagamentos exigidos por lei, sem identificar você.',
        `Para os demais pedidos, use o suporte do app ou escreva para ${LEGAL_OWNER.dpoEmail}. Respondemos em até 15 dias. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).`,
      ],
    },
    {
      title: '7. Segurança',
      paragraphs: [
        'Usamos conexão criptografada, CPF e chave Pix criptografados no banco, regras de acesso que limitam cada pessoa aos próprios dados, código de segurança nas entregas e registro das ações da equipe administrativa.',
        'Nenhum sistema é 100% seguro. Se houver incidente que possa causar risco ou dano relevante a você, avisaremos você e a ANPD, conforme a lei.',
      ],
    },
    {
      title: '8. Crianças e adolescentes',
      paragraphs: [
        'A plataforma é destinada a maiores de 18 anos. Não coletamos intencionalmente dados de menores. Se identificarmos uma conta de menor, ela será encerrada.',
      ],
    },
    {
      title: '9. Encarregado de dados (DPO)',
      paragraphs: [
        `Encarregado pelo tratamento de dados pessoais: ${LEGAL_OWNER.name || LEGAL_OWNER.brand}, e-mail ${LEGAL_OWNER.dpoEmail}.`,
      ],
    },
    {
      title: '10. Mudanças nesta Política',
      paragraphs: [
        'Podemos atualizar esta Política. A versão em vigor fica sempre disponível no app, com a data da última atualização. Mudanças importantes serão avisadas no app.',
      ],
    },
  ],
};

const TERMOS_ENTREGADOR: LegalDoc = {
  slug: 'termos-entregador',
  title: 'Termos de Uso do Entregador',
  short: 'Termos do Entregador',
  intro: `Estes Termos valem para quem usa a MotoFreela como entregador parceiro e complementam os Termos de Uso gerais e a Política de Privacidade. A plataforma é mantida por ${owner()}.`,
  sections: [
    {
      title: '1. Você é autônomo',
      paragraphs: [
        'O entregador é um profissional independente. Não há vínculo de emprego, subordinação, horário, exclusividade ou metas obrigatórias. Você decide quando ficar online, quais corridas aceitar e pode usar outras plataformas.',
        'Campanhas, bônus e prêmios são opcionais e seguem as regras mostradas no app.',
      ],
    },
    {
      title: '2. Requisitos',
      paragraphs: [
        'Ter 18 anos ou mais, CNH válida com categoria A, moto em condições de uso e regularizada, celular com internet e GPS, e enviar os documentos pedidos no cadastro. A aprovação depende da análise dos documentos.',
        'Mantenha documentos e dados da moto atualizados. Documentos vencidos ou falsos levam à suspensão.',
      ],
    },
    {
      title: '3. Conduta nas entregas',
      paragraphs: [
        'Respeite as leis de trânsito, use capacete e equipamentos de segurança. Trate clientes, lojas e destinatários com respeito.',
        'Siga as etapas no app: a caminho, coletado, em trânsito e entregue. Só conclua com o código de segurança informado por quem recebe e, quando pedido, com a foto de comprovante.',
        'É proibido abrir volumes, trocar itens, cobrar valores fora do app, combinar corridas por fora, usar GPS falso, compartilhar a conta ou aceitar corridas para outra pessoa fazer.',
        'Você é responsável pelo item desde a coleta até a entrega e responde por danos causados por dolo ou culpa.',
      ],
    },
    {
      title: '4. Ganhos e saques',
      paragraphs: [
        'O valor de cada corrida aparece antes de você aceitar. Os ganhos entram na sua carteira no app após a entrega concluída.',
        'Saques são feitos por Pix para chave em seu nome, respeitando o valor mínimo e as taxas exibidos no app. Corridas pagas em dinheiro são recebidas diretamente por você.',
        'Você é responsável pelos seus tributos e contribuições como autônomo (por exemplo, como MEI).',
        'Valores obtidos por fraude ou erro podem ser estornados da carteira.',
      ],
    },
    {
      title: '5. Localização e dados',
      paragraphs: [
        'Enquanto você está online ou em entrega, o app usa a localização do seu celular para oferecer corridas e mostrar o trajeto ao cliente. Ao ficar offline, o acompanhamento para.',
        'Seus documentos são usados para verificação e segurança e ficam guardados pelo prazo legal. Mais detalhes na Política de Privacidade.',
      ],
    },
    {
      title: '6. Avaliações, suspensão e encerramento',
      paragraphs: [
        'Clientes podem avaliar as entregas. Avaliações muito baixas, reclamações graves, fraude ou violação destes Termos podem levar a advertência, suspensão ou encerramento da conta, com possibilidade de contestar pelo suporte.',
        'Você pode encerrar sua conta a qualquer momento em Perfil → Excluir conta, depois de concluir as entregas em andamento.',
      ],
    },
    {
      title: '7. Contato e foro',
      paragraphs: [
        contato(),
        `Estes Termos seguem as leis brasileiras. Fica eleito o foro de ${LEGAL_OWNER.forum}.`,
      ],
    },
  ],
};

const TERMOS_LOJA: LegalDoc = {
  slug: 'termos-loja',
  title: 'Termos de Uso para Lojas',
  short: 'Termos para Lojas',
  intro: `Estes Termos valem para restaurantes e lojas que vendem pelo MotoFreela Food e complementam os Termos de Uso gerais e a Política de Privacidade. A plataforma é mantida por ${owner()}.`,
  sections: [
    {
      title: '1. Responsabilidades da loja',
      paragraphs: [
        'A loja é a fornecedora dos produtos e responde por qualidade, higiene, preço, disponibilidade, embalagem, informações do cardápio (incluindo alergênicos) e emissão de nota fiscal ao cliente.',
        'Mantenha o cardápio, horários e status (aberta/fechada) atualizados e aceite ou recuse os pedidos no prazo mostrado no painel.',
      ],
    },
    {
      title: '2. Entrega',
      paragraphs: [
        'A entrega pode ser feita por entregadores autônomos da plataforma ou pela própria loja, quando essa opção estiver ativa. Entregue o pedido ao entregador lacrado e conferido.',
      ],
    },
    {
      title: '3. Valores e repasses',
      paragraphs: [
        'Comissões, taxas e prazos de repasse são os combinados no cadastro da loja e exibidos no painel. A MotoFreela pode reter valores ligados a cancelamentos, estornos ou fraudes comprovadas.',
      ],
    },
    {
      title: '4. Dados dos clientes',
      paragraphs: [
        'A loja recebe nome e endereço de entrega apenas para preparar e entregar o pedido. É proibido usar esses dados para outras finalidades, guardar além do necessário ou compartilhar com terceiros. A loja deve seguir a LGPD e avisar a MotoFreela de qualquer incidente com esses dados.',
      ],
    },
    {
      title: '5. Equipe e acesso',
      paragraphs: [
        'O dono da loja responde pelas pessoas que convida para o painel. Remova o acesso de quem sair da equipe.',
      ],
    },
    {
      title: '6. Suspensão e contato',
      paragraphs: [
        'Reclamações recorrentes, fraude ou violação destes Termos podem levar à pausa ou ao encerramento da loja na plataforma.',
        contato(),
        `Fica eleito o foro de ${LEGAL_OWNER.forum}.`,
      ],
    },
  ],
};

export const LEGAL_DOCS: Record<LegalSlug, LegalDoc> = {
  termos: TERMOS,
  privacidade: PRIVACIDADE,
  'termos-entregador': TERMOS_ENTREGADOR,
  'termos-loja': TERMOS_LOJA,
};

export function isLegalSlug(v: unknown): v is LegalSlug {
  return typeof v === 'string' && v in LEGAL_DOCS;
}
