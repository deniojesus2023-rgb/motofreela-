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
const ART: { words: string[]; img: ImageSourcePropType }[] = [
  {
    words: ['marmit', 'prato feito', 'refeic', 'almoco', 'executivo', 'caseira', 'self'],
    img: marmita,
  },
  { words: ['doce', 'brigadeir', 'confeit', 'sobremesa', 'bolo', 'chocolat'], img: doces },
  { words: ['acai', 'sorvet'], img: acai },
  { words: ['lanche', 'burger', 'hamburg', 'sanduich', 'hot dog', 'cachorro'], img: lanches },
  { words: ['pizza'], img: pizza },
];

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const match = (category: string) => {
  const c = norm(category);
  return ART.findIndex((a) => a.words.some((w) => c.includes(w)));
};

/** Ilustração da categoria, ou `null` quando não há uma (a tela usa a foto da loja). */
export const categoryArt = (category: string): ImageSourcePropType | null => {
  const i = match(category);
  return i >= 0 ? ART[i]!.img : null;
};

/** Ordena as categorias: as que têm ilustração primeiro, na ordem da lista acima. */
export const sortCategories = (cats: string[]) =>
  cats
    .map((c, i) => ({ c, i, k: match(c) }))
    .sort((a, b) => (a.k < 0 ? 99 : a.k) - (b.k < 0 ? 99 : b.k) || a.i - b.i)
    .map((x) => x.c);
