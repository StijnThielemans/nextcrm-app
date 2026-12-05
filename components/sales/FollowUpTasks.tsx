"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { CollapsibleBlock } from "@/components/sales/CollapsibleBlock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FOLLOW_UP_TASK_STATUSES, type FollowUpTaskStatus } from "@/lib/sales/follow-up-task";
import type { FollowUpAssignee, FollowUpTaskRow } from "@/lib/sales/follow-up-tasks";
import { createFollowUpTaskAction, updateFollowUpTaskStatusAction } from "@/actions/crm/sales/actions";

export function FollowUpTasks({
  dossierId,
  tasks,
  assignees,
  quotes,
  currentUserId,
  canWrite,
  presetQuoteId = null,
  mine = false,
  bare = false,
  embed = false,
}: {
  dossierId?: string;
  tasks: FollowUpTaskRow[];
  assignees: FollowUpAssignee[];
  quotes: { id: string; name: string }[];
  currentUserId: string;
  canWrite: boolean;
  presetQuoteId?: string | null;
  /** Assigned to this login. No create form, and no link when the dossier is not theirs. */
  mine?: boolean;
  /** Sit inside the project card instead of drawing a second frame. */
  bare?: boolean;
  /** Body only. The offertedossier card draws the title and the frame. */
  embed?: boolean;
}) {
  const t = useTranslations("Sales");
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [assigneeId, setAssigneeId] = useState(currentUserId);
  const [status, setStatus] = useState<FollowUpTaskStatus>("ACTIVE");
  const [quoteId, setQuoteId] = useState(presetQuoteId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!dossierId) return;
    setBusy(true);
    setError(null);
    const saved = await createFollowUpTaskAction({
      dossierId,
      title,
      assigneeId,
      status,
      quoteId: quoteId || null,
    });
    setBusy(false);
    if (saved.error) {
      setError(saved.error);
      return;
    }
    setTitle("");
    setQuoteId("");
    router.refresh();
  }

  async function changeStatus(taskId: string, next: string) {
    setBusy(true);
    setError(null);
    const saved = await updateFollowUpTaskStatusAction(taskId, next);
    setBusy(false);
    if (saved.error) {
      setError(saved.error);
      return;
    }
    router.refresh();
  }

  const body = (
    <>
      {canWrite && !mine && dossierId && (
        <form className="grid gap-2 @lg:grid-cols-2 @5xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_minmax(0,1fr)_auto]" onSubmit={(event) => void add(event)}>
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("followUpTaskTitle")}
            maxLength={200}
            required
            aria-label={t("followUpTaskTitle")}
            data-testid="follow-up-task-title"
            className="min-w-0 @lg:col-span-2 @5xl:col-span-1"
          />
          <select
            className="h-9 min-w-0 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={assigneeId}
            onChange={(event) => setAssigneeId(event.target.value)}
            aria-label={t("followUpTaskAssignee")}
            data-testid="follow-up-task-assignee"
          >
            {assignees.map((person) => (
              <option key={person.id} value={person.id}>{person.name}</option>
            ))}
          </select>
          <StatusSelect value={status} label={t("followUpTaskStatus")} onChange={setStatus} />
          <select
            className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm"
            value={quoteId}
            onChange={(event) => setQuoteId(event.target.value)}
            aria-label={t("quote")}
            data-testid="follow-up-task-quote"
          >
            <option value="">{t("followUpTaskNoQuote")}</option>
            {quotes.map((quote) => (
              <option key={quote.id} value={quote.id}>{quote.name}</option>
            ))}
          </select>
          <Button type="submit" size="sm" disabled={busy} className="w-fit justify-self-start" data-testid="follow-up-task-add">{t("followUpTaskAdd")}</Button>
        </form>
      )}
      {tasks.length === 0 ? (
        <p className="text-muted-foreground">{t("followUpTaskEmpty")}</p>
      ) : (
        <ul className="space-y-2">
          {tasks.map((task) => {
            const editable = mine ? task.assigneeId === currentUserId : canWrite;
            return (
              <li key={task.id} className="flex flex-wrap items-center gap-2 border-b pb-2 last:border-0" data-testid="follow-up-task-row">
                <span className="min-w-0 flex-1 font-medium">{task.title}</span>
                <span className="text-muted-foreground">{task.assigneeName}</span>
                {task.quoteLabel && <span className="text-muted-foreground">{task.quoteLabel}</span>}
                {mine && task.dossierNumber && (
                  task.href ? (
                    <Link className="underline-offset-4 hover:underline" href={task.href}>{task.dossierNumber}</Link>
                  ) : (
                    <span className="text-muted-foreground">{task.dossierNumber}</span>
                  )
                )}
                {editable ? (
                  <StatusSelect
                    value={task.status}
                    label={t("followUpTaskStatus")}
                    disabled={busy}
                    onChange={(next) => void changeStatus(task.id, next)}
                  />
                ) : (
                  <span>{t(`followUpTaskStatuses.${task.status}`)}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </>
  );
  if (embed) {
    return (
      <div className="@container min-w-0 space-y-3 text-sm" data-testid="follow-up-tasks">
        {body}
      </div>
    );
  }
  if (bare || mine) {
    return (
      <section className={`@container min-w-0 ${bare ? "space-y-3 text-sm" : "tilo-frame space-y-3 p-3 text-sm"}`} data-testid={mine ? "my-follow-up-tasks" : "follow-up-tasks"}>
        <h2 className={bare ? "mb-0 flex items-center gap-2 text-xs font-medium" : "flex items-center gap-2 text-sm font-medium"}>
          <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
          {mine ? t("myFollowUpTasks") : t("followUpTasks")}
        </h2>
        {body}
      </section>
    );
  }
  return (
    <CollapsibleBlock
      testId="follow-up-tasks"
      title={t("followUpTasks")}
      titleClassName="text-sm font-medium"
      className="@container tilo-frame min-w-0 space-y-3 p-3 text-sm"
      bodyClassName="space-y-4"
    >
      {body}
    </CollapsibleBlock>
  );
}

function StatusSelect({
  value,
  label,
  disabled,
  onChange,
}: {
  value: string;
  label: string;
  disabled?: boolean;
  onChange: (value: FollowUpTaskStatus) => void;
}) {
  const t = useTranslations("Sales");
  return (
    <select
      className="h-9 rounded-md border border-input bg-background px-2 text-sm"
      value={value}
      disabled={disabled}
      aria-label={label}
      data-testid="follow-up-task-status"
      onChange={(event) => onChange(event.target.value as FollowUpTaskStatus)}
    >
      {FOLLOW_UP_TASK_STATUSES.map((status) => (
        <option key={status} value={status}>{t(`followUpTaskStatuses.${status}`)}</option>
      ))}
    </select>
  );
}
