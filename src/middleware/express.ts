import { Request, Response, NextFunction } from 'express';
import { TokenBudgetOptimizer } from '../optimizer';
import type { OptimizerConfig, OptimizationReport } from '../types';

declare global {
  namespace Express {
    interface Request {
      tokenOptimization?: OptimizationReport;
    }
  }
}

/**
 * Drop-in Express middleware.
 *
 * Intercepts POST request bodies that contain a `messages` array,
 * runs the optimizer, replaces messages in-place, and attaches
 * the optimization report to `req.tokenOptimization`.
 *
 * Usage:
 *   app.use(tokenBudgetMiddleware({ model: 'gpt-4o', targetBudget: 4000 }))
 */
export function tokenBudgetMiddleware(config: OptimizerConfig) {
  const optimizer = new TokenBudgetOptimizer(config);

  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'POST' || !req.body?.messages) {
      return next();
    }

    try {
      const report = await optimizer.optimize(req.body.messages);
      req.body.messages = report.optimizedMessages;
      req.tokenOptimization = report;

      // Attach savings summary to response headers for observability
      res.setHeader('X-Token-Original', report.originalTokens);
      res.setHeader('X-Token-Optimized', report.optimizedTokens);
      res.setHeader('X-Token-Saved', report.savedTokens);
      res.setHeader('X-Token-Savings-Pct', report.savingsPercent.toFixed(1));

      next();
    } catch (err) {
      // Never block the request on optimizer failure
      console.warn('[TokenBudgetOptimizer] Optimization failed, passing original:', err);
      next();
    }
  };
}
