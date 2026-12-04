import { memo, useMemo } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import remarkGfm from 'remark-gfm'
import type { Note } from '../../types/note'
import { WIKILINK_PREFIX, remarkCallouts, remarkWikiLinks } from './remarkObsidian'

/**
 * El contenido importado NO es de confianza (viene de exportaciones y de
 * vaults ajenos). Defensa:
 * - No se interpreta HTML crudo (react-markdown lo ignora sin rehype-raw).
 * - rehype-sanitize aplica la lista blanca de GitHub: fuera scripts,
 *   manejadores on*, `javascript:` y demás.
 * - Las imágenes remotas no se cargan (evita píxeles de rastreo): se
 *   muestran como enlace.
 */
const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    details: [...(defaultSchema.attributes?.details ?? []), 'open'],
  },
}

type Props = {
  content: string
  resolve: (target: string) => Note | undefined
  onOpenNote: (id: string) => void
}

export const Markdown = memo(function Markdown({ content, resolve, onOpenNote }: Props) {
  const components = useMemo<Components>(
    () => ({
      a({ href = '', children }) {
        if (href.startsWith(WIKILINK_PREFIX)) {
          const target = decodeURIComponent(href.slice(WIKILINK_PREFIX.length))
          const note = resolve(target.split(/[#^]/, 1)[0])
          if (!note) {
            return (
              <span
                className="text-star-500 underline decoration-dashed underline-offset-2"
                title={`«${target}» no existe todavía`}
              >
                {children}
              </span>
            )
          }
          return (
            <button
              type="button"
              onClick={() => onOpenNote(note.id)}
              className="wikilink"
              title={note.path}
            >
              {children}
            </button>
          )
        }
        if (href.startsWith('#')) return <a href={href}>{children}</a>
        return (
          <a href={href} target="_blank" rel="noopener noreferrer nofollow">
            {children}
          </a>
        )
      },
      img({ src, alt }) {
        const url = typeof src === 'string' ? src : ''
        return /^https?:/i.test(url) ? (
          <a href={url} target="_blank" rel="noopener noreferrer nofollow">
            🖼️ {alt || 'imagen'}
          </a>
        ) : (
          <span>🖼️ {alt || 'imagen'}</span>
        )
      },
    }),
    [resolve, onOpenNote],
  )

  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkWikiLinks, remarkCallouts]}
        rehypePlugins={[[rehypeSanitize, schema]]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
})
