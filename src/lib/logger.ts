/**
 * Structured logger for long-term monitoring.
 *
 * All external-API and job-run events go through here so they show up in
 * hosting-platform logs (Vercel / Render / Netlify all stream stdout/stderr).
 * Every line is JSON so it can be tailed, parsed, or shipped to a free log
 * aggregator later without code changes.
 */

type Level = "info" | "warn" | "error" | "debug";

interface LogEntry {
  ts: string;
  level: Level;
  service: "fetch";
  component: string;
  message: string;
  data?: unknown;
}

function write(level: Level, component: string, message: string, data?: unknown) {
  const entry: LogEntry = {
    ts: new Date().toISOString(),
    level,
    service: "fetch",
    component,
    message,
    ...(data !== undefined ? { data } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    process.stderr.write(line + "\n");
  } else {
    process.stdout.write(line + "\n");
  }
}

export const log = {
  info: (component: string, message: string, data?: unknown) =>
    write("info", component, message, data),
  warn: (component: string, message: string, data?: unknown) =>
    write("warn", component, message, data),
  error: (component: string, message: string, data?: unknown) =>
    write("error", component, message, data),
  debug: (component: string, message: string, data?: unknown) => {
    if (process.env.LOG_LEVEL === "debug") write("debug", component, message, data);
  },
};
