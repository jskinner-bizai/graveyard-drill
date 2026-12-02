import { useEffect, useRef, useState } from "react";
import "./ReportPanel.css";
import {
  ANNOUNCE_COPY_FAILED,
  REPORT_BTN_COPY,
  REPORT_BTN_EXPORT,
  REPORT_STATUS_COPIED,
  REPORT_STATUS_COPY_FAILED,
  REPORT_STATUS_DOWNLOADED,
} from "../copy.js";
import { buildReportText, reportFileName } from "../report.js";
import type { HistoryEntry } from "../session/types.js";

interface ReportPanelProps {
  entry: HistoryEntry;
  onAnnounce: (msg: string) => void;
}

// The panel holds two buttons. The status line is rendered only while there is a
// message to show, so an idle panel has no empty element. Screen readers hear the
// message through the live region in App, which onAnnounce feeds.
export function ReportPanel({ entry, onAnnounce }: ReportPanelProps): JSX.Element {
  // The feedback belongs to the run that started the action. It shows only while that
  // run is the viewed entry, and a late clipboard answer for another run is dropped.
  const [feedback, setFeedback] = useState<{ run: number; text: string } | null>(null);
  const viewedRun = useRef(entry.runNumber);
  viewedRun.current = entry.runNumber;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Every action takes the next value. Only the answer of the latest action may show or
  // announce anything, so an older clipboard answer that settles late is ignored (S10).
  // A change of the viewed entry takes a value too, so an answer that started before the
  // change stays ignored even if the same run comes back.
  const latestAction = useRef(0);

  function clearTimer(): void {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }

  // When the viewed entry changes, the old feedback and its timeout go away.
  useEffect(() => {
    return () => {
      latestAction.current += 1;
      clearTimer();
      setFeedback(null);
    };
  }, [entry.runNumber]);

  // A panel that is gone (the result screen was swapped for another) answers nobody.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const status = feedback !== null && feedback.run === entry.runNumber ? feedback.text : "";

  function showStatus(run: number, msg: string): void {
    clearTimer();
    setFeedback({ run, text: msg });
    timer.current = setTimeout(() => {
      timer.current = null;
      setFeedback(null);
    }, 3000);
  }

  function handleExport(): void {
    // A download is an action too: a copy that settles after it must not overwrite it.
    latestAction.current += 1;
    const text = buildReportText(entry);
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = reportFileName(entry);
    anchor.click();
    URL.revokeObjectURL(url);
    showStatus(entry.runNumber, REPORT_STATUS_DOWNLOADED);
    onAnnounce(REPORT_STATUS_DOWNLOADED);
  }

  function handleCopy(): void {
    const text = buildReportText(entry);
    const run = entry.runNumber;
    latestAction.current += 1;
    const action = latestAction.current;
    // Report an answer only while this is the latest action and the run that asked is
    // still the viewed run.
    const settle = (visible: string, announced: string): void => {
      if (!alive.current || viewedRun.current !== run || latestAction.current !== action) return;
      showStatus(run, visible);
      onAnnounce(announced);
    };
    const failed = (): void => {
      settle(REPORT_STATUS_COPY_FAILED, ANNOUNCE_COPY_FAILED);
    };
    // The Clipboard API can be missing, can throw at once, or can reject later. Each
    // path says so on screen and in the live region, and points at the download.
    try {
      void navigator.clipboard.writeText(text).then(() => {
        settle(REPORT_STATUS_COPIED, REPORT_STATUS_COPIED);
      }, failed);
    } catch {
      failed();
    }
  }

  return (
    <section className="report-panel">
      <div className="report-panel__actions">
        <button type="button" className="btn" onClick={handleExport}>
          {REPORT_BTN_EXPORT}
        </button>
        <button type="button" className="btn" onClick={handleCopy}>
          {REPORT_BTN_COPY}
        </button>
      </div>
      {status !== "" && <p className="report-panel__status">{status}</p>}
    </section>
  );
}
