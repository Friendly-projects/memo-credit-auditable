import { mergeAttributes, Node, type JSONContent } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useEffect, useRef, type ReactNode } from 'react';
import { afficher } from '../engine/format';
import { t } from '../engine/langue';
import { decouper } from '../engine/verificateur';
import { Chiffre, useFil } from './composants';

/** Paragraphes à références -> document éditable. C'est le même document qui sert à l'affichage et à l'édition. */
export function versDocument(paragraphes: string[]): JSONContent {
  return { type: 'doc', content: paragraphes.map(p => ({ type: 'paragraph', content: decouper(p).map(m => (m.t === 'texte' ? { type: 'text', text: m.s } : { type: 'chiffre', attrs: { ref: m.ref } })) })) };
}
export function versParagraphes(n: JSONContent): string[] {
  if (n.type === 'paragraph') return [(n.content ?? []).map(c => (c.type === 'chiffre' ? `{{${c.attrs!.ref}}}` : c.type === 'hardBreak' ? ' ' : c.text ?? '')).join('')];
  return (n.content ?? []).flatMap(versParagraphes);
}

/** Colle « ( » et la ponctuation au chiffre voisin : le bouton ouvrirait sinon un retour à la ligne entre eux. */
function coller(ns: JSONContent[]): (JSONContent | { colle: [string, JSONContent, string] })[] {
  const res: (JSONContent | { colle: [string, JSONContent, string] })[] = [], suite = ns.map(n => ({ ...n }));
  suite.forEach((n, i) => {
    const av = suite[i - 1], ap = suite[i + 1];
    if (n.type !== 'chiffre') return void res.push(n);
    const avant = av?.type === 'text' && !av.marks?.length ? /[(«\u00a0]*$/.exec(av.text!)![0] : '', apres = ap?.type === 'text' && !ap.marks?.length ? /^[).,;»]*/.exec(ap.text!)![0] : '';
    if (avant) res[res.length - 1] = { ...av, text: av.text!.slice(0, -avant.length) };
    if (apres) ap.text = ap.text!.slice(apres.length);
    res.push({ colle: [avant, n, apres] });
  });
  return res;
}

/** Affichage en lecture. */
export function Rendu({ doc }: { doc: JSONContent }) {
  const noeud = (n: JSONContent, i: number): ReactNode => {
    const e = n.content?.map(noeud);
    switch (n.type) {
      case 'paragraph': return <p key={i}>{coller(n.content ?? []).map((x, j) => ('colle' in x ? <span key={j} className="insecable">{(x.colle as [string, JSONContent, string])[0]}{noeud((x.colle as [string, JSONContent, string])[1], 0)}{(x.colle as [string, JSONContent, string])[2]}</span> : noeud(x as JSONContent, j)))}</p>;
      case 'bulletList': return <ul key={i}>{e}</ul>;
      case 'orderedList': return <ol key={i}>{e}</ol>;
      case 'listItem': return <li key={i}>{e}</li>;
      case 'hardBreak': return <br key={i} />;
      case 'chiffre': return <Chiffre key={i} refe={n.attrs!.ref} complet renvoi />;
      case 'text': return (n.marks ?? []).reduce<ReactNode>((x, m) => (m.type === 'bold' ? <strong key={i}>{x}</strong> : m.type === 'italic' ? <em key={i}>{x}</em> : x), n.text);
      default: return e;
    }
  };
  return <>{doc.content?.map(noeud)}</>;
}

export function Editeur({ doc, changer, titre }: { doc: JSONContent; changer: (d: JSONContent) => void; titre: string }) {
  const { a, ouvrir } = useFil();
  // Les gestionnaires lisent toujours l'analyse courante, sans recréer l'éditeur à chaque correction.
  const courant = useRef({ a, ouvrir }); courant.current = { a, ouvrir };
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, link: false, underline: false, strike: false }),
      Node.create({
        name: 'chiffre', group: 'inline', inline: true, atom: true, selectable: true,
        addAttributes: () => ({ ref: { default: '', parseHTML: (e: HTMLElement) => e.dataset.ref, renderHTML: (x: Record<string, string>) => ({ 'data-ref': x.ref }) } }),
        parseHTML: () => [{ tag: 'span[data-ref]' }],
        renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { class: 'chiffre-fixe' })],
        renderText: ({ node }) => `{{${node.attrs.ref}}}`,
        addNodeView: () => ({ node }) => {
          const dom = document.createElement('span'), ref = node.attrs.ref as string;
          dom.className = 'chiffre-fixe'; dom.dataset.ref = ref; dom.contentEditable = 'false'; dom.title = t('Chiffre lié à sa source. Il ne se modifie pas au clavier : cliquez pour voir la source et corriger la valeur.', 'Figure linked to its source. It cannot be edited by typing: click to view the source and correct the value.');
          const v = courant.current.a.resoudre(ref);
          dom.textContent = ref.startsWith('exercice_') ? ref.slice(9) : v ? afficher(v, courant.current.a.echelle, true) : t('référence inconnue', 'unknown reference');
          if (v) dom.addEventListener('click', e => courant.current.ouvrir(ref, e));
          return { dom };
        },
      }),
    ],
    content: doc,
    // Taper sur un chiffre sélectionné le remplacerait par du texte sans source : la frappe est ignorée.
    editorProps: { handleTextInput: (view, de, a) => a - de === 1 && view.state.doc.nodeAt(de)?.type.name === 'chiffre', attributes: { 'aria-label': `${t('Texte de la partie', 'Text of section')} ${titre}`, role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: ({ editor }) => changer(editor.getJSON()),
  });
  useEffect(() => { // Une correction de valeur change l'affichage des chiffres liés.
    editor?.view.dom.querySelectorAll<HTMLElement>('[data-ref]').forEach(e => { const v = a.resoudre(e.dataset.ref!); if (v) e.textContent = afficher(v, a.echelle, true); });
  }, [a, editor]);
  if (!editor) return null;
  const B = ({ nom, actif, faire, lettre }: { nom: string; actif: string; faire: () => void; lettre: ReactNode }) => <button type="button" aria-pressed={editor.isActive(actif)} aria-label={nom} title={nom} onMouseDown={e => e.preventDefault()} onClick={faire}>{lettre}</button>;
  return <div className="editeur">
    <div className="outils" role="toolbar" aria-label={t('Mise en forme', 'Formatting')}>
      <B nom={t('Gras', 'Bold')} actif="bold" lettre={<strong>{t('G', 'B')}</strong>} faire={() => editor.chain().focus().toggleBold().run()} />
      <B nom={t('Italique', 'Italic')} actif="italic" lettre={<em>I</em>} faire={() => editor.chain().focus().toggleItalic().run()} />
      <B nom={t('Liste à puces', 'Bulleted list')} actif="bulletList" lettre={t('• Liste', '• List')} faire={() => editor.chain().focus().toggleBulletList().run()} />
      <button type="button" onClick={() => editor.chain().focus().undo().run()}>{t('Annuler', 'Undo')}</button>
      <button type="button" onClick={() => editor.chain().focus().redo().run()}>{t('Rétablir', 'Redo')}</button>
    </div>
    <EditorContent editor={editor} />
  </div>;
}
