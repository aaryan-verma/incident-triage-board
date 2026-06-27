type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

class Logger {
  private context: string;

  constructor(context: string) {
    this.context = context;
  }

  private formatMessage(level: LogLevel, message: string): string {
    const timestamp = new Date().toISOString();
    return `[${timestamp}] [${level}] [${this.context}] ${message}`;
  }

  debug(message: string, ...args: unknown[]) {
    const level = process.env.LOG_LEVEL || "INFO";
    if (level === "DEBUG") {
      console.debug(this.formatMessage("DEBUG", message), ...args);
    }
  }

  info(message: string, ...args: unknown[]) {
    console.info(this.formatMessage("INFO", message), ...args);
  }

  warn(message: string, ...args: unknown[]) {
    console.warn(this.formatMessage("WARN", message), ...args);
  }

  error(message: string, ...args: unknown[]) {
    console.error(this.formatMessage("ERROR", message), ...args);
  }
}

export const createLogger = (context: string) => new Logger(context);
