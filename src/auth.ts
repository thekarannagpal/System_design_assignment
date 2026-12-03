import jwt from "jsonwebtoken";
import { Request, Response, NextFunction } from "express";
const secret = () => process.env.JWT_SECRET || "development-only-change-me";
export function signToken(userId: string) { return jwt.sign({ userId }, secret(), { expiresIn: "7d" }); }
export interface AuthRequest extends Request { userId?: string }
export function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ success: false, error: "Authentication required" });
  try {
    const payload = jwt.verify(token, secret()) as { userId: string };
    req.userId = payload.userId;
    next();
  } catch { return res.status(401).json({ success: false, error: "Invalid or expired token" }); }
}
