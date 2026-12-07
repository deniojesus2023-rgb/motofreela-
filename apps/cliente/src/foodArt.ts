import type { ImageSourcePropType } from 'react-native';
import tudo from '../assets/images/cat-tudo.png';
import marmita from '../assets/images/cat-marmita.png';
import doces from '../assets/images/cat-doces.png';
import acai from '../assets/images/cat-acai.png';
import lanches from '../assets/images/cat-lanches.png';
import pizza from '../assets/images/cat-pizza.png';

/** Ilustração de "Tudo" na fila de categorias do Food. */
export const allCategoriesArt: ImageSourcePropType = tudo;

/**
 * Ilustração de cada categoria, achada pelo nome que a loja usa ("Pizzaria", "Hamburgueria"…).
 * A ordem da lista é a ordem em que as categorias aparecem na tela.
 */
const ART: { label: string; words: string[]; img: ImageSourcePropType }[] = [
  {
    label: 'Marmita',
    words: ['marmit', 'prato feito', 'refeic', 'almoco', 'executivo', 'caseira', 'self'],
    img: marmita,
  },
  {
    label: 'Doces',
    words: ['doce', 'brigadeir', 'confeit', 'sobremesa', 'bolo', 'chocolat'],
    img: doces,
  },
  { label: 'Açaí', words: ['acai', 'sorvet'], img: acai },
  {
    label: 'Lanches',
    words: ['lanche', 'burger', 'hamburg', 'sanduich', 'hot dog', 'cachorro'],
    img: lanches,
  },
  { label: 'Pizza', words: ['pizza'], img: pizza },
];

/** As categorias fixas, sempre visíveis na fila (mesmo sem loja daquele tipo). */
export const FIXED_CATEGORIES = ART.map((a) => a.label);

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const match = (category: string) => {
  const c = norm(category);
  return ART.findIndex((a) => a.words.some((w) => c.includes(w)));
};

/** Ilustração da categoria, ou `null` quando não há uma (a tela usa a foto da loja). */
export const categoryArt = (category: string): ImageSourcePropType | null => {
  const i = match(category);
  return i >= 0 ? ART[i]!.img : null;
};

/**
 * Fila de categorias: as 6 fixas primeiro e, depois, as categorias das lojas que não se
 * encaixam em nenhuma delas.
 */
export const categoryRow = (storeCategories: string[]) => [
  ...FIXED_CATEGORIES,
  ...[...new Set(storeCategories)].filter((c) => match(c) < 0),
];

/** A loja entra na categoria escolhida? As fixas juntam nomes parecidos ("Pizzaria" → Pizza). */
export const inCategory = (storeCategory: string, chosen: string) => {
  const i = FIXED_CATEGORIES.indexOf(chosen);
  return i >= 0 ? match(storeCategory) === i : storeCategory === chosen;
};
