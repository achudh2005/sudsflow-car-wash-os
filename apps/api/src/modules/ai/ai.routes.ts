import { Router } from 'express';
import { PERMISSIONS } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { aiAssistantService, aiQuerySchema } from './ai.service.js';

export const aiRouter = Router();

aiRouter.post(
  '/query',
  authenticate,
  requirePermission(PERMISSIONS.AI_ASSISTANT),
  validateBody(aiQuerySchema),
  async (req, res, next) => {
    try {
      const reply = await aiAssistantService.ask(
        req.auth!.branchId,
        req.auth!.userId,
        req.body.question,
      );
      sendSuccess(res, reply);
    } catch (err) {
      next(err);
    }
  },
);
