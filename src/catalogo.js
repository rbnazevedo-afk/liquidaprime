// Catálogo inicial da perfumaria: categorias e os primeiros perfumes, carregados uma vez.
// Preços de referência: The King of Parfums e The King of Decants (dezembro de 2026).
// Fotos: imagens de divulgação dos frascos, em public/catalogo/.
// Depois de carregado, tudo se edita no painel; este arquivo não é lido de novo.

export const CATEGORIES = [
  ['perfumes-arabes', 'Perfumes Árabes'],
  ['nicho', 'Importados de Nicho'],
  ['importados', 'Perfumes Importados'],
  ['decants', 'Decants'],
  ['body-splash-e-hidratantes', 'Body Splash e Hidratantes'],
];

// Famílias olfativas usadas nos filtros e na página de cada perfume.
export const FAMILIES = ['Amadeirado', 'Âmbar', 'Aquático', 'Aromático', 'Chipre', 'Cítrico', 'Especiado', 'Floral', 'Frutado', 'Gourmand'];

const ml = (label, price, old = null, stock = 10) => ({ label, price, old, stock });
const notes = (topo, coracao, fundo) => ({ topo, coracao, fundo });

// sold: posição inicial em "Mais vendidos" (referência: mais vendidos da King of Parfums). Some com as vendas reais.
export const PERFUMES = [
  // ---------- Árabes ----------
  {
    key: 'club-de-nuit-intense-man', cat: 'perfumes-arabes', name: 'Club de Nuit Intense Man Eau de Toilette', brand: 'Armaf', gender: 'Masculino',
    family: ['Amadeirado', 'Frutado'], sold: 90,
    notes: notes(['Limão', 'Abacaxi', 'Groselha preta', 'Maçã', 'Bergamota'], ['Bétula', 'Rosa', 'Jasmim'], ['Almíscar', 'Âmbar cinzento', 'Patchouli', 'Baunilha']),
    variants: [ml('105 ml', 29900)],
    description: 'Um dos árabes mais pedidos do Brasil. Abre com abacaxi e limão bem frescos e seca num fundo defumado de bétula e almíscar.\n\nBoa fixação e projeção para usar à noite ou em dias mais frios. Para quem gosta de perfumes marcantes, amadeirados e frutados.',
  },
  {
    key: 'asad', cat: 'perfumes-arabes', name: 'Asad Eau de Parfum', brand: 'Lattafa', gender: 'Masculino',
    family: ['Âmbar', 'Especiado'], sold: 88,
    notes: notes(['Pimenta preta', 'Abacaxi', 'Tabaco'], ['Patchouli', 'Café', 'Íris'], ['Baunilha', 'Âmbar', 'Benjoim', 'Madeiras secas', 'Ládano']),
    variants: [ml('100 ml', 24900, 28900)],
    description: 'Perfume âmbar especiado, quente e envolvente. A pimenta preta e o tabaco dão força na saída; baunilha e âmbar deixam o rastro doce e elegante.\n\nÓtimo para a noite e para o frio, com fixação alta.',
  },
  {
    key: 'liquid-brun', cat: 'perfumes-arabes', name: 'Liquid Brun Eau de Parfum', brand: 'French Avenue', gender: 'Masculino',
    family: ['Âmbar', 'Gourmand'], sold: 70,
    notes: notes(['Canela', 'Flor de laranjeira', 'Cardamomo', 'Bergamota'], ['Baunilha bourbon', 'Elemi'], ['Pralinê', 'Ambroxan', 'Almíscar', 'Madeira de guaiaco']),
    variants: [ml('100 ml', 39900, 45900)],
    description: 'Gourmand sofisticado: canela e cardamomo na saída, baunilha bourbon no coração e um fundo de pralinê com madeiras.\n\nDoce na medida certa, com cara de perfume caro. Ideal para sair à noite.',
  },
  {
    key: 'fakhar-black', cat: 'perfumes-arabes', name: 'Fakhar Black Eau de Parfum', brand: 'Lattafa', gender: 'Masculino',
    family: ['Aromático', 'Amadeirado'], sold: 60,
    notes: notes(['Maçã', 'Bergamota', 'Gengibre'], ['Lavanda', 'Sálvia', 'Zimbro', 'Gerânio'], ['Fava tonka', 'Madeira âmbar', 'Cedro', 'Vetiver']),
    variants: [ml('100 ml', 27900)],
    description: 'Aromático e versátil: maçã e gengibre na saída, lavanda e sálvia no coração e fundo amadeirado com fava tonka.\n\nVai bem no dia a dia, no trabalho e à noite. Uma escolha segura para quem está começando nos árabes.',
  },
  {
    key: 'yara', cat: 'perfumes-arabes', name: 'Yara Eau de Parfum', brand: 'Lattafa', gender: 'Feminino',
    family: ['Gourmand', 'Frutado', 'Floral'], sold: 85,
    notes: notes(['Orquídea', 'Heliotrópio', 'Tangerina'], ['Acorde gourmand', 'Frutas tropicais'], ['Baunilha', 'Almíscar', 'Sândalo']),
    variants: [ml('100 ml', 24900, 27900)],
    description: 'O árabe feminino queridinho: cremoso, doce e frutado, com orquídea, frutas tropicais e baunilha.\n\nDelicado e confortável, fica lindo no dia a dia e em encontros.',
  },
  {
    key: 'hawas-black', cat: 'perfumes-arabes', name: 'Hawas Black Eau de Parfum', brand: 'Rasasi', gender: 'Masculino',
    family: ['Frutado', 'Amadeirado'], sold: 75,
    notes: notes(['Abacaxi', 'Bergamota', 'Toranja'], ['Cedro', 'Patchouli', 'Jasmim'], ['Musgo de carvalho', 'Notas amadeiradas', 'Âmbar']),
    variants: [ml('100 ml', 32900, 34900)],
    description: 'Versão mais escura e intensa da linha Hawas: abacaxi e cítricos na saída e um fundo amadeirado com musgo e âmbar.\n\nMarcante e moderno, para quem quer ser notado.',
  },
  // ---------- Nicho ----------
  {
    key: 'aventus', cat: 'nicho', name: 'Aventus Eau de Parfum', brand: 'Creed', gender: 'Masculino',
    family: ['Frutado', 'Chipre'], sold: 50,
    notes: notes(['Abacaxi', 'Bergamota', 'Groselha preta', 'Maçã'], ['Bétula', 'Patchouli', 'Jasmim', 'Rosa'], ['Almíscar', 'Musgo de carvalho', 'Âmbar cinzento', 'Baunilha']),
    variants: [ml('100 ml', 329900), ml('100 ml (sem caixa e sem tampa)', 199900, 279900, 2)],
    description: 'O ícone da perfumaria de nicho. Abacaxi suculento com um toque defumado de bétula, sobre um fundo de musgo e almíscar.\n\nElegante e confiante, combina com qualquer ocasião. A versão sem caixa e sem tampa é o mesmo perfume, original, por um preço menor.',
  },
  {
    key: 'layton', cat: 'nicho', name: 'Layton Eau de Parfum', brand: 'Parfums de Marly', gender: 'Unissex',
    family: ['Floral', 'Especiado', 'Amadeirado'], sold: 45,
    notes: notes(['Maçã', 'Lavanda', 'Tangerina', 'Bergamota'], ['Gerânio', 'Violeta', 'Jasmim'], ['Baunilha', 'Cardamomo', 'Sândalo', 'Pimenta', 'Patchouli', 'Madeira de guaiaco']),
    variants: [ml('125 ml', 299900), ml('200 ml', 382300, 402400, 2)],
    description: 'Clássico moderno da Parfums de Marly: maçã e lavanda na saída, flores no coração e um fundo especiado de baunilha e cardamomo.\n\nVersátil e sofisticado, funciona do escritório à noite.',
  },
  {
    key: 'instant-crush', cat: 'nicho', name: 'Instant Crush Eau de Parfum', brand: 'Mancera', gender: 'Unissex',
    family: ['Âmbar', 'Floral'], sold: 30,
    notes: notes(['Açafrão', 'Gengibre', 'Tangerina', 'Bergamota'], ['Madeira âmbar', 'Rosa', 'Jasmim'], ['Baunilha', 'Almíscar branco', 'Sândalo']),
    variants: [ml('120 ml', 109900, 119900)],
    description: 'Âmbar floral luminoso e viciante, com açafrão, rosa e uma baunilha cremosa.\n\nCompartilhável, com ótima fixação. Para quem quer um perfume de nicho que chama atenção sem pesar.',
  },
  {
    key: 'hacivat', cat: 'nicho', name: 'Hacivat Extrait de Parfum', brand: 'Nishane', gender: 'Unissex',
    family: ['Chipre', 'Frutado'], sold: 35,
    notes: notes(['Abacaxi', 'Toranja', 'Bergamota'], ['Cedro', 'Patchouli', 'Jasmim'], ['Musgo de carvalho', 'Notas amadeiradas']),
    variants: [ml('50 ml', 159900, 169900), ml('100 ml', 179900)],
    description: 'Chipre frutado da casa turca Nishane: abacaxi e toranja muito frescos sobre musgo de carvalho e madeiras.\n\nConcentração extrait, com fixação e projeção altas. Para usar de dia ou de noite.',
  },
  // ---------- Importados ----------
  {
    key: 'la-vie-est-belle', cat: 'importados', name: 'La Vie Est Belle Eau de Parfum', brand: 'Lancôme', gender: 'Feminino',
    family: ['Gourmand', 'Floral'], sold: 80,
    notes: notes(['Groselha preta', 'Pera'], ['Íris', 'Jasmim', 'Flor de laranjeira'], ['Pralinê', 'Baunilha', 'Patchouli', 'Fava tonka']),
    variants: [ml('30 ml', 40900, 54900), ml('50 ml', 65500, 68900), ml('100 ml', 79900, 89900)],
    description: 'Um dos femininos mais amados do mundo: íris, pralinê e baunilha num doce elegante e marcante.\n\nFixação longa e rastro inconfundível. Presente certeiro.',
  },
  {
    key: 'good-girl', cat: 'importados', name: 'Good Girl Eau de Parfum', brand: 'Carolina Herrera', gender: 'Feminino',
    family: ['Floral', 'Gourmand'], sold: 78,
    notes: notes(['Amêndoa', 'Café', 'Bergamota', 'Limão'], ['Tuberosa', 'Jasmim sambac', 'Flor de laranjeira', 'Rosa búlgara'], ['Fava tonka', 'Cacau', 'Baunilha', 'Pralinê', 'Sândalo']),
    variants: [ml('30 ml', 39900, 49900), ml('50 ml', 54900, 59900), ml('80 ml', 72900, 89900)],
    description: 'O famoso frasco em forma de salto. Tuberosa e jasmim com café, cacau e fava tonka: sensual e sofisticado.\n\nPerfeito para a noite e ocasiões especiais.',
  },
  {
    key: 'invictus-parfum', cat: 'importados', name: 'Invictus Parfum', brand: 'Paco Rabanne', gender: 'Masculino',
    family: ['Aromático', 'Aquático'], sold: 65,
    notes: notes(['Notas marinhas', 'Lavanda', 'Pimenta rosa'], ['Folha de violeta', 'Murta'], ['Cashmeran', 'Almíscar', 'Sândalo']),
    variants: [ml('50 ml', 59900, 63400), ml('100 ml', 64900, 89900), ml('200 ml', 79900, 105700)],
    description: 'A versão parfum do Invictus: fresca, aromática e mais intensa, com lavanda, notas marinhas e um fundo macio de sândalo.\n\nVersátil, vai bem do dia a dia à noite.',
  },
  {
    key: 'versace-pour-homme', cat: 'importados', name: 'Versace Pour Homme Eau de Toilette', brand: 'Versace', gender: 'Masculino',
    family: ['Aromático', 'Cítrico'], sold: 55,
    notes: notes(['Limão siciliano', 'Néroli', 'Bergamota', 'Rosa'], ['Jacinto', 'Cedro', 'Sálvia', 'Gerânio'], ['Fava tonka', 'Almíscar', 'Âmbar']),
    variants: [ml('50 ml', 34900, 36700), ml('100 ml', 59900), ml('200 ml', 74900)],
    description: 'Cítrico aromático clássico e limpo, com limão siciliano, néroli e um fundo suave de fava tonka.\n\nIdeal para o calor, o trabalho e o dia a dia.',
  },
  {
    key: 'nautica-voyage', cat: 'importados', name: 'Nautica Voyage Eau de Toilette', brand: 'Nautica', gender: 'Masculino',
    family: ['Aquático'], sold: 68,
    notes: notes(['Maçã verde', 'Folhas verdes'], ['Lótus', 'Mimosa'], ['Almíscar', 'Cedro', 'Musgo de carvalho', 'Âmbar']),
    variants: [ml('100 ml', 13900, 19900), ml('200 ml', 22400, 26300)],
    description: 'Fresco, aquático e leve, com maçã verde e lótus. Um clássico de ótimo custo-benefício.\n\nPerfeito para o verão, academia e uso diário.',
  },
  {
    key: 'cool-water', cat: 'importados', name: 'Cool Water Eau de Toilette', brand: 'Davidoff', gender: 'Masculino',
    family: ['Aromático', 'Aquático'], sold: 87,
    notes: notes(['Hortelã', 'Lavanda', 'Notas marinhas', 'Coentro'], ['Sândalo', 'Gerânio', 'Jasmim', 'Néroli'], ['Almíscar', 'Cedro', 'Âmbar', 'Musgo de carvalho', 'Tabaco']),
    variants: [ml('125 ml', 17900, 23900), ml('200 ml', 32900)],
    description: 'O aquático que virou lenda: hortelã, lavanda e notas marinhas, frescor do começo ao fim.\n\nÓtimo para o calor e o dia a dia.',
  },
  {
    key: 'light-blue-pour-homme', cat: 'importados', name: 'Light Blue Pour Homme Eau de Toilette', brand: 'Dolce&Gabbana', gender: 'Masculino',
    family: ['Aromático', 'Cítrico'], sold: 95,
    notes: notes(['Limão'], ['Alecrim'], ['Patchouli']),
    variants: [ml('50 ml', 29900, 49900), ml('100 ml', 49900), ml('200 ml', 64900)],
    description: 'Cítrico mediterrâneo, leve e luminoso, com limão e alecrim sobre um fundo de patchouli.\n\nO perfume do verão: limpo, fresco e fácil de usar.',
  },
  // ---------- Corpo ----------
  {
    key: 'eclaire-body-mist', cat: 'body-splash-e-hidratantes', name: 'Body Mist Eclaire', brand: 'Lattafa', gender: 'Feminino',
    family: ['Floral', 'Frutado'], sold: 20,
    notes: notes(['Frutas', 'Lírio', 'Romã', 'Aldeídos'], ['Buquê floral'], []),
    variants: [ml('250 ml', 7900, null, 8)],
    description: 'Bruma corporal da Lattafa, delicada e refrescante, com frutas, lírio e romã.\n\nPara perfumar o corpo e o cabelo ao longo do dia, sem pesar.',
  },
  {
    key: 'haya-body-mist', cat: 'body-splash-e-hidratantes', name: 'Body Mist Haya', brand: 'Lattafa', gender: 'Feminino',
    family: ['Frutado', 'Floral'], sold: 18,
    notes: null,
    variants: [ml('250 ml', 7900, null, 8)],
    description: 'Bruma corporal frutada e floral da Lattafa, alegre e fácil de usar.\n\nBorrife no corpo e no cabelo depois do banho e reaplique quando quiser.',
  },
  {
    key: 'alien-locao-corporal', cat: 'body-splash-e-hidratantes', name: 'Alien Loção Hidratante Corporal', brand: 'Mugler', gender: 'Feminino',
    family: ['Floral', 'Amadeirado'], sold: 16,
    notes: notes(['Jasmim sambac'], ['Madeira de cashmere'], ['Âmbar branco']),
    variants: [ml('200 ml', 39200, 41300, 4)],
    description: 'Loção corporal perfumada com o cheiro do Alien: jasmim, madeiras e âmbar branco.\n\nHidrata a pele e prolonga o perfume. Use sozinha ou antes do Alien para fixar mais.',
  },
];

