import { useState } from "react";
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
  const [status, setStatus] = useState("");

  function showStatus(msg: string): void {
    setStatus(msg);
    setTimeout(() => {
      setStatus("");
    }, 3000);
  }

  function handleExport(): void {
    const text = buildReportText(entry);
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = reportFileName(entry);
    anchor.click();
    URL.revokeObjectURL(url);
    showStatus(REPORT_STATUS_DOWNLOADED);
    onAnnounce(REPORT_STATUS_DOWNLOADED);
  }

  function handleCopy(): void {
    const text = buildReportText(entry);
    const failed = (): void => {
      showStatus(REPORT_STATUS_COPY_FAILED);
      onAnnounce(ANNOUNCE_COPY_FAILED);
    };
    // The Clipboard API can be missing, can throw at once, or can reject later. Each
    // path says so on screen and in the live region, and points at the download.
    try {
      void navigator.clipboard.writeText(text).then(() => {
        showStatus(REPORT_STATUS_COPIED);
        onAnnounce(REPORT_STATUS_COPIED);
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
