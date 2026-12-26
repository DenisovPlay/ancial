'use client';

import { resolveLinkTarget } from '../lib/link-target';
import { SITE_URL } from '../config';
import { autoLinkAtCaret, autoLinkBlock, markAutoAnchors } from './editor-auto-link';
import React, { useRef, useEffect, useCallback, useState } from 'react';
import { cn, } from '../feed/editor-shared';
import { parsePostContentToHtml, getVisibleLength } from './post-parser';
import { sanitizeUserHtml } from '../lib/sanitize-html';
import { uploadImage } from '../lib/upload';
import { extractImagesFromClipboard } from '../lib/clipboard-image';
import Modal from './modal';
import PostBlockTableModal from './post-block-table-modal';
import PostBlockMediaModal from './post-block-media-modal';
import Icon from './svg-icon';

const VISIBLE_CHAR_LIMIT = 3000;

type RichTextEditorProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  strings?: Record<string, string>;
  editorClassName?: string;
  scrollPaddingBottom?: string;
  onCarouselOpen?: () => void;
  onImagePaste?: (files: File[]) => void;
};

type ActiveFormats = {
  bold: boolean;
  italic: boolean;
  strikeThrough: boolean;
  link: boolean;
  h1: boolean;
  h2: boolean;
  h3: boolean;
  ul: boolean;
  ol: boolean;
  quote: boolean;
  spoiler: boolean;
  fn: boolean;
};

// ─── htmlToBBCode ─────────────────────────────────────────────────────────────
// Конвертирует HTML из contentEditable обратно в BBCode для хранения.
function htmlToBBCode(html: string): string {
  if (typeof window === 'undefined') return html;

  // Очищаем мусорные инлайновые стили фонов, которые плодит Chrome в contentEditable
  const cleanHtml = html.replace(/style="background-color:\s*rgba\(255,\s*255,\s*255,\s*0\.15\);?"/gi, '');

  const parser = new DOMParser();
  const doc = parser.parseFromString(cleanHtml, 'text/html');

  function buildTableBBCode(tableEl: HTMLTableElement): string {
    let result = '[table]\n';
    Array.from(tableEl.rows).forEach((row) => {
      result += '[tr]';
      Array.from(row.cells).forEach((cell) => {
        const tag = cell.tagName.toLowerCase() === 'th' ? 'th' : 'td';
        // Рекурсивно обрабатываем содержимое ячейки
        let cellContent = '';
        for (let i = 0; i < cell.childNodes.length; i++) {
          cellContent += processNode(cell.childNodes[i]);
        }
        result += `[${tag}]${cellContent.trim()}[/${tag}]`;
      });
      result += '[/tr]\n';
    });
    result += '[/table]';
    return result;
  }

  function processNode(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as HTMLElement;
    const tagName = el.tagName.toLowerCase();

    // 1. data-bbcode: карусель, коллаж — round-trip через data-атрибут
    const encodedBBCode = el.getAttribute('data-bbcode');
    if (encodedBBCode) {
      try {
        return '\n' + decodeURIComponent(encodedBBCode) + '\n';
      } catch {
        return '';
      }
    }

    // 2. data-sticker: стикеры — round-trip в :code:
    const stickerCode = el.getAttribute('data-sticker');
    if (stickerCode) {
      return `:${stickerCode}:`;
    }
    if (el.classList.contains('inline-sticker-wrapper')) {
      const img = el.querySelector('img[data-clipboard-text]');
      const clip = img?.getAttribute('data-clipboard-text');
      if (clip) return clip.startsWith(':') ? clip : `:${clip}:`;
    }
    if (tagName === 'img' && el.getAttribute('data-clipboard-text')) {
      const clip = el.getAttribute('data-clipboard-text') || '';
      return clip.startsWith(':') ? clip : `:${clip}:`;
    }

    if (tagName === 'br') return '\n';

    // Рекурсивно собираем inner content
    let inner = '';
    for (let i = 0; i < el.childNodes.length; i++) {
      inner += processNode(el.childNodes[i]);
    }

    // ── Блочные: заголовки ────────────────────────────────────────────────
    if (tagName === 'h1' || tagName === 'h2') {
      const clean = inner.replace(/\u200B/g, '').trim();
      return clean ? `[h1]${clean}[/h1]\n` : '';
    }
    if (tagName === 'h3') {
      const clean = inner.replace(/\u200B/g, '').trim();
      return clean ? `[h2]${clean}[/h2]\n` : '';
    }
    if (tagName === 'h4' || tagName === 'h5' || tagName === 'h6') {
      const clean = inner.replace(/\u200B/g, '').trim();
      return clean ? `[h3]${clean}[/h3]\n` : '';
    }

    // ── Блочные: списки — правильно рекурсируем в li ──────────────────────
    if (tagName === 'ul') {
      let items = '';
      Array.from(el.childNodes).forEach(child => {
        if (child.nodeType === Node.ELEMENT_NODE &&
          (child as HTMLElement).tagName.toLowerCase() === 'li') {
          let liContent = '';
          for (let i = 0; i < child.childNodes.length; i++) {
            liContent += processNode(child.childNodes[i]);
          }
          const cleanLi = liContent.replace(/\u200B/g, '').trim();
          if (cleanLi) items += `[li]${cleanLi}[/li]\n`;
        }
      });
      return items ? `[ul]\n${items}[/ul]\n` : '';
    }
    if (tagName === 'ol') {
      let items = '';
      Array.from(el.childNodes).forEach(child => {
        if (child.nodeType === Node.ELEMENT_NODE &&
          (child as HTMLElement).tagName.toLowerCase() === 'li') {
          let liContent = '';
          for (let i = 0; i < child.childNodes.length; i++) {
            liContent += processNode(child.childNodes[i]);
          }
          const cleanLi = liContent.replace(/\u200B/g, '').trim();
          if (cleanLi) items += `[li]${cleanLi}[/li]\n`;
        }
      });
      return items ? `[ol]\n${items}[/ol]\n` : '';
    }
    if (tagName === 'li') {
      // Обрабатывается выше, но если попался orphan — возвращаем inner
      return inner;
    }

    // ── Блочные: цитата ───────────────────────────────────────────────────
    if (tagName === 'blockquote') {
      const author = el.getAttribute('data-author') || '';
      // Убираем из inner текст авторского span (первый span внутри blockquote с автором)
      const authorSpan = el.querySelector('span:first-child');
      const authorText = authorSpan?.textContent?.trim() || '';
      const bodyText = author && authorText
        ? inner.replace(authorText, '').trim()
        : inner.trim();
      return author
        ? `[quote=${author}]${bodyText}[/quote]\n`
        : `[quote]${inner.trim()}[/quote]\n`;
    }

    // ── Инлайн: спойлер (новый формат) ─────────────────────────────────────
    if (tagName === 'span' && el.classList.contains('ancial-spoiler-editor')) {
      const clean = inner.replace(/\u200B/g, '');
      return clean.trim() ? `[spoiler]${clean}[/spoiler]` : '';
    }

    // ── Блочные: спойлер / details (обратная совместимость старых постов) ────
    if (tagName === 'details') {
      const summaryEl = el.querySelector(':scope > summary');
      let body = '';
      Array.from(el.childNodes).forEach(child => {
        if (child.nodeName !== 'SUMMARY') {
          body += processNode(child);
        }
      });
      return `[spoiler]${body.trim()}[/spoiler]`;
    }

    // ── Блочные: таблица ──────────────────────────────────────────────────
    if (tagName === 'table') {
      return buildTableBBCode(el as HTMLTableElement) + '\n';
    }

    // ── Инлайн: сноска ────────────────────────────────────────────────────
    if (tagName === 'sup') {
      const cleanInner = inner.replace(/[\u200B\s]/g, '');
      if (!cleanInner) return '';
      return `[fn]${inner}[/fn]`;
    }

    // ── Инлайн: форматирование ────────────────────────────────────────────
    if (tagName === 'b' || tagName === 'strong') {
      const clean = inner.replace(/\u200B/g, '');
      return clean.trim() ? `[b]${clean}[/b]` : clean;
    }
    if (tagName === 'i' || tagName === 'em') {
      const clean = inner.replace(/\u200B/g, '');
      return clean.trim() ? `[i]${clean}[/i]` : clean;
    }
    if (tagName === 's' || tagName === 'strike' || tagName === 'del') {
      const clean = inner.replace(/\u200B/g, '');
      return clean.trim() ? `[s]${clean}[/s]` : clean;
    }
    // Упоминание — обратно в «@ник» / «$группа»: при выводе оно снова станет пилюлей (formatMentions).
    // Раньше уходило ссылкой [/@ник|@ник] и ломало упоминание при каждом сохранении.
    if (tagName === 'a' && (el.hasAttribute('data-user') || el.hasAttribute('data-group'))) {
      const isGroup = el.hasAttribute('data-group');
      const name = (el.getAttribute(isGroup ? 'data-group' : 'data-user') || '').replace(/^[@$]/, '');
      return name ? `${isGroup ? '$' : '@'}${name}` : (el.textContent || '');
    }
    if (tagName === 'a') {
      let href = (el as HTMLAnchorElement).getAttribute('href') || '';
      if (href.includes('redirect?link=')) {
        try {
          href = decodeURIComponent(href.split('redirect?link=')[1]);
        } catch { /* ignore */ }
      } else if (el.hasAttribute('data-internal') && href.startsWith('/')) {
        // Ссылка на наш сайт хранится с полным адресом, в разметке — относительный путь.
        href = `${SITE_URL}${href}`;
      }
      return `[${href}|${inner}]`;
    }

    // ── Блочные: div / p (перенос строки) ────────────────────────────────
    if (tagName === 'div' || tagName === 'p') {
      if (!inner || inner === '\n') return '\n';
      // Если inner уже заканчивается на \n, не добавляем ещё
      return inner.endsWith('\n') ? inner : '\n' + inner;
    }

    // ── Остальные ─────────────────────────────────────────────────────────
    return inner;
  }

  let result = '';
  for (let i = 0; i < doc.body.childNodes.length; i++) {
    result += processNode(doc.body.childNodes[i]);
  }

  // Убираем невидимые пробелы, хвостовые пробелы строк, 3+ пустых строк подряд и крайние переносы
  return result
    .replace(/\u200B/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^[\n\r]+|[\n\r]+$/g, '');
}