// Decants: o mesmo perfume original, transferido para frascos pequenos com borrifador.
const decant = (key, sizes, sold) => ({ decantOf: key, sold, variants: sizes.map(([l, p]) => ml(l, p, null, 10)) });
export const DECANTS = [
  decant('club-de-nuit-intense-man', [['2 ml', 1590], ['5 ml', 3490], ['8 ml', 5990]], 40),
  decant('asad', [['1 ml', 1590], ['2 ml', 2590], ['5 ml', 7490], ['8 ml', 9990]], 42),
  decant('aventus', [['1 ml', 4505], ['2 ml', 9440], ['5 ml', 23090], ['8 ml', 34640]], 38),
  decant('layton', [['1 ml', 4190], ['2 ml', 7340], ['5 ml', 14690], ['8 ml', 23090]], 25),
  decant('hacivat', [['1 ml', 3490], ['2 ml', 5990], ['5 ml', 14490], ['8 ml', 23990]], 22),
  decant('instant-crush', [['1 ml', 3140], ['2 ml', 4715], ['5 ml', 9440], ['8 ml', 13640]], 15),
  decant('good-girl', [['2 ml', 2405], ['5 ml', 4295], ['8 ml', 6815]], 28),
];
export const DECANT_TEXT = 'Decant é uma porção do perfume original, tirada do frasco da marca e colocada num frasquinho com borrifador. Serve para conhecer o perfume antes de comprar o frasco inteiro ou para levar na bolsa.';
