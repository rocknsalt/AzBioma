import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowLeft, BookOpen, Copy, Check, FileText, Loader2, RefreshCw } from 'lucide-react';
import { docsApi } from '../services/api';

// The guide itself is the markdown file docs/setup-guide.md in the project
// folder. Edit that file in any text editor and refresh this page.

interface GuideResponse { content: string; file: string; modified: string }

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Plain text of a React node tree (used for heading ids and callout detection). */
function textOf(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node === 'object' && 'props' in node) return textOf((node as any).props?.children);
  return '';
}

function CodeBlock({ children }: { children: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const code = textOf(children).replace(/\n$/, '');
  return (
    <div className="relative group my-3">
      <pre className="bg-gray-900 text-gray-100 text-[12px] leading-relaxed rounded-lg px-4 py-3 overflow-x-auto font-mono">
        {code}
      </pre>
      <button
        onClick={() => navigator.clipboard.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
        className="absolute top-2 right-2 flex items-center gap-1 px-2 py-1 rounded-md text-[10px] bg-white/10 text-gray-200 hover:bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        {copied ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
      </button>
    </div>
  );
}

// A blockquote becomes a callout. Its colour comes from the first word, so in the
// markdown file you only write:  > **Warning:** text   (or Note / Danger)
function Callout({ children }: { children: ReactNode }) {
  const lead = textOf(children).trim().toLowerCase();
  const tone = lead.startsWith('danger') ? 'border-red-300 bg-red-50 text-red-900'
             : lead.startsWith('warning') ? 'border-orange-300 bg-orange-50 text-orange-900'
             : 'border-az-300 bg-az-50 text-az-900';
  return <blockquote className={`my-4 border-l-4 rounded-r-lg px-4 py-2.5 text-sm leading-relaxed [&>p]:my-1 ${tone}`}>{children}</blockquote>;
}

const markdownComponents = {
  h1: ({ children }: any) => <h1 className="text-2xl font-bold text-gray-900 mb-3">{children}</h1>,
  h2: ({ children }: any) => (
    <h2 id={slugify(textOf(children))} className="text-lg font-bold text-gray-900 mt-10 mb-3 pb-2 border-b border-gray-200 scroll-mt-4">{children}</h2>
  ),
  h3: ({ children }: any) => <h3 id={slugify(textOf(children))} className="text-sm font-semibold text-gray-800 mt-6 mb-2 scroll-mt-4">{children}</h3>,
  p: ({ children }: any) => <p className="text-sm text-gray-700 leading-relaxed my-3">{children}</p>,
  ul: ({ children }: any) => <ul className="list-disc pl-6 my-3 space-y-1 text-sm text-gray-700">{children}</ul>,
  ol: ({ children }: any) => <ol className="list-decimal pl-6 my-3 space-y-1.5 text-sm text-gray-700">{children}</ol>,
  li: ({ children }: any) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }: any) => <strong className="font-semibold text-gray-900">{children}</strong>,
  a: ({ href, children }: any) => <a href={href} className="text-az-700 underline hover:text-az-900" target={href?.startsWith('http') ? '_blank' : undefined} rel="noreferrer">{children}</a>,
  code: ({ className, children }: any) =>
    className?.startsWith('language-')
      ? <code>{children}</code>
      : <code className="bg-gray-100 text-gray-800 px-1 py-0.5 rounded text-[12px] font-mono">{children}</code>,
  pre: ({ children }: any) => <CodeBlock>{children}</CodeBlock>,
  blockquote: ({ children }: any) => <Callout>{children}</Callout>,
  table: ({ children }: any) => (
    <div className="overflow-x-auto my-4 border border-gray-200 rounded-lg">
      <table className="w-full text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }: any) => <thead className="bg-gray-50 text-gray-500">{children}</thead>,
  th: ({ children }: any) => <th className="text-left font-medium px-3 py-2 text-xs whitespace-nowrap">{children}</th>,
  td: ({ children }: any) => <td className="px-3 py-2 text-gray-700 align-top border-t border-gray-100 text-[13px]">{children}</td>,
};

export default function GuidePage() {
  const [guide, setGuide] = useState<GuideResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setError(null);
    docsApi.setupGuide()
      .then(setGuide)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const toc = useMemo(
    () => (guide?.content.match(/^## .+$/gm) || []).map(l => l.replace(/^## /, '').trim()),
    [guide],
  );

  return (
    <div className="p-8 max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <Link to="/about" className="flex items-center gap-1 text-sm text-gray-500 hover:text-az-600">
          <ArrowLeft size={15} /> Back to About
        </Link>
        <button onClick={load} disabled={loading} className="az-btn-outline">
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Reload
        </button>
      </div>

      {loading && !guide && (
        <div className="flex items-center gap-2 text-sm text-gray-400"><Loader2 size={16} className="animate-spin" /> Loading guide…</div>
      )}

      {error && (
        <div className="az-card p-5 border-red-200 bg-red-50 text-sm text-red-700">
          <p className="font-medium mb-1">The guide could not be loaded.</p>
          <p className="font-mono text-xs">{error}</p>
        </div>
      )}

      {guide && (
        <>
          <div className="flex items-start gap-2 bg-gray-50 border border-gray-200 rounded-lg px-4 py-3 mb-6 text-xs text-gray-600">
            <FileText size={14} className="mt-0.5 flex-shrink-0 text-gray-400" />
            <p>
              This page shows the file <code className="bg-white border border-gray-200 px-1 py-0.5 rounded font-mono">{guide.file}</code> from
              the project folder. To change the guide, edit that file in any text editor and press <strong>Reload</strong>.
              Last modified {new Date(guide.modified).toLocaleString()}.
            </p>
          </div>

          {toc.length > 0 && (
            <nav className="az-card p-4 mb-6">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                <BookOpen size={12} /> Contents
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                {toc.map(t => (
                  <li key={t}>
                    <a href={`#${slugify(t)}`} className="text-sm text-az-700 hover:underline">{t}</a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <article>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {guide.content}
            </ReactMarkdown>
          </article>
        </>
      )}
    </div>
  );
}