export { getVisibleLength, VISIBLE_CHAR_LIMIT };

// ─── Списки: страховка от «всё стало жирным» ─────────────────────────────────
// Встроенная команда insertUnorderedList/insertOrderedList в некоторых браузерах (WebKit/Safari) переносит форматирование
// начала выделения на весь список: была жирной часть строки — стало жирным всё. Сверяем «подпись» жирности до и после,
// и при расхождении откатываем команду и собираем список сами (форматирование каждой строки остаётся как было).

const INLINE_LINE_TAGS = new Set(['A', 'B', 'CODE', 'DEL', 'EM', 'I', 'IMG', 'S', 'SPAN', 'STRIKE', 'STRONG', 'SUP', 'U']);

function isBoldElement(el: HTMLElement): boolean {
  if (el.tagName === 'B' || el.tagName === 'STRONG') return true;
  const weight = el.style.fontWeight;
  return weight === 'bold' || weight === 'bolder' || Number(weight) >= 600;
}

/** Все непробельные символы редактора с пометкой «жирный»: до и после команды подпись должна совпасть. */
function boldSignature(root: HTMLElement): string {
  const parts: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    let bold = false;
    for (let el = node.parentElement; el && el !== root; el = el.parentElement) {
      if (isBoldElement(el)) {
        bold = true;
        break;
      }
    }
    for (const ch of (node.textContent ?? '').replace(/[\s\u200B]/g, '')) parts.push(ch + (bold ? '1' : '0'));
  }
  return parts.join('');
}

const isLineNode = (node: Node | null): boolean =>
  Boolean(node && (node.nodeType === Node.TEXT_NODE || (node.nodeType === Node.ELEMENT_NODE && INLINE_LINE_TAGS.has((node as Element).tagName) && !(node as Element).hasAttribute('data-bbcode'))));

function childAtRoot(root: HTMLElement, node: Node, edge: 'end' | 'start', offset: number): Node | null {
  let current: Node | null = node === root ? (edge === 'start' ? root.childNodes[offset] ?? root.lastChild : root.childNodes[offset - 1] ?? root.lastChild) : node;
  while (current && current.parentNode !== root) current = current.parentNode;
  return current;
}

const escapeText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Строки выделения (целиком, между переносами) → HTML списка с нетронутым инлайн-форматированием; null — выделение не из простых строк. */
function buildListFromSelection(root: HTMLElement, range: Range, tag: 'ol' | 'ul'): { html: string; replace: Range } | null {
  let first = childAtRoot(root, range.startContainer, 'start', range.startOffset);
  let last = childAtRoot(root, range.endContainer, 'end', range.endOffset);
  if (!first || !last) return null;
  while (first.previousSibling && isLineNode(first.previousSibling)) first = first.previousSibling;
  while (last.nextSibling && isLineNode(last.nextSibling)) last = last.nextSibling;
  const items: string[] = [];
  let current = '';
  for (let node: Node | null = first; node; node = node.nextSibling) {
    if (node.nodeName === 'BR') {
      items.push(current);
      current = '';
    } else if (isLineNode(node)) {
      current += node.nodeType === Node.TEXT_NODE ? escapeText(node.textContent ?? '') : (node as Element).outerHTML;
    } else {
      return null;
    }
    if (node === last) break;
  }
  items.push(current);
  const lines = items.filter((item) => item.replace(/<[^>]*>|&nbsp;|\s|\u200B/g, '') !== '');
  if (lines.length === 0) return null;
  const replace = document.createRange();
  replace.setStartBefore(first);
  // Перенос, замыкающий последнюю строку, уходит в список (иначе между списком и следующей строкой остаётся пустая).
  replace.setEndAfter(last.nextSibling?.nodeName === 'BR' ? last.nextSibling : last);
  return { html: `<${tag}>${lines.map((item) => `<li>${item}</li>`).join('')}</${tag}>`, replace };
}


