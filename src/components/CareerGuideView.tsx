import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Send, Trash2 } from 'lucide-react';
import {
  parseChatMessageBlocks,
  parseInlineSegments,
} from '../lib/format-chat-message';
import { buildCareerGuideStarterPrompts } from '../lib/career-tools';
import type { ChatMessageRecord, UserContextData } from '../types/career';
import { Badge, Button, PageHeader } from './ui';

interface CareerGuideViewProps {
  messages: ChatMessageRecord[];
  context: UserContextData;
  historyLoading: boolean;
  historyError: string | null;
  initialPrompt?: string | null;
  onSendMessage: (message: string) => Promise<void>;
  onClearChat: () => Promise<void>;
  onRetryHistory: () => void;
  onConsumedInitialPrompt?: () => void;
}

function FormattedInlineText({ text }: { text: string }) {
  const segments = parseInlineSegments(text);
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.type === 'bold') {
          return (
            <strong key={idx} className="font-semibold text-[var(--text-primary)]">
              {seg.value}
            </strong>
          );
        }
        if (seg.type === 'code') {
          return (
            <code
              key={idx}
              className="rounded-md bg-[var(--bg-subtle)] border border-[var(--border-hairline)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-primary)]"
            >
              {seg.value}
            </code>
          );
        }
        return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
      })}
    </>
  );
}

