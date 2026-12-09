"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { ActionState } from "@/lib/types";

type Props = {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
  submitLabel?: string;
  resetKey?: string;
};

const initial: ActionState = { ok: false };

export function StatefulForm({ action, children, className, submitLabel = "Save", resetKey }: Props) {
  const [state, formAction, pending] = useActionState(action, initial);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const form = ref.current;
    if (!form || !state.message) return;
    if (state.ok) {
      form.reset();
      return;
    }
    for (const [name, value] of Object.entries(state.values || {})) {
      const field = form.elements.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) {
        if (field instanceof HTMLInputElement && field.type === "checkbox") {
          field.checked = value === "on" || value === "true";
        } else if (!(field instanceof HTMLInputElement && field.type === "file")) {
          field.value = value;
        }
      }
    }
  }, [state]);

  return (
    <form ref={ref} action={formAction} className={className} key={resetKey || "form"}>
      {state.message ? <div className={`form-message ${state.ok ? "ok" : "error"}`}>{state.message}</div> : null}
      {children}
      <button className="button" type="submit" disabled={pending}>{pending ? "Saving…" : submitLabel}</button>
    </form>
  );
}
