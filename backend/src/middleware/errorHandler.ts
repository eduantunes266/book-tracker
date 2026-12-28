import { STATUS_CODES } from "http";
import { Request, Response, NextFunction } from "express";

// Clear messages for the most common errors of express.json().
// Other client errors get the standard text of their status code.
const CLIENT_ERROR_MESSAGES: Record<string, string> = {
  "entity.parse.failed": "Invalid JSON in request body",
  "entity.too.large": "Request body is too large",
};

// Runs when no route matched the request (e.g. GET /api/nothing-here)
export const notFound = (req: Request, res: Response) => {
  res.status(404).json({ message: "Route not found" });
};

// Last middleware: any error that was not handled in a controller ends up here.
// Express knows it is an error handler because it has 4 parameters.
export const errorHandler = (
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // Express and express.json() add the correct status to errors caused by the
  // request: 400 malformed JSON or URL, 413 body too large, 415 unsupported
  // charset or encoding... Keep that status instead of answering 500.
  const { status, type } = error as { status?: number; type?: string };
  if (status !== undefined && status >= 400 && status < 500) {
    const message = CLIENT_ERROR_MESSAGES[type ?? ""] ?? STATUS_CODES[status];
    return res.status(status).json({ message: message ?? "Invalid request" });
  }

  // Anything else: log it on the server, but never send details to the client
  console.error("Unexpected error:", error);
  return res.status(500).json({ message: "Server error" });
};