function AssistantMessageContent({ content }: { content: string }) {
  const blocks = parseChatMessageBlocks(content);
  if (blocks.length === 0) {
    return <p className="text-sm leading-relaxed text-[var(--text-primary)]">{content}</p>;
  }

  return (
    <div className="space-y-3 text-sm leading-relaxed text-[var(--text-primary)]">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h3
              key={idx}
              className="pt-1 font-display text-sm font-semibold text-[var(--text-primary)] first:pt-0"
            >
              {block.text}
            </h3>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <p key={idx}>
              <FormattedInlineText text={block.text} />
            </p>
          );
        }

        if (block.type === 'bulletList') {
          return (
            <ul key={idx} className="list-disc space-y-1.5 pl-5">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>
                  <FormattedInlineText text={item} />
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'numberedList') {
          return (
            <ol key={idx} className="list-decimal space-y-1.5 pl-5">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>
                  <FormattedInlineText text={item} />
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === 'structuredCards') {
          return (
            <div key={idx} className="space-y-2.5 pt-1">
              {block.items.map((card, cardIdx) => (
                <div
                  key={cardIdx}
                  className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
                >
                  <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    {card.title}
                  </p>
                  <div className="space-y-2">
                    {card.details.map((detail, detailIdx) => (
                      <div key={detailIdx} className="text-sm text-[var(--text-primary)]">
                        <p className="text-xs font-semibold text-[var(--text-muted)]">
                          {detail.label}
                        </p>
                        {detail.points.length === 1 ? (
                          <p className="mt-0.5">
                            <FormattedInlineText text={detail.points[0]} />
                          </p>
                        ) : (
                          <ul className="mt-1 list-disc space-y-1 pl-4">
                            {detail.points.map((pt, ptIdx) => (
                              <li key={ptIdx}>
                                <FormattedInlineText text={pt} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}

export function CareerGuideView({
  messages,
  context,
  historyLoading,
  historyError,
  initialPrompt,
  onSendMessage,
  onClearChat,
  onRetryHistory,
  onConsumedInitialPrompt,
}: CareerGuideViewProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const starterPrompts = useMemo(() => buildCareerGuideStarterPrompts(context), [context]);
  const targetRole =
    context.latestSkillGap?.targetRole ||
    context.activeRoadmap?.targetRole ||
    context.profile?.targetRole ||
    'your target role';

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      if (onConsumedInitialPrompt) onConsumedInitialPrompt();
    }
  }, [initialPrompt, onConsumedInitialPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendText = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending || historyLoading || historyError) return;
    setError(null);
    setSending(true);
    setInput('');
    try {
      await onSendMessage(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message right now.');
      setInput(trimmed);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendText(input);
  };

  return (
    <div
      data-testid="career-guide-shell"
      className="flex h-[calc(100dvh-11rem)] min-h-[460px] flex-col gap-4"
    >
      <div className="shrink-0">
        <PageHeader
          title="AI Career Guide"
          subtitle={`Synced with ${context.profile?.targetRole || 'your target role'} · ${
            context.latestAnalysis ? `ATS ${context.latestAnalysis.atsScore}/100` : 'No ATS score yet'
          } · Roadmap ${context.activeRoadmap?.progress.percentage ?? 0}% complete`}
          actions={
            messages.length > 0 ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void onClearChat();
                }}
                leftIcon={<Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />}
              >
                Clear History
              </Button>
            ) : (
              <Badge variant="neutral" size="md">
                Context synced
              </Badge>
            )
          }
        />
      </div>

      {error && (
        <p
          role="alert"
          className="shrink-0 rounded-2xl border border-[#EA4335]/30 bg-[#FCE8E6]/60 px-4 py-2.5 text-xs text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/10 dark:text-[#F28B82]"
        >
          {error}
        </p>
      )}

      {/* Scrollable Message Feed */}
      <div className="flex-1 min-h-0 overflow-y-auto rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-6 space-y-4">
        {historyLoading ? (
          <div role="status" className="flex h-full items-center justify-center text-sm text-[var(--text-muted)]">
            Loading your saved conversations…
          </div>
        ) : historyError ? (
          <div
            role="alert"
            className="mx-auto flex h-full max-w-md flex-col items-center justify-center gap-3 text-center"
          >
            <p className="text-sm text-[var(--text-muted)]">{historyError}</p>
            <Button variant="secondary" size="sm" onClick={onRetryHistory}>
              Retry loading history
            </Button>
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center py-4 text-center">
            <Badge variant="neutral" size="md">
              Resume &amp; field focused
            </Badge>
            <h2 className="mt-3 font-display text-xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
              Ask about your resume or {targetRole} path
            </h2>
            <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-[var(--text-muted)]">
              This guide answers questions strictly related to your resume, ATS score, skill gaps,
              roadmap, and {targetRole} field. Start with a suggested prompt below:
            </p>

            <div
              data-testid="career-guide-starters"
              className="mt-6 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2"
            >
              {starterPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending || historyLoading || Boolean(historyError)}
                  onClick={() => sendText(prompt)}
                  className="group flex min-h-[48px] items-center justify-between gap-2.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span className="line-clamp-2 leading-snug">{prompt}</span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'USER' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-[20px] px-4 py-3.5 ${
                    msg.role === 'USER'
                      ? 'bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)] text-sm leading-relaxed whitespace-pre-wrap'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  <p
                    className={`mb-1.5 text-[11px] font-medium ${
                      msg.role === 'USER'
                        ? 'opacity-70'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {msg.role === 'USER' ? 'You' : 'AI Career Guide'}
                  </p>
                  {msg.role === 'USER' ? (
                    <p>{msg.content}</p>
                  ) : (
                    <AssistantMessageContent content={msg.content} />
                  )}
                </div>
              </div>
            ))}

            {/* Quick contextual follow-up pills when conversation is just starting */}
            {messages.length <= 2 && !sending && (
              <div
                data-testid="career-guide-starters"
                className="pt-2 border-t border-[var(--border-hairline)]"
              >
                <p className="mb-2 text-xs font-medium text-[var(--text-muted)]">
                  Try asking next
                </p>
                <div className="flex flex-wrap gap-2">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendText(prompt)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer text-left"
                    >
                      <span>{prompt}</span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-muted)]">
              Reviewing your career context and drafting advice...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Antigravity Embedded Pill Composer (stacks cleanly below 380px) */}
      <div className="shrink-0 space-y-1.5">
        <form
          onSubmit={handleSubmit}
          data-testid="career-guide-composer"
          className="flex flex-col gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2 transition-colors focus-within:border-[var(--text-primary)] min-[380px]:flex-row min-[380px]:items-center min-[380px]:rounded-full min-[380px]:py-1.5 min-[380px]:pl-5 min-[380px]:pr-1.5"
        >
          <label htmlFor="career-guide-input" className="sr-only">
            Ask AI Career Guide
          </label>
          <input
            id="career-guide-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={historyLoading || Boolean(historyError)}
            placeholder={`Ask about your resume or ${targetRole} field...`}
            className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/75 focus:outline-none min-[380px]:px-0 min-[380px]:py-1.5"
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={sending || historyLoading || Boolean(historyError) || !input.trim()}
            rightIcon={<Send className="h-3.5 w-3.5" strokeWidth={1.75} />}
            className="w-full min-[380px]:w-auto"
          >
            Send
          </Button>
        </form>
        <p
          data-testid="career-guide-scope-note"
          className="px-2 text-center text-[11px] text-[var(--text-muted)]"
        >
          Focused strictly on your resume, skill gaps, roadmap, and {targetRole} career field.
        </p>
      </div>
    </div>
  );
}