// ─── RichTextEditor ───────────────────────────────────────────────────────────
// ── UI компоненты кнопок тулбара (на уровне модуля: замыканий на стейт нет,
// пересоздание в рендере запрещено линтером и не даёт выгоды) ─────────────────────────────────────────
/** Пилюли упоминаний в редакторе — неделимые: курсор не заходит внутрь, Backspace удаляет целиком. */
function lockMentions(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('a[data-user], a[data-group]').forEach((el) => {
    el.setAttribute('contenteditable', 'false');
  });
}

function InlineBtn({
  onClick, active, title, children,
}: { onClick: () => void; active: boolean; title: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      // Вне порядка Tab: из «Названия» Tab ведёт сразу в историю, а не по кнопкам тулбара.
      tabIndex={-1}
      className={cn(
        active
          ? 'bg-zinc-200 text-zinc-900 border-zinc-300'
          : 'bg-zinc-900 hover:bg-zinc-700 hover:text-white border-zinc-600/30 text-zinc-400',
        'flex justify-center items-center cursor-pointer rounded-full h-7 w-7 border shadow duration-300 active:scale-95 shrink-0',
      )}
      data-tip={title}
      aria-label={title}
    >
      {children}
    </button>
  );
}

function BlockBtn({
  onClick, active, title, children,
}: { onClick: () => void; active?: boolean; title: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      // Вне порядка Tab: из «Названия» Tab ведёт сразу в историю, а не по кнопкам тулбара.
      tabIndex={-1}
      className={cn(
        'flex justify-center items-center cursor-pointer rounded-full h-7 px-2 border shadow duration-300 active:scale-95 text-xs font-bold shrink-0',
        active
          ? 'bg-zinc-200 text-zinc-900 border-zinc-300'
          : 'bg-zinc-900 hover:bg-zinc-700 hover:text-white border-zinc-600/30 text-zinc-400',
      )}
      data-tip={title}
      aria-label={title}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <div className="w-[1px] h-4 bg-zinc-600/50 mx-0.5 shrink-0" />;
}

export default function RichTextEditor({ value, onChange, placeholder, className, strings, editorClassName, scrollPaddingBottom, onCarouselOpen, onImagePaste }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const isUpdatingRef = useRef(false);
  // Undo-стек для операций удаления блоков через Notion-тулбар
  const blockUndoStackRef = useRef<string[]>([]);
  const [isEmpty, setIsEmpty] = useState(!value);
  const [activeFormats, setActiveFormats] = useState<ActiveFormats>({
    bold: false, italic: false, strikeThrough: false, link: false,
    h1: false, h2: false, h3: false, ul: false, ol: false, quote: false,
    spoiler: false, fn: false,
  });

  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const savedRangeRef = useRef<Range | null>(null);

  const editingBlockElementRef = useRef<HTMLElement | null>(null);
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);
  const [tableModalBBCode, setTableModalBBCode] = useState('');

  const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);
  const [mediaModalUrls, setMediaModalUrls] = useState<string[]>([]);
  const [mediaModalMode, setMediaModalMode] = useState<'carousel' | 'collage'>('carousel');

  const visibleLength = getVisibleLength(value);
  const isOverLimit = visibleLength > VISIBLE_CHAR_LIMIT;

  const checkEditorEmpty = useCallback((el: HTMLDivElement | null, val: string): boolean => {
    if (!val || !val.trim()) return true;
    if (!el) return !val.trim();
    const hasBlockNodes = !!el.querySelector('table, img, iframe, [data-bbcode], blockquote, ul, ol, hr, div.relative');
    const hasText = !!el.textContent?.trim();
    return !hasBlockNodes && !hasText;
  }, []);

  const triggerChange = useCallback(() => {
    if (!editorRef.current) return;
    const bbcode = htmlToBBCode(editorRef.current.innerHTML);
    isUpdatingRef.current = true;
    onChange(bbcode);
    setIsEmpty(checkEditorEmpty(editorRef.current, bbcode));
    requestAnimationFrame(() => {
      isUpdatingRef.current = false;
    });
  }, [onChange, checkEditorEmpty]);

  const handleEditorClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const btn = target.closest('button[data-action]') as HTMLButtonElement | null;
    if (!btn) return;

    e.preventDefault();
    e.stopPropagation();

    const action = btn.getAttribute('data-action');
    const blockEl = btn.closest('[data-bbcode]') as HTMLElement | null;
    if (!blockEl) return;

    if (action === 'delete') {
      // Сохраняем снапшот BBCode в undo-стек перед удалением
      const currentBBCode = editorRef.current ? htmlToBBCode(editorRef.current.innerHTML) : '';
      blockUndoStackRef.current.push(currentBBCode);
      blockEl.remove();
      triggerChange();
      editorRef.current?.focus();
      return;
    }

    if (action === 'edit') {
      const rawBBCode = blockEl.getAttribute('data-bbcode');
      if (!rawBBCode) return;

      try {
        const bbcode = decodeURIComponent(rawBBCode);
        editingBlockElementRef.current = blockEl;

        if (bbcode.startsWith('[table]')) {
          setTableModalBBCode(bbcode);
          setIsTableModalOpen(true);
        } else if (bbcode.startsWith('[carousel]') || bbcode.startsWith('[collage]')) {
          const isCarousel = bbcode.startsWith('[carousel]');
          const match = bbcode.match(/\[(carousel|collage)\]([\s\S]*?)\[\/\1\]/i);
          const urls = match ? match[2].trim().split('||').filter(Boolean) : [];
          setMediaModalUrls(urls);
          setMediaModalMode(isCarousel ? 'carousel' : 'collage');
          setIsMediaModalOpen(true);
        }
      } catch (err) {
        console.error('Failed to parse block bbcode:', err);
      }
    }
  };

  const handleInsertOrUpdateBlock = (newBBCode: string) => {
    if (editingBlockElementRef.current) {
      const parsedHtml = sanitizeUserHtml(parsePostContentToHtml(newBBCode, true));
      // template + replaceWith вместо прямой записи в outerHTML:
      // семантика замены узла та же, но без мутации свойства существующего элемента.
      const tpl = document.createElement('template');
      tpl.innerHTML = parsedHtml;
      lockMentions(tpl.content);
      editingBlockElementRef.current.replaceWith(...tpl.content.childNodes);
      editingBlockElementRef.current = null;
      triggerChange();
    }
  };

  const getBottomOffset = () => {
    if (!editorClassName) return '3.5rem';
    if (editorClassName.includes('pb-[13.5rem]')) return '13.5rem';
    if (editorClassName.includes('pb-[11rem]')) return '11rem';
    if (editorClassName.includes('pb-[6rem]')) return '6rem';
    if (editorClassName.includes('pb-[3.5rem]')) return '3.5rem';
    return '3.5rem';
  };

  const handleResizeMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = editorRef.current?.offsetHeight || 0;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (editorRef.current) {
        const deltaY = moveEvent.clientY - startY;
        const newHeight = startHeight + deltaY;
        if (newHeight > 180 && newHeight < window.innerHeight - 150) {
          editorRef.current.style.maxHeight = 'none';
          editorRef.current.style.height = `${newHeight}px`;
        }
      }
    };

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Устанавливаем <br> как разделитель параграфов по умолчанию
  useEffect(() => {
    document.execCommand('defaultParagraphSeparator', false, 'br');
  }, []);

  // Синхронизируем value → innerHTML (только при внешнем изменении value)
  useEffect(() => {
    if (editorRef.current && !isUpdatingRef.current && value !== undefined) {
      const div = editorRef.current;
      const parsedHtml = sanitizeUserHtml(parsePostContentToHtml(value, true));
      if (div.innerHTML !== parsedHtml) {
        div.innerHTML = parsedHtml;
        // Ссылки-адреса из загруженного поста правятся в тексте так же, как только что набранные.
        markAutoAnchors(div);
        lockMentions(div);
        setIsEmpty(checkEditorEmpty(div, value));
      }
    }
  }, [value, checkEditorEmpty]);

  // Определяет активные форматы в текущей позиции курсора
  const updateActiveFormats = useCallback(() => {
    if (!editorRef.current) return;
    const sel = window.getSelection();
    if (!sel) return;

    const focusEl = sel.focusNode?.nodeType === Node.ELEMENT_NODE
      ? (sel.focusNode as HTMLElement)
      : sel.focusNode?.parentElement;

    setActiveFormats({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      strikeThrough: document.queryCommandState('strikeThrough'),
      link: !!focusEl?.closest('a'),
      h1: !!focusEl?.closest('h2'),
      h2: !!focusEl?.closest('h3'),
      h3: !!focusEl?.closest('h4'),
      ul: !!focusEl?.closest('ul'),
      ol: !!focusEl?.closest('ol'),
      quote: !!focusEl?.closest('blockquote'),
      spoiler: !!focusEl?.closest('.ancial-spoiler-editor'),
      fn: !!focusEl?.closest('sup'),
    });
  }, []);

  // Читает innerHTML и конвертирует в BBCode → вызывает onChange
  const handleInput = useCallback(() => {
    if (!editorRef.current) return;

    // Очистка пустых sup-тегов (сносок)
    const sups = editorRef.current.getElementsByTagName('sup');
    const sel = window.getSelection();
    let changed = false;

    Array.from(sups).forEach(sup => {
      const text = sup.textContent?.replace(/[\u200B\s]/g, '') || '';
      const isFocused = sel && sel.anchorNode && (sup === sel.anchorNode || sup.contains(sel.anchorNode));

      if (text === '' && (!isFocused || sup.innerHTML === '' || sup.innerHTML === '<br>')) {
        const parent = sup.parentNode;
        if (parent) {
          const nextSibling = sup.nextSibling;
          const prevSibling = sup.previousSibling;
          parent.removeChild(sup);
          changed = true;

          if (isFocused && sel) {
            const newRange = document.createRange();
            if (nextSibling) {
              newRange.setStart(nextSibling, 0);
            } else if (prevSibling) {
              newRange.setStart(prevSibling, prevSibling.textContent?.length || 0);
            } else {
              newRange.setStart(parent, 0);
            }
            newRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(newRange);
          }
        }
      }
    });

    isUpdatingRef.current = true;
    const html = editorRef.current.innerHTML;
    const bbcode = htmlToBBCode(html);
    const empty = checkEditorEmpty(editorRef.current, bbcode);
    if (empty) {
      // Полное стирание текста: убираем остаточные пустые теги (<b><br></b> и т.п.)
      // и сбрасываем залипшие инлайн-форматы браузера (bold/italic/strikeThrough).
      if (editorRef.current.innerHTML !== '') {
        editorRef.current.innerHTML = '';
      }
      for (const cmd of ['bold', 'italic', 'strikeThrough'] as const) {
        try {
          if (document.queryCommandState(cmd)) {
            document.execCommand(cmd, false);
          }
        } catch {
          // ignore
        }
      }
      onChange('');
      setIsEmpty(true);
      setActiveFormats({
        bold: false, italic: false, strikeThrough: false, link: false,
        h1: false, h2: false, h3: false, ul: false, ol: false, quote: false, spoiler: false, fn: false,
      });
    } else {
      onChange(bbcode);
      setIsEmpty(false);
      updateActiveFormats();
    }

    setTimeout(() => {
      isUpdatingRef.current = false;
    }, 0);
  }, [onChange, updateActiveFormats, checkEditorEmpty]);

  // Ввод текста: слово под курсором становится ссылкой сразу, как только оно стало адресом, и
  // пересчитывается при правке. Отмену/повтор (undo/redo) не трогаем — не ломаем историю браузера.
  const handleEditorInput = useCallback((event: React.FormEvent<HTMLDivElement>) => {
    const root = editorRef.current;
    const native = event.nativeEvent as InputEvent;
    const inputType = native.inputType || '';
    if (root && /^(insert(Text|CompositionText|FromPaste|FromDrop|ReplacementText)|delete(Content|Word|ByCut|ByDrag|SoftLine|HardLine))/.test(inputType)) {
      // Вставка/ввод нескольких символов (в т.ч. вставка текста с адресами) — ссылки во всём блоке.
      if (inputType === 'insertFromPaste' || inputType === 'insertFromDrop' || (native.data?.length ?? 0) > 1) autoLinkBlock(root);
      autoLinkAtCaret(root);
    }
    handleInput();
  }, [handleInput]);

  // Обёртка для execCommand с обновлением состояния
  const execCmd = useCallback((command: string, arg?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    handleInput();
    updateActiveFormats();
  }, [handleInput, updateActiveFormats]);

  // ── insertBlock: вставляет WYSIWYG HTML вместо raw BBCode текста ──────────
  const insertBlock = useCallback((type: string) => {
    // Фокусим только если редактор реально не в фокусе
    if (document.activeElement !== editorRef.current) {
      editorRef.current?.focus();
    }

    const sel = window.getSelection();
    const focusEl = sel?.focusNode?.nodeType === Node.ELEMENT_NODE
      ? (sel.focusNode as HTMLElement)
      : sel?.focusNode?.parentElement;

    let selectedHtml = '';
    if (sel && sel.rangeCount > 0) {
      const div = document.createElement('div');
      div.appendChild(sel.getRangeAt(0).cloneContents());
      selectedHtml = div.innerHTML;
    }

    switch (type) {
      case 'h1':
        // Тоггл: если уже в H1 — возвращаем к параграфу
        document.execCommand('formatBlock', false, activeFormats.h1 ? 'p' : 'h2');
        break;
      case 'h2':
        document.execCommand('formatBlock', false, activeFormats.h2 ? 'p' : 'h3');
        break;
      case 'h3':
        document.execCommand('formatBlock', false, activeFormats.h3 ? 'p' : 'h4');
        break;
      case 'ul':
      case 'ol': {
        const command = type === 'ul' ? 'insertUnorderedList' : 'insertOrderedList';
        const root = editorRef.current;
        const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).cloneRange() : null;
        const signature = root ? boldSignature(root) : '';
        document.execCommand(command);
        if (root && range && boldSignature(root) !== signature) {
          // Команда браузера изменила жирность: откатываем и собираем список сами.
          document.execCommand('undo');
          if (boldSignature(root) === signature) {
            const built = buildListFromSelection(root, range, type);
            if (built && sel) {
              sel.removeAllRanges();
              sel.addRange(built.replace);
              document.execCommand('insertHTML', false, built.html);
            }
          }
        }
        break;
      }
      case 'quote':
        document.execCommand('formatBlock', false, activeFormats.quote ? 'p' : 'blockquote');
        break;
      case 'spoiler': {
        const spoilerNode = focusEl?.closest('.ancial-spoiler-editor') as HTMLElement | null;
        if (spoilerNode) {
          const parent = spoilerNode.parentNode;
          if (parent) {
            const frag = document.createDocumentFragment();
            while (spoilerNode.firstChild) {
              frag.appendChild(spoilerNode.firstChild);
            }
            const firstChild = frag.firstChild;
            parent.replaceChild(frag, spoilerNode);
            if (sel && firstChild) {
              const newRange = document.createRange();
              newRange.selectNodeContents(firstChild);
              sel.removeAllRanges();
              sel.addRange(newRange);
            }
          }
        } else if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          const spoilerSpan = document.createElement('span');
          spoilerSpan.className = 'ancial-spoiler-editor';
          const hasSelection = !range.collapsed;
          if (hasSelection) {
            const extracted = range.extractContents();
            spoilerSpan.appendChild(extracted);
          } else {
            spoilerSpan.textContent = 'Текст спойлера';
          }
          range.insertNode(spoilerSpan);
          // Ставим курсор внутрь
          const newRange = document.createRange();
          newRange.selectNodeContents(spoilerSpan);
          newRange.collapse(false);
          sel.removeAllRanges();
          sel.addRange(newRange);
        }
        break;
      }
      case 'fn': {
        const supNode = focusEl?.closest('sup');
        if (supNode) {
          // Тоггл OFF: удаляем сноску, превращая в обычный текст
          const parent = supNode.parentNode;
          if (parent) {
            const frag = document.createDocumentFragment();
            const childNodes = Array.from(supNode.childNodes);
            childNodes.forEach(child => frag.appendChild(child));

            const firstChild = childNodes[0];
            const lastChild = childNodes[childNodes.length - 1];

            parent.replaceChild(frag, supNode);

            if (sel && firstChild && lastChild) {
              const newRange = document.createRange();
              newRange.setStartBefore(firstChild);
              newRange.setEndAfter(lastChild);
              sel.removeAllRanges();
              sel.addRange(newRange);
            }
          }
        } else {
          // Тоггл ON: активируем сноску инлайново
          if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);

            if (range.collapsed) {
              // Если выделения нет — вставляем пустой sup с zero-width space и ставим каретку внутрь
              const supElem = document.createElement('sup');
              supElem.className = 'text-purple-400 underline decoration-dotted text-xs cursor-text';
              supElem.innerHTML = '&#8203;';

              range.insertNode(supElem);

              const newRange = document.createRange();
              newRange.setStart(supElem.firstChild!, 1);
              newRange.collapse(true);
              sel.removeAllRanges();
              sel.addRange(newRange);
            } else {
              // Если текст выделен — просто оборачиваем его в sup
              const supElem = document.createElement('sup');
              supElem.className = 'text-purple-400 underline decoration-dotted text-xs cursor-text';
              supElem.innerHTML = selectedHtml;

              range.deleteContents();
              range.insertNode(supElem);

              // Выделяем содержимое обратно
              const newRange = document.createRange();
              newRange.selectNodeContents(supElem);
              sel.removeAllRanges();
              sel.addRange(newRange);
            }
          }
        }
        break;
      }
    }

    handleInput();
    updateActiveFormats();
  }, [activeFormats, handleInput, updateActiveFormats]);

  // ── Обработка ссылок ──────────────────────────────────────────────────────
  const handleLink = () => {
    const selection = window.getSelection();
    let parentA: HTMLAnchorElement | null = null;
    let initialUrl = '';
    let initialText = '';
    let targetRange: Range | null = null;

    if (selection && selection.rangeCount > 0) {
      if (editorRef.current?.contains(selection.anchorNode)) {
        targetRange = selection.getRangeAt(0);

        let node: Node | null = selection.anchorNode;
        while (node && node !== editorRef.current) {
          if (node.nodeName === 'A') {
            parentA = node as HTMLAnchorElement;
            break;
          }
          node = node.parentNode;
        }

        if (parentA) {
          initialText = parentA.textContent || '';
          let href = parentA.getAttribute('href') || '';
          if (href.includes('redirect?link=')) {
            try {
              const urlObj = new URL(href, SITE_URL);
              const linkParam = urlObj.searchParams.get('link');
              if (linkParam) href = linkParam;
            } catch { /* ignore */ }
          } else if (parentA.hasAttribute('data-internal') && href.startsWith('/')) {
            href = `${SITE_URL}${href}`;
          }
          initialUrl = href;
          targetRange = document.createRange();
          targetRange.selectNode(parentA);
        } else {
          initialText = selection.toString();
        }
      }
    }

    savedRangeRef.current = targetRange;
    setLinkText(initialText);
    setLinkUrl(initialUrl);
    setIsLinkModalOpen(true);
  };

  const handleSubmitLink = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLinkModalOpen(false);

    const url = linkUrl.trim();
    if (!url) return;

    const text = linkText.trim() || url;
    const target = resolveLinkTarget(url);
    const href = target.type === 'mail' ? `mailto:${target.email}` : target.url;

    const selection = window.getSelection();
    if (savedRangeRef.current && selection) {
      selection.removeAllRanges();
      selection.addRange(savedRangeRef.current);
    } else {
      editorRef.current?.focus();
    }

    const activeRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    const selectedText = activeRange ? activeRange.toString().trim() : '';

    // Если пользователь выделил текст и не менял подпись ссылки — используем createLink,
    // чтобы браузер обернул выделение в <a> без потери <b>/<i>/<s> внутри.
    if (activeRange && !activeRange.collapsed && text === selectedText && document.execCommand('createLink', false, href)) {
      handleInput();
      updateActiveFormats();
      return;
    }

    // Если подпись изменили или вставляют ссылку в курсор — сохраняем активные инлайн-форматы (жирный/курсив/зачёркнутый).
    const hasInlineFormat = (command: 'bold' | 'italic' | 'strikeThrough', selector: string) => {
      try {
        if (document.queryCommandState(command)) return true;
      } catch { /* ignore */ }
      if (!activeRange) return false;
      const startEl = activeRange.startContainer.nodeType === Node.ELEMENT_NODE
        ? (activeRange.startContainer as Element)
        : activeRange.startContainer.parentElement;
      if (startEl?.closest(selector)) return true;
      if (!activeRange.collapsed) {
        const frag = activeRange.cloneContents();
        if (frag.querySelector(selector)) return true;
      }
      return false;
    };

    const isBold = hasInlineFormat('bold', 'b, strong');
    const isItalic = hasInlineFormat('italic', 'i, em');
    const isStrike = hasInlineFormat('strikeThrough', 's, strike, del');

    const a = document.createElement('a');
    a.href = href;

    let innerNode: Node = document.createTextNode(text);
    if (isStrike) {
      const s = document.createElement('s');
      s.appendChild(innerNode);
      innerNode = s;
    }
    if (isItalic) {
      const em = document.createElement('em');
      em.appendChild(innerNode);
      innerNode = em;
    }
    if (isBold) {
      const strong = document.createElement('strong');
      strong.appendChild(innerNode);
      innerNode = strong;
    }
    a.appendChild(innerNode);

    document.execCommand('insertHTML', false, a.outerHTML);
    handleInput();
    updateActiveFormats();
  };

  // ── Клавиатурные хуки ─────────────────────────────────────────────────────
  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Ctrl/Cmd+Z — восстановление блоков удалённых через Notion-тулбар
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
      if (blockUndoStackRef.current.length > 0) {
        e.preventDefault();
        const prev = blockUndoStackRef.current.pop()!;
        if (editorRef.current) {
          const parsed = sanitizeUserHtml(parsePostContentToHtml(prev, true));
          isUpdatingRef.current = true;
          editorRef.current.innerHTML = parsed;
          lockMentions(editorRef.current);
          onChange(prev);
          setIsEmpty(checkEditorEmpty(editorRef.current, prev));
          requestAnimationFrame(() => { isUpdatingRef.current = false; });
        }
        return;
      }
    }
    // Backspace логика для пустых цитат, сносок и спойлеров, а также для отмены форматирования из начала блока
    if (e.key === 'Backspace') {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && sel.isCollapsed) {
        const focusEl = sel.focusNode?.nodeType === Node.ELEMENT_NODE
          ? (sel.focusNode as HTMLElement)
          : sel.focusNode?.parentElement;

        // Помощник для проверки, находится ли курсор в самом начале блока (до любого видимого текста)
        const isAtStartOfBlock = (block: HTMLElement) => {
          const range = sel.getRangeAt(0);
          const preRange = range.cloneRange();
          preRange.selectNodeContents(block);
          preRange.setEnd(range.startContainer, range.endOffset);
          const textBefore = preRange.toString().replace(/[\u200B\s]/g, '');
          return textBefore === '';
        };

        // 1. Цитата (blockquote)
        const quoteBlock = focusEl?.closest('blockquote');
        if (quoteBlock) {
          const text = quoteBlock.textContent?.replace(/[\u200B\s]/g, '') || '';
          if (text === '' || isAtStartOfBlock(quoteBlock)) {
            e.preventDefault();
            const p = document.createElement('p');

            // Переносим контент из цитаты в параграф
            while (quoteBlock.firstChild) {
              p.appendChild(quoteBlock.firstChild);
            }

            // Если цитата была с автором, убираем заголовочный span автора
            const authorSpan = p.querySelector('span:first-child');
            if (authorSpan && quoteBlock.getAttribute('data-author')) {
              authorSpan.parentNode?.removeChild(authorSpan);
            }

            quoteBlock.parentNode?.replaceChild(p, quoteBlock);

            const newRange = document.createRange();
            newRange.setStart(p.firstChild || p, 0);
            newRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(newRange);
            handleInput();
            return;
          }
        }

        // 2. Сноска (sup)
        const supBlock = focusEl?.closest('sup');
        if (supBlock) {
          const text = supBlock.textContent?.replace(/[\u200B\s]/g, '') || '';
          if (text === '' || isAtStartOfBlock(supBlock)) {
            e.preventDefault();
            const parent = supBlock.parentNode;
            if (parent) {
              const prevSibling = supBlock.previousSibling;
              const nextSibling = supBlock.nextSibling;
              const frag = document.createDocumentFragment();
              const childNodes = Array.from(supBlock.childNodes);
              childNodes.forEach(child => frag.appendChild(child));
              const firstChild = childNodes[0];

              parent.replaceChild(frag, supBlock);

              const newRange = document.createRange();
              if (firstChild) {
                newRange.setStartBefore(firstChild);
              } else if (nextSibling) {
                newRange.setStartBefore(nextSibling);
              } else if (prevSibling) {
                newRange.setStartAfter(prevSibling);
              } else {
                newRange.setStart(parent, 0);
              }
              newRange.collapse(true);
              sel.removeAllRanges();
              sel.addRange(newRange);
            }
            handleInput();
            return;
          }
        }

        // 3. Спойлер (span.ancial-spoiler-editor) — инлайновый, браузер сам обрабатывает Backspace
      }
    }

    // Enter логика
    if (e.key === 'Enter') {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && sel.isCollapsed) {
        const focusEl = sel.focusNode?.nodeType === Node.ELEMENT_NODE
          ? (sel.focusNode as HTMLElement)
          : sel.focusNode?.parentElement;

        const supBlock = focusEl?.closest('sup');
        const quoteBlock = focusEl?.closest('blockquote');
        // --- SHIFT + ENTER (Перенос строки ВНУТРИ блока) ---
        if (e.shiftKey) {
          if (supBlock || quoteBlock) {
            e.preventDefault();
            const range = sel.getRangeAt(0);
            const br = document.createElement('br');
            range.deleteContents();
            range.insertNode(br);

            range.setStartAfter(br);
            range.collapse(true);

            const textNode = document.createTextNode('\u200B');
            br.parentNode?.insertBefore(textNode, br.nextSibling);
            range.setStart(textNode, 1);
            range.collapse(true);

            sel.removeAllRanges();
            sel.addRange(range);
            handleInput();
            return;
          }
          return;
        }

        // --- ОБЫЧНЫЙ ENTER (Выход из блока наружу) ---

        // 2. Сноска (sup) -> Выходим наружу
        if (supBlock) {
          e.preventDefault();
          const range = sel.getRangeAt(0);

          const postRange = range.cloneRange();
          postRange.selectNodeContents(supBlock);
          postRange.setStart(range.endContainer, range.endOffset);
          const postContent = postRange.cloneContents();
          postRange.deleteContents();

          const br = document.createElement('br');
          const textNode = document.createTextNode('\u200B');

          supBlock.parentNode?.insertBefore(br, supBlock.nextSibling);
          br.parentNode?.insertBefore(textNode, br.nextSibling);

          if (postContent.textContent) {
            textNode.parentNode?.insertBefore(postContent, textNode.nextSibling);
          }

          const newRange = document.createRange();
          newRange.setStart(textNode, 1);
          newRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(newRange);
          handleInput();
          return;
        }

        // 3. Цитата (blockquote) -> Выходим наружу
        if (quoteBlock) {
          e.preventDefault();
          const range = sel.getRangeAt(0);

          const postRange = range.cloneRange();
          postRange.selectNodeContents(quoteBlock);
          postRange.setStart(range.endContainer, range.endOffset);
          const postContent = postRange.cloneContents();
          postRange.deleteContents();

          const p = document.createElement('p');
          p.innerHTML = '<br>';
          quoteBlock.insertAdjacentElement('afterend', p);

          if (postContent.textContent?.trim()) {
            p.innerHTML = '';
            p.appendChild(postContent);
          }

          const newRange = document.createRange();
          newRange.setStart(p, 0);
          newRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(newRange);

          if (quoteBlock.textContent?.trim() === '' && !quoteBlock.querySelector('img')) {
            quoteBlock.parentNode?.removeChild(quoteBlock);
          }

          handleInput();
          return;
        }

        // 4. Спойлер (span.ancial-spoiler-editor) — инлайновый, Enter выходит после span
        const spoilerBlock = focusEl?.closest('.ancial-spoiler-editor') as HTMLElement | null;
        if (spoilerBlock) {
          e.preventDefault();
          // Вставляем <br> после span и переносим туда курсор
          const br = document.createElement('br');
          const textAfter = document.createTextNode('\u200B');
          spoilerBlock.insertAdjacentElement('afterend', br);
          br.parentNode?.insertBefore(textAfter, br.nextSibling);
          const newRange = document.createRange();
          newRange.setStart(textAfter, 1);
          newRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(newRange);
          handleInput();
          return;
        }

        // 5. Заголовки (H2, H3, H4) — Enter на конце выходит в обычный абзац
        const headingBlock = focusEl?.closest('h2, h3, h4');
        if (headingBlock) {
          const range = sel.getRangeAt(0);
          const endRange = document.createRange();
          endRange.selectNodeContents(headingBlock);
          endRange.setStart(range.endContainer, range.endOffset);
          if (endRange.toString() === '') {
            e.preventDefault();
            const p = document.createElement('p');
            p.innerHTML = '<br>';
            headingBlock.insertAdjacentElement('afterend', p);
            const newRange = document.createRange();
            newRange.setStart(p, 0);
            newRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(newRange);
            handleInput();
            return;
          }
        }
      }
    }
  };

  const handleEditorPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const syncImageItems = Array.from(e.clipboardData?.items ?? []).filter(
      (item) => item.kind === 'file' && item.type.startsWith('image/')
    );
    const syncFileImages = Array.from(e.clipboardData?.files ?? []).filter(
      (f) => f.type.startsWith('image/')
    );

    if (syncImageItems.length > 0 || syncFileImages.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      const files = await extractImagesFromClipboard(e);
      if (!files.length) return;

      if (onImagePaste) {
        onImagePaste(files);
        return;
      }

      for (const file of files) {
        try {
          const url = await uploadImage(file, { type: 'post' });
          if (url) {
            execCmd(
              'insertHTML',
              `<img src="${url}" data-src="${url}" alt="" class="max-h-96 rounded-3xl object-contain my-3" />`
            );
          }
        } catch (err) {
          console.error('Failed to upload pasted image', err);
        }
      }
      return;
    }

    const files = await extractImagesFromClipboard(e);
    if (files.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      if (onImagePaste) {
        onImagePaste(files);
        return;
      }
      for (const file of files) {
        try {
          const url = await uploadImage(file, { type: 'post' });
          if (url) {
            execCmd(
              'insertHTML',
              `<img src="${url}" data-src="${url}" alt="" class="max-h-96 rounded-3xl object-contain my-3" />`
            );
          }
        } catch (err) {
          console.error('Failed to upload pasted image', err);
        }
      }
    }
  };

  const handleEditorDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;

    e.preventDefault();
    e.stopPropagation();
    if (onImagePaste) {
      onImagePaste(files);
      return;
    }

    for (const file of files) {
      try {
        const url = await uploadImage(file, { type: 'post' });
        if (url) {
          execCmd('insertHTML', `<img src="${url}" data-src="${url}" alt="" class="max-h-96 rounded-3xl object-contain my-3" />`);
        }
      } catch (err) {
        console.error('Failed to upload dropped image', err);
      }
    }
  };

  return (
    <div className={cn('flex flex-col w-full relative overflow-hidden', className)}>
      {/* Тулбар прокручивается, но его контейнер тоже не должен получать Tab в Chromium. */}
      <div tabIndex={-1} className="absolute top-0 left-0 right-0 z-10 bg-gradient-to-b from-zinc-900 via-zinc-900/90 to-transparent flex items-center gap-1.5 p-1.5 overflow-x-auto overflow-y-hidden whitespace-nowrap [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden shrink-0">
        {/* Инлайн форматирование */}
        <InlineBtn onClick={() => execCmd('bold')} active={activeFormats.bold} title={strings?.editor_bold || 'Жирный'}>
          <strong>B</strong>
        </InlineBtn>
        <InlineBtn onClick={() => execCmd('italic')} active={activeFormats.italic} title={strings?.editor_italic || 'Курсив'}>
          <em className="font-serif">I</em>
        </InlineBtn>
        <InlineBtn onClick={() => execCmd('strikeThrough')} active={activeFormats.strikeThrough} title={strings?.editor_strikethrough || 'Зачёркнутый'}>
          <s>S</s>
        </InlineBtn>
        <InlineBtn onClick={handleLink} active={activeFormats.link} title={strings?.editor_link_insert || 'Ссылка'}>
          <Icon name="IC-link" className="w-5 h-5 fill-current" />
        </InlineBtn>

        <Divider />

        {/* Заголовки */}
        <BlockBtn onClick={() => insertBlock('h1')} active={activeFormats.h1} title={strings?.editor_h1 || 'Заголовок H1'}>
          <Icon name="IC-heading-1" className="w-5 h-5 fill-current" />
        </BlockBtn>
        <BlockBtn onClick={() => insertBlock('h2')} active={activeFormats.h2} title={strings?.editor_h2 || 'Заголовок H2'}>
          <Icon name="IC-heading-2" className="w-5 h-5 fill-current" />
        </BlockBtn>
        <BlockBtn onClick={() => insertBlock('h3')} active={activeFormats.h3} title={strings?.editor_h3 || 'Заголовок H3'}>
          <Icon name="IC-heading-3" className="w-5 h-5 fill-current" />
        </BlockBtn>

        <Divider />

        {/* Списки */}
        <BlockBtn onClick={() => insertBlock('ul')} active={activeFormats.ul} title={strings?.editor_list_ul || 'Список'}>
          <Icon name="IC-list-ul" className="w-5 h-5 fill-current" />
        </BlockBtn>
        <BlockBtn onClick={() => insertBlock('ol')} active={activeFormats.ol} title={strings?.editor_list_ol || 'Нумерованный'}>
          <Icon name="IC-list-ol" className="w-5 h-5 fill-current" />
        </BlockBtn>

        <Divider />

        {/* Блочные */}
        <BlockBtn onClick={() => { setTableModalBBCode(''); setIsTableModalOpen(true); }} active={false} title={strings?.create_table || 'Таблица'}>
          <Icon name="IC-table" className="w-5 h-5 fill-current" />
        </BlockBtn>
        {onCarouselOpen && (
          <BlockBtn onClick={onCarouselOpen} active={false} title={strings?.editor_carousel || 'Карусель / Коллаж'}>
            <Icon name="IC-photos" className="w-5 h-5 fill-current" />
          </BlockBtn>
        )}
        <BlockBtn onClick={() => insertBlock('quote')} active={activeFormats.quote} title={strings?.editor_quote || 'Цитата'}>
          <Icon name="IC-quote" className="w-5 h-5 fill-current" />
        </BlockBtn>
        <BlockBtn onClick={() => insertBlock('spoiler')} active={activeFormats.spoiler} title={strings?.editor_spoiler || 'Спойлер'}>
          <Icon name="IC-spoiler" className="w-5 h-5 fill-current" />
        </BlockBtn>
        <BlockBtn onClick={() => insertBlock('fn')} active={activeFormats.fn} title={strings?.editor_footnote || 'Сноска'}>
          <Icon name="IC-footnote" className="w-5 h-5 fill-current" />
        </BlockBtn>
      </div>

      {/* ── Редактируемая область ── */}
      <div className="relative">
        {isEmpty && placeholder && (
          <div className="absolute top-[2.5rem] left-3 text-zinc-500 pointer-events-none whitespace-pre-wrap select-none z-10">
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onClick={handleEditorClick}
          onInput={handleEditorInput}
          onBlur={handleInput}
          onKeyDown={handleKeyDown}
          onMouseUp={updateActiveFormats}
          onKeyUp={updateActiveFormats}
          className={cn(
            'rich-editor bg-transparent px-3 pt-[2.5rem] w-full text-white max-h-[calc(100dvh-14rem)] md:max-h-[calc(100dvh-20rem)] overflow-y-auto',
            'focus:outline-none duration-300 whitespace-pre-wrap break-words',
            '[&_a]:text-purple-500 [&_a]:hover:text-purple-400 [&_a]:duration-300',
            editorClassName || 'pb-36 min-h-[16rem]'
          )}
          style={{ userSelect: 'text', scrollPaddingBottom: scrollPaddingBottom ?? '4.5rem' }}
        />

        {/* ── Тянулка (Resizer Handle) ── */}
        <div
          onMouseDown={handleResizeMouseDown}
          className="hidden lg:absolute right-3 z-20 cursor-ns-resize flex items-center justify-center w-6 h-6 text-zinc-500 hover:text-zinc-300 active:scale-95 transition-[background-color,bottom,color,scale,transform] ease-[ease] duration-300 select-none bg-zinc-950/40 hover:bg-zinc-950/80 rounded-full border border-zinc-600/30"
          style={{ bottom: `calc(${getBottomOffset()} + 6px)` }}
          data-tip={strings?.editor_resize || 'Растянуть поле ввода'}
          aria-label={strings?.editor_resize || 'Растянуть поле ввода'}
        >
          <Icon name="IC-drag-handle" className="w-3.5 h-3.5 fill-current" />
        </div>
      </div>

      {/* ── Модальное окно вставки ссылки ── */}
      <Modal
        isOpen={isLinkModalOpen}
        onClose={() => setIsLinkModalOpen(false)}
        title={strings?.editor_link_insert || 'Вставить ссылку'}
      >
        <form onSubmit={handleSubmitLink} className="flex flex-col gap-3">
          <div className="flex flex-col w-full text-left">
            <span className="text-zinc-400 pl-4 z-20 text-sm">
              {strings?.editor_link_text || 'Текст ссылки'}
            </span>
            <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
              <input
                type="text"
                autoFocus
                className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 text-white"
                placeholder="Текст для отображения"
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col w-full text-left -mt-2">
            <span className="text-zinc-400 pl-4 z-20 text-sm">URL</span>
            <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
              <input
                type="url"
                required
                className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 text-white"
                placeholder="https://google.com"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full flex items-center justify-center gap-3 px-4 py-3 text-lg transition-[background-color,bottom,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-3xl shadow cursor-pointer font-bold"
          >
            {strings?.editor_link_insert_btn || 'Вставить'}
          </button>
        </form>
      </Modal>

      {/* ── Модальное окно редактирования/создания таблицы ── */}
      <PostBlockTableModal
        isOpen={isTableModalOpen}
        onClose={() => {
          setIsTableModalOpen(false);
          editingBlockElementRef.current = null;
        }}
        onInsert={(bbcode) => {
          if (editingBlockElementRef.current) {
            handleInsertOrUpdateBlock(bbcode);
          } else {
            const html = sanitizeUserHtml(parsePostContentToHtml(bbcode, true));
            document.execCommand('insertHTML', false, html);
            triggerChange();
          }
        }}
        initialBBCode={tableModalBBCode}
        strings={strings}
      />

      {/* ── Модальное окно редактирования каруселей/коллажей ── */}
      <PostBlockMediaModal
        isOpen={isMediaModalOpen}
        onClose={() => {
          setIsMediaModalOpen(false);
          editingBlockElementRef.current = null;
        }}
        onInsert={(bbcode) => {
          if (editingBlockElementRef.current) {
            handleInsertOrUpdateBlock(bbcode);
          } else {
            const html = parsePostContentToHtml(bbcode, true);
            document.execCommand('insertHTML', false, html);
            triggerChange();
          }
        }}
        initialUrls={mediaModalUrls}
        initialMode={mediaModalMode}
        strings={strings}
      />
    </div>
  );
}
