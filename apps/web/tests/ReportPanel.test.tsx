// ReportPanel.test.tsx: the panel shows two buttons and no empty status element.

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ReportPanel } from "../src/components/ReportPanel.js";
import { initialState, reduce } from "../src/session/reducer.js";
import { buildReportText } from "../src/report.js";
import { REPORT_STATUS_COPIED } from "../src/copy.js";
import type { HistoryEntry } from "../src/session/types.js";

function firstEntry(): HistoryEntry {
  let s = reduce(initialState, { type: "LOAD_FIXTURE", fixtureId: "cache-flush-drill" });
  s = reduce(s, { type: "SUBMIT_IMPORT" });
  s = reduce(s, { type: "ACCEPT_ALL_PROPOSALS" });
  s = reduce(s, { type: "ADVANCE_TO_SCENARIO" });
  s = reduce(s, { type: "RUN_REHEARSAL" });
  const entry = s.history[0];
  if (entry === undefined) throw new Error("expected one history entry");
  return entry;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("ReportPanel", () => {
  it("renders only the two buttons before any click, with no empty status element", () => {
    const { container } = render(<ReportPanel entry={firstEntry()} onAnnounce={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Export report" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Copy report" })).toBeDefined();
    expect(container.querySelector(".report-panel__status")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    // Nothing in the panel except the two buttons: no text outside them.
    const panel = container.querySelector(".report-panel");
    expect(panel?.textContent).toBe("Export reportCopy report");
  });

  it("shows the status line after Copy, copies the exact report text, and announces it", async () => {
    const entry = firstEntry();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const onAnnounce = vi.fn();
    const { container } = render(<ReportPanel entry={entry} onAnnounce={onAnnounce} />);

    fireEvent.click(screen.getByRole("button", { name: "Copy report" }));

    const status = await screen.findByText(REPORT_STATUS_COPIED);
    expect(status.className).toBe("report-panel__status");
    expect(container.querySelectorAll(".report-panel__status")).toHaveLength(1);
    expect(writeText).toHaveBeenCalledWith(buildReportText(entry));
    expect(onAnnounce).toHaveBeenCalledWith(REPORT_STATUS_COPIED);
  });
});
