"use client";

import { uid } from "@/lib/path";
import { activePage, useBuilder } from "@/lib/store";
import type { TaskItem, TaskStatus } from "@/lib/types";
import { Icon } from "../ui";

const STATUSES: TaskStatus[] = ["Not started", "In progress", "Complete"];

/** The project's tracker: what still has to be made or fixed, who owns it and what done means. */
export function Tracker() {
  const page = useBuilder((s) => activePage(s));
  const edit = useBuilder((s) => s.editTasks);
  if (!page) return null;
  const tasks = page.tasks ?? [];
  const patch = (id: string, p: Partial<TaskItem>, key: string) => edit((list) => list.map((t) => (t.id === id ? { ...t, ...p } : t)), `${id}:${key}`);
  const count = (s: TaskStatus) => tasks.filter((t) => t.status === s).length;
  return (
    <div className="pb-email pb-email--start pb-tracker">
      <div className="pb-tracker__in">
        <div className="pb-tracker__head">
          <div>
            <h2>Tracker</h2>
            <p className="pb-hint">
              {tasks.length
                ? `${tasks.length} items: ${count("Complete")} complete, ${count("In progress")} in progress, ${count("Not started")} not started.`
                : "What still has to be made or fixed for this project, who owns it and what done means."}
            </p>
          </div>
          <button type="button" className="pb-btn pb-btn--primary" onClick={() => edit((list) => [...list, { id: uid(), item: "", type: "New", owner: "", status: "Not started", done: "" }])}>
            <Icon name="plus" size={16} /> Add an item
          </button>
        </div>
        {tasks.length ? (
          <table className="pb-tracker__table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Type</th>
                <th scope="col">Owner</th>
                <th scope="col">Status</th>
                <th scope="col">Done when</th>
                <th scope="col">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t, i) => (
                <tr key={t.id} data-status={t.status}>
                  <td>
                    <input aria-label={`Item ${i + 1}`} value={t.item} onChange={(e) => patch(t.id, { item: e.target.value }, "item")} />
                  </td>
                  <td>
                    <input aria-label={`Type of item ${i + 1}`} value={t.type} onChange={(e) => patch(t.id, { type: e.target.value }, "type")} />
                  </td>
                  <td>
                    <input aria-label={`Owner of item ${i + 1}`} value={t.owner} onChange={(e) => patch(t.id, { owner: e.target.value }, "owner")} />
                  </td>
                  <td>
                    <select aria-label={`Status of item ${i + 1}`} value={t.status} onChange={(e) => patch(t.id, { status: e.target.value as TaskStatus }, "status")}>
                      {STATUSES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <textarea aria-label={`Done when, item ${i + 1}`} rows={2} value={t.done} onChange={(e) => patch(t.id, { done: e.target.value }, "done")} />
                  </td>
                  <td>
                    <button type="button" className="pb-tracker__del" aria-label={`Remove item ${i + 1}`} title="Remove. Undo brings it back" onClick={() => edit((list) => list.filter((x) => x.id !== t.id))}>
                      <Icon name="trash" size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    </div>
  );
}
