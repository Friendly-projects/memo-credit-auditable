import { t as deux } from './langue';

/** Formules lisibles par un analyste : analyse, évaluation et traduction en Excel. Aucun eval(). */
export type Noeud =
  | { t: 'nb'; v: number }
  | { t: 'id'; id: string; decalage: number; facultatif: boolean }
  | { t: 'op'; op: '+' | '-' | '*' | '/'; g: Noeud; d: Noeud }
  | { t: 'neg'; x: Noeud }
  | { t: 'fn'; fn: 'max' | 'min'; args: Noeud[] };

const cache = new Map<string, Noeud>();

export function analyser(source: string): Noeud {
  const connu = cache.get(source);
  if (connu) return connu;
  const jetons = source.match(/\d+(?:\.\d+)?|[a-z_]+(?:\[-\d\])?\??|[-+*/(),]|\S/gi) ?? [];
  let i = 0;
  const attendre = (x: string) => { if (jetons[i++] !== x) throw new Error(`« ${x} » attendu dans : ${source}`); };
  const facteur = (): Noeud => {
    const j = jetons[i++];
    if (j === undefined) throw new Error(`Formule incomplète : ${source}`);
    if (j === '-') return { t: 'neg', x: facteur() };
    if (j === '(') { const e = somme(); attendre(')'); return e; }
    if (/^\d/.test(j)) return { t: 'nb', v: Number(j) };
    if ((j === 'max' || j === 'min') && jetons[i] === '(') {
      i++;
      const args = [somme()];
      while (jetons[i] === ',') { i++; args.push(somme()); }
      attendre(')');
      return { t: 'fn', fn: j, args };
    }
    const m = /^([a-z_]+)(?:\[-(\d)\])?(\?)?$/i.exec(j);
    if (!m) throw new Error(`Élément inattendu « ${j} » dans : ${source}`);
    return { t: 'id', id: m[1], decalage: Number(m[2] ?? 0), facultatif: !!m[3] };
  };
  const produit = (): Noeud => {
    let g = facteur();
    while (jetons[i] === '*' || jetons[i] === '/') { const op = jetons[i++] as '*' | '/'; g = { t: 'op', op, g, d: facteur() }; }
    return g;
  };
  const somme = (): Noeud => {
    let g = produit();
    while (jetons[i] === '+' || jetons[i] === '-') { const op = jetons[i++] as '+' | '-'; g = { t: 'op', op, g, d: produit() }; }
    return g;
  };
  const arbre = somme();
  if (i !== jetons.length) throw new Error(`Élément inattendu « ${jetons[i]} » dans : ${source}`);
  cache.set(source, arbre);
  return arbre;
}

export type Id = Extract<Noeud, { t: 'id' }>;

export function identifiants(n: Noeud): Id[] {
  switch (n.t) {
    case 'nb': return [];
    case 'id': return [n];
    case 'neg': return identifiants(n.x);
    case 'fn': return n.args.flatMap(identifiants);
    case 'op': return [...identifiants(n.g), ...identifiants(n.d)];
  }
}

export class NonSignificatif extends Error { constructor(readonly denominateur: Noeud, readonly valeur: number) { super('non significatif'); } }

export function evaluer(n: Noeud, lire: (id: Id) => number): number {
  switch (n.t) {
    case 'nb': return n.v;
    case 'id': return lire(n);
    case 'neg': return -evaluer(n.x, lire);
    case 'fn': { const v = n.args.map(a => evaluer(a, lire)); return n.fn === 'max' ? Math.max(...v) : Math.min(...v); }
    case 'op': {
      const g = evaluer(n.g, lire), d = evaluer(n.d, lire);
      if (n.op === '+') return g + d;
      if (n.op === '-') return g - d;
      if (n.op === '*') return g * d;
      if (d <= 0) throw new NonSignificatif(n.d, d);
      return g / d;
    }
  }
}

const priorite = (n: Noeud) => (n.t === 'op' ? (n.op === '+' || n.op === '-' ? 1 : 2) : n.t === 'neg' ? 1 : 3);

/** Réécrit l'arbre avec le texte voulu pour chaque identifiant : formule en clair, calcul posé ou formule Excel. */
/** Retire les termes facultatifs que le dossier ne définit pas : une formule commune se lit alors sans terme étranger. */
export function elaguer(n: Noeud, connu: (id: string) => boolean): Noeud {
  const vide = (x: Noeud) => x.t === 'id' && x.facultatif && !connu(x.id);
  if (n.t === 'neg') return { ...n, x: elaguer(n.x, connu) };
  if (n.t === 'fn') return { ...n, args: n.args.map(x => elaguer(x, connu)) };
  if (n.t !== 'op') return n;
  if ((n.op === '+' || n.op === '-') && vide(n.d)) return elaguer(n.g, connu);
  if (n.op === '+' && vide(n.g)) return elaguer(n.d, connu);
  return { ...n, g: elaguer(n.g, connu), d: elaguer(n.d, connu) };
}

export function ecrire(n: Noeud, texte: (id: Id) => string, style: 'clair' | 'excel' = 'clair'): string {
  const signes = style === 'clair' ? { '+': ' + ', '-': ' − ', '*': ' × ', '/': ' / ' } : { '+': '+', '-': '-', '*': '*', '/': '/' };
  const rec = (x: Noeud): string => {
    switch (x.t) {
      case 'nb': return String(x.v);
      case 'id': return texte(x);
      case 'neg': return (style === 'clair' ? '−' : '-') + entoure(x.x, 2);
      case 'fn': return style === 'clair' ? `${x.fn === 'max' ? deux('le plus élevé de', 'the higher of') : deux('le plus bas de', 'the lower of')} (${x.args.map(rec).join(' ; ')})` : `${x.fn.toUpperCase()}(${x.args.map(rec).join(',')})`;
      case 'op': {
        const p = priorite(x), droite = x.op === '-' || x.op === '/' ? p + 1 : p;
        return entoure(x.g, p) + signes[x.op] + entoure(x.d, droite);
      }
    }
  };
  const entoure = (x: Noeud, min: number) => (priorite(x) < min ? `(${rec(x)})` : rec(x));
  return rec(n);
}

export function denominateurs(n: Noeud): Noeud[] {
  switch (n.t) {
    case 'nb': case 'id': return [];
    case 'neg': return denominateurs(n.x);
    case 'fn': return n.args.flatMap(denominateurs);
    case 'op': return [...denominateurs(n.g), ...denominateurs(n.d), ...(n.op === '/' && n.d.t !== 'nb' ? [n.d] : [])];
  }
}
